import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { enabledOAuthProviders, oauthRequest } from '../src/lib/community-oauth.ts';

const config = { url: 'https://community-preview.supabase.co', key: 'sb_publishable_preview' };

function authorize(id) {
  const host = id === 'google' ? 'accounts.google.com' : 'login.microsoftonline.com';
  const destination = new URL('https://' + host + '/authorize');
  destination.searchParams.set('redirect_uri', config.url + '/auth/v1/callback');
  return Response.redirect(destination);
}

test('an enabled but unreachable provider never displaces a healthy login method', async () => {
  for (const failure of [
    () => new Response('', { status: 504 }),
    () => Response.redirect('https://example.test/'),
    () => Response.redirect('https://accounts.google.com/?redirect_uri=https://example.test/'),
    () => { throw new Error('timeout'); },
  ]) {
    const requests = [];
    const providers = await enabledOAuthProviders(config, async (url, options) => {
      if (url.endsWith('/settings')) return Response.json({ external: { google: true, azure: true, github: true } });
      const provider = new URL(url).searchParams.get('provider');
      requests.push([provider, options.redirect, options.headers]);
      return provider === 'google' ? failure() : authorize(provider);
    });
    assert.deepEqual(requests, [['google', 'manual', undefined], ['azure', 'manual', undefined]]);
    assert.deepEqual(providers.map(p => p.id), ['azure', 'github']);
  }
});

test('build exposes only enabled providers and never serializes Auth settings', async () => {
  const check = async (settings) => {
    let request;
    const enabled = await enabledOAuthProviders(config, async (url, options) => {
      if (url.includes('/authorize?')) return authorize(new URL(url).searchParams.get('provider'));
      request = { url, options };
      return Response.json(settings);
    });
    assert.equal(request.url, config.url + '/auth/v1/settings');
    assert.deepEqual(request.options.headers, { apikey: config.key });
    assert.equal(request.options.redirect, 'error');
    return enabled;
  };
  assert.deepEqual(await check({
    external_google_enabled: true, external_azure_enabled: false, external_github_enabled: true,
    external_google_client_id: 'example-client', external_other_enabled: true,
  }), [{ id: 'google', name: 'Google' }, { id: 'github', name: 'GitHub' }]);
  assert.deepEqual(await check({ external: { azure: true, github: false, google: 'false' } }),
    [{ id: 'azure', name: 'Microsoft' }]);
  assert.deepEqual(await check({ external_google_enabled: false, external_azure_enabled: false }),
    [{ id: 'github', name: 'GitHub' }]);
  assert.deepEqual(await enabledOAuthProviders(config, async () => new Response('', { status: 503 })),
    [{ id: 'github', name: 'GitHub' }]);
});

test('Supabase requests use the original callback and ask only Microsoft for the extra email scope', async () => {
  const client = createClient(config.url, config.key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: async () => { throw new Error('This test must not contact the service'); } },
  });
  const redirectTo = 'https://www.amazingindex.com/auth/callback?next=%2Fmeet%2Fpost%3Fid%3D18%23comments';
  for (const provider of ['google', 'azure', 'github']) {
    const { data, error } = await client.auth.signInWithOAuth(oauthRequest(provider, redirectTo));
    assert.ifError(error);
    const url = new URL(data.url);
    assert.equal(url.origin, config.url);
    assert.equal(url.pathname, '/auth/v1/authorize');
    assert.equal(url.searchParams.get('provider'), provider);
    assert.equal(url.searchParams.get('redirect_to'), redirectTo);
    assert.equal(url.searchParams.get('scopes'), provider === 'azure' ? 'email' : null);
  }
});
