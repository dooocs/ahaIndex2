import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import {
  curatedHomeArticleIds,
  isArticleIndexable,
  isArticleRedirected,
  isArticleRetired,
  isSeoRoutesActive,
  loadSeoArticleRoutes,
} from '../src/lib/seo-routes.mjs';
import { getPagesSitemapEntries, renderRss } from '../src/lib/sitemap.ts';
import { verifyDist, verifyExport } from '../scripts/lib/verify-site.mjs';

const SITE = 'https://www.amazingindex.com';
const DATE = '2026-12-22';
const OLD = '2026-12-21';
const urlset = (entries) => `<urlset>${entries.map(([url, lastmod]) => `<url><loc>${SITE}${url}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`).join('')}</urlset>`;
const SHELL = '<title>__SHELL_TITLE__</title><meta content="__SHELL_DESCRIPTION__"><link href="__SHELL_PATH__">';
const data = (extra = {}) => JSON.stringify({ v: 1, ...extra });
const month = (dates) => data({ month: '2026-12', records: dates.map((date) => ({ date })) });
const rss = (...ids) => renderRss(ids.map((processed_item_id) => ({ processed_item_id, snapshot_date: DATE })), DATE);

test('production seo-article-routes.json has 44 unique keep_articles and retirement flags enabled', () => {
  const routes = loadSeoArticleRoutes({ active: true });
  assert.equal(routes.retire_unlisted_articles, true);
  assert.equal(routes.retire_daily_archives, true);
  assert.equal(routes.keep_articles.length, 44);
  assert.equal(routes.keepSet.size, 44);
  for (const pid of routes.keep_articles) {
    assert.match(pid, /^[A-Za-z0-9_-]+$/);
  }
  assert.equal(routes.keep_articles[0], 'f709bb149b4a19e10e90a8fe6e2f68fa');
  assert.equal(routes.keep_articles[1], 'acd2e7ac80169f421de021c5eb09d7cb');
});

test('isSeoRoutesActive disables automatically against local mock Supabase unless explicitly enabled', () => {
  assert.equal(isSeoRoutesActive({ SUPABASE_URL: 'http://127.0.0.1:54398' }), false);
  assert.equal(isSeoRoutesActive({ SUPABASE_URL: 'http://localhost:54321' }), false);
  assert.equal(isSeoRoutesActive({ SUPABASE_URL: 'http://127.0.0.1:54398', SEO_ROUTES_ENABLED: '1' }), true);
  assert.equal(isSeoRoutesActive({ SUPABASE_URL: 'https://spb-bp1i9c0v2h0d8a82.supabase.opentrust.net' }), true);
  assert.equal(isSeoRoutesActive({ SUPABASE_URL: 'https://spb-bp1i9c0v2h0d8a82.supabase.opentrust.net', SEO_ROUTES_DISABLED: '1' }), false);
});

test('article route predicates distinguish kept, redirected, and retired PIDs', () => {
  const routes = loadSeoArticleRoutes({
    active: true,
    config: {
      version: 1,
      retire_unlisted_articles: true,
      retire_daily_archives: true,
      keep_articles: ['keep-a', 'keep-b', 'migrated-c'],
      redirects: { 'migrated-c': '/blog/2026/migrated-c' },
    },
  });

  assert.equal(isArticleIndexable('keep-a', routes), true);
  assert.equal(isArticleRetired('keep-a', routes), false);
  assert.equal(isArticleRedirected('keep-a', routes), false);

  assert.equal(isArticleIndexable('migrated-c', routes), false);
  assert.equal(isArticleRetired('migrated-c', routes), false);
  assert.equal(isArticleRedirected('migrated-c', routes), true);

  assert.equal(isArticleIndexable('gone-d', routes), false);
  assert.equal(isArticleRetired('gone-d', routes), true);
  assert.equal(isArticleRedirected('gone-d', routes), false);

  assert.deepEqual(curatedHomeArticleIds(routes), ['keep-a', 'keep-b']);
});

test('getPagesSitemapEntries omits /daily URLs when includeDailyIndex is false and dates are empty', () => {
  const entries = getPagesSitemapEntries([], [{ slug: 'ada', updated_at: '2026-01-03' }], { includeDailyIndex: false });
  const paths = entries.map((e) => e.url.replace(SITE, ''));
  assert.ok(!paths.some((p) => p === '/daily' || p.startsWith('/daily/')));
  assert.ok(paths.includes('/people'));
  assert.ok(paths.includes('/people/ada'));
});

async function retiredFixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'aha-seo-routes-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dist = path.join(root, 'dist');
  const exportDir = path.join(root, 'export');
  const previousDir = path.join(root, 'previous');
  const write = async (base, file, content) => {
    await mkdir(path.dirname(path.join(base, file)), { recursive: true });
    await writeFile(path.join(base, file), content);
  };
  const d = (file, content = '<h1>page</h1>') => write(dist, file, content);
  const e = (file, content) => write(exportDir, file, content);
  const p = (file, content) => write(previousDir, file, content);

  const seoRoutes = loadSeoArticleRoutes({
    active: true,
    config: {
      version: 1,
      retire_unlisted_articles: true,
      retire_daily_archives: true,
      keep_articles: ['keep1', 'moved1'],
      redirects: { moved1: '/blog/2026/moved1' },
    },
  });

  await d('index.html', '<div class="masthead-vol">VOL. 2026.12<br>2026.12.22</div><a class="article" href="/article/keep1">Keep</a><a href="/blog">博客</a>');
  await d('article/keep1/index.html', `<meta name="giscus:backlink" content="${SITE}/article/keep1#comments"><section id="comments" data-term="日报文章 · keep1"></section>`);
  await d(`daily/${DATE}/index.html`);
  for (const page of ['about', 'contact', 'history', 'privacy', 'terms', 'people', 'people/ada']) await d(`${page}/index.html`);
  await d('shell/daily-year/index.html', SHELL);
  await d('shell/daily-month/index.html', SHELL);
  await d('robots.txt', ['sitemap.xml', 'sitemap-pages.xml', 'sitemap-articles-2026.xml'].map((file) => `Sitemap: ${SITE}/${file}`).join('\n'));

  await e('data/summary.json', data({ latest_date: DATE, editions: [{ date: DATE }, { date: OLD }] }));
  await e('data/archive/index.json', data({ years: [{ year: 2026, months: [{ month: '2026-12-01' }] }] }));
  await e('data/archive/2026-12.json', month([DATE, OLD]));
  await e('rss.xml', rss('keep1'));
  await e('data/history.json', data());
  await e('daily/index.html', '<title>Archive</title><a href="/daily/2026-12">十二月</a>');
  await e('daily/2026-12/index.html', `<title>December</title><a href="/daily/${DATE}">12.22</a><a href="/daily/${OLD}">12.21</a>`);
  await e('sitemap.xml', `<sitemapindex><sitemap><loc>${SITE}/sitemap-pages.xml</loc></sitemap><sitemap><loc>${SITE}/sitemap-articles-2026.xml</loc></sitemap></sitemapindex>`);
  await e('sitemap-pages.xml', urlset([['/'], ['/about'], ['/people/ada']]));
  await e('sitemap-articles-2026.xml', urlset([['/article/keep1', OLD]]));

  await p('data/summary.json', data({ editions: [{ date: OLD }] }));
  await p('sitemap-articles-2026.xml', urlset([['/article/keep1', OLD], ['/article/retired1', OLD], ['/article/moved1', OLD]]));

  const inventory = new Map([[`daily/${OLD}/index.html`, 'x']]);
  return { dist, exportDir, previousDir, d, e, inventory, seoRoutes };
}

test('verifyDist and verifyExport enforce retired-daily SEO invariants', async (t) => {
  const { dist, exportDir, previousDir, d, e, inventory, seoRoutes } = await retiredFixture(t);

  await verifyDist(dist, { latestDate: DATE, mode: 'daily', dates: [DATE], inventory, seoRoutes });
  await verifyExport(exportDir, dist, { latestDate: DATE, dates: [DATE], inventory, previousDir, seoRoutes });

  // Reject /daily link on homepage
  await d('index.html', '<div class="masthead-vol">2026.12.22</div><a class="article" href="/article/keep1">Keep</a><a href="/daily">往期</a>');
  await assert.rejects(
    verifyDist(dist, { latestDate: DATE, mode: 'daily', dates: [DATE], inventory, seoRoutes }),
    /Homepage links to retired daily archive/,
  );

  // Restore clean homepage, reject retired article built into dist
  await d('index.html', '<div class="masthead-vol">2026.12.22</div><a class="article" href="/article/keep1">Keep</a>');
  await d('article/retired1/index.html', `<meta name="giscus:backlink" content="${SITE}/article/retired1#comments"><section id="comments" data-term="日报文章 · retired1"></section>`);
  await assert.rejects(
    verifyDist(dist, { latestDate: DATE, mode: 'daily', dates: [DATE], inventory, seoRoutes }),
    /Retired or redirected article was built: retired1/,
  );
  await rm(path.join(dist, 'article/retired1'), { recursive: true, force: true });

  // Reject /daily URL sneaking into sitemap-pages.xml
  await e('sitemap-pages.xml', urlset([['/'], ['/daily'], ['/people/ada']]));
  await assert.rejects(
    verifyExport(exportDir, dist, { latestDate: DATE, dates: [DATE], inventory, previousDir, seoRoutes }),
    /Sitemap must not list retired \/daily pages/,
  );

  // Restore sitemap-pages.xml, reject redirected article sneaking into article sitemap
  await e('sitemap-pages.xml', urlset([['/'], ['/about'], ['/people/ada']]));
  await e('sitemap-articles-2026.xml', urlset([['/article/keep1', OLD], ['/article/moved1', OLD]]));
  inventory.set('article/moved1/index.html', 'x');
  await assert.rejects(
    verifyExport(exportDir, dist, { latestDate: DATE, dates: [DATE], inventory, previousDir, seoRoutes }),
    /Sitemap lists a retired or redirected article/,
  );
});
