// Build-time data access for Astro pages: memoized wrappers around the shared
// queries (queries.ts). Only the homepage, edition, article and
// /feed pages read the database at build time; everything else is published
// by the export.
import { getSupabase } from './supabase';
import { deployedEditionDates, isBlogBuild, isDailyBuild, isFeedBuild, scopeDatesFromEnv } from './build-scope';
import * as q from './queries.ts';
import { fetchPublishedBlogPosts, mergePublishedBlogPosts } from './blog-data.ts';
import { getEditorialBlogPosts } from './blog-editorial.ts';
import { getFeedPosts, getOverviewPosts } from './feed.ts';
import { applyCreatorSettings, feedAuthorProfiles, type CreatorSetting } from './feed-authors.ts';
import { curatedHomeArticleIds, isArticleIndexable, loadSeoArticleRoutes } from './seo-routes.mjs';
import type { DailyArchive, DailyTopicReport } from './types';

export type { ArticleRouteItem } from './queries.ts';
export type { StaticBlogPost } from './blog-data.ts';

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
export const getFeedProfiles = () => memo('feed-profiles', async () => {
  const profiles = feedAuthorProfiles(await getPeopleSnapshots());
  // Fetch visibility independently of collection. A paused creator can retain a public archive.
  const settings: CreatorSetting[] = [];
  for (;;) {
    const { data, error } = await db().from('octp_feed_creators')
      .select('creator_key,platform,account,name,tag,category,visible,followers_count')
      .order('creator_key').range(settings.length, settings.length + 199);
    if (error) throw new Error('Failed to read creator visibility: ' + error.message);
    settings.push(...(data ?? []));
    if (!data || data.length < 200) break;
  }
  if (!settings.length) throw new Error('Empty creator registry. Keeping the previous feed.');
  return applyCreatorSettings(profiles, settings);
});

// ─── 博客 ───────────────────────────────────────────

/** Every published blog post (Supabase public.blog_posts + editorial SSG posts), newest update first. */
export const getPublishedBlogPosts = () => memo('blogPosts', async () => {
  // Fixture-driven tests set AHA_DISABLE_EDITORIAL_BLOG=1 to isolate DB posts.
  const editorial = (import.meta.env.AHA_DISABLE_EDITORIAL_BLOG ?? process.env.AHA_DISABLE_EDITORIAL_BLOG) === '1'
    ? [] : getEditorialBlogPosts();
  const hasDb = Boolean(
    (import.meta.env.SUPABASE_URL ?? process.env.SUPABASE_URL) &&
    (import.meta.env.SUPABASE_BUILD_KEY || process.env.SUPABASE_BUILD_KEY ||
      import.meta.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY),
  );
  if (import.meta.env.DEV && !hasDb) return mergePublishedBlogPosts([], editorial);
  const dbPosts = await fetchPublishedBlogPosts(db());
  return mergePublishedBlogPosts(dbPosts, editorial);
});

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
export const getTopicReportsByDate = (date: string): Promise<DailyTopicReport[]> =>
  memo(`topicReports:${date}`, () => q.getTopicReportsByDate(db(), date));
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
export const getPublishedArticleIds = () => memo('publishedArticleIds', async () => {
  const routes = loadSeoArticleRoutes();
  if (routes.retire_unlisted_articles) {
    const indexable = curatedHomeArticleIds(routes);
    if (indexable.length === 0) return new Set<string>();
    return new Set((await q.getArticleRouteItemsFor(db(), indexable)).map(row => row.processed_item_id));
  }
  return new Set(
    (await getAllArticleRouteItems())
      .map(row => row.processed_item_id)
      .filter(pid => isArticleIndexable(pid, routes)),
  );
});
export const getArticleRouteItemsFor = (pids: string[]) => q.getArticleRouteItemsFor(db(), pids);
export const getItemsByIds = (pids: string[]) => memo(`itemsByIds:${pids.join(',')}`, () => q.getItemsByIds(db(), pids));
export const getLatestDailyArchive = () => memo('latestDailyArchive', () => q.getLatestDailyArchive(db()));
export const getDailyArchiveByDate = (date: string): Promise<DailyArchive | null> => q.getDailyArchiveByDate(db(), date);

/**
 * Edition dates this build renders pages for, newest first: every edition in
 * a full build; BUILD_DATES (or the newest two editions) in a daily build;
 * none in a feed or blog build.
 */
export const getBuildDates = () => memo('buildDates', async (): Promise<string[]> => {
  if (!isDailyBuild()) return getAllDates();
  if (isFeedBuild() || isBlogBuild()) return [];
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
