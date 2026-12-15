import { dealUntil, isCurrent, reviewWindow, type DealCatalog } from './deals';

// The public catalog is a build snapshot. Never put redemption codes in this file.
const snapshots = import.meta.glob<DealCatalog>('../data/deals.json', { eager: true, import: 'default' });
const catalog = snapshots['../data/deals.json'];
export const checked = catalog?.version === 1 ? catalog.checkedAt : null;
export const until = reviewWindow(checked);
export function publicDeals(now: number) {
  return (catalog?.offers ?? []).filter(o => isCurrent(dealUntil(o, until), o.endsAt, now));
}
