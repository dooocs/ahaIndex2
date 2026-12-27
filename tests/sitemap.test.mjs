import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getArticleSitemapEntries,
  getArticleSitemapEntriesForYear,
  getArticleSitemapYears,
  getBlogSitemapEntries,
  getPagesSitemapEntries,
  getStartupSitemapEntries,
  mergeSitemapEntries,
  renderRss,
  replaceBlogSitemapEntries,
  uniqueArticleItems,
} from '../src/lib/sitemap.ts';
import { fetchAllRows } from '../src/lib/queries.ts';

test('pages sitemap lists static pages and written people in order without retired /daily or /history URLs', () => {
  const entries = getPagesSitemapEntries(['2026-01-02', '2025-12-31'], [{ slug: 'zed', updated_at: '2026-01-01' }, { slug: 'ada', updated_at: '2026-01-03' }]);
  const urls = entries.map((e) => e.url.replace('https://www.amazingindex.com', ''));
  assert.deepEqual(urls, ['', '/about', '/contact', '/dark-room', '/deals', '/dream', '/feed', '/lab', '/meet', '/privacy', '/race', '/race/multiplayer', '/terms', '/white-noise', '/white-noise/fireplace', '/white-noise/go4x4-rain', '/white-noise/kirin-camp-rain', '/people', '/people/ada', '/people/zed']);
  assert.equal(entries.find((e) => e.url.endsWith('/people')).lastmod, '2026-01-03');
  assert.equal(entries.find((e) => e.url.endsWith('/people/zed')).lastmod, '2026-01-01');
});

test('an article is dated by the newest edition it appears in and merges into a single flat urlset', () => {
  const unique = uniqueArticleItems([
    { id: '1', processed_item_id: 'a', snapshot_date: '2026-01-02' },
    { id: '2', processed_item_id: 'a', snapshot_date: '2025-12-31' },
    { id: '3', processed_item_id: 'b', snapshot_date: '2025-12-31' },
  ]);
  assert.deepEqual(unique.map((i) => [i.processed_item_id, i.snapshot_date]), [['a', '2026-01-02'], ['b', '2025-12-31']]);
  assert.deepEqual(getArticleSitemapYears(unique), ['2025', '2026']);
  assert.deepEqual(getArticleSitemapEntriesForYear(unique, '2025').map((e) => e.url), ['https://www.amazingindex.com/article/b']);
  assert.deepEqual(getArticleSitemapEntries(unique), [
    { url: 'https://www.amazingindex.com/article/a', lastmod: '2026-01-02' },
    { url: 'https://www.amazingindex.com/article/b', lastmod: '2025-12-31' },
  ]);

  const pages = [{ url: 'https://www.amazingindex.com' }, { url: 'https://www.amazingindex.com/people/ada', lastmod: '2026-01-03' }];
  const blog = getBlogSitemapEntries([
    { path: '/blog/2026/zeta', publishedAt: '2026-01-01T00:00:00Z' },
    { path: '/blog/2026/alpha', publishedAt: '2026-01-02T00:00:00Z', publishedUpdatedAt: '2026-01-05T00:00:00Z' },
  ]);
  const startups = getStartupSitemapEntries(['/startups/cursor'], ['/startups/founders/pieter-levels']);
  const flat = mergeSitemapEntries(pages, blog, startups, getArticleSitemapEntries(unique));
  assert.deepEqual(flat.map((e) => e.url.replace('https://www.amazingindex.com', '')), [
    '',
    '/people/ada',
    '/blog',
    '/blog/2026/alpha',
    '/blog/2026/zeta',
    '/startups',
    '/startups/cursor',
    '/startups/founders/pieter-levels',
    '/article/a',
    '/article/b',
  ]);
  assert.equal(flat.find((e) => e.url.endsWith('/blog')).lastmod, '2026-01-05');

  const updatedBlog = getBlogSitemapEntries([
    { path: '/blog/2026/alpha', publishedAt: '2026-01-02T00:00:00Z', publishedUpdatedAt: '2026-01-05T00:00:00Z' },
    { path: '/blog/2026/new-post', publishedAt: '2026-01-08T00:00:00Z' },
  ]);
  assert.deepEqual(
    replaceBlogSitemapEntries(flat, updatedBlog),
    mergeSitemapEntries(pages, updatedBlog, startups, getArticleSitemapEntries(unique)),
  );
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
