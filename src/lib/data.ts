// Build-time data access for Astro pages: memoized wrappers around the shared
// queries (queries.ts). Only the homepage, edition, article and
// /feed pages read the database at build time; everything else is published
// by the export.
import { getSupabase } from './supabase';
import { readFile } from 'node:fs/promises';
import { articlesWithChangedTopicLinks, topicCatalog } from './topics';
import { parseUrlset, SITE_URL } from './sitemap';
import { deployedKeys, deployedEditionDates, isDailyBuild, isFeedBuild, scopeDatesFromEnv } from './build-scope';
import * as q from './queries.ts';
import { getFeedPosts, getOverviewPosts } from './feed.ts';
import { feedAuthorProfiles } from './feed-authors.ts';
import type { DailyArchive } from './types';

export type { ArticleRouteItem } from './queries.ts';

// ─── Build-time memo cache ──────────────────────────
const cache = new Map<string, Promise<unknown>>();

function memo<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) {
    const pending = fn();
    // A failed read is retried by the next caller instead of being cached.
    pending.catch(() => cache.delete(key));
    cache.set(key, pending);
  }
  return cache.get(key) as Promise<T>;
}

const db = () => getSupabase();

// ─── 动态 ───────────────────────────────────────────

/** Posts from the latest batch for the people pages. */
export const getFeed = () => memo('feed', async () => getFeedPosts(db(), await getFeedProfiles()));
export const getFeedOverview = () => memo('feed-overview', async () => getOverviewPosts(db(), Date.now(), await getFeedProfiles()));
export const getFeedProfiles = () => memo('feed-profiles', async () => feedAuthorProfiles(await getPeopleSnapshots()));

// ─── 人物 ───────────────────────────────────────────

/** Every published person's snapshot (people_snapshots, synced from the Aliyun database). */
export const getPeopleSnapshots = () => memo('people', () => q.getPeopleSnapshots(db()));
/** When the Aliyun people sync job last reached this database. */
export const getPeopleSyncSeenAt = () => memo('peopleSync', () => q.getPeopleSyncSeenAt(db()));

// ─── Daily editions ─────────────────────────────────

export const getLatestDate = () => memo('latestDate', () => q.getLatestDate(db()));
export const getAllDates = () => memo('allDates', () => q.getAllDates(db()));
export const getArticleItems = (date: string) => memo(`articleItems:${date}`, () => q.getItemsByDate(db(), date, true));
export const getItemsByDate = (date: string) => memo(`itemsByDate:${date}`, () => q.getItemsByDate(db(), date));
export const getNeighborDates = (date: string) => memo(`neighbors:${date}`, async () => {
  if (!isDailyBuild()) {
    // A full build has every date in hand (newest first); no extra queries.
    const all = await getAllDates();
    const i = all.indexOf(date);
    if (i >= 0) return { prev: all[i + 1] ?? null, next: i > 0 ? all[i - 1] : null };
  }
  return q.getNeighborDates(db(), date);
});
export const getAllArticleRouteItems = () => memo('allArticleRouteItems', () => q.getTopicArticleRows(db()));
export const getPublishedArticleIds = () => memo('publishedArticleIds', async () =>
  new Set((await getAllArticleRouteItems()).map(row => row.processed_item_id)),
);
export const getLatestDailyArchive = () => memo('latestDailyArchive', () => q.getLatestDailyArchive(db()));
export const getDailyArchiveByDate = (date: string): Promise<DailyArchive | null> => q.getDailyArchiveByDate(db(), date);

/**
 * Edition dates this build renders pages for, newest first: every edition in
 * a full build; BUILD_DATES (or the newest two editions) in a daily build;
 * none in a feed build.
 */
export const getBuildDates = () => memo('buildDates', async (): Promise<string[]> => {
  if (!isDailyBuild()) return getAllDates();
  if (isFeedBuild()) return [];
  const explicit = scopeDatesFromEnv();
  if (explicit.length > 0) return explicit;
  const latest = await getLatestDate();
  if (!latest) return [];
  const { prev } = await getNeighborDates(latest);
  return prev ? [latest, prev] : [latest];
});

export const getTopicCatalog = () => memo('topics', async () => {
  if (isFeedBuild()) return topicCatalog([]);
  const rows = await getAllArticleRouteItems();
  const inventory = isDailyBuild() ? deployedKeys() : null;
  if (!inventory) return topicCatalog(rows);
  const dates = new Set(await getBuildDates());
  return topicCatalog(rows.filter(r => dates.has(r.snapshot_date) || inventory.has('article/' + r.processed_item_id + '/index.html')));
});

export const getArticleBuildRoutes = () => memo('articleBuildRoutes', async () => {
  const { articles, topics } = await getTopicCatalog();
  if (!isDailyBuild()) return articles;
  const dates = new Set(await getBuildDates());
  const sitemap = process.env.PREVIOUS_TOPICS_SITEMAP;
  const inScope = articles.filter(a => dates.has(a.snapshot_date));
  if (!sitemap || isFeedBuild()) return inScope;
  let previous: Set<string>;
  const prefix = SITE_URL + '/topics/';
  try {
    const xml = await readFile(sitemap, 'utf8');
    previous = new Set(parseUrlset(xml).map(e => e.url).filter(url => url.startsWith(prefix)).map(url => url.slice(prefix.length)));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    // If an existing sitemap could not be downloaded, rebuild all published article links.
    if (deployedKeys()?.has('sitemap-topics.xml')) return articles;
    previous = new Set();
  }
  return [...inScope, ...articlesWithChangedTopicLinks(articles, topics, previous).filter(a => !dates.has(a.snapshot_date))];
});

export const getPublicEditionDates = () => memo('publicEditionDates', async () => {
  if (isFeedBuild()) return [];
  const dates = await getAllDates();
  const existing = isDailyBuild() ? deployedEditionDates() : null;
  if (!existing) return dates;
  const building = new Set(await getBuildDates());
  return dates.filter(d => building.has(d) || existing.has(d));
});

/** How far back 上一期 looks for a published edition before it is left out. */
const PREVIOUS_LOOKBACK = 30;

/**
 * The edition 上一期 links to: the nearest earlier edition whose page is on
 * the bucket or built by this run, so the link never points at a page that is
 * not there (an edition missing from OSS is skipped). Null if there is none
 * within PREVIOUS_LOOKBACK editions.
 */
export const getPreviousPublished = (date: string) => memo(`previousPublished:${date}`, async (): Promise<string | null> => {
  const deployed = deployedEditionDates();
  const built = new Set(await getBuildDates());
  const published = (d: string) => built.has(d) || deployed === null || deployed.has(d);
  let cursor = date;
  for (let i = 0; i < PREVIOUS_LOOKBACK; i++) {
    const { prev } = await getNeighborDates(cursor);
    if (!prev) return null;
    if (published(prev)) return prev;
    cursor = prev;
  }
  return null;
});
