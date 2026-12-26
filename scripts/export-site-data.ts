// Generates everything the site serves besides the Astro-built pages:
//   data/summary.json  edition freshness ledger
//   sitemap*.xml       database data, limited to pages that are deployed
//   rss.xml            the homepage's edition (or curated indexable articles)
//   subjects/…         noindex pages that send readers of the retired 专题 URLs on to 人物
//
// Weekly Intelligence lives entirely on `/` with no per-day `/daily/*` or `/history` HTML pages.
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createBuildClient } from '../src/lib/supabase.ts';
import * as q from '../src/lib/queries.ts';
import { indexScoreRows } from '../src/lib/archive.ts';
import { editionRecord, type EditionRecord } from '../src/lib/edition-ledger.ts';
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
  articleKey,
  assertStillDeployed,
  parseDataFile,
  partitionPreviousArticleEntries,
  retiredSubjectPage,
  retiredPage,
  retiredPortalRoutes,
  summaryJson,
  type SummaryJson,
} from '../src/lib/site-export.ts';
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

const db = createBuildClient(process.env.SUPABASE_URL, process.env.SUPABASE_BUILD_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
if (mode === 'daily' && !args.inventory) throw new Error('A daily export needs --inventory to know which pages are deployed');
const inventory = args.inventory ? await readInventory(args.inventory) : new Map<string, string | null>();

if (!(await isFile(path.join(dist, 'index.html')))) {
  throw new Error(`Homepage index.html not found in ${dist}`);
}
const latestDate = await q.getLatestDate(db);
if (!latestDate) throw new Error('No edition dates found in database');

const envDates = (process.env.BUILD_DATES || '')
  .split(',')
  .map((d) => d.trim())
  .filter((d) => DATE.test(d))
  .sort(byNewest);
const built = mode === 'daily'
  ? (envDates.length > 0 ? envDates : [latestDate])
  : await q.getAllDates(db);
const homeDate = latestDate;

const itemsCache = new Map<string, ReturnType<typeof q.getItemsByDate>>();
const itemsOf = (date: string) => {
  if (!itemsCache.has(date)) itemsCache.set(date, q.getItemsByDate(db, date));
  return itemsCache.get(date)!;
};

// ─── Edition summary ledger ─────────────────────────
const previous = (rel: string) => (args.previous ? readIfExists(path.join(args.previous, rel)) : Promise.resolve(null));
const previousSummary = mode === 'daily' ? parseDataFile<SummaryJson>(await previous('data/summary.json'), 'summary.json') : null;

let summary: SummaryJson;

function indexToRecords(rows: q.ScoreRow[]): EditionRecord[] {
  return [...indexScoreRows(rows)].map(([date, dayRows]) => editionRecord(date, dayRows));
}

const deployedKeys = new Set(inventory.keys());
for (const pid of await readdir(path.join(dist, 'article')).catch(() => [])) deployedKeys.add(articleKey(pid));
const isListed = (key: string) => deployedKeys.has(key);

if (previousSummary) {
  const updates = indexToRecords(await q.getScoreRowsForDates(db, built));
  const editions = new Map(previousSummary.editions.map((e) => [e.date, e]));
  for (const r of updates) editions.set(r.date, { date: r.date, score: r.score, count: r.count });
  summary = summaryJson([...editions.values()]);
  log(`incremental: ${updates.length} edition record(s); ${summary.editions.length} editions tracked`);
} else {
  const allRows = await q.getScoreRows(db);
  const records = indexToRecords(allRows);
  summary = summaryJson(records);
  log(`${mode === 'daily' ? 'bootstrap' : 'full'}: ${records.length} editions from the database`);
}
if (summary.latest_date !== homeDate) throw new Error(`Newest published edition ${summary.latest_date} is not the newest built one ${homeDate}`);

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await write('data/summary.json', json(summary));

const seoRoutes = loadSeoArticleRoutes();
if (seoRoutes.retire_unlisted_articles) {
  const keptItems = await q.getItemsByIds(db, curatedHomeArticleIds(seoRoutes));
  const curatedHomeItems = selectDailyItems(keptItems).slice(0, CURATED_HOME_LIMIT);
  await write('rss.xml', renderRss(curatedHomeItems, homeDate));
} else {
  await write('rss.xml', renderRss(await itemsOf(homeDate), homeDate));
}

// ─── People, and the retired 专题 pages ─────────────
const peopleSnapshots = await q.getPeopleSnapshots(db);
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

let portalRedirects = 0;
for (const [key, target] of retiredPortalRoutes(inventory.keys())) {
  const sectionIndex = path.join(dist, key.split('/')[0], 'index.html');
  if (await isFile(sectionIndex) || await isFile(path.join(dist, key))) continue;
  await write(key, retiredPage(target, SITE_URL, '返回原栏目', '网站已恢复原栏目。'));
  portalRedirects++;
}
if (portalRedirects) log(`redirected ${portalRedirects} withdrawn portal page(s)`);

// ─── Sitemaps ───────────────────────────────────────
const publishedDates = summary.editions.map((e) => e.date);
const publishedDateSet = new Set(publishedDates);
const allYears = [...new Set(publishedDates.map((d) => d.slice(0, 4)))].sort(byNewest);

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
await write('sitemap.xml', renderSitemapIndex(getSitemapIndexEntries(publishedDates, sitemapYears)));
await write('sitemap-pages.xml', renderUrlset(getPagesSitemapEntries([], indexedPeople, { includeDailyIndex: false })));

log(`mode=${mode} built=${built.length} published_editions=${publishedDates.length} people=${indexedPeople.length} retired_subjects=${retired} article_years=${[...articleYears.keys()].join(',')} articles=${articleCount} seo_routes=${seoRoutes.active ? 'active' : 'inactive'} in ${Math.round(performance.now() - started)}ms`);
