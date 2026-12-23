import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getArticleSitemapEntriesForYear,
  getArticleSitemapYears,
  getPagesSitemapEntries,
  getSitemapIndexEntries,
  renderRss,
  uniqueArticleItems,
} from '../src/lib/sitemap.ts';
import { fetchAllRows } from '../src/lib/queries.ts';

test('pages sitemap lists static pages, months, editions and written people in order', () => {
  const entries = getPagesSitemapEntries(['2026-01-02', '2025-12-31'], [{ slug: 'zed', updated_at: '2026-01-01' }, { slug: 'ada', updated_at: '2026-01-03' }]);
  const urls = entries.map((e) => e.url.replace('https://www.amazingindex.com', ''));
  assert.deepEqual(urls, ['', '/about', '/contact', '/dark-room', '/deals', '/dream', '/feed', '/history', '/lab', '/privacy', '/race', '/race/multiplayer', '/terms', '/white-noise', '/white-noise/fireplace', '/white-noise/go4x4-rain', '/white-noise/kirin-camp-rain', '/daily', '/people', '/daily/2025-12', '/daily/2026-01', '/daily/2025-12-31', '/daily/2026-01-02', '/people/ada', '/people/zed']);
  assert.equal(entries.find((e) => e.url.endsWith('/people')).lastmod, '2026-01-03');
  assert.equal(entries.find((e) => e.url.endsWith('/people/zed')).lastmod, '2026-01-01');
});

test('an article is dated by the newest edition it appears in', () => {
  const unique = uniqueArticleItems([
    { id: '1', processed_item_id: 'a', snapshot_date: '2026-01-02' },
    { id: '2', processed_item_id: 'a', snapshot_date: '2025-12-31' },
    { id: '3', processed_item_id: 'b', snapshot_date: '2025-12-31' },
  ]);
  assert.deepEqual(unique.map((i) => [i.processed_item_id, i.snapshot_date]), [['a', '2026-01-02'], ['b', '2025-12-31']]);
  assert.deepEqual(getArticleSitemapYears(unique), ['2025', '2026']);
  assert.deepEqual(getArticleSitemapEntriesForYear(unique, '2025').map((e) => e.url), ['https://www.amazingindex.com/article/b']);
  const index = getSitemapIndexEntries(['2026-01-02', '2025-12-31'], ['2025', '2026']);
  assert.equal(index[1].lastmod, '2025-12-31');
  assert.ok(index.some((e) => e.url === 'https://www.amazingindex.com/sitemap-blog.xml'));
});

test('RSS escapes titles and summaries', () => {
  const xml = renderRss([{ processed_item_id: 'a', processed_title: 'A & <B>', summary: '"q"', snapshot_date: '2026-01-02' }], '2026-01-02');
  assert.match(xml, /<title>A &amp; &lt;B&gt;<\/title>/);
  assert.match(xml, /<description>&quot;q&quot;<\/description>/);
  assert.match(xml, /<lastBuildDate>Fri, 02 Jan 2026 00:00:00 GMT<\/lastBuildDate>/);
});

test('only RSS item links carry the daily campaign, with stable article GUIDs', () => {
  const site = 'https://www.amazingindex.com';
  const items = ['a', 'b'].map((processed_item_id) => ({ processed_item_id, snapshot_date: '2026-01-02' }));
  const xml = renderRss(items, '2026-01-02');
  const links = [...xml.matchAll(/<link>([^<]+)<\/link>/g)].map((match) => match[1]);
  const guids = [...xml.matchAll(/<guid isPermaLink="true">([^<]+)<\/guid>/g)].map((match) => match[1]);
  const articles = [`${site}/article/a`, `${site}/article/b`];
  assert.deepEqual(links, [site, ...articles.map((url) => `${url}?utm_source=rss&amp;utm_medium=referral&amp;utm_campaign=daily`)]);
  assert.deepEqual(guids, articles);
  assert.deepEqual(getArticleSitemapEntriesForYear(items, '2026').map((entry) => entry.url), articles);
});

test('fetchAllRows reads past the hosted 1000-row cap', async () => {
  const total = 2500;
  const calls = [];
  const rows = await fetchAllRows(async (from, to) => {
    calls.push([from, to]);
    const end = Math.min(to + 1, total);
    return { data: from >= total ? [] : Array.from({ length: end - from }, (_, i) => from + i), error: null };
  });
  assert.equal(rows.length, total);
  assert.deepEqual(calls, [[0, 999], [1000, 1999], [2000, 2999]]);
});
