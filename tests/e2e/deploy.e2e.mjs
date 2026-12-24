// End-to-end deploy scenarios: scripts/run-deploy.sh, unchanged, against the
// mock database (scripts/dev/mock-supabase.mjs) and a stand-in OSS
// (scripts/dev/fake-ossutil.mjs). Slow (each run builds the site): run with
// `npm run test:e2e`, not part of `npm test`.
//
// After every successful run the bucket must be self-consistent: every
// internal link in every page resolves, every edition, article and month
// that data or sitemaps reference exists, and retired 专题 pages redirect to
// pages that exist.
import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { indexableUrl } from '../../scripts/lib/indexnow.mjs';
import { buildFixture, startMockSupabase } from '../../scripts/dev/mock-supabase.mjs';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const work = mkdtempSync(path.join(tmpdir(), 'aha-e2e-'));
const SITE = 'https://www.amazingindex.com';

// `ossutil` on PATH is the fake.
const bin = path.join(work, 'bin');
mkdirSync(bin);
writeFileSync(path.join(bin, 'ossutil'), `#!/bin/sh\nexec node ${path.join(repo, 'scripts/dev/fake-ossutil.mjs')} "$@"\n`);
chmodSync(path.join(bin, 'ossutil'), 0o755);

let server;
let serverPort;
async function database(latestDate, fixture) {
  if (server) await new Promise((resolve) => server.close(resolve));
  server = await startMockSupabase({ port: 0, latestDate, ...(fixture ? { fixture } : {}) });
  serverPort = server.address().port;
}
test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  rmSync(work, { recursive: true, force: true });
});

/** One CI run against `bucket` with the database as of `date`. */
async function run(bucket, date, mode, { backfill = '', fail = '', fixture } = {}) {
  await database(date, fixture);
  return new Promise((resolve) => {
    const child = spawn('bash', ['scripts/run-deploy.sh'], {
      cwd: repo,
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        FAKE_OSS_ROOT: bucket,
        FAKE_OSS_FAIL: fail,
        SUPABASE_URL: `http://127.0.0.1:${serverPort}`,
        SUPABASE_BUILD_KEY: 'sb_publishable_mock',
        OSS_ACCESS_KEY_ID: 'id',
        OSS_ACCESS_KEY_SECRET: 'secret',
        BAIDU_SITE_VERIFICATION: 'test-baidu-site',
        PUBLIC_CLARITY_PROJECT_ID: 'test-clarity-project',
        MODE: mode,
        BACKFILL: backfill,
        SKIP_CDN: '1',
        SKIP_INDEXNOW: '1',
      },
    });
    let output = '';
    child.stdout.on('data', (d) => { output += d; });
    child.stderr.on('data', (d) => { output += d; });
    child.on('close', (code) => resolve({ code, output }));
  });
}

async function ok(bucket, date, mode, options) {
  const result = await run(bucket, date, mode, options);
  assert.equal(result.code, 0, `run failed:\n${result.output.slice(-3000)}`);
  assertConsistent(bucket);
  return result.output;
}

const bucketDir = (name) => path.join(work, name);
const objects = (bucket) => new Map(readdirSync(path.join(bucket, 'objects')).map((f) => [decodeURIComponent(f), path.join(bucket, 'objects', f)]));
const read = (bucket, key) => readFileSync(path.join(bucket, 'objects', encodeURIComponent(key)), 'utf8');
const hashes = (bucket) => new Map([...objects(bucket)].map(([k, f]) => [k, createHash('md5').update(readFileSync(f)).digest('hex')]));
const copyBucket = (from, to) => cpSync(from, to, { recursive: true });

function assertConsistent(bucket) {
  const keys = objects(bucket);
  const page = (route) => {
    const k = route.replace(/^\//, '').replace(/\/$/, '');
    return k === '' ? keys.has('index.html') : keys.has(k) || keys.has(`${k}/index.html`);
  };
  for (const key of keys.keys()) {
    if (!key.endsWith('.html')) continue;
    for (const [, href] of read(bucket, key).matchAll(/href="([^"]*)"/g)) {
      if (!href.startsWith('/') || href.startsWith('//')) continue;
      const route = decodeURIComponent(href.split(/[?#]/)[0]);
      assert.ok(page(route), `${key} links to ${href}, which is not on the bucket`);
    }
  }
  assert.ok(page('/people'), 'the people directory is not on the bucket');
  for (const key of keys.keys()) {
    if (!/^subjects\/(?:[^/]+\/)?index\.html$/.test(key)) continue;
    const target = read(bucket, key).match(/http-equiv="refresh" content="0; url=([^"]+)"/)?.[1];
    assert.ok(target && page(target), `${key} is not a retired page sending readers to a page on the bucket`);
  }
  const summary = JSON.parse(read(bucket, 'data/summary.json'));
  for (const { date } of summary.editions) assert.ok(page(`/daily/${date}`), `summary.json lists ${date}, which is not on the bucket`);
  for (const key of keys.keys()) {
    if (/^data\/archive\/\d{4}-\d{2}\.json$/.test(key)) {
      for (const { date } of JSON.parse(read(bucket, key)).records) assert.ok(page(`/daily/${date}`), `${key} lists ${date}, which is not on the bucket`);
    }
    if (/^sitemap.*\.xml$/.test(key)) {
      for (const [, loc] of read(bucket, key).matchAll(/<loc>([^<]*)<\/loc>/g)) {
        const route = loc.slice(SITE.length);
        assert.ok(/^\/sitemap/.test(route) ? keys.has(route.slice(1)) : page(route), `${key} lists ${loc}, which is not on the bucket`);
      }
    }
  }
}

/** Everything except immutable assets. */
function assertSameSite(actual, expected) {
  const a = hashes(actual);
  const b = hashes(expected);
  const relevant = (k) => !k.startsWith('_astro/');
  const differing = [...b.keys()].filter((k) => relevant(k) && a.get(k) !== b.get(k));
  const extra = [...a.keys()].filter((k) => relevant(k) && !b.has(k));
  assert.deepEqual({ differing: differing.slice(0, 10), extra: extra.slice(0, 10) }, { differing: [], extra: [] });
}

const prevLink = (bucket, date) => read(bucket, `daily/${date}/index.html`).match(/<a href="\/daily\/([\d-]+)" rel="prev"/)?.[1] ?? null;

// The site as a fresh full build publishes it on 02-18 and on 02-19.
const reference = {};
test('reference: full builds into empty buckets', async () => {
  reference['2026-02-18'] = bucketDir('ref-0218');
  await ok(reference['2026-02-18'], '2026-02-18', 'full');
  const home = read(reference['2026-02-18'], 'index.html');
  const sitemap = read(reference['2026-02-18'], 'sitemap-pages.xml');
  const noise = read(reference['2026-02-18'], 'white-noise/index.html');
  assert.match(read(reference['2026-02-18'], 'lab/index.html'), /href="\/white-noise"/);
  assert.equal(indexableUrl(noise), SITE + '/white-noise');
  assert.ok(sitemap.includes(`<loc>${SITE}/white-noise</loc>`));
  assert.match(noise, /<video [^>]*src="\/media\/white-noise\/[^"]+\.mp4"/);
  for (const [slug, mediaPrefix] of [
    ['kirin-camp-rain', 'kirin-camp-rain-'],
    ['fireplace', 'fireplace-'],
    ['go4x4-rain', 'go4x4-rain-'],
  ]) {
    const html = read(reference['2026-02-18'], `white-noise/${slug}/index.html`);
    assert.equal(indexableUrl(html), `${SITE}/white-noise/${slug}`);
    assert.ok(sitemap.includes(`<loc>${SITE}/white-noise/${slug}</loc>`));
    assert.match(html, new RegExp(`<video [^>]*src="/media/white-noise/${mediaPrefix}[^"]+\\.mp4"`));
  }
  for (const [route, landmark] of [
    ['dream', '西溪湿地'], ['race', '龙翔桥'], ['race/multiplayer', '加入排队'], ['dark-room', 'A Dark Room'],
  ]) {
    const html = read(reference['2026-02-18'], `${route}/index.html`);
    const canonical = `${SITE}/${route}`;
    assert.equal(indexableUrl(html), canonical);
    assert.ok(sitemap.includes(`<loc>${canonical}</loc>`));
    const guide = html.match(/<section id="game-guide"[^>]*>([\s\S]+?)<\/section>/)?.[1];
    assert.ok(guide?.includes(landmark), `${route} needs its own static gameplay introduction`);
    assert.match(html, /<iframe [^>]*src="/);
    assert.match(html, /"@type":"VideoGame"/);
    if (route === 'race') assert.match(guide, /href="\/race\/multiplayer"/);
    if (route === 'race/multiplayer') assert.match(guide, /href="\/race"/);
  }
  for (const resource of ['dream/app.html', 'race/app.html', 'dark-room/app.html']) {
    assert.match(read(reference['2026-02-18'], resource), /name="robots" content="noindex/);
  }

  for (const route of ['index.html', 'blog/index.html', 'blog/2026/fun-websites-treasure-map/index.html', 'feed/index.html', 'daily/2026-02-18/index.html', 'meet/index.html', 'meet/post/index.html', 'membership/index.html']) {
    const html = read(reference['2026-02-18'], route);
    assert.match(html, /test-clarity-project/);
    assert.match(html, /www\.clarity\.ms\/tag\//);
    assert.match(html, /googletagmanager\.com\/gtag\/js/);
  }
  const blogList = read(reference['2026-02-18'], 'blog/index.html');
  const blogPost = read(reference['2026-02-18'], 'blog/2026/fun-websites-treasure-map/index.html');
  const blogSitemap = read(reference['2026-02-18'], 'sitemap-blog.xml');
  const blogMediaKey = 'blog/media/00000000-0000-4000-8000-000000000001/22222222-2222-4222-8222-222222222222.png';
  assert.match(blogList, /href="\/blog\/2026\/fun-websites-treasure-map"/);
  assert.doesNotMatch(blogList, /未发布草稿绝不能泄露|secret-draft/);
  assert.equal(indexableUrl(blogPost), `${SITE}/blog/2026/fun-websites-treasure-map`);
  assert.match(blogPost, /"@type":"BlogPosting"/);
  assert.match(blogPost, /<svg [^>]*class="diagram-svg"/);
  assert.doesNotMatch(blogPost, /"elements":\[\{"id":"1"/);
  assert.ok(objects(reference['2026-02-18']).has(blogMediaKey), 'published blog media must be synced to OSS');
  assert.ok(!objects(reference['2026-02-18']).has('blog/media/00000000-0000-4000-8000-000000000099/33333333-3333-4333-8333-333333333333.png'), 'draft-only blog media must stay private');
  assert.ok(blogSitemap.includes(`<loc>${SITE}/blog</loc>`));
  assert.ok(blogSitemap.includes(`<loc>${SITE}/blog/2026/fun-websites-treasure-map</loc>`));
  assert.equal(indexableUrl(read(reference['2026-02-18'], 'blog/post/index.html')), null, 'legacy /blog/post redirect must stay noindex');
  for (const route of ['login', 'auth/callback', 'account', 'meet/new', 'meet/review', 'blog/edit', 'blog/post']) {
    const html = read(reference['2026-02-18'], `${route}/index.html`);
    assert.doesNotMatch(html, /test-clarity-project|www\.clarity\.ms\/tag\/|name="astro-view-transitions-enabled"/);
  }
  assert.match(home, /<meta name="baidu-site-verification" content="test-baidu-site"/);
  assert.doesNotMatch(read(reference['2026-02-18'], 'about/index.html'), /baidu-site-verification/);
  assert.match(home, /<title>向上研究所 · AmazingIndex<\/title>/);
  assert.match(home, /<meta property="og:title" content="向上研究所 · 独立个体与开发者的价值交付方法"/);
  assert.doesNotMatch(home.slice(home.indexOf('<body')), /天天(?:<span[^>]*>)?向上/);
  assert.match(home, /<h1 class="sr-only"[^>]*>向上研究所<\/h1>/);
  const intro = '每周精选 AI 与独立产品情报、一手核验营收案例、大陆可领算力福利与可复用的实战拆解。';
  assert.ok(home.includes(intro));
  assert.match(home, /class="home-intro-mobile"/);
  assert.doesNotMatch(home, /向上研究所年度会员|可加入向上交流群|¥1\.99|href="\/membership"|data-membership-link/);
  assert.doesNotMatch(home, /近期福利|home-perks|data-perk-preview|data-perk-dialog|查看全部福利|\/deals#offer-/);
  assert.match(home, /href="\/deals" class="site-nav-link"/);
  assert.match(home, /href="\/lab" class="site-nav-link"/);
  assert.doesNotMatch(home, /data-mini-cal|data-lab-menu/);
  assert.match(read(reference['2026-02-18'], 'daily/2026-02-18/index.html'), /data-mini-cal/);
  assert.ok(!sitemap.includes(`${SITE}/membership`), 'membership must stay out of sitemap while offline');
  const membership = read(reference['2026-02-18'], 'membership/index.html');
  assert.equal(indexableUrl(membership), null, 'membership must be noindex while offline');
  assert.match(membership, /data-perk-preview/);
  assert.match(membership.replace(/<[^>]+>/g, ''), /独立个体的全年\s*AI 情报、工具与算力补给/);
  for (const price of ['¥1.99','¥19.90']) assert.ok(membership.includes(price));
  assert.doesNotMatch(membership,/¥(?:298|398)\b|data-term="3"|1095 天/);
  assert.equal((membership.match(/data-term="[12]"/g) ?? []).length, 2);
  assert.match(membership, /申请加入向上交流群/);
  assert.match(membership, /mailto:hi@amazingindex\.com\?subject=/);
  assert.doesNotMatch(home, /¥199\b/);
  assert.doesNotMatch(membership, /¥199\b/);
  assert.match(membership, /¥1\.99 \/ 年 开通领取/);
  const deals = read(reference['2026-02-18'], 'deals/index.html');
  assert.doesNotMatch(deals, /¥199\b|¥1\.99 \/ 年 开通领取|href="\/membership"|data-perk-dialog|data-pro-catalog/);
  assert.doesNotMatch(read(reference['2026-02-18'], 'account/index.html'), /href="\/membership"/);
  assert.match(membership, /手动续费/);
  assert.match(membership, /支付后回到本页自动核单/);
  assert.doesNotMatch(membership, /pagead2|AFDIAN_API_TOKEN/);
  for (const deniedRoute of [
    '404.html', 'login/index.html', 'auth/callback/index.html', 'account/index.html',
    'meet/index.html', 'meet/new/index.html', 'meet/post/index.html', 'meet/review/index.html',
    'blog/edit/index.html', 'blog/post/index.html', 'history/index.html', 'feed/index.html',
    'lab/index.html', 'dream/index.html', 'race/index.html', 'race/multiplayer/index.html',
    'dark-room/index.html', 'white-noise/index.html', 'white-noise/fireplace/index.html',
    'daily/index.html', 'daily/2026-02-18/index.html', 'about/index.html',
    'contact/index.html', 'privacy/index.html', 'terms/index.html',
  ]) {
    assert.doesNotMatch(
      read(reference['2026-02-18'], deniedRoute),
      /pagead2\.googlesyndication\.com|adsbygoogle/i,
      `AdSense script must not load on non-publisher-content route: ${deniedRoute}`,
    );
  }
  for (const allowedRoute of ['index.html', 'deals/index.html', 'blog/index.html', 'blog/2026/fun-websites-treasure-map/index.html']) {
    assert.match(
      read(reference['2026-02-18'], allowedRoute),
      /pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/,
      `Expected AdSense script on editorial content route: ${allowedRoute}`,
    );
  }
  assert.match(membership, /data-clarity-mask="true"/);
  assert.match(home, /每周情报/);
  assert.match(home, /<article class="article featured"/);
  assert.doesNotMatch(home, /<a [^>]*class="article\b/);
  assert.match(home, /data-briefing-toggle/);
  assert.match(home, /data-briefing-extra/);
  const totalHomeCards = (home.match(/<article class="article\b/g) ?? []).length;
  const hiddenHomeCards = (home.match(/<article [^>]*data-briefing-extra\b/g) ?? []).length;
  assert.ok(totalHomeCards > 5, 'expected more than 5 weekly briefing cards on mock homepage');
  assert.equal(totalHomeCards - hiddenHomeCards, 5, 'homepage must initially reveal exactly 5 weekly briefing cards');
  const labHtml = read(reference['2026-02-18'], 'lab/index.html');
  assert.match(labHtml, /欢迎提交你的 Demo/);
  assert.match(labHtml, /mailto:hi@amazingindex\.com\?subject=/);
  const dailyEdition = read(reference['2026-02-18'], 'daily/2026-02-18/index.html');
  assert.match(dailyEdition, /class="metric-label"[^>]*>(?:⭐\s*)?Stars<\/span>\s*<span class="metric-value"[^>]*>\d+</);
  assert.doesNotMatch(dailyEdition, /<a [^>]*class="article\b/);
  assert.match(read(reference['2026-02-18'], 'about/index.html'), new RegExp(`<p class="subtitle"[^>]*>${intro}</p>`));
  reference['2026-02-19'] = bucketDir('ref-0219');
  await ok(reference['2026-02-19'], '2026-02-19', 'full');
});

test('multi-day gap: links skip missing editions, backfill restores them and the edition after', async () => {
  const bucket = bucketDir('gap');
  await ok(bucket, '2026-02-15', 'full');
  const retiredKeys = [
    'projects', 'projects/index.html', 'projects/github:demo/tool', 'projects/github:demo/tool/index.html',
    'sitemap-index.xml', 'sitemap-0.xml', 'sitemap-ai-timeline.xml', 'ai-timeline', 'ai-timeline/index.html',
    'ai-timeline/events/2018-bert', 'ai-timeline/events/2018-bert/index.md', 'ai-timeline/domain/learning/index.html',
    'ai-timeline/events.json', 'ai-timeline/llms.txt', 'ai-timeline/LICENSE.txt',
  ];
  for (const key of retiredKeys) writeFileSync(path.join(bucket, 'objects', encodeURIComponent(key)), 'retired');
  // 02-16 and 02-17: the pipeline ran, both deploys failed.
  const output = await ok(bucket, '2026-02-18', 'daily');
  for (const key of retiredKeys) assert.ok(!objects(bucket).has(key), key);
  assert.match(output, /edition 2026-02-16 is not on OSS/);
  assert.equal(prevLink(bucket, '2026-02-17'), '2026-02-15', '上一期 skips the missing 02-16');
  assert.ok(!JSON.parse(read(bucket, 'data/summary.json')).editions.some((e) => e.date === '2026-02-16'));

  const backfilled = await ok(bucket, '2026-02-18', 'daily', { backfill: 'missing' });
  assert.match(backfilled, /"dates":\["2026-02-18","2026-02-17","2026-02-16"\]/);
  assert.equal(prevLink(bucket, '2026-02-17'), '2026-02-16', 'the edition after a restored one links to it');
  assertSameSite(bucket, reference['2026-02-18']);
});

test('incomplete OSS listing: the run stops before uploading anything', async () => {
  const bucket = bucketDir('incomplete');
  copyBucket(reference['2026-02-18'], bucket);
  // A listing that misses one published edition (its page is "not there").
  rmSync(path.join(bucket, 'objects', encodeURIComponent('daily/2026-02-03/index.html')));
  const before = hashes(bucket);
  const result = await run(bucket, '2026-02-19', 'daily');
  assert.notEqual(result.code, 0);
  assert.match(result.output, /previously published editions are missing from the OSS listing.*2026-02-03/s);
  assert.deepEqual(hashes(bucket), before, 'nothing was uploaded');
});

test('interrupted uploads never publish indexes that point at missing pages', async () => {
  for (const [what, fail] of [['pages', '^sync .*stage/html/'], ['bare-URL copies', '^cp oss://amazingindex/article/']]) {
    const bucket = bucketDir(`interrupted-${what.replace(/\W/g, '')}`);
    copyBucket(reference['2026-02-18'], bucket);
    const indexes = ['data/summary.json', 'data/archive/index.json', 'rss.xml', 'sitemap-pages.xml', 'sitemap-articles-2026.xml'];
    const before = Object.fromEntries(indexes.map((k) => [k, read(bucket, k)]));
    const result = await run(bucket, '2026-02-19', 'daily', { fail });
    assert.notEqual(result.code, 0, `the ${what} failure stops the deploy`);
    for (const k of indexes) assert.equal(read(bucket, k), before[k], `${k} is still the previous one after a failed ${what} upload`);
    assertConsistent(bucket);
    // The next run completes the deploy.
    await ok(bucket, '2026-02-19', 'daily');
    assertSameSite(bucket, reference['2026-02-19']);
  }
});

test('first incremental run on a bucket without data files bootstraps once', async () => {
  const bucket = bucketDir('existing');
  await ok(bucket, '2026-02-17', 'full');
  // A bucket deployed before this change: pages and sitemaps, no data/ files.
  for (const key of objects(bucket).keys()) if (key.startsWith('data/')) rmSync(path.join(bucket, 'objects', encodeURIComponent(key)));
  const output = await ok(bucket, '2026-02-18', 'daily');
  assert.match(output, /bootstrap: \d+ editions from the database/);
  assertSameSite(bucket, reference['2026-02-18']);
});

test('a run with nothing new uploads nothing', async () => {
  const bucket = bucketDir('idempotent');
  copyBucket(reference['2026-02-19'], bucket);
  const output = await ok(bucket, '2026-02-19', 'daily');
  assert.match(output, /upload=0 /);
  assert.match(output, /bare=0 /);
});

test('re-running a rebuilt edition drops replaced articles from sitemap and preserves older-edition fallbacks', async () => {
  const bucket = bucketDir('rerun-edition');
  copyBucket(reference['2026-02-18'], bucket);
  const fixture = buildFixture();
  const rows0218 = fixture.display_items.filter((r) => r.snapshot_date === '2026-02-18');
  const uniqueRow = rows0218.find((r) => r.rank === 1);
  const reusedRow = rows0218.find((r) => r.rank === 20);
  const droppedPid = uniqueRow.processed_item_id;
  const fallbackPid = reusedRow.processed_item_id;
  assert.ok(read(bucket, 'sitemap-articles-2026.xml').includes(`<loc>${SITE}/article/${droppedPid}</loc><lastmod>2026-02-18</lastmod>`));
  assert.ok(read(bucket, 'sitemap-articles-2026.xml').includes(`<loc>${SITE}/article/${fallbackPid}</loc><lastmod>2026-02-18</lastmod>`));

  // Simulate re-running 2026-02-18 in the DB: replace both rank 1 (unique) and rank 20 (also in 2026-02-17).
  uniqueRow.processed_item_id = 'p-20260218-rerun-1';
  reusedRow.processed_item_id = 'p-20260218-rerun-2';

  const output = await ok(bucket, '2026-02-19', 'daily', { fixture });
  assert.match(output, /article sitemap reconcile: dropped 1 replaced article\(s\), retained 1 from other editions/);
  const sitemap = read(bucket, 'sitemap-articles-2026.xml');
  assert.ok(!sitemap.includes(`/article/${droppedPid}</loc>`), 'replaced article must be dropped from sitemap');
  assert.ok(sitemap.includes(`<loc>${SITE}/article/${fallbackPid}</loc><lastmod>2026-02-17</lastmod>`), 'multi-edition article falls back to older edition');
  assert.ok(sitemap.includes(`<loc>${SITE}/article/p-20260218-rerun-1</loc><lastmod>2026-02-18</lastmod>`));
  assert.ok(sitemap.includes(`<loc>${SITE}/article/p-20260218-rerun-2</loc><lastmod>2026-02-18</lastmod>`));
});

test('MODE=blog publishes a new blog post and its media without touching daily pages', async () => {
  const bucket = bucketDir('blog-only');
  copyBucket(reference['2026-02-19'], bucket);
  const homeBefore = read(bucket, 'index.html');
  const summaryBefore = read(bucket, 'data/summary.json');

  const fixture = buildFixture();
  const newMedia = '44444444-4444-4444-8444-444444444444.png';
  fixture.blog_posts.push({
    id: '00000000-0000-4000-8000-000000000004',
    slug: '2026/ssg-launch-notes',
    revision: 1,
    draft: null,
    published: {
      title: '博客静态化上线记录',
      summary: '验证 MODE=blog 增量发布新文章和媒体。',
      tags: ['项目'],
      slug: 'ssg-launch-notes',
      doc: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: '静态博客增量发布。' }] },
          { type: 'blogMedia', attrs: { mediaId: newMedia, width: 80, alt: '上线配图' } },
        ],
      },
    },
    published_at: '2026-02-19T08:00:00Z',
    published_updated_at: '2026-02-19T08:00:00Z',
    updated_at: '2026-02-19T08:00:00Z',
  });

  const output = await ok(bucket, '2026-02-19', 'blog', { fixture });
  assert.match(output, /\[deploy-files\] mode=blog /);
  assert.equal(read(bucket, 'index.html'), homeBefore, 'MODE=blog must not overwrite homepage');
  assert.equal(read(bucket, 'data/summary.json'), summaryBefore, 'MODE=blog must not touch daily summary');
  assert.match(read(bucket, 'blog/index.html'), /href="\/blog\/2026\/ssg-launch-notes"/);
  assert.match(read(bucket, 'blog/2026/ssg-launch-notes/index.html'), /博客静态化上线记录/);
  assert.ok(read(bucket, 'sitemap-blog.xml').includes(`<loc>${SITE}/blog/2026/ssg-launch-notes</loc>`));
  assert.ok(
    objects(bucket).has(`blog/media/00000000-0000-4000-8000-000000000004/${newMedia}`),
    'new published blog media must be uploaded in MODE=blog',
  );
});
