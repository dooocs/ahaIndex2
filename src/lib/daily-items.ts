import type { ProcessedItem } from './types.ts';

export interface SelectDailyItemsOptions {
  maxHackerNews?: number;
}

export interface WeeklyBriefingDayEntry {
  item: ProcessedItem;
  globalIndex: number;
  dayIndex: number;
}

export interface WeeklyBriefingDayGroup {
  date: string;
  dateDot: string;
  shortDate: string;
  weekdayLabel: string;
  isLatest: boolean;
  entries: WeeklyBriefingDayEntry[];
}

export interface WeeklyBriefingStream {
  groups: WeeklyBriefingDayGroup[];
  allItems: ProcessedItem[];
}

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

function parseObject(val: unknown): Record<string, any> {
  if (!val) return {};
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : {};
    } catch {
      return {};
    }
  }
  return typeof val === 'object' ? (val as Record<string, any>) : {};
}

/** Whether an edition item was verified and elected as the #1 今日新东西 spotlight. */
export function isDailyNewThing(item: Pick<ProcessedItem, 'extra'>): boolean {
  const extra = parseObject(item.extra);
  if (extra.daily_new_thing === true) return true;
  const enrichment = parseObject(extra.enrichment);
  const novelty = parseObject(enrichment.novelty);
  return novelty.is_daily_new_thing === true;
}

export function formatWeekdayZh(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(dt.getTime()) ? '' : WEEKDAY_NAMES[dt.getUTCDay()];
}

function normalizeUrlForDedup(rawUrl: string | null | undefined): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return `${host}${pathname}${parsed.search}`.toLowerCase();
  } catch {
    return trimmed.toLowerCase();
  }
}

/** Select an edition's visible stories, pinning 今日新东西 at #1 and preserving rank order for the rest. */
export function selectDailyItems(
  items: readonly ProcessedItem[],
  options: SelectDailyItemsOptions = {},
): ProcessedItem[] {
  const maxHackerNews = options.maxHackerNews ?? 3;
  let hackerNewsCount = 0;

  const visible = items.filter((item) => {
    const source = (item.source_name ?? '').trim().toLowerCase();
    const contentType = (item.content_type ?? '').trim().toLowerCase();

    // Older paper feeds used content_type=article, so also check their source.
    if (['paper', 'papers', 'hf_papers'].includes(contentType) || /\bpapers?\b/.test(source)) {
      return false;
    }

    if (source.replace(/[\s_-]+/g, '') === 'hackernews') {
      if (isDailyNewThing(item)) {
        hackerNewsCount += 1;
        return true;
      }
      return ++hackerNewsCount <= maxHackerNews;
    }

    return true;
  });

  const spotlightIdx = visible.findIndex((item) => isDailyNewThing(item));
  if (spotlightIdx > 0) {
    const [spotlight] = visible.splice(spotlightIdx, 1);
    visible.unshift(spotlight);
  }
  return visible;
}

/**
 * Builds a multi-day Weekly Intelligence stream (newest edition first),
 * allowing up to `maxHackerNewsPerDay` (default 8) HackerNews stories per day
 * and deduplicating recurring items across days.
 */
export function buildWeeklyBriefingStream(
  editions: readonly { date: string; items: readonly ProcessedItem[] }[],
  options: { maxDays?: number; maxHackerNewsPerDay?: number } = {},
): WeeklyBriefingStream {
  const maxDays = options.maxDays ?? 7;
  const maxHackerNewsPerDay = options.maxHackerNewsPerDay ?? 8;

  const sortedEditions = [...editions]
    .filter((ed) => Boolean(ed.date))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, maxDays);

  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const groups: WeeklyBriefingDayGroup[] = [];
  const allItems: ProcessedItem[] = [];

  for (const ed of sortedEditions) {
    const eligible = selectDailyItems(ed.items, { maxHackerNews: maxHackerNewsPerDay });
    const entries: WeeklyBriefingDayEntry[] = [];

    for (const item of eligible) {
      const pid = String(item.processed_item_id || item.id || '').trim();
      const normUrl = normalizeUrlForDedup(item.original_url ?? item.url);
      if (pid && seenIds.has(pid)) continue;
      if (normUrl && seenUrls.has(normUrl)) continue;
      if (pid) seenIds.add(pid);
      if (normUrl) seenUrls.add(normUrl);

      const globalIndex = allItems.length;
      const dayIndex = entries.length;
      allItems.push(item);
      entries.push({ item, globalIndex, dayIndex });
    }

    if (entries.length === 0) continue;

    const parts = ed.date.split('-');
    const shortDate = parts.length === 3 ? `${parts[1]}.${parts[2]}` : ed.date;
    groups.push({
      date: ed.date,
      dateDot: ed.date.replace(/-/g, '.'),
      shortDate,
      weekdayLabel: formatWeekdayZh(ed.date),
      isLatest: groups.length === 0,
      entries,
    });
  }

  return { groups, allItems };
}
