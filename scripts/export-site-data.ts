// Generates everything the site serves besides the Astro-built pages:
//   data/*.json        archive, history and sidebar data for client-rendered pages
//   sitemap*.xml       database data, limited to pages that are deployed
//   rss.xml            the homepage's edition
//   daily/, daily/<YYYY-MM>/   the archive pages, rendered from the archive data
//   subjects/…         noindex pages that send readers of the retired 专题 URLs on to 人物
//
// node --experimental-strip-types scripts/export-site-data.ts --dist dist --out export \
//   --mode daily|full --inventory .deploy/remote.json [--previous .deploy/previous]
//
// "Deployed" means on the bucket (--inventory, listed at the start of the run)
// or built by this run (--dist): nothing published here points at a page that
// is not there.
//
// A daily export is incremental. The archive data is a ledger of one record
// per edition (src/lib/edition-ledger.ts): it recomputes the records of the
// editions this run built and merges them into the published summary.json,
// archive/index.json and the affected month files (--previous holds copies
// of those, fetched from OSS). Only when there is no previous summary does it
// read every edition once (bootstrap). Article sitemaps are regenerated for the years of the
// built editions only. A full export recomputes everything from the database.
// Writes only to --out.
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createBuildClient } from '../src/lib/supabase.ts';
import * as q from '../src/lib/queries.ts';
import { indexScoreRows } from '../src/lib/archive.ts';
import { editionRecord, mergeRecords, monthlyArchive, type EditionRecord } from '../src/lib/edition-ledger.ts';
import { isWritten, peopleFromRows, retiredSubjectTarget } from '../src/lib/people.ts';
import { rowsFromSnapshots } from '../src/lib/people-snapshots.ts';
import { splitPeopleSnapshots } from '../src/lib/life-grid.ts';
import {
  getArticleSitemapEntriesForYear,
  getArticleSitemapPath,
  getPagesSitemapEntries,
  getSitemapIndexEntries,
  parseUrlset,
  renderRss,
  SITE_URL,
  renderSitemapIndex,
  renderUrlset,
  uniqueArticleItems,
} from '../src/lib/sitemap.ts';
import {
  applyArticleRoutes,
  archiveIndexJson,
  archiveMonthJson,
  articleKey,
  assertStillDeployed,
  editionKey,
  fillShell,
  fillSlots,
  historyJson,
  monthShellMeta,
  parseDataFile,
  partitionPreviousArticleEntries,
  retiredSubjectPage,
  retiredPage,
  retiredPortalRoutes,
  summaryJson,
  type ArchiveIndexJson,
  type ArchiveMonthJson,
  type SummaryJson,
  yearShellMeta,
} from '../src/lib/site-export.ts';
import {
  esc,
  monthLabel,
  renderDistribution,
  renderGlobalStats,
  renderMonthCount,
  renderMonthGrid,
  renderMonthIndex,
  renderMonthNav,
  renderMonthWeeks,
  renderYearRail,
} from '../src/lib/archive-render.ts';
import type { MonthlyArchive } from '../src/lib/types.ts';
import { selectDailyItems } from '../src/lib/daily-items.ts';
import { CURATED_HOME_LIMIT, curatedHomeArticleIds, isArticleIndexable, loadSeoArticleRoutes } from '../src/lib/seo-routes.mjs';
import { readInventory } from './lib/inventory.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const { values: args } = parseArgs({
  options: {
    dist: { type: 'string', default: 'dist' },
    out: { type: 'string', default: 'export' },
    mode: { type: 'string', default: 'full' },
    inventory: { type: 'string' },
    previous: { type: 'string' },
  },
});
const mode = args.mode === 'daily' ? 'daily' : 'full';
const dist = path.resolve(args.dist!);
const out = path.resolve(args.out!);
const log = (message: string) => console.info(`[export] ${message}`);
const started = performance.now();

async function readIfExists(file: string): Promise<string | null> {
  return readFile(file, 'utf8').catch((error) => (error.code === 'ENOENT' ? null : Promise.reject(error)));
}
async function isFile(file: string) {
  return Boolean((await stat(file).catch(() => null))?.isFile());
}
async function write(rel: string, content: string) {
  const file = path.join(out, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}
const json = (value: unknown) => JSON.stringify(value);
const byNewest = (a: string, b: string) => b.localeCompare(a);

/** Edition dates whose pages this run built, newest first. */
async function builtDates(): Promise<string[]> {
  const entries = await readdir(path.join(dist, 'daily'), { withFileTypes: true }).catch(() => []);
  const dates: string[] = [];
  for (const entry of entries) {
    if (entry.isDirectory() && DATE.test(entry.name) && await isFile(path.join(dist, 'daily', entry.name, 'index.html'))) dates.push(entry.name);
  }
  return dates.sort(byNewest);
}

const db = createBuildClient(process.env.SUPABASE_URL, process.env.SUPABASE_BUILD_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
if (mode === 'daily' && !args.inventory) throw new Error('A daily export needs --inventory to know which pages are deployed');
const inventory = args.inventory ? await readInventory(args.inventory) : new Map<string, string | null>();

const built = await builtDates();
if (built.length === 0) throw new Error(`No edition pages found in ${dist}/daily`);
const homeDate = built[0];

const itemsCache = new Map<string, ReturnType<typeof q.getItemsByDate>>();
const itemsOf = (date: string) => {
  if (!itemsCache.has(date)) itemsCache.set(date, q.getItemsByDate(db, date));
  return itemsCache.get(date)!;
};

// ─── Archive ledger ─────────────────────────────────
const previous = (rel: string) => (args.previous ? readIfExists(path.join(args.previous, rel)) : Promise.resolve(null));
const previousSummary = mode === 'daily' ? parseDataFile<SummaryJson>(await previous('data/summary.json'), 'summary.json') : null;

let records: EditionRecord[];       // records of the months this export writes
let monthsToWrite: string[];
let summary: SummaryJson;
let monthSummaries: MonthlyArchive[];

function indexToRecords(rows: q.ScoreRow[]): EditionRecord[] {
  return [...indexScoreRows(rows)].map(([date, dayRows]) => editionRecord(date, dayRows));
}


// Every page any existing file lists must still be there: listed in the
// inventory or built now. Nothing is silently dropped from published data.
const deployedKeys = new Set(inventory.keys());
for (const date of built) deployedKeys.add(editionKey(date));
for (const pid of await readdir(path.join(dist, 'article')).catch(() => [])) deployedKeys.add(articleKey(pid));
const isListed = (key: string) => deployedKeys.has(key);

if (previousSummary) {
  // Incremental: the built editions, merged into what is published.
  assertStillDeployed(previousSummary.editions.map((e) => editionKey(e.date)), isListed, 'previously published editions are');
  const updates = indexToRecords(await q.getScoreRowsForDates(db, built));
  monthsToWrite = [...new Set(updates.map((r) => r.date.slice(0, 7)))].sort(byNewest);
  records = [];
  for (const month of monthsToWrite) {
    const previousMonth = parseDataFile<ArchiveMonthJson>(await previous(`data/archive/${month}.json`), `archive/${month}.json`);
    let base = previousMonth?.records ?? [];
    if (!previousMonth) {
      // No published month file yet: read that month's other editions once.
      const others = previousSummary.editions.filter((e) => e.date.startsWith(month) && !built.includes(e.date)).map((e) => e.date);
      base = indexToRecords(await q.getScoreRowsForDates(db, others));
    }
    assertStillDeployed(base.map((r) => editionKey(r.date)), isListed, `editions in archive/${month}.json are`);
    records.push(...mergeRecords(base.filter((r) => r.date.startsWith(month)), updates.filter((r) => r.date.startsWith(month))));
  }
  const editions = new Map(previousSummary.editions.map((e) => [e.date, e]));
  for (const r of updates) editions.set(r.date, { date: r.date, score: r.score, count: r.count });
  summary = summaryJson([...editions.values()]);
  const previousIndex = parseDataFile<ArchiveIndexJson>(await previous('data/archive/index.json'), 'archive/index.json');
  const months = new Map((previousIndex?.years ?? []).flatMap((y) => y.months).map((m) => [m.month.slice(0, 7), m]));
  for (const month of monthsToWrite) months.set(month, monthlyArchive(month, records.filter((r) => r.date.startsWith(month))));
  monthSummaries = [...months.values()];
  log(`incremental: ${updates.length} edition record(s) into ${monthsToWrite.join(', ')}; ${summary.editions.length} editions published`);
} else {
  // Full export, or the first daily export: every edition, read once. Every
  // database edition must have a page; a daily run that finds one missing
  // stops (a backfill run builds it), rather than leaving it out.
  const allRows = await q.getScoreRows(db);
  records = indexToRecords(allRows);
  assertStillDeployed(records.map((r) => editionKey(r.date)), isListed, 'database editions are');
  monthsToWrite = [...new Set(records.map((r) => r.date.slice(0, 7)))].sort(byNewest);
  summary = summaryJson(records);
  monthSummaries = monthsToWrite.map((month) => monthlyArchive(month, records.filter((r) => r.date.startsWith(month))));
  log(`${mode === 'daily' ? 'bootstrap' : 'full'}: ${records.length} editions from the database`);
}
if (summary.latest_date !== homeDate) throw new Error(`Newest published edition ${summary.latest_date} is not the newest built one ${homeDate}`);

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await write('data/summary.json', json(summary));
await write('data/archive/index.json', json(archiveIndexJson(monthSummaries, summary)));
for (const month of monthsToWrite) await write(`data/archive/${month}.json`, json(archiveMonthJson(month, records.filter((r) => r.date.startsWith(month)))));

const seoRoutes = loadSeoArticleRoutes();
if (seoRoutes.retire_unlisted_articles) {
  const keptItems = await q.getItemsByIds(db, curatedHomeArticleIds(seoRoutes));
  const curatedHomeItems = selectDailyItems(keptItems).slice(0, CURATED_HOME_LIMIT);
  await write('data/history.json', json(historyJson(keptItems)));
  await write('rss.xml', renderRss(curatedHomeItems, homeDate));
} else {
  const historyItems = [];
  for (const { date } of summary.editions.slice(0, 5)) historyItems.push(...await itemsOf(date));
  await write('data/history.json', json(historyJson(historyItems)));
  await write('rss.xml', renderRss(await itemsOf(homeDate), homeDate));
}

// ─── People, and the retired 专题 pages ─────────────
// Astro builds the people pages from the people snapshots; here the
// life-grid pages and the written classic ones (the others are noindex) go
// into the sitemap, and every /subjects page still on the bucket is replaced
// by a noindex page that sends readers to the person who took the subject
// over, or to the people directory.
const peopleSnapshots = await q.getPeopleSnapshots(db);
// Problems are reported by the build, which reads the same rows.
const { grids: gridSnapshots, legacy: legacySnapshots } = splitPeopleSnapshots(peopleSnapshots);
const peopleTables = rowsFromSnapshots(legacySnapshots);
const people = peopleFromRows(peopleTables.people, peopleTables.profiles);
const indexedPeople: { slug: string; updated_at: string }[] = [];
const indexable = [
  ...gridSnapshots.map((s) => ({ slug: s.slug, updated_at: String(s.payload.person?.updated_at ?? s.synced_at).slice(0, 10) })),
  ...people.filter(isWritten),
];
for (const person of indexable) {
  const key = `people/${person.slug}/index.html`;
  if (inventory.has(key) || await isFile(path.join(dist, key))) indexedPeople.push(person);
}
let retired = 0;
for (const key of inventory.keys()) {
  const match = key.match(/^subjects\/(?:([^/]+)\/)?index\.html$/);
  if (!match) continue;
  await write(key, retiredSubjectPage(retiredSubjectTarget(match[1] ?? null, people), SITE_URL));
  retired += 1;
}
log(`people: ${people.length + gridSnapshots.length} published (${gridSnapshots.length} life grid), ${indexedPeople.length} in the sitemap; ${retired} retired subject page(s) redirected`);

// Old HTML survives a normal OSS upload. A reintroduced, actively built
// section owns its own URLs again, including details omitted by daily builds.
let portalRedirects = 0;
for (const [key, target] of retiredPortalRoutes(inventory.keys())) {
  const sectionIndex = path.join(dist, key.split('/')[0], 'index.html');
  if (await isFile(sectionIndex) || await isFile(path.join(dist, key))) continue;
  await write(key, retiredPage(target, SITE_URL, '返回原栏目', '网站已恢复原栏目。'));
  portalRedirects++;
}
if (portalRedirects) log(`redirected ${portalRedirects} withdrawn portal page(s)`);

// ─── Archive pages, rendered into the HTML ──────────
// /daily and every /daily/<YYYY-MM> are written on every run, daily and full,
// with their content in the page (crawlers and readers without JavaScript see
// the links). Unchanged copies are not uploaded again. A daily run renders
// the months it did not touch from their published files (run-deploy.sh
// fetches every month file into --previous); a month file it cannot read is
// recomputed from the database and published again.
const publishedMonths = [...new Set(summary.editions.map((e) => e.date.slice(0, 7)))].sort(byNewest);
const latest = summary.latest_date!;
const now = { year: Number(latest.slice(0, 4)), month: Number(latest.slice(5, 7)) };
const archiveIndex = archiveIndexJson(monthSummaries, summary);
const globalStatsHtml = renderGlobalStats(summary.stats);

async function monthData(month: string): Promise<ArchiveMonthJson> {
  if (monthsToWrite.includes(month)) return archiveMonthJson(month, records.filter((r) => r.date.startsWith(month)));
  const published = parseDataFile<ArchiveMonthJson>(await previous(`data/archive/${month}.json`), `archive/${month}.json`);
  if (published) return published;
  log(`archive/${month}.json not fetched: recomputing it from the database`);
  const dates = summary.editions.filter((e) => e.date.startsWith(month)).map((e) => e.date);
  const recomputed = archiveMonthJson(month, indexToRecords(await q.getScoreRowsForDates(db, dates)));
  await write(`data/archive/${month}.json`, json(recomputed));
  return recomputed;
}

const monthShell = await readFile(path.join(dist, 'shell/daily-month/index.html'), 'utf8');
for (const month of publishedMonths) {
  const data = await monthData(month);
  const label = monthLabel(month);
  await write(`daily/${month}/index.html`, fillSlots(fillShell(monthShell, monthShellMeta(month)), {
    'month-crumb': esc(label),
    'month-title': esc(label),
    'month-count': renderMonthCount(data),
    weeks: renderMonthWeeks(data),
    'month-nav': renderMonthNav(month, publishedMonths),
    'global-stats': globalStatsHtml,
  }));
}

const yearShell = await readFile(path.join(dist, 'shell/daily-year/index.html'), 'utf8');
const newestYear = archiveIndex.years[0];
await write('daily/index.html', fillSlots(fillShell(yearShell, yearShellMeta()), {
  'year-rail': renderYearRail(archiveIndex.years.map((y) => y.year), newestYear.year),
  'month-grid': renderMonthGrid(newestYear.year, newestYear.months, now),
  'month-index': renderMonthIndex(archiveIndex.years.flatMap((y) => y.months)),
  'global-stats': globalStatsHtml,
  distribution: renderDistribution(newestYear.months),
}));
log(`archive pages: /daily and ${publishedMonths.length} month page(s) rendered`);

// ─── Sitemaps ───────────────────────────────────────
const publishedDates = summary.editions.map((e) => e.date);
const publishedDateSet = new Set(publishedDates);
const allYears = [...new Set(publishedDates.map((d) => d.slice(0, 4)))].sort(byNewest);

// pid → the date it is listed under, per year file this export writes.
const articleYears = new Map<string, Map<string, string>>();
const yearOf = (year: string) => {
  if (!articleYears.has(year)) articleYears.set(year, new Map());
  return articleYears.get(year)!;
};
async function addFromDatabase(year: string) {
  const inYear = uniqueArticleItems(
    (await q.getArticleRouteItemsBetween(db, `${year}-01-01`, `${year}-12-31`))
      .filter((item) => publishedDateSet.has(item.snapshot_date)),
  );
  const latestForEach = uniqueArticleItems(
    (await q.getArticleRouteItemsFor(db, inYear.map((item) => item.processed_item_id)))
      .filter((item) => publishedDateSet.has(item.snapshot_date)),
  );
  for (const item of latestForEach) {
    if (item.snapshot_date.slice(0, 4) === year && isListed(articleKey(item.processed_item_id))) {
      yearOf(year).set(item.processed_item_id, item.snapshot_date);
    }
  }
}

let sitemapYears: string[];
if (seoRoutes.retire_unlisted_articles) {
  const indexablePids = curatedHomeArticleIds(seoRoutes);
  const keptRoutes = indexablePids.length > 0
    ? uniqueArticleItems(await q.getArticleRouteItemsFor(db, indexablePids))
    : [];
  for (const item of keptRoutes) {
    if (isListed(articleKey(item.processed_item_id))) {
      yearOf(item.snapshot_date.slice(0, 4)).set(item.processed_item_id, item.snapshot_date);
    }
  }
  sitemapYears = [...articleYears.keys()].sort();
} else {
  if (mode === 'full') {
    for (const item of uniqueArticleItems(await q.getAllArticleRouteItems(db))) {
      if (isListed(articleKey(item.processed_item_id))) yearOf(item.snapshot_date.slice(0, 4)).set(item.processed_item_id, item.snapshot_date);
    }
  } else {
    // The articles this run built, each dated by the newest published edition it appears in.
    const builtPids = (await Promise.all(built.map((date) => q.getItemsByDate(db, date, true)))).flat().map((item) => item.processed_item_id);
    const builtSet = new Set(built);
    const routes = uniqueArticleItems(
      (await q.getArticleRouteItemsFor(db, builtPids)).filter((r) => publishedDateSet.has(r.snapshot_date)),
    ).filter((r) => builtSet.has(r.snapshot_date));
    const currentRoutePids = new Set(routes.map((r) => r.processed_item_id));
    const recheckPids = new Set<string>();

    const loadPreviousYear = async (year: string, reconcileBuilt: boolean) => {
      const published = await previous(getArticleSitemapPath(year).slice(1));
      if (published === null) {
        await addFromDatabase(year);
        log(`article sitemap ${year}: no published file, read from the database`);
        return;
      }
      const entries = parseUrlset(published);
      const { kept, recheck } = partitionPreviousArticleEntries(
        entries,
        reconcileBuilt ? builtSet : new Set(),
        reconcileBuilt ? currentRoutePids : new Set(),
        SITE_URL,
      );
      assertStillDeployed([...kept.keys()].map(articleKey), isListed, `articles in ${getArticleSitemapPath(year).slice(1)} are`);
      for (const [pid, lastmod] of kept) yearOf(year).set(pid, lastmod);
      for (const pid of recheck) recheckPids.add(pid);
    };

    for (const year of [...new Set(built.map((d) => d.slice(0, 4)))]) {
      await loadPreviousYear(year, true);
    }

    // Entries from rebuilt editions absent from `routes` were replaced in those
    // editions: keep them only if they still appear in another published edition.
    const remaining = recheckPids.size > 0
      ? uniqueArticleItems(
        (await q.getArticleRouteItemsFor(db, [...recheckPids])).filter((r) => publishedDateSet.has(r.snapshot_date)),
      )
      : [];
    if (remaining.length > 0) {
      assertStillDeployed(remaining.map((r) => articleKey(r.processed_item_id)), isListed, 'articles retained from rebuilt editions are');
      for (const year of [...new Set(remaining.map((r) => r.snapshot_date.slice(0, 4)))]) {
        if (!articleYears.has(year)) await loadPreviousYear(year, false);
      }
    }
    if (recheckPids.size > 0) {
      const dropped = recheckPids.size - remaining.length;
      log(`article sitemap reconcile: dropped ${dropped} replaced article(s), retained ${remaining.length} from other editions`);
    }

    applyArticleRoutes(articleYears, [...remaining, ...routes]);
  }
  // A year whose file is on neither the bucket nor this export: read it once.
  for (const year of allYears) {
    if (!articleYears.has(year) && !inventory.has(getArticleSitemapPath(year).slice(1))) await addFromDatabase(year);
  }
  if (seoRoutes.active) {
    for (const [year, entries] of articleYears) {
      for (const pid of [...entries.keys()]) {
        if (!isArticleIndexable(pid, seoRoutes)) entries.delete(pid);
      }
      if (entries.size === 0) articleYears.delete(year);
    }
  }
  sitemapYears = [...allYears].sort();
}
let articleCount = 0;
for (const [year, entries] of articleYears) {
  if (entries.size === 0) continue;
  const items = [...entries].map(([pid, date]) => ({ id: pid, processed_item_id: pid, snapshot_date: date }));
  articleCount += items.length;
  await write(getArticleSitemapPath(year), renderUrlset(getArticleSitemapEntriesForYear(items, year)));
}
const pageDates = seoRoutes.retire_daily_archives ? [] : publishedDates;
await write('sitemap.xml', renderSitemapIndex(getSitemapIndexEntries(publishedDates, sitemapYears)));
await write('sitemap-pages.xml', renderUrlset(getPagesSitemapEntries(pageDates, indexedPeople, { includeDailyIndex: !seoRoutes.retire_daily_archives })));

log(`mode=${mode} built=${built.length} published_editions=${publishedDates.length} months_written=${monthsToWrite.length} people=${indexedPeople.length} retired_subjects=${retired} article_years=${[...articleYears.keys()].join(',')} articles=${articleCount} seo_routes=${seoRoutes.active ? 'active' : 'inactive'} in ${Math.round(performance.now() - started)}ms`);
