// Build-time data access for Astro pages: memoized wrappers around the shared
// queries (queries.ts). Only the homepage, edition, article and
// /feed pages read the database at build time; everything else is published
// by the export.
import { getSupabase } from './supabase';
import { deployedEditionDates, isDailyBuild, isFeedBuild, scopeDatesFromEnv } from './build-scope';
import * as q from './queries.ts';
import { validBreak } from './daily-break';
import { getFeedPosts } from './feed.ts';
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

/** The 24 hours of the feed up to its newest post. */
export const getFeed = () => memo('feed', () => getFeedPosts(db()));

export const getDailyBreak = () => memo('daily-break', async () => {
  const {data,error} = await db().rpc('sync_today_break');
  // A pre-migration database can serve the ordinary feed. A failed read on the
  // hourly publisher must preserve the last successfully published page.
  if (error?.code === 'PGRST202') return null;
  if (error && isFeedBuild()) throw new Error('Daily break read failed: ' + error.message);
  if (error) { console.warn('[daily-break]', error.message); return null; }
  if (data && !validBreak(data)) throw new Error('Invalid daily break payload');
  return validBreak(data) ? data : null;
});

// ─── 人物 ───────────────────────────────────────────

/** Every published person's snapshot (people_snapshots, synced from the Aliyun database). */
export const getPeopleSnapshots = () => memo('people', () => q.getPeopleSnapshots(db()));
/** When the Aliyun people sync job last reached this database. */
export const getPeopleSyncSeenAt = () => memo('peopleSync', () => q.getPeopleSyncSeenAt(db()));

// ─── Daily editions ─────────────────────────────────

export const getLatestDate = () => memo('latestDate', () => q.getLatestDate(db()));
export const getAllDates = () => memo('allDates', () => q.getAllDates(db()));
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
export const getAllArticleRouteItems = () => memo('allArticleRouteItems', () => q.getAllArticleRouteItems(db()));
export const getArticleRouteItemsFor = (pids: string[]) => q.getArticleRouteItemsFor(db(), pids);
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
