import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { verifyDist, verifyExport } from '../scripts/lib/verify-site.mjs';
import { retiredSubjectPage } from '../src/lib/site-export.ts';
import { renderRss } from '../src/lib/sitemap.ts';

const SITE = 'https://www.amazingindex.com';
const DATE = '2026-10-07';
const OLD = '2026-10-06';
const urlset = (entries) => `<urlset>${entries.map(([url, lastmod]) => `<url><loc>${SITE}${url}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`).join('')}</urlset>`;
const SHELL = '<title>__SHELL_TITLE__</title><meta content="__SHELL_DESCRIPTION__"><link href="__SHELL_PATH__">';
const data = (extra = {}) => JSON.stringify({ v: 1, ...extra });
const rss = (...ids) => renderRss(ids.map((processed_item_id) => ({ processed_item_id, snapshot_date: DATE })), DATE);

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'aha-site-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dist = path.join(root, 'dist');
  const exportDir = path.join(root, 'export');
  const write = async (base, file, content) => {
    await mkdir(path.dirname(path.join(base, file)), { recursive: true });
    await writeFile(path.join(base, file), content);
  };
  const d = (file, content = '<h1>page</h1>') => write(dist, file, content);
  const e = (file, content) => write(exportDir, file, content);
  await d('index.html', '<div class="masthead-vol">VOL. 2026.10<br>2026.10.07</div><a class="article" href="/article/a">A</a>');
  await d('article/a/index.html', `<meta name="giscus:backlink" content="${SITE}/article/a#comments"><section id="comments" data-term="日报文章 · a"></section>`);
  for (const page of ['about', 'contact', 'privacy', 'terms', 'people', 'people/ada']) await d(`${page}/index.html`);
  await d('robots.txt', ['sitemap.xml', 'sitemap-pages.xml', 'sitemap-articles-2025.xml', 'sitemap-articles-2026.xml'].map((file) => `Sitemap: ${SITE}/${file}`).join('\n'));

  await e('data/summary.json', data({ latest_date: DATE, editions: [{ date: DATE }, { date: OLD }] }));
  await e('rss.xml', rss('a'));
  await e('subjects/person:ada/index.html', retiredSubjectPage('/people/ada', SITE));
  await e('subjects/index.html', retiredSubjectPage('/people', SITE));
  await e('sitemap.xml', `<sitemapindex><sitemap><loc>${SITE}/sitemap-pages.xml</loc></sitemap><sitemap><loc>${SITE}/sitemap-articles-2026.xml</loc></sitemap><sitemap><loc>${SITE}/sitemap-articles-2025.xml</loc></sitemap></sitemapindex>`);
  await e('sitemap-pages.xml', urlset([['/'], ['/about'], ['/people/ada']]));
  await e('sitemap-articles-2026.xml', urlset([['/article/a', DATE], ['/article/older', OLD]]));
  const inventory = new Map([['article/older/index.html', 'x'], ['sitemap-articles-2025.xml', 'x']]);
  return { dist, exportDir, d, e, inventory };
}

test('accepts a single-page daily build whose export only references deployed pages', async (t) => {
  const { dist, exportDir, inventory } = await fixture(t);
  assert.deepEqual(await verifyDist(dist, { latestDate: DATE, mode: 'daily', dates: [DATE] }), { mode: 'daily', latestDate: DATE, articles: 1 });
  assert.deepEqual(await verifyExport(exportDir, dist, { latestDate: DATE, inventory }), { latestDate: DATE, published: 2, rssItems: 1, sitemapUrls: 5, builtArticles: 1 });
});

test('rejects a comment link on the homepage listing and an article reusing another thread', async (t) => {
  const { dist, d } = await fixture(t);
  const verify = () => verifyDist(dist, { latestDate: DATE, mode: 'full' });
  await d('index.html', '<div class="masthead-vol">2026.10.07</div><article class="article featured"><h2>A</h2></article><a href="#comments">评论</a>');
  await assert.rejects(verify(), /Unexpected article comments on listing/);
  await d('index.html', '<div class="masthead-vol">2026.10.07</div><a class="article" href="/article/a">A</a>');
  await d('article/a/index.html', '<section id="comments" data-term="日报文章 · b"></section>');
  await assert.rejects(verify(), /Wrong comments for article a/);
});

test('rejects robots.txt when a historical URL set is only reachable through the sitemap index', async (t) => {
  const { dist, exportDir, d, inventory } = await fixture(t);
  await d('robots.txt', ['sitemap.xml', 'sitemap-pages.xml', 'sitemap-articles-2026.xml'].map((file) => `Sitemap: ${SITE}/${file}`).join('\n'));
  await assert.rejects(verifyExport(exportDir, dist, { latestDate: DATE, inventory }), /robots\.txt must list/);
});

test('rejects retired /daily, /history, and /projects routes if built or exported', async (t) => {
  const { dist, exportDir, d, e, inventory } = await fixture(t);
  await verifyDist(dist, { latestDate: DATE, mode: 'full' });

  await d('projects/index.html');
  await assert.rejects(verifyDist(dist, { latestDate: DATE, mode: 'full' }), /Retired project heatmap/);
  await rm(path.join(dist, 'projects'), { recursive: true, force: true });

  await d(`daily/${DATE}/index.html`);
  await assert.rejects(verifyDist(dist, { latestDate: DATE, mode: 'full' }), /Retired \/daily edition pages were built/);
  await rm(path.join(dist, 'daily'), { recursive: true, force: true });

  await d('history/index.html');
  await assert.rejects(verifyDist(dist, { latestDate: DATE, mode: 'full' }), /Retired \/history page was built/);
  await rm(path.join(dist, 'history'), { recursive: true, force: true });

  await e('daily/index.html', '<title>Archive</title>');
  await assert.rejects(verifyExport(exportDir, dist, { latestDate: DATE, inventory }), /Retired \/daily archive pages were exported/);
  await rm(path.join(exportDir, 'daily'), { recursive: true, force: true });
});

test('rejects stale content even when homepage and RSS agree with each other', async (t) => {
  const { dist, exportDir, inventory } = await fixture(t);
  await assert.rejects(verifyDist(dist, { latestDate: '2026-10-08', mode: 'daily', dates: ['2026-10-08'] }), /latest database edition/);
  await assert.rejects(verifyExport(exportDir, dist, { latestDate: '2026-10-08', inventory }), /summary.json is not using the latest/);
});

test('rejects a homepage linking to an article that was not built', async (t) => {
  const { dist, d } = await fixture(t);
  await d('index.html', '<div class="masthead-vol">2026.10.07</div><a class="article" href="/article/a">A</a><a class="article" href="/article/missing">B</a>');
  await assert.rejects(verifyDist(dist, { latestDate: DATE, mode: 'daily', dates: [DATE] }), /not built: .*missing/);
});

test('rejects an RSS feed that differs from the homepage', async (t) => {
  const { dist, exportDir, e, inventory } = await fixture(t);
  await e('rss.xml', rss('b'));
  await assert.rejects(verifyExport(exportDir, dist, { latestDate: DATE, inventory }), /Homepage and RSS article links differ/);
});

test('rejects incorrect RSS tracking, changed GUIDs and duplicate articles', async (t) => {
  const { dist, exportDir, e, inventory } = await fixture(t);
  const verify = () => verifyExport(exportDir, dist, { latestDate: DATE, inventory });
  const xml = rss('a');
  for (const invalid of [
    xml.replace('utm_source=rss', 'utm_source=email'),
    xml.replace('&amp;utm_medium=referral', ''),
    xml.replace('utm_campaign=daily', 'utm_campaign=daily&amp;utm_campaign=other'),
    xml.replace('utm_source=rss', 'utm_source=rss&amp;extra=1'),
  ]) {
    await e('rss.xml', invalid);
    await assert.rejects(verify(), /RSS tracking/);
  }
  await e('rss.xml', xml.replace('/article/a</guid>', '/article/a?utm_source=rss</guid>'));
  await assert.rejects(verify(), /RSS GUID/);
  await e('rss.xml', rss('a', 'a'));
  await assert.rejects(verify(), /RSS contains duplicate articles/);
});

test('rejects sitemaps that reference pages or files which are not deployed', async (t) => {
  const second = await fixture(t);
  second.inventory.delete('article/older/index.html');
  await assert.rejects(verifyExport(second.exportDir, second.dist, { latestDate: DATE, inventory: second.inventory }), /Sitemap lists a page that is not deployed: .*older/);

  const third = await fixture(t);
  third.inventory.delete('sitemap-articles-2025.xml');
  await assert.rejects(verifyExport(third.exportDir, third.dist, { latestDate: DATE, inventory: third.inventory }), /Sitemap index lists a file that is not deployed/);
});

test('rejects built articles missing from the sitemap and unfilled subject shell copies', async (t) => {
  const { dist, exportDir, d, e, inventory } = await fixture(t);
  await d('article/new/index.html', `<meta name="giscus:backlink" content="${SITE}/article/new#comments"><section id="comments" data-term="日报文章 · new"></section>`);
  await assert.rejects(verifyExport(exportDir, dist, { latestDate: DATE, inventory }), /missing from the sitemap: new/);
  await rm(path.join(dist, 'article/new'), { recursive: true });
  await e('subjects/person:ada/index.html', `content="noindex" http-equiv="refresh" content="0; url=/people/ada" ${SHELL}`);
  await assert.rejects(verifyExport(exportDir, dist, { latestDate: DATE, inventory }), /still contains __SHELL_TITLE__/);
});

test('retired subject pages must be noindex and send readers to a deployed page', async (t) => {
  const { dist, exportDir, e, inventory } = await fixture(t);
  await e('subjects/person:ada/index.html', retiredSubjectPage('/people/nobody', SITE));
  await assert.rejects(verifyExport(exportDir, dist, { latestDate: DATE, inventory }), /redirects to a page that is not deployed: \/people\/nobody/);
  await e('subjects/person:ada/index.html', '<title>Old subject</title>');
  await assert.rejects(verifyExport(exportDir, dist, { latestDate: DATE, inventory }), /not a noindex retired page/);
});

test('rejects an export that drops previously published editions or articles', async (t) => {
  const { dist, exportDir, inventory } = await fixture(t);
  const previousDir = path.join(path.dirname(exportDir), 'previous');
  await mkdir(path.join(previousDir, 'data'), { recursive: true });
  await writeFile(path.join(previousDir, 'data/summary.json'), data({ editions: [{ date: OLD }] }));
  await writeFile(path.join(previousDir, 'sitemap-articles-2026.xml'), urlset([['/article/older', OLD]]));
  await verifyExport(exportDir, dist, { latestDate: DATE, inventory, previousDir });

  await writeFile(path.join(previousDir, 'data/summary.json'), data({ editions: [{ date: '2026-10-01' }] }));
  await assert.rejects(verifyExport(exportDir, dist, { latestDate: DATE, inventory, previousDir }), /Previously published edition 2026-10-01 is missing/);
  await writeFile(path.join(previousDir, 'data/summary.json'), data({ editions: [] }));
  await writeFile(path.join(previousDir, 'sitemap-articles-2026.xml'), urlset([['/article/gone', OLD]]));
  await assert.rejects(verifyExport(exportDir, dist, { latestDate: DATE, inventory, previousDir }), /Previously published article .*gone is missing/);
});

test('allows dropping replaced articles from rebuilt daily editions while guarding untouched editions', async (t) => {
  const { dist, exportDir, inventory } = await fixture(t);
  const previousDir = path.join(path.dirname(exportDir), 'previous');
  await mkdir(path.join(previousDir, 'data'), { recursive: true });
  await writeFile(path.join(previousDir, 'data/summary.json'), data({ editions: [{ date: OLD }] }));

  await writeFile(path.join(previousDir, 'sitemap-articles-2026.xml'), urlset([
    ['/article/older', OLD],
    ['/article/replaced', DATE],
  ]));
  await verifyExport(exportDir, dist, { latestDate: DATE, dates: [DATE], inventory, previousDir });

  await assert.rejects(
    verifyExport(exportDir, dist, { latestDate: DATE, dates: [], inventory, previousDir }),
    /Previously published article .*replaced is missing/,
  );

  await writeFile(path.join(previousDir, 'sitemap-articles-2026.xml'), urlset([['/article/gone', OLD]]));
  await assert.rejects(
    verifyExport(exportDir, dist, { latestDate: DATE, dates: [DATE], inventory, previousDir }),
    /Previously published article .*gone is missing/,
  );
  await writeFile(path.join(previousDir, 'sitemap-articles-2026.xml'), urlset([['/article/nolastmod']]));
  await assert.rejects(
    verifyExport(exportDir, dist, { latestDate: DATE, dates: [DATE], inventory, previousDir }),
    /Previously published article .*nolastmod is missing/,
  );
});

test('accepts Case-First homepage linking to built startup cases and rejects missing startup case targets', async (t) => {
  const { dist, exportDir, d, inventory } = await fixture(t);
  await d('startups/demo/index.html', '<h1>Demo startup</h1>');
  await d('index.html', '<div class="masthead-vol">2026.10.07</div><a class="home-case-link" href="/startups/demo">Demo</a>');
  await verifyDist(dist, { latestDate: DATE, mode: 'daily', dates: [DATE], inventory });
  await verifyExport(exportDir, dist, { latestDate: DATE, inventory });

  await d('index.html', '<div class="masthead-vol">2026.10.07</div><a class="home-case-link" href="/startups/missing-case">Missing</a>');
  await assert.rejects(
    verifyDist(dist, { latestDate: DATE, mode: 'daily', dates: [DATE], inventory }),
    /startup case that was not built: .*missing-case/,
  );
});

test('accepts Weekly Intelligence homepage with non-linking briefing cards', async (t) => {
  const { dist, exportDir, d, inventory } = await fixture(t);
  await d('index.html', '<div class="masthead-vol">2026.10.07</div><article class="article featured"><h2>情报 1</h2></article>');
  await verifyDist(dist, { latestDate: DATE, mode: 'daily', dates: [DATE], inventory });
  await verifyExport(exportDir, dist, { latestDate: DATE, inventory });
});

test('rejects AdSense scripts on 404, noindex, tool, game, shell, and utility pages while allowing editorial pages', async (t) => {
  const { dist, d, inventory } = await fixture(t);
  const adsTag = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9054903983954158"></script>';

  await d('index.html', `${adsTag}<div class="masthead-vol">2026.10.07</div><a class="article" href="/article/a">A</a>`);
  await d('blog/2026/demo/index.html', `${adsTag}<h1>Demo</h1>`);
  await d('deals/index.html', `${adsTag}<h1>Deals</h1>`);
  await d('people/ada/index.html', `${adsTag}<h1>Ada</h1>`);
  await verifyDist(dist, { latestDate: DATE, mode: 'daily', dates: [DATE], inventory });

  await d('people/stub/index.html', `<meta name="robots" content="noindex, nofollow">${adsTag}<h1>Stub</h1>`);
  await assert.rejects(
    verifyDist(dist, { latestDate: DATE, mode: 'daily', dates: [DATE], inventory }),
    /AdSense policy violation: noindex page loads AdSense script: people\/stub\/index\.html/,
  );
  await d('people/stub/index.html', '<meta name="robots" content="noindex, nofollow"><h1>Stub</h1>');

  for (const [file, route] of [
    ['404.html', '/404'],
    ['dream/index.html', '/dream'],
    ['race/index.html', '/race'],
    ['dark-room/index.html', '/dark-room'],
    ['white-noise/index.html', '/white-noise'],
    ['white-noise/fireplace/index.html', '/white-noise/fireplace'],
    ['lab/index.html', '/lab'],
    ['account/index.html', '/account'],
    ['privacy/index.html', '/privacy'],
  ]) {
    await d(file, `${adsTag}<h1>Page</h1>`);
    await assert.rejects(
      verifyDist(dist, { latestDate: DATE, mode: 'daily', dates: [DATE], inventory }),
      new RegExp(`AdSense policy violation: non-publisher-content route loads AdSense script: ${file.replaceAll('/', '\\/')} \\(${route.replaceAll('/', '\\/')}\\)`),
    );
    await d(file, '<h1>Page</h1>');
  }
});
