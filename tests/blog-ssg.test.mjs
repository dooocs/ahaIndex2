import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { handleBlog } from '../sql/blog/edge.ts';
import {
  beijingYearMonth,
  deriveFallbackSlugSegment,
  isPlaceholderBlogSlug,
  normalizeBlogSlugSegment,
  resolveUniqueBlogSlug,
  translateBlogSlugWithLlm,
} from '../src/lib/blog-slug.ts';
import {
  buildBlogPostingJsonLd,
  firstBlogCoverMedia,
  renderBlogDoc,
  sanitizeBlogSvgString,
} from '../src/lib/blog-render.ts';
import { blogTagSummary, fetchPublishedBlogPosts, parsePublishedBlogRows } from '../src/lib/blog-data.ts';
import { syncBlogMedia } from '../scripts/sync-blog-media.ts';
import { startMockSupabase } from '../scripts/dev/mock-supabase.mjs';

const POST_ID = '2418a3bc-25fc-49bc-a196-97d8def82823';
const MEDIA_IMG = '9f4b9f64-4ecd-44f8-882e-1de0cbd1ee08.webp';
const MEDIA_VID = '8f4b9f64-4ecd-44f8-882e-1de0cbd1ee07.mp4';
const OWNER_ID = '556800bb-ee67-495c-b444-efbd67abcb7b';

test('blog slug normalization, reserved-segment guard, and 3-level conflict resolution', () => {
  assert.equal(normalizeBlogSlugSegment('  AI Tools & Indie Guide! '), 'ai-tools-indie-guide');
  assert.equal(normalizeBlogSlugSegment('2026/Hello World'), 'hello-world');
  assert.equal(normalizeBlogSlugSegment('edit'), 'edit-post');
  assert.equal(normalizeBlogSlugSegment('post'), 'post-post');
  assert.equal(normalizeBlogSlugSegment('media'), 'media-post');
  assert.equal(normalizeBlogSlugSegment('a'), '');
  assert.equal(isPlaceholderBlogSlug('2026/post-2418a3bc'), true);
  assert.equal(isPlaceholderBlogSlug('2026/fun-websites'), false);

  // Beijing timezone boundary: 2026-12-31T17:00:00Z is already 2027-01-01 01:00 in Asia/Shanghai.
  assert.deepEqual(beijingYearMonth('2026-12-31T17:00:00Z'), { year: '2027', month: '01' });

  // Level 1: primary slug
  assert.equal(resolveUniqueBlogSlug('2026', 'annual-review', '12', []), '2026/annual-review');
  // Level 2: month suffix when primary collides
  assert.equal(resolveUniqueBlogSlug('2026', 'annual-review', '12', ['2026/annual-review']), '2026/annual-review-12');
  // Level 3: numeric suffix when both primary and month collide
  assert.equal(
    resolveUniqueBlogSlug('2026', 'annual-review', '12', ['2026/annual-review', '2026/annual-review-12']),
    '2026/annual-review-2',
  );
  // Different year does not collide
  assert.equal(resolveUniqueBlogSlug('2027', 'annual-review', '01', ['2026/annual-review']), '2027/annual-review');
});

test('fallback glossary translation and LLM slug translation with graceful fallback', async () => {
  assert.equal(
    deriveFallbackSlugSegment({
      title: '有趣网站藏宝图',
      summary: '持续更新的精选工具清单',
      tags: ['藏宝图'],
    }),
    'fun-websites-treasure-map',
  );
  assert.equal(
    deriveFallbackSlugSegment({
      title: '用 Astro 做博客静态化重构复盘',
      summary: 'SSG 架构升级',
    }),
    'astro-blog-ssg-refactor-review',
  );
  assert.equal(
    deriveFallbackSlugSegment({ id: POST_ID, title: '春风十里' }),
    'post-2418a3bc',
  );

  // Successful LLM translation
  let seenBody;
  const llm = await translateBlogSlugWithLlm(
    { title: '把博客改造成静态站点的实践', summary: '告别首屏加载闪烁', doc: { type: 'doc', content: [] } },
    (k) => ({ DEEPSEEK_API_KEY: 'test-key' }[k]),
    async (_url, options) => {
      seenBody = JSON.parse(options.body);
      return Response.json({ choices: [{ message: { content: '  Static Blog Migration Guide\n' } }] });
    },
  );
  assert.equal(llm.source, 'llm');
  assert.equal(llm.segment, 'static-blog-migration-guide');
  assert.equal(seenBody.model, 'deepseek-chat');

  // LLM network failure falls back deterministically without throwing
  const fallback = await translateBlogSlugWithLlm(
    { title: '独立开发工具清单', summary: '' },
    (k) => ({ DEEPSEEK_API_KEY: 'test-key' }[k]),
    async () => { throw new Error('network down'); },
  );
  assert.equal(fallback.source, 'fallback');
  assert.equal(fallback.segment, 'indie-dev-tools-list');
});

test('static renderer produces clean HTML, TOC, sanitized inline SVG, bookmark cards, and JSON-LD', () => {
  const validSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160"><rect width="320" height="160" fill="#faf7ef"/><text x="12" y="34">Agent &amp; Tools</text></svg>';
  const doc = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '架构概览' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: '访问 ' },
          { type: 'text', text: 'AmazingIndex', marks: [{ type: 'bold' }, { type: 'link', attrs: { href: 'https://example.com/?a=1&b=2' } }] },
          { type: 'text', text: ' <script>alert(1)</script>' },
        ],
      },
      { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: '子模块' }] },
      { type: 'blogMedia', attrs: { mediaId: MEDIA_VID, width: 90, alt: '演示视频' } },
      { type: 'blogMedia', attrs: { mediaId: MEDIA_IMG, width: 75, alt: '架构图' } },
      { type: 'blogDiagram', attrs: { engine: 'excalidraw', svg: validSvg, width: 88, caption: '五层核心架构' } },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '精选网站' }] },
      {
        type: 'blogBookmark',
        attrs: {
          url: 'https://neal.fun/',
          title: 'neal.fun',
          description: '奇怪互动实验',
          tip: '先玩深海',
          tags: '脑洞, 无需登录',
          addedAt: '2026.12',
          status: 'active',
        },
      },
      {
        type: 'blogBookmark',
        attrs: {
          url: 'https://thetruesize.com/',
          title: 'thetruesize.com',
          description: '对比国家真实大小',
          tip: '',
          tags: '地理',
          addedAt: '2026.11',
          status: 'active',
        },
      },
      {
        type: 'blogBookmark',
        attrs: {
          url: 'https://old.example.com/',
          title: '旧站点',
          description: '已归档',
          tip: '',
          tags: '历史',
          addedAt: '2026.10',
          status: 'archived',
        },
      },
    ],
  };

  // First image cover skips the earlier video.
  const cover = firstBlogCoverMedia(POST_ID, doc);
  assert.deepEqual(cover, {
    id: MEDIA_IMG,
    url: `/blog/media/${POST_ID}/${MEDIA_IMG}`,
    alt: '架构图',
  });

  const rendered = renderBlogDoc(POST_ID, doc);
  assert.equal(rendered.hasBookmarks, true);
  assert.deepEqual(rendered.toc, [
    { id: 'section-1', level: 2, text: '架构概览' },
    { id: 'section-2', level: 3, text: '子模块' },
    { id: 'section-3', level: 2, text: '精选网站' },
  ]);
  assert.match(rendered.bodyHtml, /<h2 id="section-1">架构概览<\/h2>/);
  assert.match(rendered.bodyHtml, /<h3 id="section-2">子模块<\/h3>/);
  assert.match(rendered.bodyHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(rendered.bodyHtml, /<video [^>]*src="\/blog\/media\/2418a3bc-25fc-49bc-a196-97d8def82823\/8f4b9f64-4ecd-44f8-882e-1de0cbd1ee07\.mp4"/);
  assert.match(rendered.bodyHtml, /<img src="\/blog\/media\/2418a3bc-25fc-49bc-a196-97d8def82823\/9f4b9f64-4ecd-44f8-882e-1de0cbd1ee08\.webp"/);
  assert.match(rendered.bodyHtml, /<svg [^>]*viewBox="0 0 320 160"[^>]*class="diagram-svg"/);
  assert.doesNotMatch(rendered.bodyHtml, /<svg [^>]*\bwidth=/);
  assert.match(rendered.bodyHtml, /<figcaption class="diagram-caption">五层核心架构<\/figcaption>/);
  assert.match(rendered.bodyHtml, /data-blog-bookmark="true"/);
  assert.match(rendered.bodyHtml, /bookmark-pill is-new">新 · 2026\.12</);
  assert.match(rendered.bodyHtml, /bookmark-pill is-archived">已失效</);

  const jsonLd = buildBlogPostingJsonLd({
    title: '测试文章',
    description: '摘要',
    url: 'https://www.amazingindex.com/blog/2026/test-post',
    publishedAt: '2026-12-20T04:00:00Z',
    publishedUpdatedAt: '2026-12-21T04:00:00Z',
    tags: ['AI', '随笔'],
    coverUrl: 'https://www.amazingindex.com/blog/media/x/y.webp',
    wordCount: 500,
  });
  assert.equal(jsonLd['@type'], 'BlogPosting');
  assert.deepEqual(jsonLd.image, ['https://www.amazingindex.com/blog/media/x/y.webp']);

  const codeRendered = renderBlogDoc(POST_ID, {
    type: 'doc',
    content: [
      { type: 'codeBlock', attrs: { language: 'json' }, content: [{ type: 'text', text: '{"ok":true}' }] },
      {
        type: 'codeBlock',
        attrs: { language: 'json', label: 'JSON · 一键复制给 AI', copyToast: '已复制！' },
        content: [{ type: 'text', text: '{"task":"demo"}' }],
      },
      { type: 'codeBlock', attrs: { language: 'ts' }, content: [{ type: 'text', text: 'const x = 1;' }] },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Partner', marks: [{ type: 'link', attrs: { href: 'https://partner.example/', sponsored: true } }] },
        ],
      },
      {
        type: 'blogTable',
        attrs: {
          caption: '参数对比',
          headers: JSON.stringify(['项', '值']),
          rows: JSON.stringify([['**Port**', '`16800` <script>x</script>']]),
        },
      },
      {
        type: 'blogImage',
        attrs: { src: '/blog/us-apple-gift-card/cmb-visa-single.jpg', alt: '招行卡', caption: '单标样卡', width: 62 },
      },
    ],
  });
  assert.match(codeRendered.bodyHtml, /<div class="code-block-shell"><div class="code-block-bar"><span class="code-block-lang">JSON<\/span><button type="button" class="code-copy-btn">一键复制<\/button><\/div><pre><code class="language-json">/);
  assert.match(codeRendered.bodyHtml, /<span class="code-block-lang">JSON · 一键复制给 AI<\/span><button type="button" class="code-copy-btn" data-copy-toast="已复制！">一键复制<\/button>/);
  assert.match(codeRendered.bodyHtml, /<span class="code-block-lang">TS<\/span>/);
  assert.match(codeRendered.bodyHtml, /<a href="https:\/\/partner\.example\/" target="_blank" rel="noopener sponsored">Partner<\/a>/);
  assert.match(codeRendered.bodyHtml, /<table class="blog-table"><thead><tr><th scope="col">项<\/th><th scope="col">值<\/th><\/tr><\/thead><tbody><tr><th scope="row"><strong>Port<\/strong><\/th><td><code>16800<\/code> &lt;script&gt;x&lt;\/script&gt;<\/td><\/tr><\/tbody><\/table>/);
  assert.match(codeRendered.bodyHtml, /<figure class="blog-image-figure" style="width: 62%"><img src="\/blog\/us-apple-gift-card\/cmb-visa-single\.jpg" alt="招行卡" loading="lazy" decoding="async"><figcaption class="blog-image-caption">单标样卡<\/figcaption><\/figure>/);
});

test('SVG sanitizer strips unsafe tags, event handlers, and external links', () => {
  assert.equal(sanitizeBlogSvgString('<svg><script>alert(1)</script></svg>'), null);
  assert.equal(sanitizeBlogSvgString('<svg onload="alert(1)"></svg>'), null);
  assert.equal(sanitizeBlogSvgString('<svg><foreignObject><div>x</div></foreignObject></svg>'), null);
  const cleaned = sanitizeBlogSvgString(
    '<svg viewBox="0 0 10 10"><style>@import url(https://evil.test/x.css); rect { fill: red; }</style><a href="https://evil.test"><rect width="10" height="10"/></a><image href="https://evil.test/track.png"/><rect width="5" height="5" style="background:url(https://evil.test/a)"/></svg>',
  );
  assert.ok(cleaned);
  assert.doesNotMatch(cleaned, /@import|evil\.test|<a\b/);
  assert.match(cleaned, /<rect width="5" height="5" \/>/);
});

test('parsePublishedBlogRows strips diagram editor data, orders by updated date, and deduplicates fallback slugs', () => {
  const warnings = [];
  const posts = parsePublishedBlogRows([
    {
      id: '00000000-0000-4000-8000-000000000010',
      slug: null,
      published_at: '2026-03-01T04:00:00Z',
      published_updated_at: '2026-03-01T04:00:00Z',
      published: {
        title: 'AI 工具清单',
        summary: '第一篇',
        tags: ['AI'],
        doc: {
          type: 'doc',
          content: [{ type: 'blogDiagram', attrs: { engine: 'excalidraw', data: '{"elements":[]}', svg: '<svg viewBox="0 0 1 1"></svg>', width: 100, caption: '' } }],
        },
      },
    },
    {
      id: '00000000-0000-4000-8000-000000000011',
      slug: null,
      published_at: '2026-04-01T04:00:00Z',
      published_updated_at: '2026-04-02T04:00:00Z',
      published: {
        title: 'AI 工具清单',
        summary: '第二篇同名',
        tags: ['AI', '清单'],
        doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '正文' }] }] },
      },
    },
    {
      id: '00000000-0000-4000-8000-000000000012',
      slug: null,
      published_at: null,
      published: null,
    },
  ], (msg) => warnings.push(msg));

  assert.equal(posts.length, 2);
  assert.equal(warnings.length, 2);
  assert.equal(posts[0].id, '00000000-0000-4000-8000-000000000011');
  assert.equal(posts[0].slug, '2026/ai-tools-list-04');
  assert.equal(posts[1].slug, '2026/ai-tools-list');
  assert.equal(Object.hasOwn(posts[1].doc.content[0].attrs, 'data'), false);
  assert.deepEqual(
    blogTagSummary(posts),
    ['AI', '清单']
      .sort((a, b) => a.localeCompare(b, 'zh-CN'))
      .map((tag) => ({ tag, count: tag === 'AI' ? 2 : 1 })),
  );
});

test('fetchPublishedBlogPosts falls back gracefully when slug column is missing or table is absent', async () => {
  const queries = [];
  const fakeDb = (mode) => ({
    from() {
      return {
        select(columns) {
          queries.push(columns);
          const builder = {
            not() { return builder; },
            order() { return builder; },
            async range() {
              if (mode === 'missing-table') return { data: null, error: { code: 'PGRST205', message: 'Could not find the table' } };
              if (mode === 'missing-col' && columns.includes('slug')) {
                return { data: null, error: { code: '42703', message: 'column blog_posts.slug does not exist' } };
              }
              return {
                data: [{
                  id: POST_ID,
                  published_at: '2026-12-20T04:00:00Z',
                  published: { title: '兼容旧表测试', summary: 'AI 工具', tags: ['AI'], doc: { type: 'doc', content: [] } },
                }],
                error: null,
              };
            },
          };
          return builder;
        },
      };
    },
  });

  const empty = await fetchPublishedBlogPosts(fakeDb('missing-table'), () => {});
  assert.deepEqual(empty, []);

  const fallbackPosts = await fetchPublishedBlogPosts(fakeDb('missing-col'), () => {});
  assert.equal(fallbackPosts.length, 1);
  assert.equal(fallbackPosts[0].slug, '2026/ai-tools');
  assert.ok(queries.some((q) => !q.includes('slug')));
});

test('edge handleBlog supports suggest_slug, auto-translation, 3-level conflict retry, and GitHub dispatch', async () => {
  const supabase = 'https://project.example';
  const authorize = async () => ({ id: OWNER_ID, url: supabase, key: 'service-key' });
  const env = (k) => ({
    SUPABASE_URL: supabase,
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    DEEPSEEK_API_KEY: 'llm-key',
    GITHUB_BLOG_DISPATCH_TOKEN: 'gh-token',
    GITHUB_BLOG_REPO: 'dooocs/ahaIndex2',
  }[k]);

  let publishAttempts = 0;
  let dispatched = null;
  const fetcher = async (input, options) => {
    const url = new URL(input);
    if (url.hostname === 'api.deepseek.com') {
      return Response.json({ choices: [{ message: { content: 'indie-tools-list' } }] });
    }
    if (url.hostname === 'api.github.com') {
      dispatched = { path: url.pathname, body: JSON.parse(options.body), auth: options.headers.Authorization };
      return new Response(null, { status: 204 });
    }
    assert.equal(url.pathname, '/rest/v1/rpc/blog_api');
    const args = JSON.parse(options.body);
    if (args.p_action === 'slugs') {
      return Response.json(['2026/indie-tools-list']);
    }
    if (args.p_action === 'publish') {
      publishAttempts++;
      if (args.p_version.slug === 'indie-tools-list') {
        return Response.json({ error: 'slug_conflict', slug: '2026/indie-tools-list' });
      }
      return Response.json({
        revision: 1,
        updated_at: '2026-12-23T06:00:00Z',
        slug: `2026/${args.p_version.slug}`,
      });
    }
    throw new Error(`unexpected rpc ${args.p_action}`);
  };

  const call = (body) => handleBlog(
    new Request(`${supabase}/functions/v1/meet-api/blog`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://www.amazingindex.com', authorization: 'Bearer owner' },
      body: JSON.stringify(body),
    }),
    env,
    authorize,
    fetcher,
  );

  // 1. suggest_slug translates and avoids existing conflict
  const suggested = await call({
    action: 'suggest_slug',
    id: POST_ID,
    title: '独立开发工具清单',
    publishedAt: '2026-12-20T04:00:00Z',
  }).then((r) => r.json());
  assert.equal(suggested.source, 'llm');
  assert.equal(suggested.path, '2026/indie-tools-list-12');
  assert.equal(suggested.slug, 'indie-tools-list-12');

  // 2. publish with empty slug auto-translates, retries on conflict, and triggers blog-updated dispatch
  const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '正文' }] }] };
  const pubRes = await call({
    action: 'publish',
    id: POST_ID,
    revision: 0,
    version: { title: '独立开发工具清单', summary: '', tags: ['工具'], doc },
  });
  assert.equal(pubRes.status, 200);
  const pubBody = await pubRes.json();
  assert.equal(publishAttempts, 2);
  assert.match(pubBody.slug, /^2026\/indie-tools-list-\d{2}$/);
  assert.equal(pubBody.deployTriggered, true);
  assert.equal(dispatched.path, '/repos/dooocs/ahaIndex2/dispatches');
  assert.equal(dispatched.body.event_type, 'blog-updated');
  assert.equal(dispatched.body.client_payload.id, POST_ID);

  // 3. explicit slug conflict returns 409 with suggested alternative rather than silently overwriting user input
  const conflictRes = await call({
    action: 'publish',
    id: POST_ID,
    revision: 0,
    version: { title: '独立开发工具清单', summary: '', tags: [], slug: 'indie-tools-list', doc },
  });
  assert.equal(conflictRes.status, 409);
  const conflictBody = await conflictRes.json();
  assert.equal(conflictBody.error, 'slug_conflict');
  assert.match(conflictBody.suggested, /^indie-tools-list-\d{2}$/);
});

test('syncBlogMedia downloads only published post media missing from OSS inventory and ignores drafts', async (t) => {
  const db = await startMockSupabase({ port: 0 });
  t.after(() => new Promise((resolve) => db.close(resolve)));
  const outDir = await mkdtemp(path.join(tmpdir(), 'aha-blog-media-'));
  t.after(() => rm(outDir, { recursive: true, force: true }));

  const baseUrl = `http://127.0.0.1:${db.address().port}`;
  const publishedKey = 'blog/media/00000000-0000-4000-8000-000000000001/22222222-2222-4222-8222-222222222222.png';

  const first = await syncBlogMedia({
    supabaseUrl: baseUrl,
    supabaseKey: 'sb_publishable_mock',
    inventory: new Map(),
    outDir,
    log: () => {},
  });
  assert.equal(first.posts, 3);
  assert.equal(first.referenced, 1);
  assert.equal(first.downloaded, 1);
  assert.equal(first.skipped, 0);
  assert.deepEqual(first.failed, []);
  const bytes = await readFile(path.join(outDir, publishedKey));
  assert.ok(bytes.length > 0);

  // Second run with existing OSS inventory skips downloading completely.
  const second = await syncBlogMedia({
    supabaseUrl: baseUrl,
    supabaseKey: 'sb_publishable_mock',
    inventory: new Map([[publishedKey, 'existing-etag']]),
    outDir,
    log: () => {},
  });
  assert.equal(second.downloaded, 0);
  assert.equal(second.skipped, 1);
});
