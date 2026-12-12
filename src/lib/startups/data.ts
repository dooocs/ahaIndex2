import { catalog, shanghaiDate, pick, type Startup } from './model.ts';

const editions = import.meta.glob<Startup[]>('../../data/startups/*.json', {
  eager: true, import: 'default',
});
export const today = shanghaiDate();
export const entries = catalog(editions, today);
export const featured = pick(entries, today);
