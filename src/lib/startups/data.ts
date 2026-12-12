import { catalog, shanghaiDate, pick, type Startup } from './model.ts';

const editions = import.meta.glob<Startup[]>('../../data/startups/*.json', {
  eager: true, import: 'default',
});
export const today = shanghaiDate();
export const entries = catalog(editions, today);
export const featured = pick(entries, today);

// A newly added disclosure must not change an older edition's recorded amount.
export function featuredOn(date = today) {
  if (date === today) return featured;
  if (date > today || !entries.length || date < entries[entries.length - 1].added) return;
  return pick(catalog(editions, date), date);
}
