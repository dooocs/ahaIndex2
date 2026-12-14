/** Public fields from Sync. Qualification and comparison of offer terms belong to Sync. */
export interface Deal {
  title: string;
  benefit: string;
  eligibility: string;
  terms: string;
  source: string;
  url: string;
  evidenceUrl: string;
  endsAt: string | null;
  category: string;
}
export interface DealCatalog {
  version: number;
  checkedAt: string | null;
  offers: Deal[];
}

const hour = 60 * 60 * 1000;

export function reviewWindow(checkedAt: string | null) {
  return checkedAt ? Date.parse(checkedAt) + 48 * hour : 0;
}

export function isCurrent(until: number, end: string | null, now: number) {
  return now < until && (end === null || now < Date.parse(end));
}

export function emptyMessage(checkedAt: string | null, until: number, now: number) {
  if (!checkedAt) return '首批优惠正在核验中。';
  if (now >= until) return '上次核验已超过两天，正在等待新一轮结果。';
  return '本轮暂无已核实且仍可领取的优惠。';
}
