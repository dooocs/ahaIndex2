import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyCommunityService } from '../scripts/verify-community-service.mjs';

const env = { PUBLIC_COMMUNITY_ENABLED: 'true', PUBLIC_COMMUNITY_SUPABASE_URL: 'https://community.supabase.co', PUBLIC_COMMUNITY_SUPABASE_KEY: 'sb_publishable_test' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const denied = () => json({ code: '42501' }, 401);

test('disabled community needs no API or credentials', async () => {
  assert.deepEqual(await verifyCommunityService({}, () => assert.fail('Unexpected request')), { enabled: false, checked: false });
});
test('readiness rejects placeholders and reuse of the news database', async () => {
  for (const extra of [{ PUBLIC_COMMUNITY_SUPABASE_KEY: 'sb_publishable_preview' }, { SUPABASE_URL: env.PUBLIC_COMMUNITY_SUPABASE_URL }]) {
    await assert.rejects(verifyCommunityService({ ...env, ...extra }, () => assert.fail('Unexpected request')));
  }
});
const unifiedOrigin = 'https://spb-bp1i9c0v2h0d8a82.supabase.opentrust.net';
const unifiedEnv = { ...env, SUPABASE_URL: unifiedOrigin, PUBLIC_COMMUNITY_SUPABASE_URL: unifiedOrigin };

test('a shared origin is limited to the approved Alibaba project root', async () => {
  for (const unauthorized of [
    'https://wyhpcfjtmtitorinkevj.supabase.co',
    'https://spb-x6r06737x2zdpg3x.supabase.opentrust.net',
    'https://spb-unrelated123.supabase.opentrust.net',
  ]) {
    await assert.rejects(
      verifyCommunityService({ ...unifiedEnv, SUPABASE_URL: unauthorized, PUBLIC_COMMUNITY_SUPABASE_URL: unauthorized },
        () => assert.fail('Unexpected request')),
      /project ref do not match/,
    );
  }
  await assert.rejects(
    verifyCommunityService({ ...unifiedEnv, SUPABASE_URL: unifiedOrigin + '/rest/v1' },
      () => assert.fail('Unexpected request')),
    /project ref do not match/,
  );
});

test('the approved shared origin still runs the community privacy probes', async () => {
  const calls = [];
  let exposeContacts = false;
  let portraitStatus = 200;
  const fetcher = async (url, options) => {
    const { origin, pathname } = new URL(url);
    assert.equal(origin, unifiedOrigin);
    calls.push(pathname);
    if (pathname.startsWith('/storage/v1/object/public/people-portraits/')) {
      assert.equal(options.method, 'HEAD');
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers, undefined);
      return new Response(null, { status: portraitStatus, headers: { 'Content-Type': 'image/jpeg' } });
    }
    assert.equal(new Headers(options.headers).get('apikey'), env.PUBLIC_COMMUNITY_SUPABASE_KEY);
    if (pathname === '/functions/v1/meet-api') {
      const { action } = JSON.parse(options.body);
      return json({ data: action === 'meet_post_count' ? 0 : [] });
    }
    if (pathname === '/functions/v1/meet-photos') return json({ error: 'login_required' }, 401);
    if (pathname === '/functions/v1/meet-public-photos') {
      return JSON.parse(options.body).own ? json({ error: 'invalid_request' }, 400) : json({ photos: [] });
    }
    if (pathname === '/rest/v1/meet_contacts' && exposeContacts) return json([]);
    return denied();
  };

  assert.deepEqual(await verifyCommunityService(unifiedEnv, fetcher), {
    enabled: true, checked: true, publicFeed: 'ready', anonymousPrivacy: 'denied',
  });
  assert.deepEqual(calls, [
    '/functions/v1/meet-api',
    '/rest/v1/meet_posts',
    '/rest/v1/meet_contacts',
    '/rest/v1/meet_photos',
    '/rest/v1/rpc/get_meet_contact',
    '/rest/v1/rpc/meet_api',
    '/functions/v1/meet-api',
    '/functions/v1/meet-photos',
    '/functions/v1/meet-public-photos',
    '/functions/v1/meet-public-photos',
    '/storage/v1/object/public/people-portraits/lei-jun/a7ddee9d-507f-49c2-8a92-c973e0d3426f.jpg',
    '/storage/v1/object/public/people-portraits/lei-jun/db5f0937-0f44-4723-a412-d1de2483f082.jpg',
  ]);

  portraitStatus = 400;
  await assert.rejects(verifyCommunityService(unifiedEnv, fetcher), /Migrated public portrait is unavailable/);
  portraitStatus = 200;
  exposeContacts = true;
  await assert.rejects(verifyCommunityService(unifiedEnv, fetcher), /Anonymous access must be denied/);
});

test('empty real feed is valid only when anonymous privacy probes fail closed', async () => {
  const calls = [];
  const result = await verifyCommunityService(env, async (url, options) => {
    calls.push(url);
    assert.equal(options.headers.apikey, env.PUBLIC_COMMUNITY_SUPABASE_KEY);
    assert.equal(options.headers.Authorization, undefined);
    if(url.endsWith('/meet_post_count')) return json(0);
    if(url.endsWith('/functions/v1/meet-photos')) return json({error:'login_required'},401);
    if(url.endsWith('/functions/v1/meet-public-photos')) return JSON.parse(options.body).own ? json({error:'invalid_request'},400) : json({photos:[]});
    return url.endsWith('/list_meet_posts') ? json([]) : denied();
  });
  assert.equal(result.checked, true);
  assert.equal(calls.length, 9);
});
test('missing migration, unexpected feed fields and anonymous access block publication', async () => {
  await assert.rejects(verifyCommunityService(env, async () => json({ code: 'PGRST202' }, 404)), /not ready/);
  await assert.rejects(verifyCommunityService(env, async () => json([{ owner_id: 'private-user' }])), /private fields/);
  await assert.rejects(verifyCommunityService(env, async () => json([])), /access must be denied/);
});

test('legacy anon readiness includes the JWT required by self-hosted PostgREST', async () => {
  const key = [ { alg: 'HS256', typ: 'JWT' }, { role: 'anon' } ].map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.testSignature';
  const target = { ...env, PUBLIC_COMMUNITY_SUPABASE_URL: 'https://spb-example.supabase.opentrust.net', PUBLIC_COMMUNITY_SUPABASE_KEY: key };
  const result = await verifyCommunityService(target, async (url, options) => {
    assert.ok(url.startsWith(target.PUBLIC_COMMUNITY_SUPABASE_URL));
    const headers=new Headers(options.headers);
    assert.equal(headers.get('apikey'), key);
    assert.equal(headers.get('authorization'), `Bearer ${key}`);
    assert.equal(headers.get('x-community-authorization'),url.includes('/functions/v1/') ? `Bearer ${key}` : null);
    if (url.endsWith('/functions/v1/meet-api')) {
      const {action} = JSON.parse(options.body);
      return json({data:action === 'meet_post_count' ? 0 : []});
    }
    if (url.endsWith('/functions/v1/meet-photos')) return json({ error: 'login_required' }, 401);
    if (url.endsWith('/functions/v1/meet-public-photos')) return JSON.parse(options.body).own ? json({error:'invalid_request'},400) : json({photos:[]});
    return denied();
  });
  assert.equal(result.checked, true);
});
test('network errors and malformed backend responses fail readiness', async () => {
  await assert.rejects(verifyCommunityService(env, async () => { throw new Error('offline'); }), /offline/);
  await assert.rejects(verifyCommunityService(env, async () => new Response('<html>Bad gateway</html>', { status: 502 })), /invalid JSON/);
});
