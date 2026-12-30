import type { ProcessedItem } from './types.ts';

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

/** Select an edition's visible stories, pinning 今日新东西 at #1 and preserving rank order for the rest. */
export function selectDailyItems(items: readonly ProcessedItem[]): ProcessedItem[] {
  let hackerNewsCount = 0;

  const visible = items.filter((item) => {
    const source = (item.source_name ?? '').trim().toLowerCase();
    const contentType = (item.content_type ?? '').trim().toLowerCase();

    // Older paper feeds used content_type=article, so also check their source.
    if (['paper', 'papers', 'hf_papers'].includes(contentType) || /\bpapers?\b/.test(source)) {
      return false;
    }

    if (source.replace(/[\s_-]+/g, '') === 'hackernews') {
      return ++hackerNewsCount <= 3;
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
