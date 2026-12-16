// Afdian's query-order signature is MD5. No passwords, codes or tokens are stored with this algorithm.
import { md5 } from '@noble/hashes/legacy';
import { bytesToHex } from '@noble/hashes/utils';

import { membershipTerms } from '../../src/lib/membership-terms.ts';

const annualTestPrice = 1.99;

type Env = (name: string) => string | undefined;
export function afdianConfig(env: Env) {
  if (env('AFDIAN_ENABLED') !== 'true') return null;
  const user = env('AFDIAN_USER_ID')?.trim();
  const token = env('AFDIAN_API_TOKEN')?.trim();
  const plan = env('AFDIAN_PLAN_ID')?.trim();
  const secret = env('AFDIAN_WEBHOOK_SECRET')?.trim();
  const months = Number(env('AFDIAN_PLAN_MONTHS') || 12);
  if (!user || !token || !plan || !secret || !/^[A-Za-z0-9_-]{32,128}$/.test(secret)
    || !Number.isInteger(months) || months < 1 || months > 12) return null;
  try {
    const url = new URL(env('AFDIAN_CHECKOUT_URL') || '');
    if (!['https://afdian.com','https://www.afdian.com','https://afdian.net'].includes(url.origin)
      || url.username || url.password || url.pathname === '/') return null;
    const product = env('AFDIAN_PRODUCT_ID')?.trim();
    const offers = membershipTerms.map(term => ({
      ...term, sku: env('AFDIAN_SKU_' + term.years + 'Y')?.trim(),
    }));
    const hasProduct = Boolean(product || offers.some(t => t.sku));
    if (hasProduct && (!product || !/^[a-f0-9]{32}$/.test(product) || product === plan ||
      offers.some(t => !t.sku || !/^[a-f0-9]{32}$/.test(t.sku)) ||
      new Set(offers.map(t => t.sku)).size !== offers.length)) return null;
    const testDigest = env('AFDIAN_1Y_TEST_SHA256')?.trim();
    if (testDigest && (!product || !/^[a-f0-9]{64}$/.test(testDigest))) return null;
    return { user, token, plan, secret, months, checkout: url.href, product, offers, testDigest };
  } catch { return null; }
}
export function signAfdian(token: string, user: string, params: string, ts: number) {
  return bytesToHex(md5(token + 'params' + params + 'ts' + ts + 'user_id' + user));
}
export const isOrderId = (id: unknown): id is string => typeof id === 'string' && /^[0-9]{12,48}$/.test(id);

type Config = NonNullable<ReturnType<typeof afdianConfig>>;
type Order = Record<string, unknown>;

// Use only a binding from the account RPC or the signed merchant order.
async function isTestBuyer(config: Config, reference: string) {
  if (!config.testDigest || !/^UP[A-F0-9]{24}$/.test(reference)) return false;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(reference));
  return bytesToHex(new Uint8Array(bytes)) === config.testDigest;
}

export async function checkoutOptions(config: Config, reference: string) {
  if (!config.product) return [{years:1, price:membershipTerms[0].price, checkout:config.checkout}];
  const testBuyer = await isTestBuyer(config, reference);
  // Afdian has only one live price per SKU. Don't sell a test order we cannot credit.
  return config.offers.filter(t => t.years !== 1 || !config.testDigest || testBuyer).map(({years,sku,price}) => {
    const link = new URL('https://afdian.com/order/create');
    link.searchParams.set('product_type','1');
    link.searchParams.set('plan_id',config.product!);
    link.searchParams.set('sku',JSON.stringify([{sku_id:sku,count:1}]));
    return {years, price:testBuyer && years === 1 ? annualTestPrice : price, checkout:link.href};
  });
}

async function queryOrders(config: Config, query: {page: 1} | {out_trade_no: string}, fetcher: typeof fetch): Promise<Order[]> {
  const ts = Math.floor(Date.now()/1000);
  const params = JSON.stringify(query);
  const sign = signAfdian(config.token, config.user, params, ts);
  const response = await fetcher('https://afdian.com/api/open/query-order', {
    method:'POST', headers:{'Content-Type':'application/json'}, cache:'no-store', redirect:'error',
    body:JSON.stringify({user_id:config.user, params, ts, sign}), signal:AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error('order_api_unavailable');
  const result = await response.json();
  if (result?.ec !== 200 || !Array.isArray(result?.data?.list)) throw Error('order_api_unavailable');
  return result.data.list;
}

// Only signed API results can supply payment details. Never use an amount,
// status or user reference from a notification or a browser.
async function verified(config: Config, order: Order) {
  if (!isOrderId(order?.out_trade_no)) return null;
  if (order.status !== 2 || order.redeem_id || typeof order.remark !== 'string') return null;
  const reference = order.remark.trim().toUpperCase();
  if (!/^UP[A-F0-9]{24}$/.test(reference)) return null;
  if (typeof order.total_amount !== 'number' && typeof order.total_amount !== 'string') return null;
  const paid = String(order.total_amount);
  if (!/^\d+(?:\.\d{1,2})?$/.test(paid)) return null;
  if (order.product_type === 0 && order.plan_id === config.plan && order.month === config.months
    && Number(paid) === membershipTerms[0].price) {
    return { order: order.out_trade_no, reference };
  }
  if (!config.product || order.product_type !== 1 || order.plan_id !== config.product
    || !Array.isArray(order.sku_detail) || order.sku_detail.length !== 1) return null;
  const sku = order.sku_detail[0];
  if (sku?.count !== 1) return null;
  const term = config.offers.find(t => t.sku === sku.sku_id);
  if (!term) return null;
  if (term.price !== Number(paid) &&
    !(term.years === 1 && paid === String(annualTestPrice) && await isTestBuyer(config, reference))) return null;
  return { order:order.out_trade_no, reference, years:term.years };
}

export async function verifyOrder(config: Config, id: string, fetcher: typeof fetch) {
  if (!isOrderId(id)) return null;
  const orders = await queryOrders(config, {out_trade_no:id}, fetcher);
  const matches = orders.filter(order => order?.out_trade_no === id);
  return matches.length === 1 ? verified(config, matches[0]) : null;
}

// One bounded lookup when a buyer returns. Keep all other order data in this
// function. Older or ambiguous purchases can still be checked by order number.
export async function recentOrder(config: Config, reference: string, fetcher: typeof fetch) {
  if (!/^UP[A-F0-9]{24}$/.test(reference)) return null;
  const orders = await queryOrders(config, {page:1}, fetcher);
  for (const order of orders) {
    const match = await verified(config, order);
    if (match?.reference !== reference) continue;
    if (orders.filter(item => item?.out_trade_no === match.order).length !== 1) return null;
    return match;
  }
  return null;
}
