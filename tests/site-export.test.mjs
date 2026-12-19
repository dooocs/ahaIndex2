import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_DAILY_EDITIONS,
  applyArticleRoutes,
  assertStillDeployed,
  archiveIndexJson,
  archiveMonthJson,
  fillShell,
  missingEditions,
  monthShellMeta,
  parseDataFile,
  partitionPreviousArticleEntries,
  planDaily,
  retiredSubjectPage,
  retiredPortalRoutes,
  summaryJson,
} from '../src/lib/site-export.ts';
import { editionRecord, monthlyArchive } from '../src/lib/edition-ledger.ts';
import { parseUrlset, renderUrlset } from '../src/lib/sitemap.ts';

test('a daily plan is the newest edition and the one before it', () => {
  assert.deepEqual(planDaily('2026-10-13', '2026-10-12'), { mode: 'daily', dates: ['2026-10-13', '2026-10-12'], reason: 'newest two' });
  assert.deepEqual(planDaily('2026-10-13', null).dates, ['2026-10-13']);
});

test('backfill dates are added, deduplicated and sorted newest first', () => {
  const plan = planDaily('2026-10-13', '2026-10-12', ['2026-10-09', '2026-10-12', '2026-10-10']);
  assert.deepEqual(plan.dates, ['2026-10-13', '2026-10-12', '2026-10-10', '2026-10-09']);
  assert.equal(plan.reason, 'newest two + 2 backfilled');
});

test('a daily plan never becomes a full build: too many dates is an error', () => {
  const many = Array.from({ length: MAX_DAILY_EDITIONS }, (_, i) => `2026-09-${String(i + 1).padStart(2, '0')}`);
  assert.throws(() => planDaily('2026-10-13', '2026-10-12', many), /at most 16 editions.*full build/);
  assert.throws(() => planDaily('2026-10-13', '2026-10-12', ['13/10/2026']), /Invalid backfill/);
  assert.throws(() => planDaily(null, null), /no editions/);
});

test('missing editions are database dates whose page is not on the bucket', () => {
  const keys = new Set(['daily/2026-10-13/index.html', 'daily/2026-10-11/index.html']);
  assert.deepEqual(missingEditions(['2026-10-11', '2026-10-13', '2026-10-12', '2026-10-10'], keys), ['2026-10-12', '2026-10-10']);
});

const row = (date, rank, aha) => ({
  snapshot_date: date, processed_item_id: `p${date}${rank}`, rank, aha_index: aha,
  processed_title: `${date}-${rank}`, title: null, source_name: 'S', tags: ['a', 'b', 'c'], original_url: `https://x/${rank}`, url: null,
});

test('summary statistics come from the published editions, newest first', () => {
  const summary = summaryJson([{ date: '2026-01-01', score: 90, count: 1 }, { date: '2026-01-02', score: 70, count: 2 }]);
  assert.equal(summary.latest_date, '2026-01-02');
  assert.deepEqual(summary.editions.map((e) => e.date), ['2026-01-02', '2026-01-01']);
  assert.deepEqual(summary.stats, { total_editions: 2, total_items: 3, avg_aha_score: 80, peak_aha_score: 90 });
});

test('a month file carries its ledger and the views derived from it', () => {
  const records = [editionRecord('2026-01-01', [row('2026-01-01', 1, 0.9)]), editionRecord('2026-01-02', [row('2026-01-02', 1, 0.5), row('2026-01-02', 2, 0.7)])];
  const month = archiveMonthJson('2026-01', records);
  assert.deepEqual(month.records.map((r) => r.date), ['2026-01-02', '2026-01-01']);
  assert.equal(month.summary.top_story_title, '2026-01-01-1');
  assert.deepEqual(month.days.map((d) => d.aha_delta), ['-30.0', '']);
  assert.deepEqual(month.top_items['2026-01-02'].map((i) => i.title), ['2026-01-02-1', '2026-01-02-2']);
  const index = archiveIndexJson([monthlyArchive('2025-12', []), month.summary], summaryJson(records));
  assert.deepEqual(index.years.map((y) => y.year), [2026, 2025]);
});

test('published data files must carry the current data version', () => {
  assert.equal(parseDataFile(null, 'x'), null);
  assert.deepEqual(parseDataFile('{"v":1,"a":2}', 'x'), { v: 1, a: 2 });
  assert.throws(() => parseDataFile('{"v":2}', 'summary.json'), /summary.json has data version 2/);
});

test('a published urlset parses back to the entries it was rendered from', () => {
  const entries = [{ url: 'https://www.amazingindex.com/article/a&b', lastmod: '2026-01-02' }, { url: 'https://www.amazingindex.com/about' }];
  assert.deepEqual(parseUrlset(renderUrlset(entries)), entries);
});

test('fillShell escapes per-URL values and requires every token', () => {
  const shell = '<title>__SHELL_TITLE__</title><meta content="__SHELL_DESCRIPTION__"><link href="https://x__SHELL_PATH__">';
  const html = fillShell(shell, { path: '/subjects/a', title: 'A & "B"', description: '<script>' });
  assert.equal(html, '<title>A &amp; &quot;B&quot;</title><meta content="&lt;script&gt;"><link href="https://x/subjects/a">');
  assert.throws(() => fillShell('<title>__SHELL_TITLE__</title>', { path: '/', title: '', description: '' }), /__SHELL_DESCRIPTION__/);
});

test('shell metadata matches the former page titles', () => {
  assert.deepEqual(monthShellMeta('2026-01'), {
    path: '/daily/2026-01',
    title: '历史归档 - 2026年一月 | 向上研究所',
    description: '在 AmazingIndex 探索 2026年一月 的 AI 行业动态与突破。',
  });
});

test('a retired subject page is noindex and sends readers on', () => {
  const html = retiredSubjectPage('/people/elon-musk', 'https://www.amazingindex.com');
  assert.match(html, /<meta name="robots" content="noindex, follow">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/www\.amazingindex\.com\/people\/elon-musk">/);
  assert.match(html, /<meta http-equiv="refresh" content="0; url=\/people\/elon-musk">/);
});

test('published pages missing from the listing stop the export instead of being dropped', () => {
  const listed = new Set(['daily/2026-10-12/index.html', 'daily/2026-10-13/index.html']);
  assertStillDeployed(['daily/2026-10-13/index.html'], (k) => listed.has(k), 'editions are');
  assert.throws(
    () => assertStillDeployed(['daily/2026-10-13/index.html', 'daily/2026-10-01/index.html'], (k) => listed.has(k), 'previously published editions are'),
    /1 previously published editions are missing from the OSS listing .*daily\/2026-10-01.*Refusing to publish/,
  );
});


test('only uploaded portal URLs receive a fallback, including bare-only and index-only copies', () => {
  const routes = retiredPortalRoutes(['topics', 'topics/index.html', 'topics/tag-abc/index.html', 'pricing',
    'lab/index.html', 'search', 'subjects/x/index.html', 'topics/folder/img.svg', 'topics/../people', 'daily/2026-12-14']);
  assert.deepEqual(Object.fromEntries(routes), {
    'topics/index.html': '/daily', 'topics/tag-abc/index.html': '/daily', 'pricing/index.html': '/',
    'lab/index.html': '/about', 'search/index.html': '/history',
  });
  assert.equal(retiredPortalRoutes([]).size, 0);
});

test('daily article sitemap reconciliation drops replaced built-edition entries while keeping untouched and surviving ones', () => {
  const SITE = 'https://www.amazingindex.com';
  const previous = [
    { url: `${SITE}/article/untouched`, lastmod: '2026-12-14' },
    { url: `${SITE}/article/kept`, lastmod: '2026-12-15' },
    { url: `${SITE}/article/replaced`, lastmod: '2026-12-15' },
    { url: `${SITE}/article/moved-back`, lastmod: '2026-12-15' },
  ];
  const builtDates = new Set(['2026-12-16', '2026-12-15']);
  const currentRoutePids = new Set(['kept', 'brand-new']);
  const { kept, recheck } = partitionPreviousArticleEntries(previous, builtDates, currentRoutePids, SITE);
  assert.deepEqual(Object.fromEntries(kept), { untouched: '2026-12-14', kept: '2026-12-15' });
  assert.deepEqual(recheck, ['replaced', 'moved-back']);

  const articleYears = new Map([
    ['2026', kept],
    ['2025', new Map([['promoted', '2025-12-31']])],
  ]);
  applyArticleRoutes(articleYears, [
    // moved-back still belongs to 2025-12-30; replaced is absent so it stays dropped.
    { processed_item_id: 'moved-back', snapshot_date: '2025-12-30' },
    { processed_item_id: 'kept', snapshot_date: '2026-12-15' },
    { processed_item_id: 'brand-new', snapshot_date: '2026-12-16' },
    { processed_item_id: 'promoted', snapshot_date: '2026-12-16' },
  ]);
  assert.deepEqual(Object.fromEntries(articleYears.get('2026')), {
    untouched: '2026-12-14',
    kept: '2026-12-15',
    'brand-new': '2026-12-16',
    promoted: '2026-12-16',
  });
  assert.deepEqual(Object.fromEntries(articleYears.get('2025')), {
    'moved-back': '2025-12-30',
  });
});
