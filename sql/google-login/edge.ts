// Deploy as a standalone Aliyun Edge Function with gateway JWT validation on.
// Only Google controls the signing keys. Never accept a URL, email or user ID from the browser.
declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): void;
};
export const googleClientId = '854050977617-4k5tiaj2jmrbajuauni75l09qp9r45b9.apps.googleusercontent.com';
type PublicKey = JsonWebKey & { kid: string };
const encoder = new TextEncoder();
function bytes(s: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) throw Error('encoding');
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
}
const parse = (s: string) => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes(s)));

export async function verifyGoogle(token: string, verifier: string, keys: PublicKey[]) {
  const parts = token.split('.');
  if (parts.length !== 3 || !/^[a-f0-9]{64}$/.test(verifier)) throw Error('invalid');
  const [header, payload, signature] = parts;
  const h = parse(header);
  if (h.alg !== 'RS256' || typeof h.kid !== 'string' || !h.kid || h.crit) throw Error('header');
  const jwk = keys.find(k => k.kid === h.kid && k.kty === 'RSA' && k.alg === 'RS256' && k.use === 'sig');
  if (!jwk) throw Error('unknown key');
  const key = await crypto.subtle.importKey('jwk', jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(signature), encoder.encode(header + '.' + payload))) {
    throw Error('signature');
  }
  const claims = parse(payload);
  const now = Math.floor(Date.now()/1000);
  const nonce = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(verifier))),
    b => b.toString(16).padStart(2, '0')).join('');
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(claims.iss)
    || claims.aud !== googleClientId || (claims.azp !== undefined && claims.azp !== googleClientId)
    || !Number.isInteger(claims.exp) || claims.exp <= now || !Number.isInteger(claims.iat)
    || claims.iat < now - 300 || claims.iat > now + 60 || claims.nonce !== nonce
    || (claims.nbf !== undefined && (!Number.isInteger(claims.nbf) || claims.nbf > now + 60))
    || typeof claims.sub !== 'string' || !/^[0-9]{1,255}$/.test(claims.sub)
    || claims.email_verified !== true || typeof claims.email !== 'string'
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email) || claims.email.length > 254) throw Error('claims');
  const email = claims.email.toLowerCase();
  // Non-hosted Google accounts need independent proof of control of their email.
  if (!email.endsWith('@gmail.com') && !(typeof claims.hd === 'string' && claims.hd.length > 0)) return null;
  return { email, nonce, sub: claims.sub };
}

export async function handleGoogle(req: Request, env: (key: string) => string | undefined, fetcher = fetch) {
  const origin = req.headers.get('origin') || '';
  const allowed = ['https://www.amazingindex.com','https://amazingindex.com'].includes(origin);
  const headers = new Headers({ 'Cache-Control':'no-store', 'Vary':'Origin',
    'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-community-authorization' });
  if (allowed) headers.set('Access-Control-Allow-Origin', origin);
  const reply = (body: unknown, status=200) => Response.json(body, { status, headers });
  const unavailable = () => reply({ error:'unavailable' },503);
  const invalid = () => reply({ error:'invalid_credential' },401);
  if (origin && !allowed) return reply({ error:'origin_denied' },403);
  if (req.method === 'OPTIONS') return new Response(null,{ status:204, headers });
  if (req.method !== 'POST') return reply({error:'method'},405);
  const base = env('SUPABASE_LOCAL_URL') || env('SUPABASE_URL');
  const service = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!base || !service) return unavailable();
  const post = async (path: string, data: unknown) => {
    const r = await fetcher(base + path, { method:'POST', redirect:'error', signal:AbortSignal.timeout(6000),
      headers: { apikey:service, Authorization:'Bearer ' + service, 'Content-Type':'application/json' },
      body:JSON.stringify(data) });
    if (!r.ok) {
      console.warn('Google login upstream', path, r.status);
      throw Error('service');
    }
    return r.json();
  };
  const rpc = (name: string, data: unknown) => post('/rest/v1/rpc/google_login_' + name, data);
  try {
    const reader = req.body?.getReader();
    if (!reader || !req.headers.get('content-type')?.startsWith('application/json')) return invalid();
    const buf = new Uint8Array(12288);
    let size = 0;
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      if (size + value.length > buf.length) { await reader.cancel(); return invalid(); }
      buf.set(value,size);
      size += value.length;
    }
    const input = JSON.parse(new TextDecoder().decode(buf.subarray(0,size)));
    const check = input?.action === 'status';
    if (!check && (!allowed || typeof input?.credential !== 'string' || typeof input?.verifier !== 'string')) return invalid();
    const keys = await rpc('keys',{});
    if (!Array.isArray(keys) || !keys.length) return unavailable();
    if (check) return reply({clientId:googleClientId});
    let identity;
    try { identity = await verifyGoogle(input.credential,input.verifier,keys); }
    catch { return invalid(); }
    if (!identity) return reply({error:'verify_email'},403);
    const {email,nonce,sub} = identity;
    if (await rpc('consume',{p_nonce:nonce,p_sub:sub,p_email:email}) !== true) return invalid();

    // Let GoTrue issue and refresh its own session. The single-use token stays server-side.
    const link = await post('/auth/v1/admin/generate_link',{ type:'magiclink', email });
    if (!link.id || !link.hashed_token || link.email?.toLowerCase() !== email ||
        !['signup','magiclink'].includes(link.verification_type)) return invalid();
    const session = await post('/auth/v1/verify',{ type:'email', token_hash:link.hashed_token });
    const user = session.user;
    if (!session.access_token || !session.refresh_token || !user?.email_confirmed_at || user.is_anonymous ||
        user.id !== link.id || user.email?.toLowerCase() !== email) return invalid();
    if (await rpc('bind',{p_user:user.id,p_sub:sub,p_email:email}) !== true) return invalid();
    return reply({ access_token:session.access_token, refresh_token:session.refresh_token });
  } catch (error) {
    return error instanceof SyntaxError ? invalid() : unavailable();
  }
}
if (typeof Deno !== 'undefined') Deno.serve(req => handleGoogle(req, name => Deno.env.get(name)));
