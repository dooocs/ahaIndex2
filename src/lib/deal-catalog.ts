import { isCurrent, reviewWindow, type DealCatalog } from './deals';
const files = import.meta.glob<DealCatalog>('../data/deals.json', { eager: true, import: 'default' });
export function currentDeals(now = Date.now()) {
  const catalog = files['../data/deals.json'];
  const checked = catalog?.version === 1 ? catalog.checkedAt : null;
  const until = reviewWindow(checked);
  return { checked, until, offers: (catalog?.offers ?? []).filter(o => isCurrent(until, o.endsAt, now)) };
}
