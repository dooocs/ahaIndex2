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
  reviewedAt?: string;
  validUntil?: string;
  research?: {
    score: number;
    why: string;
    steps: string[];
    caution: string;
    alternative: string;
  };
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

// Older snapshots have one shared expiry. Reusing a recent collection
// must never extend a carried item's individual verification deadline.
export function dealUntil(offer: Pick<Deal, 'reviewedAt' | 'validUntil'>, fallback: number) {
  if (offer.validUntil === undefined && offer.reviewedAt === undefined) return fallback;
  const checked = Date.parse(offer.reviewedAt ?? '');
  const end = Date.parse(offer.validUntil ?? '');
  return end > checked && end <= checked + 7 * 24 * hour ? end : 0;
}

export function isCurrent(until: number, end: string | null, now: number) {
  return now < until && (end === null || now < Date.parse(end));
}

export function emptyMessage(checkedAt: string | null, until: number, now: number) {
  if (!checkedAt) return '首批优惠正在核验中。';
  if (now >= until) return '上次核验已过期，正在等待新一轮结果。';
  return '本轮暂无已核实且仍可领取的优惠。';
}
