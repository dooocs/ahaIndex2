// Database reads shared by the Astro build and scripts/export-site-data.ts.
// Every function takes the client as its first argument and imports nothing
// with side effects, so it runs under Vite and under plain Node
// (`node --experimental-strip-types`) alike.
import { guideForArticle } from '../data/articles/guides.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PersonRow, ProfileRow } from './people.ts';
import { rowsFromSnapshots, type SnapshotRow } from './people-snapshots.ts';
import { splitPeopleSnapshots } from './life-grid.ts';
import type {
  DailyArchive,
  ProcessedItem,
  TrackInfo,
} from './types.ts';
import {
  normalizeTopicReport,
  topicReportsToScoreRows,
  type DailyTopicReport,
} from './topic-reports.ts';

export type Db = SupabaseClient;

// Server-side views are mandatory. Never retry against the raw table.
const TABLE = 'published_edition_items';
const ARTICLES = 'published_display_items';
const TOPIC_REPORTS = 'published_daily_topic_reports';
const TOPIC_REPORT_COLUMNS = 'report_date, topic_id, topic_order, topic_title, topic_subtitle, stats_summary, featured_blueprints, watchlist_items, cluster_signals, updated_at';
/** Hosted Supabase returns at most this many rows per request. */
export const PAGE_SIZE = 1000;

type PageResult<T> = PromiseLike<{ data: T[] | null; error: any }>;

/** Offset pagination. The query must have a total order so pages do not overlap. */
export async function fetchAllRows<T>(createQuery: (from: number, to: number) => PageResult<T>): Promise<T[]> {
  const rows: T[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await createQuery(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }
  return rows;
}

export function chunkValues<T>(values: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < values.length; i += size) chunks.push(values.slice(i, i + size));
  return chunks;
}

export function isMissingRelationError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const err = error as { code?: string; message?: string; hint?: string };
  return Boolean(
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    err.message?.includes('schema cache') ||
    err.message?.includes('Could not find the table') ||
    err.hint?.includes('Perhaps you meant the table')
  );
}

// ─── Daily editions & Proposition reports ───────────

export async function getTopicReportsByDate(db: Db, date: string): Promise<DailyTopicReport[]> {
  try {
    const rows = await fetchAllRows<unknown>((from, to) =>
      db.from(TOPIC_REPORTS)
        .select(TOPIC_REPORT_COLUMNS)
        .eq('report_date', date)
        .order('topic_order', { ascending: true })
        .order('topic_id', { ascending: true })
        .range(from, to),
    );
    return rows.map(normalizeTopicReport).filter((r): r is DailyTopicReport => r !== null);
  } catch (error) {
    if (isMissingRelationError(error)) return [];
    throw error;
  }
}

export async function getTopicReportsForDates(db: Db, dates: string[]): Promise<DailyTopicReport[]> {
  if (dates.length === 0) return [];
  try {
    const rows = await fetchAllRows<unknown>((from, to) =>
      db.from(TOPIC_REPORTS)
        .select(TOPIC_REPORT_COLUMNS)
        .in('report_date', [...new Set(dates)])
        .order('report_date', { ascending: false })
        .order('topic_order', { ascending: true })
        .order('topic_id', { ascending: true })
        .range(from, to),
    );
    return rows.map(normalizeTopicReport).filter((r): r is DailyTopicReport => r !== null);
  } catch (error) {
    if (isMissingRelationError(error)) return [];
    throw error;
  }
}

export async function getAllTopicReports(db: Db): Promise<DailyTopicReport[]> {
  try {
    const rows = await fetchAllRows<unknown>((from, to) =>
      db.from(TOPIC_REPORTS)
        .select(TOPIC_REPORT_COLUMNS)
        .order('report_date', { ascending: false })
        .order('topic_order', { ascending: true })
        .order('topic_id', { ascending: true })
        .range(from, to),
    );
    return rows.map(normalizeTopicReport).filter((r): r is DailyTopicReport => r !== null);
  } catch (error) {
    if (isMissingRelationError(error)) return [];
    throw error;
  }
}

async function getLatestTopicReportDate(db: Db): Promise<string | null> {
  try {
    const { data, error } = await db.from(TOPIC_REPORTS).select('report_date').order('report_date', { ascending: false }).limit(1);
    if (error) {
      if (isMissingRelationError(error)) return null;
      throw error;
    }
    return (data?.[0] as { report_date?: string } | undefined)?.report_date ?? null;
  } catch (error) {
    if (isMissingRelationError(error)) return null;
    throw error;
  }
}

async function getAllTopicReportDates(db: Db): Promise<string[]> {
  try {
    const rows = await fetchAllRows<{ report_date: string }>((from, to) =>
      db.from(TOPIC_REPORTS)
        .select('report_date, topic_id')
        .order('report_date', { ascending: false })
        .order('topic_id', { ascending: true })
        .range(from, to),
    );
    return [...new Set(rows.map((r) => r.report_date))];
  } catch (error) {
    if (isMissingRelationError(error)) return [];
    throw error;
  }
}

export async function getLatestDate(db: Db): Promise<string | null> {
  const [{ data, error }, latestTopicDate] = await Promise.all([
    db.from(TABLE).select('snapshot_date').order('snapshot_date', { ascending: false }).limit(1),
    getLatestTopicReportDate(db),
  ]);
  if (error) throw error;
  const legacyDate = data?.[0]?.snapshot_date ?? null;
  if (!legacyDate) return latestTopicDate;
  if (!latestTopicDate) return legacyDate;
  return latestTopicDate > legacyDate ? latestTopicDate : legacyDate;
}

/** Every edition date, newest first. Unifies legacy editions and proposition topic reports. */
export async function getAllDates(db: Db): Promise<string[]> {
  const [data, topicDates] = await Promise.all([
    fetchAllRows<{ snapshot_date: string }>((from, to) =>
      db.from(TABLE)
        .select('snapshot_date, processed_item_id')
        .order('snapshot_date', { ascending: false })
        .order('processed_item_id', { ascending: true })
        .range(from, to),
    ),
    getAllTopicReportDates(db),
  ]);
  return [...new Set([...data.map((r) => r.snapshot_date), ...topicDates])].sort((a, b) => b.localeCompare(a));
}

// Apply the same byline and headline to the edition, detail and archive.
// Only rows already returned by the published views can receive an edit.
function withEditorialCopy<T extends { processed_item_id: string }>(item: T): T {
  const guide = guideForArticle(item.processed_item_id);
  if (!guide) return item;
  return {
    ...item,
    processed_title: guide.title,
    summary: guide.summary,
    source_name: '向上研究所',
    tags: [...guide.tags],
    original_url: '',
  };
}

export async function getItemsByDate(db: Db, date: string, details = false): Promise<ProcessedItem[]> {
  const rows = await fetchAllRows<ProcessedItem>((from, to) =>
    db.from(details ? ARTICLES : TABLE)
      .select('*')
      .eq('snapshot_date', date)
      .order('rank', { ascending: true })
      .order('processed_item_id', { ascending: true })
      .range(from, to),
  );
  return rows.map(withEditorialCopy);
}

/** Latest published row for each requested article ID, preserving `pids` order. */
export async function getItemsByIds(db: Db, pids: string[]): Promise<ProcessedItem[]> {
  const ordered = [...new Set(pids.filter(Boolean))];
  if (ordered.length === 0) return [];
  const latestById = new Map<string, ProcessedItem>();
  for (const batch of chunkValues(ordered, 40)) {
    const rows = await fetchAllRows<ProcessedItem>((from, to) =>
      db.from(ARTICLES)
        .select('*')
        .in('processed_item_id', batch)
        .order('snapshot_date', { ascending: false })
        .order('rank', { ascending: true })
        .order('processed_item_id', { ascending: true })
        .range(from, to),
    );
    for (const row of rows) {
      const prev = latestById.get(row.processed_item_id);
      if (!prev || row.snapshot_date.localeCompare(prev.snapshot_date) > 0) {
        latestById.set(row.processed_item_id, row);
      }
    }
  }
  return ordered
    .map((pid) => latestById.get(pid))
    .filter((item): item is ProcessedItem => Boolean(item))
    .map(withEditorialCopy);
}

/** The edition dates immediately before and after `date`, if any. */
export async function getNeighborDates(db: Db, date: string): Promise<{ prev: string | null; next: string | null }> {
  const queryTopicNeighbor = async (dir: 'prev' | 'next'): Promise<string | null> => {
    try {
      const qBuilder = dir === 'prev'
        ? db.from(TOPIC_REPORTS).select('report_date').lt('report_date', date).order('report_date', { ascending: false }).limit(1)
        : db.from(TOPIC_REPORTS).select('report_date').gt('report_date', date).order('report_date', { ascending: true }).limit(1);
      const { data, error } = await qBuilder;
      if (error) {
        if (isMissingRelationError(error)) return null;
        throw error;
      }
      return (data?.[0] as { report_date?: string } | undefined)?.report_date ?? null;
    } catch (error) {
      if (isMissingRelationError(error)) return null;
      throw error;
    }
  };

  const [prev, next, topicPrev, topicNext] = await Promise.all([
    db.from(TABLE).select('snapshot_date').lt('snapshot_date', date).order('snapshot_date', { ascending: false }).limit(1),
    db.from(TABLE).select('snapshot_date').gt('snapshot_date', date).order('snapshot_date', { ascending: true }).limit(1),
    queryTopicNeighbor('prev'),
    queryTopicNeighbor('next'),
  ]);
  if (prev.error) throw prev.error;
  if (next.error) throw next.error;

  const legacyPrev = prev.data?.[0]?.snapshot_date ?? null;
  const legacyNext = next.data?.[0]?.snapshot_date ?? null;
  const bestPrev = !legacyPrev ? topicPrev : !topicPrev ? legacyPrev : (topicPrev > legacyPrev ? topicPrev : legacyPrev);
  const bestNext = !legacyNext ? topicNext : !topicNext ? legacyNext : (topicNext < legacyNext ? topicNext : legacyNext);
  return { prev: bestPrev, next: bestNext };
}

export interface ArticleRouteItem {
  id: string;
  processed_item_id: string;
  snapshot_date: string;
}

/** Every (article, date) pair, newest date first. */
export async function getAllArticleRouteItems(db: Db): Promise<ArticleRouteItem[]> {
  return fetchAllRows<ArticleRouteItem>((from, to) =>
    db.from(ARTICLES)
      .select('id, processed_item_id, snapshot_date')
      .order('snapshot_date', { ascending: false })
      .order('processed_item_id', { ascending: true })
      .range(from, to),
  );
}

/** Every date on which the given articles appear, newest first. */
export async function getArticleRouteItemsFor(db: Db, pids: string[]): Promise<ArticleRouteItem[]> {
  const rows: ArticleRouteItem[] = [];
  for (const batch of chunkValues([...new Set(pids)], 100)) {
    rows.push(...await fetchAllRows<ArticleRouteItem>((from, to) =>
      db.from(ARTICLES)
        .select('id, processed_item_id, snapshot_date')
        .in('processed_item_id', batch)
        .order('snapshot_date', { ascending: false })
        .order('processed_item_id', { ascending: true })
        .range(from, to),
    ));
  }
  return rows.sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date) || a.processed_item_id.localeCompare(b.processed_item_id));
}

/**
 * The narrow per-item columns that archives, statistics and top stories need,
 * in the same order as getItemsByDate within each date, dates newest first.
 */
export interface ScoreRow {
  snapshot_date: string;
  processed_item_id: string;
  rank: number;
  aha_index: number | null;
  processed_title: string | null;
  /** Not a column of display_items in production; kept for the title fallback of full rows. */
  title?: string | null;
  source_name: string | null;
  tags: string[] | null;
  original_url: string | null;
  url?: string | null;
}

// Only columns that exist on production display_items (it has no title or url).
const SCORE_COLUMNS = 'snapshot_date, processed_item_id, rank, aha_index, processed_title, source_name, tags, original_url';

export async function getScoreRows(db: Db): Promise<ScoreRow[]> {
  const [rows, topicReports] = await Promise.all([
    fetchAllRows<ScoreRow>((from, to) =>
      db.from(TABLE)
        .select(SCORE_COLUMNS)
        .order('snapshot_date', { ascending: false })
        .order('rank', { ascending: true })
        .order('processed_item_id', { ascending: true })
        .range(from, to),
    ),
    getAllTopicReports(db),
  ]);
  const legacyRows = rows.map(withEditorialCopy);
  const legacyDates = new Set(legacyRows.map((r) => r.snapshot_date));
  const topicRows = topicReportsToScoreRows(topicReports, legacyDates);
  if (topicRows.length === 0) return legacyRows;
  return [...legacyRows, ...topicRows].sort(
    (a, b) => b.snapshot_date.localeCompare(a.snapshot_date) || a.rank - b.rank || a.processed_item_id.localeCompare(b.processed_item_id),
  );
}

/** Score rows of the given editions only, in the same order as getScoreRows. */
export async function getScoreRowsForDates(db: Db, dates: string[]): Promise<ScoreRow[]> {
  if (dates.length === 0) return [];
  const uniqueDates = [...new Set(dates)];
  const [rows, topicReports] = await Promise.all([
    fetchAllRows<ScoreRow>((from, to) =>
      db.from(TABLE)
        .select(SCORE_COLUMNS)
        .in('snapshot_date', uniqueDates)
        .order('snapshot_date', { ascending: false })
        .order('rank', { ascending: true })
        .order('processed_item_id', { ascending: true })
        .range(from, to),
    ),
    getTopicReportsForDates(db, uniqueDates),
  ]);
  const legacyRows = rows.map(withEditorialCopy);
  const legacyDates = new Set(legacyRows.map((r) => r.snapshot_date));
  const topicRows = topicReportsToScoreRows(topicReports, legacyDates);
  if (topicRows.length === 0) return legacyRows;
  return [...legacyRows, ...topicRows].sort(
    (a, b) => b.snapshot_date.localeCompare(a.snapshot_date) || a.rank - b.rank || a.processed_item_id.localeCompare(b.processed_item_id),
  );
}

/** (article, date) pairs of editions in [from, to], newest date first. */
export async function getArticleRouteItemsBetween(db: Db, from: string, to: string): Promise<ArticleRouteItem[]> {
  return fetchAllRows<ArticleRouteItem>((start, end) =>
    db.from(ARTICLES)
      .select('id, processed_item_id, snapshot_date')
      .gte('snapshot_date', from)
      .lte('snapshot_date', to)
      .order('snapshot_date', { ascending: false })
      .order('processed_item_id', { ascending: true })
      .range(start, end),
  );
}

const DAILY_ARCHIVE_COLUMNS = 'snapshot_date, aha_score, aha_delta, item_count, top_story_title, top_story_source, top_tags, rarity_score, timeliness_score, impact_score, percentile_90d, percentile_tier, sample_size_90d';

export async function getLatestDailyArchive(db: Db): Promise<DailyArchive | null> {
  const { data, error } = await db.from('daily_archives').select(DAILY_ARCHIVE_COLUMNS).order('snapshot_date', { ascending: false }).limit(1);
  if (error) throw error;
  return (data?.[0] as DailyArchive) ?? null;
}

export async function getDailyArchiveByDate(db: Db, date: string): Promise<DailyArchive | null> {
  const { data, error } = await db.from('daily_archives').select(DAILY_ARCHIVE_COLUMNS).eq('snapshot_date', date).limit(1);
  if (error) throw error;
  return (data?.[0] as DailyArchive) ?? null;
}

export async function getTracks(db: Db): Promise<TrackInfo[]> {
  const { data, error } = await db.from('tracks').select('*').eq('status', 'active').order('display_order');
  if (error) throw error;
  return (data as TrackInfo[]) ?? [];
}

// ─── People ─────────────────────────────────────────

/**
 * Every published person's snapshot (people_snapshots): the Aliyun database's
 * person_public() output, written here by its pg_cron sync job
 * (docs/people.md). Before the table exists the list is empty, so deploys
 * keep working.
 */
export async function getPeopleSnapshots(db: Db): Promise<SnapshotRow[]> {
  try {
    return await fetchAllRows<SnapshotRow>((from, to) =>
      db.from('people_snapshots').select('person_id, slug, payload, synced_at')
        .order('slug', { ascending: true }).range(from, to) as unknown as PageResult<SnapshotRow>,
    );
  } catch (error) {
    if (isMissingRelationError(error)) return [];
    throw error;
  }
}

/**
 * The people on the classic person page, as the old people / person_profiles
 * rows (src/lib/people-snapshots.ts). People with a life grid (主线 or 状态,
 * src/lib/life-grid.ts) have their own page and are left out.
 */
export async function getPeopleRows(db: Db): Promise<{ people: PersonRow[]; profiles: ProfileRow[] }> {
  return rowsFromSnapshots(splitPeopleSnapshots(await getPeopleSnapshots(db)).legacy);
}

/**
 * When the Aliyun sync job last reached this database: its pull runs every
 * 10 minutes even when nothing changed, so this is its heartbeat (null before
 * the first run).
 */
export async function getPeopleSyncSeenAt(db: Db): Promise<string | null> {
  const { data, error } = await db.from('people_sync_status').select('last_push_at, last_pull_at').eq('id', 1).limit(1);
  if (error) {
    if (isMissingRelationError(error)) return null;
    throw error;
  }
  const row = (data as { last_push_at: string | null; last_pull_at: string | null }[] | null)?.[0];
  const seen = [row?.last_push_at, row?.last_pull_at].filter((v): v is string => Boolean(v)).sort().at(-1);
  return seen ?? null;
}
