import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { authorizeSiteOwner } from '../sql/dark-room/edge/index.ts';
import { handleBlog } from '../sql/blog/edge.ts';
import { blogOss } from '../sql/blog/oss.ts';

const post = '2418a3bc-25fc-49bc-a196-97d8def82823';
const media = '9f4b9f64-4ecd-44f8-882e-1de0cbd1ee08.gif';
const supabase = 'https://project.example';
const bucket = 'https://test-blog.oss-cn-hangzhou.aliyuncs.com';
const owner = '556800bb-ee67-495c-b444-efbd67abcb7b';
const env = key => ({
  SUPABASE_URL: supabase, SUPABASE_SERVICE_ROLE_KEY: 'fixture-key', BLOG_OSS_BUCKET: 'test-blog',
  BLOG_OSS_ACCESS_KEY_ID: 'test-id', BLOG_OSS_ACCESS_KEY_SECRET: 'test-secret',
})[key];
const draft = {
  title: '稿件', summary: '', tags: ['AI', 'AI'],
  doc: { type: 'doc', content: [{ type: 'blogMedia', attrs: { mediaId: media, width: 68, alt: 'GIF' } }] },
};
const makeRequest = (body, token) => new Request(supabase + '/functions/v1/meet-api/blog', {
  method: 'POST', body: JSON.stringify(body),
  headers: { 'Content-Type': 'application/json', origin: 'https://www.amazingindex.com',
    ...(token ? { authorization: 'Bearer ' + token } : {}) },
});

function fixture({ fileExists = true, ownerPin = true } = {}) {
  const calls = [];
  const fetcher = async (input, options) => {
    const url = new URL(input);
    if (url.origin === bucket && options.method === 'HEAD') {
      assert.equal(url.pathname, '/blog/' + post + '/' + media);
      assert.ok(url.searchParams.has('x-oss-signature'));
      calls.push('head');
      return new Response(null, fileExists ? { headers: { 'content-type': 'image/gif', 'content-length': '101' } } : { status: 404 });
    }
    if (url.pathname === '/auth/v1/user') {
      calls.push('auth');
      return Response.json({
        id: owner, email_confirmed_at: '2026-11-29T00:00:00Z',
        email: options.headers.Authorization === 'Bearer owner' ? 'szqsunny@outlook.com' : 'other@example.test',
      });
    }
    const args = JSON.parse(options.body);
    if (url.pathname.endsWith('/site_admin_authorize')) {
      assert.equal(args.p_actor, owner);
      calls.push('owner');
      return Response.json(ownerPin);
    }
    assert.equal(url.pathname, '/rest/v1/rpc/blog_api');
    calls.push(args.p_action);
    if (args.p_action === 'publish' || args.p_action === 'save') {
      assert.equal(args.p_actor, owner);
      assert.equal(args.p_id, post);
      assert.deepEqual(args.p_version.tags, ['AI']);
      return Response.json({ revision: 1, updated_at: '2026-11-29T00:00:00Z' });
    }
    if (args.p_action === 'read') return Response.json({ id: post, published: draft });
    if (args.p_action === 'list') return Response.json([]);
    throw new Error('unexpected request');
  };
  const run = (body, token) => handleBlog(makeRequest(body, token), env, authorizeSiteOwner, fetcher);
  return { calls, run };
}

test('publishing requires both the verified owner and existing OSS objects', async () => {
  for (const [args, token, status, calls] of [
    [{}, undefined, 401, []],
    [{}, 'other', 403, ['auth']],
    [{ ownerPin: false }, 'owner', 403, ['auth', 'owner']],
    [{ fileExists: false }, 'owner', 422, ['auth', 'owner', 'head']],
    [{}, 'owner', 200, ['auth', 'owner', 'head', 'publish']],
  ]) {
    const service = fixture(args);
    const response = await service.run({ action: 'publish', id: post, revision: 0, version: draft, p_actor: 'ignored' }, token);
    assert.equal(response.status, status);
    assert.deepEqual(service.calls, calls);
  }
});

test('read renders signed OSS URLs without accepting a caller-specified object path', async () => {
  const service = fixture();
  const result = await service.run({ action: 'read', id: post, media: 'private-file' }).then(r => r.json());
  assert.deepEqual(service.calls, ['read']);
  assert.deepEqual(result.published, draft);
  assert.ok(result.media[0].url.startsWith(bucket + '/blog/' + post + '/' + media + '?'));
  assert.equal(result.media[0].kind, 'image');
});

test('the OSS grant is private, exact-size, and verifiable from the V4 policy', async () => {
  const store = await blogOss(env, new Date('2026-11-30T08:15:00Z'));
  const { fields } = await store.upload(post, media, 'image/gif', 101);
  const policy = JSON.parse(Buffer.from(fields.policy, 'base64').toString('utf8'));
  const conditions = policy.conditions;
  assert.equal(policy.expiration, '2026-11-30T08:25:00.000Z');
  assert.ok(conditions.some(value => Array.isArray(value) && value.join(':') === 'content-length-range:101:101'));
  assert.ok(conditions.some(value => Array.isArray(value) && value.join(':') === 'eq:$x-oss-object-acl:private'));
  assert.equal(fields.key, 'blog/' + post + '/' + media);
  let key = Buffer.from('aliyun_v4test-secret');
  for (const part of ['20261130', 'cn-hangzhou', 'oss', 'aliyun_v4_request']) {
    key = createHmac('sha256', key).update(part).digest();
  }
  assert.equal(fields['x-oss-signature'], createHmac('sha256', key).update(fields.policy).digest('hex'));
});
