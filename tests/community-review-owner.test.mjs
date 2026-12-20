import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeSiteOwner } from '../sql/dark-room/edge/index.ts';
import { handleMeetReview } from '../sql/community/edge.ts';
import { explainReviewError, ownerReviewRequest, validateReviewPhotoUrl } from '../src/lib/community-review.ts';

const project = 'https://spb-bp1i9c0v2h0d8a82.supabase.opentrust.net';
const endpoint = `${project}/functions/v1/meet-api/meet-review`;
const ownerId = '11111111-1111-4111-8111-111111111111';
const authorId = '22222222-2222-4222-8222-222222222222';
const photoId = '33333333-3333-4333-8333-333333333333';
const owner = { id: ownerId, email: 'szqsunny@outlook.com', email_confirmed_at: '2026-11-08T00:00:00Z' };
const env = (name) => ({
  SUPABASE_URL: project,
  SUPABASE_LOCAL_URL: 'http://internal.test',
  SUPABASE_SERVICE_ROLE_KEY: 'server-fixture',
})[name];
const json = (body, status = 200) => Response.json(body, { status });

function request(body, token = 'verified-token', origin = 'https://www.amazingindex.com') {
  return new Request(endpoint, {
    method: 'POST',
    headers: {
      ...(origin ? { Origin: origin } : {}),
      ...(token ? { 'x-community-authorization': `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

function backend(options = {}) {
  const calls = [];
  const fetcher = async (url, init) => {
    const parsed = new URL(url);
    const path = parsed.pathname;
    const body = typeof init?.body === 'string' && init.headers?.['Content-Type'] === 'application/json'
      ? JSON.parse(init.body)
      : null;
    calls.push({ url: parsed.href, path, init, body });

    if (path === '/auth/v1/user') {
      assert.equal(init.headers.Authorization, 'Bearer verified-token');
      return json(options.user ?? owner, options.authStatus ?? 200);
    }
    if (path.endsWith('/rpc/site_admin_authorize')) {
      assert.deepEqual(body, { p_actor: (options.user ?? owner).id });
      return json(options.pinned ?? true);
    }
    if (path.endsWith('/rpc/meet_review_owner_api')) {
      assert.equal(body.p_actor, ownerId);
      if (options.rpcError) return json(options.rpcError, options.rpcStatus ?? 400);
      if (body.p_action === 'access') return json({ owner: true, pending_count: options.pendingCount ?? 3 });
      if (body.p_action === 'list') {
        return json({
          posts: [{ id: 41, nickname: '小陈', age: 28, gender: '女', city: '杭州', title: '测试标题', status: body.p_payload.status }],
          more: false,
          counts: { pending: 1, published: 2, rejected: 0, withdrawn: 0 },
        });
      }
      if (body.p_action === 'detail') {
        return json({
          version: 'a'.repeat(32),
          snapshot: {
            post: { id: 41, owner_id: authorId, nickname: '小陈', age: 28, gender: '女', city: '杭州', title: '测试标题', status: 'pending' },
            contact: { contact: 'wechat-123', share_contact: true, public_contact: true },
            photos: options.photos ?? [{ id: photoId, owner_id: authorId, state: 'ready', width: 1200, height: 1600 }],
          },
        });
      }
      if (body.p_action === 'review') return json({ ok: true });
    }
    if (path === '/storage/v1/object/sign/meet-photos') {
      if (options.signError) return json({ error: 'failed' }, 500);
      return json(body.paths.map((p) => ({
        path: p,
        signedURL: options.signedOrigin
          ? `${options.signedOrigin}/storage/v1/object/sign/meet-photos/${p}?token=signed-tok`
          : `/object/sign/meet-photos/${p}?token=signed-tok`,
      })));
    }
    throw new Error('Unexpected mock route ' + path);
  };
  return { calls, fetcher };
}

test('guests are rejected with 401 before consuming the request body', async () => {
  const mock = backend();
  const req = request({ action: 'list', status: 'pending' }, null);
  const res = await handleMeetReview(req, env, authorizeSiteOwner, mock.fetcher);
  assert.equal(res.status, 401);
  assert.equal(req.bodyUsed, false);
  assert.equal(mock.calls.length, 0);
});

for (const [label, user] of [
  ['another user', { ...owner, id: authorId, email: 'reader@example.test', user_metadata: { email: owner.email } }],
  ['unverified owner', { ...owner, email_confirmed_at: null }],
  ['banned owner', { ...owner, banned_until: '2099-01-01' }],
  ['anonymous user', { ...owner, is_anonymous: true }],
]) {
  test(`${label} is refused even with forged actor/email fields`, async () => {
    const mock = backend({ user });
    const req = request({ action: 'review', id: 41, status: 'published', version: 'a'.repeat(32), reason: '', p_actor: ownerId, email: owner.email });
    const res = await handleMeetReview(req, env, authorizeSiteOwner, mock.fetcher);
    assert.equal(res.status, 403);
    assert.equal(req.bodyUsed, false);
    assert.equal(mock.calls.length, 1);
  });
}

test('verified email without pinned site_owner UUID is refused with 403', async () => {
  const mock = backend({ pinned: false });
  const res = await handleMeetReview(request({ action: 'access' }), env, authorizeSiteOwner, mock.fetcher);
  assert.equal(res.status, 403);
  assert.equal(mock.calls.length, 2);
});

test('auth outage fails closed with 503', async () => {
  for (const status of [503, 429]) {
    const mock = backend({ authStatus: status });
    const res = await handleMeetReview(request({ action: 'access' }), env, authorizeSiteOwner, mock.fetcher);
    assert.equal(res.status, 503);
  }
});

test('foreign origins are rejected and preflight allows production origin + custom auth header', async () => {
  const mock = backend();
  const denied = await handleMeetReview(request({ action: 'access' }, 'verified-token', 'https://evil.test'), env, authorizeSiteOwner, mock.fetcher);
  assert.equal(denied.status, 403);
  assert.equal(mock.calls.length, 0);

  const preflight = await handleMeetReview(
    new Request(endpoint, { method: 'OPTIONS', headers: { Origin: 'https://www.amazingindex.com' } }),
    env,
    authorizeSiteOwner,
    mock.fetcher,
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), 'https://www.amazingindex.com');
  assert.match(preflight.headers.get('Access-Control-Allow-Headers') || '', /x-community-authorization/);
});

test('owner access returns pending count after server-side checks', async () => {
  const mock = backend({ pendingCount: 4 });
  const res = await handleMeetReview(request({ action: 'access' }), env, authorizeSiteOwner, mock.fetcher);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { owner: true, pendingCount: 4 });
  assert.deepEqual(mock.calls.map((c) => c.path.split('/').at(-1)), ['user', 'site_admin_authorize', 'meet_review_owner_api']);
});

test('owner list validates status and returns posts + status counts', async () => {
  const mock = backend();
  const bad = await handleMeetReview(request({ action: 'list', status: 'bogus' }), env, authorizeSiteOwner, mock.fetcher);
  assert.equal(bad.status, 400);

  const res = await handleMeetReview(request({ action: 'list', status: 'pending', before: 100 }), env, authorizeSiteOwner, mock.fetcher);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.posts.length, 1);
  assert.equal(data.more, false);
  assert.deepEqual(data.counts, { pending: 1, published: 2, rejected: 0, withdrawn: 0 });
});

test('owner detail strips owner_id and rewrites signed photo URLs to public origin', async () => {
  const mock = backend();
  const res = await handleMeetReview(request({ action: 'detail', id: 41 }), env, authorizeSiteOwner, mock.fetcher);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(Object.hasOwn(data.post, 'owner_id'), false);
  assert.equal(data.post.id, 41);
  assert.equal(data.contact.contact, 'wechat-123');
  assert.equal(data.photos.length, 1);
  assert.equal(data.photos[0].url, `${project}/storage/v1/object/sign/meet-photos/${authorId}/${photoId}/photo.jpg?token=signed-tok`);
  assert.equal(data.photos[0].thumb, `${project}/storage/v1/object/sign/meet-photos/${authorId}/${photoId}/thumb.jpg?token=signed-tok`);
  assert.ok(mock.calls.some((c) => c.url === 'http://internal.test/storage/v1/object/sign/meet-photos'));
});

test('detail rejects unready photos, >6 photos, and unexpected signed URL origins', async () => {
  const unready = backend({ photos: [{ id: photoId, owner_id: authorId, state: 'uploading' }] });
  assert.equal((await handleMeetReview(request({ action: 'detail', id: 41 }), env, authorizeSiteOwner, unready.fetcher)).status, 409);

  const tooMany = backend({
    photos: Array.from({ length: 7 }, () => ({ id: photoId, owner_id: authorId, state: 'ready', width: 800, height: 800 })),
  });
  assert.equal((await handleMeetReview(request({ action: 'detail', id: 41 }), env, authorizeSiteOwner, tooMany.fetcher)).status, 409);

  const badOrigin = backend({ signedOrigin: 'https://evil.test' });
  assert.equal((await handleMeetReview(request({ action: 'detail', id: 41 }), env, authorizeSiteOwner, badOrigin.fetcher)).status, 503);
});

test('review enforces reason/version validation and maps SQL error codes', async () => {
  const mock = backend();
  assert.equal((await handleMeetReview(request({ action: 'review', id: 41, version: 'a'.repeat(32), status: 'rejected', reason: '   ' }), env, authorizeSiteOwner, mock.fetcher)).status, 400);
  assert.equal((await handleMeetReview(request({ action: 'review', id: 41, version: 'not-md5', status: 'published', reason: '' }), env, authorizeSiteOwner, mock.fetcher)).status, 400);

  const okRes = await handleMeetReview(request({ action: 'review', id: 41, version: 'a'.repeat(32), status: 'published', reason: '' }), env, authorizeSiteOwner, mock.fetcher);
  assert.equal(okRes.status, 200);
  assert.deepEqual(await okRes.json(), { ok: true });

  for (const [pgCode, httpStatus, errorCode] of [
    ['PT409', 409, 'post_changed'],
    ['P0002', 404, 'post_missing'],
    ['22023', 400, 'invalid_review'],
    ['42501', 403, 'owner_required'],
  ]) {
    const errMock = backend({ rpcError: { code: pgCode, message: 'err' }, rpcStatus: 400 });
    const res = await handleMeetReview(request({ action: 'review', id: 41, version: 'a'.repeat(32), status: 'published', reason: '' }), env, authorizeSiteOwner, errMock.fetcher);
    assert.equal(res.status, httpStatus);
    assert.deepEqual(await res.json(), { error: errorCode });
  }
});

test('oversized streamed body is rejected with 413 even without Content-Length', async () => {
  const mock = backend();
  const req = new Request(endpoint, {
    method: 'POST',
    duplex: 'half',
    headers: {
      Origin: 'https://www.amazingindex.com',
      'x-community-authorization': 'Bearer verified-token',
      'Content-Type': 'application/json',
    },
    body: new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(JSON.stringify({ action: 'review', reason: 'x'.repeat(9000) })));
        c.close();
      },
    }),
  });
  const res = await handleMeetReview(req, env, authorizeSiteOwner, mock.fetcher);
  assert.equal(res.status, 413);
});

test('client photo validator and ownerReviewRequest guard reject invalid inputs', async () => {
  const valid = `${project}/storage/v1/object/sign/meet-photos/${authorId}/${photoId}/thumb.jpg?token=abc`;
  assert.equal(validateReviewPhotoUrl(valid, project), valid);
  for (const bad of [
    `${project}/storage/v1/object/sign/meet-photos/${authorId}/${photoId}/thumb.jpg`,
    `https://evil.test/storage/v1/object/sign/meet-photos/${authorId}/${photoId}/thumb.jpg?token=abc`,
    `${project}/storage/v1/object/public/people-portraits/a.jpg?token=abc`,
    `${valid}#frag`,
  ]) {
    assert.throws(() => validateReviewPhotoUrl(bad, project), /invalid_photo/);
  }

  let fetched = false;
  await assert.rejects(
    ownerReviewRequest(
      { url: project, key: 'sb_publishable_test' },
      { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: authorId, email: 'reader@example.test', email_confirmed_at: '2026-01-01T00:00:00Z' } } }, error: null }) } },
      { action: 'access' },
      undefined,
      async () => { fetched = true; return json({}); },
    ),
    /owner_required/,
  );
  assert.equal(fetched, false);
  assert.match(explainReviewError(new Error('owner_required'), 'owner'), /审核权限/);
  assert.match(explainReviewError(new Error('review_unauthorized'), 'link'), /专属审核链接/);
});
