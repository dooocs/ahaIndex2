import { afdianConfig, checkoutOptions, isOrderId, recentOrder, verifyOrder } from './afdian.ts';

type Env = (name: string) => string | undefined;
type Authorize = (request: Request, env: Env, fetcher: typeof fetch) => Promise<
  { id: string; url: string; key: string } | { error: string; status: number }>;

const hex = (bytes: Uint8Array) => [...bytes].map(n => n.toString(16).padStart(2, '0')).join('');
async function digest(code: string) {
  const normalized = code.toUpperCase().replace(/[\s-]/g, '');
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized))));
}
async function inputFor(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw Error();
  const reader = request.body?.getReader();
  if (!reader) throw Error();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let body = '', total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > 64000) { await reader.cancel(); throw Error(); }
    body += decoder.decode(value, { stream: true });
  }
  return JSON.parse(body + decoder.decode());
}

function database(env: Env, fetcher: typeof fetch) {
  const url = env('SUPABASE_LOCAL_URL') || env('SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return null;
  async function rpc(action: string, actor: string | null, params: Record<string, unknown>) {
    const response = await fetcher(url + '/rest/v1/rpc/membership_api', {
      method:'POST', signal:AbortSignal.timeout(10000), redirect:'error',
      headers:{apikey:key!, Authorization:'Bearer ' + key, 'Content-Type':'application/json'},
      body:JSON.stringify({ p_action: action, p_actor: actor, p_input: params }),
    });
    if (!response.ok) throw Error('service_unavailable');
    return response.json();
  }
  return {url, key, rpc};
}

export async function handleAfdianWebhook(request: Request, env: Env, fetcher = fetch) {
  const reply = (ec: number) => Response.json({ ec, em: '' }, { status: ec, headers: {'Cache-Control':'no-store'} });
  const config = afdianConfig(env);
  if (!config || request.method !== 'POST'
    || !new URL(request.url).pathname.endsWith('/afdian/' + config.secret)) return reply(404);
  const notification = await inputFor(request).catch(() => null);
  const id = notification?.data?.order?.out_trade_no;
  if (notification?.ec !== 200 || notification?.data?.type !== 'order' || !isOrderId(id)) return reply(400);
  const db = database(env,fetcher);
  if (!db) return reply(503);
  try {
    const order = await verifyOrder(config, id, fetcher);
    if (order) {
      const result = await db.rpc(order.years ? 'verified_purchase' : 'verified_order', null, order);
      if (result.error && result.error !== 'order_mismatch') return reply(503);
    }
    return reply(200);
  } catch { return reply(503); }
}

function campaign(input: Record<string, unknown>) {
  const fields = ['title','details','coupon','url','endsAt'].map(k => typeof input[k] === 'string' ? input[k].trim() : '');
  const [title,details,coupon,href,endsAt] = fields;
  if (fields.some(x => !x || /[\u0000-\u001F\u007F]/.test(x)) || title.length > 80 || details.length > 600
    || coupon.length > 256 || href.length > 1200 || !Number.isFinite(Date.parse(endsAt)) || Date.parse(endsAt) <= Date.now()
    || [title,details].some(v => v.toLowerCase().includes(coupon.toLowerCase()))) return null;
  try {
    const url = new URL(href);
    if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 1200) return null;
    return { title, details, coupon, url:url.href, endsAt:new Date(endsAt).toISOString() };
  } catch { return null; }
}

export async function handleMembership(request: Request, env: Env, authorize: Authorize, fetcher = fetch) {
  const origin = request.headers.get('origin') || '';
  const headers = new Headers({
    'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-community-authorization, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  });
  const reply = (json: unknown, status = 200) => new Response(JSON.stringify(json), { status, headers });
  const error = (reason: string, status = 400) => reply({ error: reason }, status);
  if (origin && !['https://www.amazingindex.com','https://amazingindex.com'].includes(origin)) return error('origin_denied', 403);
  if (origin) headers.set('Access-Control-Allow-Origin', origin);
  if (request.method === 'OPTIONS') return new Response(null, { headers, status: 204 });
  if (request.method !== 'POST') return error('method_not_allowed', 405);
  const db = database(env,fetcher);
  if (!db) return error('service_unavailable', 503);
  const { url, key, rpc } = db;
  const config = afdianConfig(env);
  const input = await inputFor(request).catch(() => null);
  const action = input?.action;
  const admin = ['access','issue','publish','retire'].includes(action);
  if (!admin && !['catalog','status','wallet','activate','reveal','save','checkout','order','reconcile'].includes(action)) return error('invalid_request');
  if (['save','reveal','retire'].includes(action) &&
      (typeof input.id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.id))) return error('invalid_request');
  try {
    let actor: string | null = null;
    let code: string | undefined;
    const params: Record<string, unknown> = {};
    if (admin) {
      const owner = await authorize(request, env, fetcher);
      if ('error' in owner) {
        if (action === 'access' && owner.status === 403) return reply({ owner:false });
        return error(owner.error, owner.status);
      }
      if (action === 'access') return reply({ owner: true });
      actor = owner.id;
      if (action === 'issue') {
        code = hex(crypto.getRandomValues(new Uint8Array(16))).toUpperCase().match(/.{4}/g)!.join('-');
        params.digest = await digest(code);
      } else if (action === 'publish') {
        const values = campaign(input);
        if (!values) return error('invalid_campaign');
        Object.assign(params, values);
      } else params.id = input.id;
    } else if (action !== 'catalog') {
      const token = request.headers.get('x-community-authorization') || request.headers.get('authorization');
      if (!token?.startsWith('Bearer ')) return error('login_required', 401);
      const auth = await fetcher(url + '/auth/v1/user', {
        headers: { apikey: key, Authorization: token }, signal: AbortSignal.timeout(10000),
      });
      if (auth.status >= 500 || auth.status === 429) return error('service_unavailable', 503);
      if (!auth.ok) return error('login_required', 401);
      const user = await auth.json();
      if (!user.id || !user.email_confirmed_at || user.is_anonymous || (user.banned_until && Date.parse(user.banned_until) > Date.now())) {
        return error('login_required', 401);
      }
      actor = user.id;
      if (action === 'activate') {
        if (typeof input.code !== 'string' || !input.code.trim() || input.code.length > 64) return error('invalid_code');
        params.digest = await digest(input.code);
      } else if (action === 'reveal' || action === 'save') {
        params.id = input.id;
      } else if (action === 'order' || action === 'checkout' || action === 'reconcile') {
        if (!config) return error('payments_disabled', 503);
        if (action === 'order' || action === 'reconcile') {
          if (action === 'order' && !isOrderId(input.order)) return error('order_mismatch');
          const check = await rpc('check_order',actor,{});
          if (!check.ok) return error(check.error || 'too_many_attempts', 429);
          let verified;
          if (action === 'reconcile') {
            // Resolve the reference from the authenticated account only.
            const binding = await rpc(config.product ? 'purchase_checkout' : 'checkout',actor,{});
            if (binding.error === 'already_active') return reply(await rpc('status',actor,{}));
            if (!binding.reference) return error('service_unavailable',503);
            verified = await recentOrder(config,binding.reference,fetcher);
            if (!verified) return reply(await rpc('status',actor,{}));
          } else {
            verified = await verifyOrder(config,input.order,fetcher);
          }
          if (!verified) return error('order_mismatch');
          const applied = await rpc(verified.years ? 'verified_purchase' : 'verified_order',actor,verified);
          if (applied.error || !applied.active) return error('order_mismatch');
          return reply(applied);
        }
      }
    }
    const result = await rpc(action === 'checkout' && config?.product ? 'purchase_checkout' : action,actor,params);
    if (result.error) return error(result.error, result.error === 'too_many_attempts' ? 429 : 400);
    if (action === 'catalog') return reply({offers:result.offers, paymentEnabled:Boolean(config)});
    if (action === 'checkout') {
      const options = await checkoutOptions(config!, result.reference);
      return reply({reference:result.reference, checkout:options.find(t => t.years === 1)?.checkout ?? null, options});
    }
    return code && result.issued ? reply({ code }) : reply(result);
  } catch { return error('service_unavailable', 503); }
}
