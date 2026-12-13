import type { DailyDeal } from './types.ts';

// Only render the public fields of the archived selection, never raw offers.
export function dailyDeals(input: unknown, date: string): DailyDeal[] {
  if (!Array.isArray(input)) return [];
  const deals: DailyDeal[] = [];
  const seen = new Set<string>();
  for (const row of input) {
    if (!row || typeof row !== 'object') continue;
    const { title, detail, source, url, ends } = row;
    if (![title, detail, source, url].every(s => typeof s === 'string' && s.trim())) continue;
    if (ends != null && (typeof ends !== 'string' || !/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(ends) || ends < date)) continue;
    if (!URL.canParse(url)) continue;
    const link = new URL(url);
    if (link.protocol !== 'https:' || link.username || link.password || seen.has(link.href)) continue;
    seen.add(link.href);
    deals.push({ title, detail, source, url: link.href, ends: ends ?? null });
    if (deals.length === 3) break;
  }
  return deals;
}
