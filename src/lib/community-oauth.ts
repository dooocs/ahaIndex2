export const GOOGLE_WEB_ID = '854050977617-4k5tiaj2jmrbajuauni75l09qp9r45b9.apps.googleusercontent.com';
export function usesGoogleIdentity(url: string) {
  return url === 'https://spb-bp1i9c0v2h0d8a82.supabase.opentrust.net';
}

async function googleReady(config: { url: string; key: string }, fetcher: typeof fetch) {
  try {
    const response = await fetcher(config.url + '/functions/v1/google-login', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type':'application/json', apikey:config.key, Authorization:'Bearer ' + config.key },
      body: JSON.stringify({ action: 'status' }),
    });
    if (response.ok && (await response.json()).clientId === GOOGLE_WEB_ID) return true;
  } catch { /* Fall through to the existing login methods. */ }
  console.warn('[login] Google verification is unavailable. Hiding Google login.');
  return false;
}

export const OAUTH_PROVIDERS = [
  { id: 'google', name: 'Google' },
  { id: 'azure', name: 'Microsoft' },
  { id: 'github', name: 'GitHub' },
] as const;
type OAuthProvider = typeof OAUTH_PROVIDERS[number]['id'];

export function oauthRequest(provider: OAuthProvider, redirectTo: string) {
  return {
    provider,
    options: provider === 'azure' ? { redirectTo, scopes: 'email' } : { redirectTo },
  };
}

// A provider may be enabled while discovery fails on the Auth server.
// Only examine the first redirect. Never follow or log its OAuth state.
async function available(url: string, id: OAuthProvider, fetcher: typeof fetch) {
  if (id === 'github') return true;
  const request = new URL('/auth/v1/authorize', url);
  request.searchParams.set('provider', id);
  if (id === 'azure') request.searchParams.set('scopes', 'email');
  const origin = id === 'google' ? 'https://accounts.google.com' : 'https://login.microsoftonline.com';
  try {
    const response = await fetcher(request.href, { redirect: 'manual', signal: AbortSignal.timeout(12000) });
    const location = response.headers.get('location');
    if (response.status === 302 && location) {
      const destination = new URL(location);
      if (destination.origin === origin && destination.searchParams.get('redirect_uri') === url + '/auth/v1/callback') return true;
    }
    console.warn(`[login] Hiding ${id}. Unexpected authorization response (HTTP ${response.status}).`);
  } catch {
    console.warn(`[login] Hiding ${id}. Could not verify the authorization redirect.`);
  }
  return false;
}

// Used by Astro at build time only. Aliyun exposes flat flags, GoTrue uses external.
export async function enabledOAuthProviders(config: { url: string; key: string }, fetcher = fetch) {
  try {
    const response = await fetcher(`${config.url}/auth/v1/settings`, {
      headers: { apikey: config.key }, redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error();
    const settings = await response.json();
    const enabled = OAUTH_PROVIDERS.filter(({ id }) => {
      const flag = settings[`external_${id}_enabled`] ?? settings.external?.[id];
      return flag === true || (id === 'github' && flag === undefined);
    });
    const ready = await Promise.all(enabled.map(({ id }) =>
      id === 'google' && usesGoogleIdentity(config.url) ? googleReady(config, fetcher) : available(config.url, id, fetcher)));
    return enabled.filter((_, i) => ready[i]);
  } catch {
    console.warn('[login] Auth settings unavailable. Keeping the existing GitHub and email options.');
    return OAUTH_PROVIDERS.filter(({ id }) => id === 'github');
  }
}
