// node scripts/verify-site.mjs --mode daily|full [--dates d1,d2] [--export export] [--inventory .deploy/remote.json] [--previous .deploy/previous]
// Checks the built pages (and, with --export, the exported files) against the
// newest edition in the database. Exits non-zero before anything is uploaded.
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { releaseGuard, verifyVisibility } from './lib/release-guard.mjs';
import { verifyDist, verifyExport } from './lib/verify-site.mjs';
import { readInventory } from './lib/inventory.mjs';
import { loadSeoArticleRoutes } from '../src/lib/seo-routes.mjs';

const { values } = parseArgs({
  options: {
    dist: { type: 'string', default: 'dist' },
    export: { type: 'string' },
    mode: { type: 'string', default: process.env.BUILD_MODE || 'full' },
    dates: { type: 'string', default: process.env.BUILD_DATES || '' },
    inventory: { type: 'string' },
    previous: { type: 'string' },
  },
});
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_BUILD_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Site verification requires SUPABASE_URL and SUPABASE_BUILD_KEY');
const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const [{ data, error }, topicRes] = await Promise.all([
  client.from('published_edition_items').select('snapshot_date')
    .order('snapshot_date', { ascending: false }).limit(1).abortSignal(AbortSignal.timeout(20_000)),
  client.from('published_daily_topic_reports').select('report_date')
    .order('report_date', { ascending: false }).limit(1).abortSignal(AbortSignal.timeout(20_000)),
]);
if (error) throw new Error(`Could not verify the latest database edition: ${error.code} ${error.message}`);
const missingTopicView = topicRes.error && (
  topicRes.error.code === '42P01' ||
  topicRes.error.code === 'PGRST205' ||
  topicRes.error.message?.includes('schema cache') ||
  topicRes.error.message?.includes('Could not find the table')
);
if (topicRes.error && !missingTopicView) {
  throw new Error(`Could not verify the latest topic report edition: ${topicRes.error.code} ${topicRes.error.message}`);
}
const legacyLatest = data?.[0]?.snapshot_date ?? null;
const topicLatest = missingTopicView ? null : (topicRes.data?.[0]?.report_date ?? null);
const latestDate = !legacyLatest ? topicLatest : !topicLatest ? legacyLatest : (topicLatest > legacyLatest ? topicLatest : legacyLatest);
if (!latestDate) throw new Error('No latest database edition found');

const dist = path.resolve(values.dist);
const mode = values.mode === 'daily' ? 'daily' : 'full';
const dates = values.dates.split(',').map((d) => d.trim()).filter(Boolean);
const inventory = values.inventory ? await readInventory(values.inventory) : new Map();
const seoRoutes = loadSeoArticleRoutes();
console.log(`Pages verified: ${JSON.stringify(await verifyDist(dist, { latestDate, mode, dates, inventory, seoRoutes }))}`);
if (values.export) {
  if (mode === 'daily' && !values.inventory) throw new Error('Verifying a daily export needs --inventory');
  console.log(`Export verified: ${JSON.stringify(await verifyExport(path.resolve(values.export), dist, {
    latestDate,
    dates: mode === 'daily' ? dates : [],
    inventory,
    previousDir: values.previous && path.resolve(values.previous),
    seoRoutes,
  }))}`);
}

const blocked = await releaseGuard(client, process.env.DAILY_BATCH || '');
await verifyVisibility(blocked, dist, ...(values.export ? [path.resolve(values.export)] : []));
