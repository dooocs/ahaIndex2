import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authorizeSiteOwner } from '../sql/dark-room/edge/index.ts';
import { handleBlog } from '../sql/blog/edge.ts';
import { BLOG_BOOKMARK_LIMIT, normalizeBlogVersion, parseBookmarkBatch } from '../src/lib/blog-content.ts';

const post = '2418a3bc-25fc-49bc-a196-97d8def82823';
const media = '9f4b9f64-4ecd-44f8-882e-1de0cbd1ee08.gif';
const supabase = 'https://project.example';
const storageHost = 'http://storage.internal.example';
const objectPath = post + '/' + media;
const owner = '556800bb-ee67-495c-b444-efbd67abcb7b';
const env = key => ({
  SUPABASE_URL: supabase, SUPABASE_LOCAL_URL: storageHost, SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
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

function fixture({ fileExists = true, ownerPin = true, mime = 'image/gif', stored = draft, listRows = [], signListOk = true } = {}) {
  const calls = [];
  const fetcher = async (input, options) => {
    const url = new URL(input);
    if (url.pathname.startsWith('/storage/v1/')) {
      assert.equal(url.origin, storageHost);
      assert.equal(options.headers.apikey, 'fixture-key');
      if (url.pathname === '/storage/v1/object/info/blog-media/' + objectPath) {
        assert.equal(options.method, 'GET');
        calls.push('info');
        return fileExists
          ? Response.json({ size: 101, contentType: mime })
          : Response.json({ statusCode: '404' }, { status: 400 });
      }
      if (url.pathname === '/storage/v1/object/upload/sign/blog-media/' + objectPath) {
        assert.equal(options.method, 'POST');
        assert.equal(options.headers['x-upsert'], undefined);
        calls.push('sign upload');
        return Response.json({ url: '/object/upload/sign/blog-media/' + objectPath + '?token=upload-fixture' });
      }
      assert.equal(url.pathname, '/storage/v1/object/sign/blog-media');
      const requestedPaths = JSON.parse(options.body).paths;
      calls.push('sign read');
      if (!signListOk) return Response.json({ error: 'storage_down' }, { status: 500 });
      return Response.json(requestedPaths.map(path => ({
        path,
        signedURL: '/object/sign/blog-media/' + path + '?token=read-fixture',
      })));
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
    if (args.p_action === 'read') return Response.json({ id: post, published: stored });
    if (args.p_action === 'edit') return Response.json({ id: post, draft: null, published: stored, revision: 1, updated_at: '2026-11-29T00:00:00Z' });
    if (args.p_action === 'list') return Response.json(listRows);
    throw new Error('unexpected request');
  };
  const run = (body, token) => handleBlog(makeRequest(body, token), env, authorizeSiteOwner, fetcher);
  return { calls, run };
}

test('publishing requires both the verified owner and existing private storage objects', async () => {
  for (const [args, token, status, calls] of [
    [{}, undefined, 401, []],
    [{}, 'other', 403, ['auth']],
    [{ ownerPin: false }, 'owner', 403, ['auth', 'owner']],
    [{ fileExists: false }, 'owner', 422, ['auth', 'owner', 'info']],
    [{ mime: 'image/png' }, 'owner', 422, ['auth', 'owner', 'info']],
    [{}, 'owner', 200, ['auth', 'owner', 'info', 'publish']],
  ]) {
    const service = fixture(args);
    const response = await service.run({ action: 'publish', id: post, revision: 0, version: draft, p_actor: 'ignored' }, token);
    assert.equal(response.status, status);
    assert.deepEqual(service.calls, calls);
  }
});

test('reader gets only the published objects, using the public project gateway', async () => {
  const service = fixture();
  const result = await service.run({ action: 'read', id: post, media: 'private-file' }).then(r => r.json());
  assert.deepEqual(service.calls, ['read', 'sign read']);
  assert.deepEqual(result.published, draft);
  assert.equal(result.media[0].url, supabase + '/storage/v1/object/sign/blog-media/' + objectPath + '?token=read-fixture');
  assert.equal(result.media[0].kind, 'image');
});

test('blog list batch-signs image covers, skips non-images, and degrades gracefully on storage errors', async () => {
  const secondPost = '3418a3bc-25fc-49bc-a196-97d8def82824';
  const videoId = '8f4b9f64-4ecd-44f8-882e-1de0cbd1ee07.mp4';
  const rows = [
    {
      id: post,
      publishedAt: '2026-12-20T04:00:00Z',
      published: { title: '图文篇', summary: '带头图', tags: ['随笔'] },
      coverMedia: { mediaId: media, alt: '头图' },
    },
    {
      id: secondPost,
      publishedAt: '2026-12-19T04:00:00Z',
      published: { title: '纯文字篇', summary: '', tags: [] },
      coverMedia: { mediaId: videoId, alt: '视频不应作封面' },
    },
  ];
  const service = fixture({ listRows: rows });
  const list = await service.run({ action: 'list' }).then(r => r.json());
  assert.deepEqual(service.calls, ['list', 'sign read']);
  assert.equal(list.length, 2);
  assert.equal(Object.hasOwn(list[0], 'coverMedia'), false);
  assert.equal(list[0].cover.id, media);
  assert.equal(list[0].cover.url, supabase + '/storage/v1/object/sign/blog-media/' + objectPath + '?token=read-fixture');
  assert.equal(list[0].cover.alt, '头图');
  assert.equal(Object.hasOwn(list[1], 'cover'), false);

  const degraded = fixture({ listRows: rows, signListOk: false });
  const fallbackList = await degraded.run({ action: 'list' }).then(r => r.json());
  assert.equal(fallbackList.length, 2);
  assert.equal(Object.hasOwn(fallbackList[0], 'cover'), false);
});

test('owner gets a signed upload URL for a single immutable object; oversized files are rejected', async () => {
  const service = fixture();
  const upload = { action: 'upload', id: post, media, size: 101 };
  const grant = await service.run(upload, 'owner').then(r => r.json());
  assert.deepEqual(service.calls, ['auth', 'owner', 'sign upload']);
  assert.equal(grant.url, supabase + '/storage/v1/object/upload/sign/blog-media/' + objectPath + '?token=upload-fixture');
  assert.equal((await service.run({ ...upload, size: 11 * 1024 * 1024 }, 'owner')).status, 413);
  assert.equal(service.calls.filter(call => call === 'sign upload').length, 1);
});

test('blogDiagram normalizes crisp SVG, rejects unsafe payloads, and strips edit data on public read', async () => {
  const validSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60"><rect width="120" height="60" fill="#faf7ef"/><text x="10" y="34">Agent</text></svg>';
  const validData = JSON.stringify({ elements: [{ id: '1', type: 'rectangle', x: 0, y: 0, width: 120, height: 60 }] });
  const diagramDraft = {
    title: '架构图', summary: '含画板', tags: ['AI'],
    doc: {
      type: 'doc',
      content: [{
        type: 'blogDiagram',
        attrs: { engine: 'excalidraw', data: validData, svg: validSvg, width: 88.4, caption: '五层核心架构' },
      }],
    },
  };
  const service = fixture({ stored: diagramDraft });
  const ok = await service.run({ action: 'publish', id: post, revision: 0, version: diagramDraft }, 'owner');
  assert.equal(ok.status, 200);

  // Public read strips editor-only scene data while preserving Crisp SVG & metadata
  const readResult = await service.run({ action: 'read', id: post }).then(r => r.json());
  const publicAttrs = readResult.published.doc.content[0].attrs;
  assert.equal(publicAttrs.engine, 'excalidraw');
  assert.equal(publicAttrs.svg, validSvg);
  assert.equal(publicAttrs.caption, '五层核心架构');
  assert.equal(Object.hasOwn(publicAttrs, 'data'), false);

  // Owner edit preserves full scene data for lossless re-editing
  const editResult = await service.run({ action: 'edit', id: post }, 'owner').then(r => r.json());
  assert.equal(editResult.published.doc.content[0].attrs.data, validData);

  for (const badAttrs of [
    { engine: 'unknown-engine', data: validData, svg: validSvg, width: 100 },
    { engine: 'excalidraw', data: 'not-json', svg: validSvg, width: 100 },
    { engine: 'excalidraw', data: validData, svg: '<svg><script>alert(1)</script></svg>', width: 100 },
    { engine: 'excalidraw', data: validData, svg: '<svg onload="alert(1)"></svg>', width: 100 },
    { engine: 'excalidraw', data: validData, svg: '<svg><foreignObject><div>x</div></foreignObject></svg>', width: 100 },
    { engine: 'excalidraw', data: validData, svg: '<div>not svg</div>', width: 100 },
  ]) {
    const bad = {
      ...diagramDraft,
      doc: { type: 'doc', content: [{ type: 'blogDiagram', attrs: badAttrs }] },
    };
    const rejected = await service.run({ action: 'save', id: post, revision: 0, version: bad }, 'owner');
    assert.equal(rejected.status, 400);
  }
});

test('blogBookmark normalizes URLs, tags, and status, rejects unsafe URLs, and enforces the limit', async () => {
  const bookmarkVersion = {
    title: '有趣网站清单', summary: '持续更新', tags: ['AI'],
    doc: {
      type: 'doc',
      content: [{
        type: 'blogBookmark',
        attrs: {
          url: 'thetruesize.com',
          title: '',
          description: ' 看国家真实大小 ',
          tip: '把俄罗斯拖到赤道看看',
          tags: '地理，无需登录, 地理, 建议电脑端',
          addedAt: '2026.12',
          status: 'active',
        },
      }],
    },
  };
  const normalized = normalizeBlogVersion(bookmarkVersion, true);
  assert.deepEqual(normalized.doc.content[0].attrs, {
    url: 'https://thetruesize.com/',
    title: 'thetruesize.com',
    description: '看国家真实大小',
    tip: '把俄罗斯拖到赤道看看',
    tags: '地理, 无需登录, 建议电脑端',
    addedAt: '2026.12',
    status: 'active',
  });
  const service = fixture({ stored: normalized });
  const ok = await service.run({ action: 'publish', id: post, revision: 0, version: bookmarkVersion }, 'owner');
  assert.equal(ok.status, 200);

  for (const badAttrs of [
    { url: '', title: 'empty' },
    { url: 'javascript:alert(1)', title: 'xss' },
    { url: 'ftp://example.com/file', title: 'ftp' },
    { url: 'https://example.com', status: 'deleted' },
  ]) {
    const bad = {
      ...bookmarkVersion,
      doc: { type: 'doc', content: [{ type: 'blogBookmark', attrs: badAttrs }] },
    };
    const rejected = await service.run({ action: 'save', id: post, revision: 0, version: bad }, 'owner');
    assert.equal(rejected.status, 400);
  }

  const tooMany = {
    ...bookmarkVersion,
    doc: {
      type: 'doc',
      content: Array.from({ length: BLOG_BOOKMARK_LIMIT + 1 }, (_, i) => ({
        type: 'blogBookmark',
        attrs: { url: `https://site-${i}.example.com`, title: `Site ${i}` },
      })),
    },
  };
  const limitRes = await service.run({ action: 'save', id: post, revision: 0, version: tooMany }, 'owner');
  assert.equal(limitRes.status, 422);
  assert.equal((await limitRes.json()).error, 'too_many_bookmarks');
});

test('parseBookmarkBatch splits inline numbered markdown links, bare domains, and piped tips/tags', () => {
  const sample = [
    '1. [neal.fun](http://neal.fun/) — 让人上瘾的奇怪互动实验2. [window-swap.com](http://window-swap.com/) — 看国外陌生人的窗外',
    'thetruesize.com — 看国家真实大小 | 把俄罗斯拖到赤道上 | 地理,无需登录',
    '不是网址的一行注释',
  ].join('\n');
  const { items, skipped } = parseBookmarkBatch(sample, { addedAt: '2026.12', tags: '精选' });
  assert.equal(items.length, 3);
  assert.deepEqual(skipped, ['不是网址的一行注释']);
  assert.equal(items[0].url, 'http://neal.fun/');
  assert.equal(items[0].title, 'neal.fun');
  assert.equal(items[0].description, '让人上瘾的奇怪互动实验');
  assert.equal(items[0].addedAt, '2026.12');
  assert.equal(items[0].tags, '精选');
  assert.equal(items[1].url, 'http://window-swap.com/');
  assert.equal(items[1].description, '看国外陌生人的窗外');
  assert.equal(items[2].url, 'https://thetruesize.com/');
  assert.equal(items[2].tip, '把俄罗斯拖到赤道上');
  assert.equal(items[2].tags, '精选, 地理, 无需登录');
});

test('blog slug validation accepts clean segments, strips year prefix, and rejects invalid characters', async () => {
  const withSlug = { ...draft, slug: '2026/ai-tools-guide' };
  const normalized = normalizeBlogVersion(withSlug, true);
  assert.equal(normalized.slug, 'ai-tools-guide');
  assert.throws(() => normalizeBlogVersion({ ...draft, slug: 'Bad_Slug!' }, true), /invalid_slug/);
  assert.throws(() => normalizeBlogVersion({ ...draft, slug: 'a' }, true), /invalid_slug/);

  const service = fixture();
  const rejected = await service.run({ action: 'save', id: post, revision: 0, version: { ...draft, slug: '../etc' } }, 'owner');
  assert.equal(rejected.status, 400);
  assert.equal((await rejected.json()).error, 'invalid_slug');
});
