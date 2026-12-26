// Release checks, run before anything is uploaded.
//   verifyDist: the pages this run built (daily or full) are complete and current.
//   verifyExport: feeds, sitemaps, data and shell copies agree with the built
//   pages and only point at pages that are deployed: on the bucket inventory
//   taken at the start of the run, built by this run, or exported by it.
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'parse5';
import sax from 'sax';
import { isArticleIndexable } from '../../src/lib/seo-routes.mjs';
import {
  containsAdsenseScript,
  htmlHasNoindex,
  isAdsenseAllowedPath,
  routeFromDistFile,
} from '../../src/lib/adsense.mjs';

const SITE = 'https://www.amazingindex.com';
const SHELL_TOKENS = ['__SHELL_TITLE__', '__SHELL_DESCRIPTION__', '__SHELL_PATH__'];

function xmlValues(xml) {
  const values = new Map();
  const stack = [];
  const parser = sax.parser(true);
  parser.onopentag = ({ name }) => stack.push({ name, text: '' });
  parser.ontext = parser.oncdata = (text) => { if (stack.length) stack.at(-1).text += text; };
  parser.onclosetag = () => {
    const key = stack.map((node) => node.name).join('/');
    const { text } = stack.pop();
    if (!values.has(key)) values.set(key, []);
    values.get(key).push(text.trim());
  };
  parser.write(xml).close();
  return values;
}

function urlsetEntries(xml) {
  const entries = [];
  let current = null;
  let tag = null;
  const parser = sax.parser(true);
  parser.onopentag = ({ name }) => {
    if (name === 'url') current = { loc: '', lastmod: '' };
    else if (current && (name === 'loc' || name === 'lastmod')) tag = name;
  };
  parser.ontext = parser.oncdata = (text) => {
    if (current && tag) current[tag] += text;
  };
  parser.onclosetag = (name) => {
    if (name === 'loc' || name === 'lastmod') tag = null;
    else if (name === 'url' && current) {
      entries.push({ loc: current.loc.trim(), lastmod: current.lastmod.trim() });
      current = null;
    }
  };
  parser.write(xml).close();
  return entries;
}

function* elements(node) {
  if (node.tagName) yield node;
  for (const child of node.childNodes ?? []) yield* elements(child);
}

const textContent = (node) => node.nodeName === '#text' ? node.value : (node.childNodes ?? []).map(textContent).join('');
const attr = (node, name) => node.attrs?.find((a) => a.name === name)?.value ?? '';
const hasClass = (node, name) => attr(node, 'class').split(/\s+/).includes(name);
const isFile = async (file) => Boolean((await stat(file).catch(() => null))?.isFile());

function sitePath(value) {
  const url = new URL(value);
  assert.equal(url.origin, SITE, `Unexpected sitemap origin: ${url.origin}`);
  return decodeURIComponent(url.pathname);
}

async function homepage(dist) {
  const nodes = [...elements(parse(await readFile(path.join(dist, 'index.html'), 'utf8')))];
  const links = nodes.filter((node) => node.tagName === 'a' && hasClass(node, 'article'))
    .map((node) => new URL(attr(node, 'href'), SITE).toString());
  const cards = nodes.filter(
    (node) => hasClass(node, 'article') || hasClass(node, 'topic-blueprint') || hasClass(node, 'topic-empty-card'),
  );
  const caseLinks = nodes.filter((node) => node.tagName === 'a' && hasClass(node, 'home-case-link'))
    .map((node) => new URL(attr(node, 'href'), SITE).toString());
  const allHrefs = nodes.filter((node) => node.tagName === 'a').map((node) => attr(node, 'href'));
  const vol = nodes.find((node) => hasClass(node, 'masthead-vol'));
  return { links, cards, caseLinks, allHrefs, volText: vol ? textContent(vol) : '' };
}

async function listDirs(dir) {
  return (await readdir(dir, { withFileTypes: true }).catch(() => [])).filter((e) => e.isDirectory()).map((e) => e.name);
}

function assertNoArticleComments(nodes, page) {
  assert.ok(!nodes.some((node) => attr(node, 'id') === 'comments' || attr(node, 'href') === '#comments'
    || attr(node, 'name') === 'giscus:backlink'), `Unexpected article comments on listing: ${page}`);
}

async function listHtmlFiles(rootDir, relDir = '') {
  const fullDir = relDir ? path.join(rootDir, relDir) : rootDir;
  const entries = await readdir(fullDir, { withFileTypes: true }).catch(() => []);
  const files = [];
  for (const entry of entries) {
    const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...await listHtmlFiles(rootDir, rel));
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      files.push(rel);
    }
  }
  return files;
}

/**
 * Enforces Google AdSense publisher-content policy on every built or exported
 * HTML page: AdSense scripts may never appear on noindex pages or routes
 * outside the editorial content allowlist (e.g. /404, auth/account/membership,
 * client loading shells, legal utilities, or pure games/tools).
 */
export async function verifyAdsensePolicy(rootDir) {
  const htmlFiles = await listHtmlFiles(rootDir);
  for (const rel of htmlFiles) {
    const html = await readFile(path.join(rootDir, rel), 'utf8');
    if (!containsAdsenseScript(html)) continue;
    assert.ok(!htmlHasNoindex(html), `AdSense policy violation: noindex page loads AdSense script: ${rel}`);
    const route = routeFromDistFile(rel);
    assert.ok(
      isAdsenseAllowedPath(route),
      `AdSense policy violation: non-publisher-content route loads AdSense script: ${rel} (${route})`,
    );
  }
  return htmlFiles.length;
}

/**
 * `dates`: the editions a daily build rendered; ignored for full builds.
 * `inventory`: what is on the bucket, for links to pages this run did not build.
 */
export async function verifyDist(dist, { latestDate, mode, dates = [], inventory = new Map(), seoRoutes = null }) {
  const home = await homepage(dist);
  assert.ok(home.caseLinks.length > 0 || home.links.length > 0 || home.cards.length > 0, 'Homepage lists no briefing items, startup cases, or articles');
  assert.ok(home.volText.includes(latestDate.replaceAll('-', '.')), 'Homepage masthead is not using the latest database edition');
  for (const link of home.caseLinks) {
    const rel = `${new URL(link).pathname.replace(/^\//, '').replace(/\/$/, '')}/index.html`;
    assert.ok(inventory.has(rel) || await isFile(path.join(dist, rel)), `Homepage links to a startup case that was not built: ${link}`);
  }
  for (const link of home.links) {
    assert.ok(await isFile(path.join(dist, new URL(link).pathname, 'index.html')), `Homepage links to an article that was not built: ${link}`);
    if (seoRoutes?.retire_unlisted_articles) {
      const pid = sitePath(link).match(/^\/article\/([^/]+)$/)?.[1];
      if (pid) assert.ok(isArticleIndexable(pid, seoRoutes), `Homepage links to a retired or redirected article: ${link}`);
    }
  }
  if (seoRoutes?.retire_daily_archives) {
    for (const href of home.allHrefs) {
      assert.ok(!/^\/daily(?:\/|$)/.test(href), `Homepage links to retired daily archive: ${href}`);
    }
  }
  const editions = mode === 'daily' ? dates : [latestDate];
  assert.ok(mode !== 'daily' || dates.includes(latestDate), 'A daily build must include the latest edition');
  for (const date of editions) {
    assert.ok(await isFile(path.join(dist, 'daily', date, 'index.html')), `Edition page was not built: ${date}`);
  }
  // 上一期 links only to an edition that is deployed or built now.
  const editionPages = ['index.html', ...(await listDirs(path.join(dist, 'daily'))).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).map((d) => `daily/${d}/index.html`)];
  for (const page of editionPages) {
    const nodes = [...elements(parse(await readFile(path.join(dist, page), 'utf8')))];
    assertNoArticleComments(nodes, page);
    for (const link of nodes.filter((node) => node.tagName === 'a' && attr(node, 'rel') === 'prev')) {
      const key = `${attr(link, 'href').replace(/^\//, '').replace(/\/$/, '')}/index.html`;
      assert.ok(inventory.has(key) || await isFile(path.join(dist, key)), `${page} links 上一期 to a page that is not deployed: ${attr(link, 'href')}`);
    }
  }
  for (const shell of ['shell/daily-year/index.html', 'shell/daily-month/index.html']) {
    const html = await readFile(path.join(dist, shell), 'utf8');
    for (const token of SHELL_TOKENS) assert.ok(html.includes(token), `${shell} is missing ${token}`);
  }
  const articleIds = await listDirs(path.join(dist, 'article'));
  for (const id of articleIds) {
    if (seoRoutes?.retire_unlisted_articles) {
      assert.ok(isArticleIndexable(id, seoRoutes), `Retired or redirected article was built: ${id}`);
    }
    const html = await readFile(path.join(dist, 'article', id, 'index.html'), 'utf8');
    const nodes = [...elements(parse(html))];
    const threads = nodes.filter((node) => attr(node, 'id') === 'comments');
    const backlinks = nodes.filter((node) => attr(node, 'name') === 'giscus:backlink');
    assert.deepEqual(threads.map((node) => attr(node, 'data-term')), [`日报文章 · ${id}`], `Wrong comments for article ${id}`);
    assert.deepEqual(backlinks.map((node) => attr(node, 'content')), [`${SITE}/article/${id}#comments`], `Wrong Giscus backlink for ${id}`);
  }
  const entries = await readdir(dist);
  assert.ok(!entries.includes('projects'), 'Retired project heatmap pages were built');
  await verifyAdsensePolicy(dist);
  return { mode, latestDate, articles: articleIds.length };
}

async function readJson(file) {
  const value = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(value?.v, 1, `${file} has an unexpected data version`);
  return value;
}

/**
 * `dates`: editions this daily run rebuilt; previously listed articles whose
 * `lastmod` is one of these dates may be replaced when an edition is re-run.
 * `inventory`: key → ETag of what is on the bucket (empty for a full run without one).
 * `previousDir`: the published files a daily export merged into; nothing they
 * list from untouched editions may be missing from the new files.
 */
export async function verifyExport(exportDir, dist, { latestDate, dates: builtDates = [], inventory = new Map(), previousDir, seoRoutes = null }) {
  const deployed = async (key) => inventory.has(key) || await isFile(path.join(dist, key)) || await isFile(path.join(exportDir, key));

  const summary = await readJson(path.join(exportDir, 'data/summary.json'));
  const dates = summary.editions.map((e) => e.date);
  assert.equal(summary.latest_date, latestDate, 'summary.json is not using the latest database edition');
  assert.deepEqual(dates, [...dates].sort().reverse(), 'summary.json editions are not newest first');
  assert.equal(new Set(dates).size, dates.length, 'summary.json lists an edition twice');
  for (const date of dates) assert.ok(await deployed(`daily/${date}/index.html`), `summary.json lists an edition that is not deployed: ${date}`);
  for (const date of (await listDirs(path.join(dist, 'daily'))).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))) {
    assert.ok(dates.includes(date), `Built edition ${date} is missing from summary.json`);
  }
  const index = await readJson(path.join(exportDir, 'data/archive/index.json'));
  const indexMonths = index.years.flatMap((y) => y.months.map((m) => m.month.slice(0, 7)));
  assert.deepEqual([...new Set(dates.map((d) => d.slice(0, 7)))].sort(), [...indexMonths].sort(), 'archive/index.json months differ from the published editions');

  const home = await homepage(dist);
  const feed = xmlValues(await readFile(path.join(exportDir, 'rss.xml'), 'utf8'));
  const feedLinks = (feed.get('rss/channel/item/link') ?? []).map((link) => {
    const url = new URL(link);
    assert.deepEqual([...url.searchParams].sort(), [
      ['utm_campaign', 'daily'],
      ['utm_medium', 'referral'],
      ['utm_source', 'rss'],
    ], `Unexpected RSS tracking parameters: ${link}`);
    url.search = '';
    return url.href;
  });
  assert.ok(feedLinks.length > 0, 'RSS must not be empty');
  assert.equal(new Set(feedLinks).size, feedLinks.length, 'RSS contains duplicate articles');
  assert.deepEqual(feed.get('rss/channel/item/guid'), feedLinks, 'RSS GUIDs must match the original article URLs');
  if (home.links.length > 0) {
    assert.deepEqual([...feedLinks].sort(), [...home.links].sort(), 'Homepage and RSS article links differ');
  } else {
    for (const link of feedLinks) {
      const key = `${sitePath(link).slice(1)}/index.html`;
      assert.ok(await deployed(key), `RSS links to an article that is not deployed: ${link}`);
    }
  }
  const feedDate = new Date(feed.get('rss/channel/lastBuildDate')?.[0]).toISOString().slice(0, 10);
  assert.equal(feedDate, latestDate, 'RSS is not using the latest database edition');

  await readJson(path.join(exportDir, 'data/history.json'));
  // Retired 专题 pages only send readers on, to a page that exists.
  for (const name of ['', ...await listDirs(path.join(exportDir, 'subjects'))]) {
    const file = path.join(exportDir, 'subjects', name, 'index.html');
    if (!(await isFile(file))) continue;
    const html = await readFile(file, 'utf8');
    assert.ok(html.includes('content="noindex'), `subjects/${name} is not a noindex retired page`);
    const target = html.match(/http-equiv="refresh" content="0; url=([^"]+)"/)?.[1];
    assert.ok(target, `subjects/${name} has no redirect`);
    const key = target === '/people' ? 'people/index.html' : `${target.slice(1)}/index.html`;
    assert.ok(await deployed(key), `subjects/${name} redirects to a page that is not deployed: ${target}`);
  }
  for (const file of await readdir(path.join(exportDir, 'data/archive'))) {
    if (file === 'index.json') continue;
    const month = await readJson(path.join(exportDir, 'data/archive', file));
    for (const record of month.records) assert.ok(dates.includes(record.date), `archive/${file} lists an edition that is not published: ${record.date}`);
  }

  const sitemapIndex = xmlValues(await readFile(path.join(exportDir, 'sitemap.xml'), 'utf8'));
  const sitemaps = sitemapIndex.get('sitemapindex/sitemap/loc') ?? [];
  assert.ok(sitemaps.length > 0, 'Sitemap index is empty');
  const robots = await readFile(path.join(dist, 'robots.txt'), 'utf8');
  const advertised = [...robots.matchAll(/^Sitemap:[ \t]*(\S+)[ \t]*$/gmi)].map(([, url]) => url);
  assert.deepEqual(advertised.sort(), [`${SITE}/sitemap.xml`, ...sitemaps].sort(), 'robots.txt must list the sitemap index and its URL sets');
  const entries = [];
  for (const sitemap of sitemaps) {
    const rel = sitePath(sitemap).slice(1);
    assert.ok(await deployed(rel), `Sitemap index lists a file that is not deployed: ${sitemap}`);
    // Sitemaps this run did not regenerate are already on the bucket.
    if (await isFile(path.join(exportDir, rel))) {
      const locs = xmlValues(await readFile(path.join(exportDir, rel), 'utf8')).get('urlset/url/loc') ?? [];
      assert.ok(locs.length > 0, `Empty sitemap: ${sitemap}`);
      entries.push(...locs);
    } else if (rel === 'sitemap-blog.xml' && await isFile(path.join(dist, rel))) {
      const locs = xmlValues(await readFile(path.join(dist, rel), 'utf8')).get('urlset/url/loc') ?? [];
      assert.ok(locs.length > 0, `Empty sitemap: ${sitemap}`);
      for (const loc of locs) {
        const route = sitePath(loc);
        const key = route === '/' ? 'index.html' : `${route.slice(1)}/index.html`;
        assert.ok(await deployed(key), `Blog sitemap lists a page that is not deployed: ${loc}`);
      }
    }
  }
  assert.equal(new Set(entries).size, entries.length, 'Sitemaps contain duplicate URLs');
  if (seoRoutes?.retire_daily_archives) {
    assert.ok(!entries.some((loc) => /^\/daily(?:\/|$)/.test(sitePath(loc))), 'Sitemap must not list retired /daily pages');
  } else {
    assert.ok(entries.includes(`${SITE}/daily/${latestDate}`), 'Sitemap omits the latest daily edition');
  }

  const sitemapArticles = new Set();
  for (const loc of entries) {
    const route = sitePath(loc);
    const key = route === '/' ? 'index.html' : `${route.slice(1)}/index.html`;
    assert.ok(await deployed(key), `Sitemap lists a page that is not deployed: ${loc}`);
    const month = route.match(/^\/daily\/(\d{4}-\d{2})$/);
    if (month) await readJson(path.join(exportDir, `data/archive/${month[1]}.json`)).catch(async (error) => {
      // A month file is only rewritten when its editions change.
      if (!inventory.has(`data/archive/${month[1]}.json`)) throw error;
    });
    const article = route.match(/^\/article\/([^/]+)$/);
    if (article) {
      if (seoRoutes?.active) {
        assert.ok(isArticleIndexable(article[1], seoRoutes), `Sitemap lists a retired or redirected article: ${loc}`);
      }
      sitemapArticles.add(article[1]);
    }
  }
  const rebuiltDates = new Set(builtDates);
  if (previousDir) {
    const before = await readFile(path.join(previousDir, 'data/summary.json'), 'utf8').then(JSON.parse).catch(() => null);
    for (const { date } of before?.editions ?? []) {
      assert.ok(dates.includes(date), `Previously published edition ${date} is missing from summary.json`);
    }
    for (const file of await readdir(previousDir).catch(() => [])) {
      if (!/^sitemap-articles-\d{4}\.xml$/.test(file)) continue;
      for (const { loc, lastmod } of urlsetEntries(await readFile(path.join(previousDir, file), 'utf8'))) {
        if (lastmod && rebuiltDates.has(lastmod)) continue;
        const pid = sitePath(loc).match(/^\/article\/([^/]+)$/)?.[1];
        if (seoRoutes?.active && pid && !isArticleIndexable(pid, seoRoutes)) continue;
        assert.ok(entries.includes(loc), `Previously published article ${loc} is missing from the article sitemaps`);
      }
    }
  }

  const builtArticles = await listDirs(path.join(dist, 'article'));
  for (const pid of builtArticles) assert.ok(sitemapArticles.has(pid), `Built article is missing from the sitemap: ${pid}`);

  for (const dir of ['daily', 'subjects']) {
    for (const name of await listDirs(path.join(exportDir, dir))) {
      const html = await readFile(path.join(exportDir, dir, name, 'index.html'), 'utf8');
      for (const token of SHELL_TOKENS) assert.ok(!html.includes(token), `${dir}/${name} still contains ${token}`);
    }
  }

  // The archive pages carry their content: /daily links every published
  // month, each month page links every one of its editions.
  const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
  const archivePage = async (rel) => {
    const file = path.join(exportDir, rel);
    assert.ok(await isFile(file), `Archive page was not exported: ${rel}`);
    const html = await readFile(file, 'utf8');
    for (const token of SHELL_TOKENS) assert.ok(!html.includes(token), `${rel} still contains ${token}`);
    const nodes = [...elements(parse(html))];
    assertNoArticleComments(nodes, rel);
    assert.ok(!nodes.some((node) => node.attrs?.some((a) => a.name === 'data-loading')), `${rel} was exported without its content`);
    return new Set(nodes.filter((node) => node.tagName === 'a').map((node) => attr(node, 'href')));
  };
  const yearLinks = await archivePage('daily/index.html');
  for (const month of months) assert.ok(yearLinks.has(`/daily/${month}`), `/daily does not link ${month}`);
  for (const month of months) {
    const links = await archivePage(`daily/${month}/index.html`);
    for (const date of dates.filter((d) => d.startsWith(month))) {
      assert.ok(links.has(`/daily/${date}`), `/daily/${month} does not link the edition ${date}`);
    }
  }
  await verifyAdsensePolicy(exportDir);
  return { latestDate, published: dates.length, rssItems: feedLinks.length, sitemapUrls: entries.length, builtArticles: builtArticles.length };
}
