// Afdian's query-order signature is MD5. No passwords, codes or tokens are stored with this algorithm.
import { md5 } from '@noble/hashes/legacy';
import { bytesToHex } from '@noble/hashes/utils';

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
    return { user, token, plan, secret, months, checkout: url.href };
  } catch { return null; }
}
export function signAfdian(token: string, user: string, params: string, ts: number) {
  return bytesToHex(md5(token + 'params' + params + 'ts' + ts + 'user_id' + user));
}
export const isOrderId = (id: unknown): id is string => typeof id === 'string' && /^[0-9]{12,48}$/.test(id);

type Config = NonNullable<ReturnType<typeof afdianConfig>>;
type Order = Record<string, unknown>;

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
function verified(config: Config, order: Order) {
  if (!isOrderId(order?.out_trade_no)) return null;
  if (order.status !== 2 || order.plan_id !== config.plan || order.month !== config.months
    || order.product_type !== 0 || order.redeem_id || !/^199(?:\.0{1,2})?$/.test(String(order.total_amount))
    || typeof order.remark !== 'string') return null;
  const reference = order.remark.trim().toUpperCase();
  if (!/^UP[A-F0-9]{24}$/.test(reference)) return null;
  return { order: order.out_trade_no, reference };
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
    const match = verified(config, order);
    if (match?.reference !== reference) continue;
    if (orders.filter(item => item?.out_trade_no === match.order).length !== 1) return null;
    return match;
  }
  return null;
}
