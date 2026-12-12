/** Retain the precision supplied by the source, down to year, month or day. */
export function formatDate(date: string): string {
  const [year, month, day] = date.split("-");
  return year + "年" + (month ? Number(month) + "月" : "") + (day ? Number(day) + "日" : "");
}

export function decadeOf(date: string): number {
  return Math.floor(Number(date.slice(0, 4)) / 10) * 10;
}

export function centuryLabel(year: number): string {
  return Math.floor(year / 100) + 1 + " 世纪";
}

/** "https://www.nature.com/articles/x" → "nature.com". */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export interface Grouped<T> {
  century: string;
  decades: { decade: number; items: T[] }[];
}

/** Groups events that are already in date order into centuries and decades. */
export function groupByDecade<T>(items: readonly T[], dateOf: (item: T) => string): Grouped<T>[] {
  const groups: Grouped<T>[] = [];
  for (const item of items) {
    const decade = decadeOf(dateOf(item));
    const century = centuryLabel(decade);
    let group = groups.at(-1);
    if (group?.century !== century) {
      group = { century, decades: [] };
      groups.push(group);
    }
    let bucket = group.decades.at(-1);
    if (bucket?.decade !== decade) {
      bucket = { decade, items: [] };
      group.decades.push(bucket);
    }
    bucket.items.push(item);
  }
  return groups;
}

/** A date as a fraction of a year: "1950-10" → 1950.75. Good enough to place a stroke on a scale. */
export function decimalYear(date: string): number {
  const [year = "0", month = "1", day = "1"] = date.split("-");
  return Number(year) + (Number(month) - 1) / 12 + (Number(day) - 1) / 365;
}

/** Where a date falls between two years, as a percentage with two decimals. */
export function positionOnScale(date: string, from: number, to: number): number {
  const fraction = (decimalYear(date) - from) / (to - from);
  return Math.round(Math.min(1, Math.max(0, fraction)) * 10000) / 100;
}
