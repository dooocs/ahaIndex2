// Which pages this build renders. BUILD_MODE=full (default) renders the whole
// site. BUILD_MODE=daily renders the homepage, the editions in BUILD_DATES
// (comma-separated, from scripts/plan-build.ts) and their articles; pages
// that are published from the export script or only rebuilt in full mode
// render nothing. BUILD_MODE=feed (the hourly 动态 deploy) is a daily build
// with no editions: the pages that need no edition list, of which only /feed
// is uploaded.
import { readFileSync } from 'node:fs';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EDITION_KEY = /^daily\/(\d{4}-\d{2}-\d{2})\/index\.html$/;

export function isDailyBuild(): boolean {
  return process.env.BUILD_MODE === 'daily' || isFeedBuild();
}

export function isFeedBuild(): boolean {
  return process.env.BUILD_MODE === 'feed';
}

/** Explicit daily edition dates, newest first. Empty = let the build choose. */
export function scopeDatesFromEnv(): string[] {
  const dates = (process.env.BUILD_DATES || '').split(',').map((d) => d.trim()).filter(Boolean);
  const invalid = dates.filter((d) => !DATE.test(d));
  if (invalid.length > 0) throw new Error(`BUILD_DATES has invalid dates: ${invalid.join(', ')}`);
  return [...new Set(dates)].sort().reverse();
}

let deployed: Set<string> | null | undefined;
let objects: Set<string> | null | undefined;
export function deployedKeys(): Set<string> | null {
  if (objects !== undefined) return objects;
  const file = process.env.DEPLOY_INVENTORY;
  if (!file) return (objects = null);
  const data = JSON.parse(readFileSync(file, 'utf8'));
  return (objects = new Set(Object.keys(data.objects)));
}

/**
 * Edition dates whose page is on the bucket, from the inventory file named by
 * DEPLOY_INVENTORY (scripts/lib/inventory.mjs). Null when not given (local
 * builds): links then follow the database alone.
 */
export function deployedEditionDates(): Set<string> | null {
  if (deployed !== undefined) return deployed;
  const keys = deployedKeys();
  if (!keys) return (deployed = null);
  deployed = new Set([...keys].map((key) => key.match(EDITION_KEY)?.[1]).filter((d): d is string => Boolean(d)));
  return deployed;
}
