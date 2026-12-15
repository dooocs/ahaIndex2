// Only the public Google signing keys travel through CI. No user credentials.
import { pathToFileURL } from 'node:url';
const target = 'https://spb-bp1i9c0v2h0d8a82.supabase.opentrust.net';
const jwks = 'https://www.googleapis.com/oauth2/v3/certs';

export async function refresh(key, fetcher = fetch) {
  if (!key) throw Error('Missing server credential');
  const options = () => ({ redirect: 'error', signal: AbortSignal.timeout(18000) });
  const response = await fetcher(jwks, { ...options(), cache: 'no-store' });
  if (!response.ok) throw Error('Google key request failed ' + response.status);
  const { keys } = await response.json();
  const ttl = Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/i)?.[1]) - Number(response.headers.get('age'));
  if (!Number.isFinite(ttl) || ttl <= 0 || ttl > 86400 || !Array.isArray(keys) || !keys.length ||
    !keys.every(k => k.kty === 'RSA' && k.alg === 'RS256' && k.use === 'sig' && k.kid && k.n && k.e && !k.d)) {
    throw Error('Invalid or expired Google keys');
  }
  for (const k of keys) {
    const pub = await crypto.subtle.importKey('jwk', k, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    if (pub.algorithm.modulusLength < 2048) throw Error('Invalid signing key size');
  }
  const expires = new Date(Date.now() + ttl * 1000).toISOString();
  const saved = await fetcher(target + '/rest/v1/rpc/google_login_refresh', {
    ...options(), method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_keys: keys, p_expires: expires }),
  });
  if (!saved.ok) throw Error('Could not refresh Google keys ' + saved.status);
  console.log('Updated', keys.length, 'public signing keys, valid until', expires);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await refresh(process.env.GOOGLE_LOGIN_DB_KEY);
