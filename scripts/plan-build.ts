// Decides which editions this run builds.
//
//   daily: the newest edition and the one before it (two small queries), plus
//          backfill dates when asked for. Never turns into a full build.
//   full:  every edition (Astro reads them itself).
//
// node --experimental-strip-types scripts/plan-build.ts --mode daily|full \
//   [--backfill "" | missing | 2026-10-01,2026-10-02] [--inventory .deploy/remote.json] [--out .deploy/plan.json]
//
// --backfill missing compares every database edition with the bucket
// inventory: the only daily option that reads all edition dates.
// Writes the plan as JSON to --out and, in GitHub Actions, BUILD_MODE and
// BUILD_DATES to $GITHUB_ENV for the following steps.
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { createBuildClient } from '../src/lib/supabase.ts';
import { getAllDates, getLatestDate, getNeighborDates } from '../src/lib/queries.ts';
import { editionKey, missingEditions, planDaily, type BuildPlan } from '../src/lib/site-export.ts';
import { readInventory } from './lib/inventory.mjs';

const { values } = parseArgs({
  options: {
    mode: { type: 'string', default: 'daily' },
    backfill: { type: 'string', default: '' },
    inventory: { type: 'string' },
    out: { type: 'string' },
  },
});

function warn(message: string) {
  console.log(process.env.GITHUB_ACTIONS ? `::warning::${message}` : `[plan] warning: ${message}`);
}

let plan: BuildPlan;
if (values.mode === 'full') {
  plan = { mode: 'full', dates: [], reason: 'full build requested' };
} else {
  const db = createBuildClient(process.env.SUPABASE_URL, process.env.SUPABASE_BUILD_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
  const latest = await getLatestDate(db);
  const { prev } = latest ? await getNeighborDates(db, latest) : { prev: null };
  const inventory = values.inventory ? await readInventory(values.inventory) : null;
  const keys = new Set(inventory?.keys() ?? []);

  let backfill: string[] = [];
  let after: string[] = [];
  let request = values.backfill.trim();
  // Include the 16 June PerfectPixel guide on this push only, with normal publication checks.
  if (!request && process.env.GITHUB_EVENT_NAME === 'push' && process.env.GITHUB_REF === 'refs/heads/main' && process.env.GITHUB_EVENT_PATH) {
    const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
    if (event.before === '023ea61b47152fc491bd8a6f8dc1e6cffcff398f') request = '2026-06-16';
  }
  if (request === 'missing') {
    if (!inventory) throw new Error('--backfill missing needs --inventory');
    const all = await getAllDates(db); // newest first
    backfill = missingEditions(all, keys);
    after = backfill.map((d) => all[all.indexOf(d) - 1]).filter(Boolean);
    console.log(`[plan] editions in the database but not on OSS: ${backfill.length ? backfill.join(', ') : 'none'}`);
  } else if (request) {
    backfill = request.split(',').map((d) => d.trim()).filter(Boolean);
    const visible = new Set(await getAllDates(db));
    if (backfill.some(d => !visible.has(d))) throw new Error("Cannot backfill an unpublished edition");
    after = (await Promise.all(backfill.map((d) => getNeighborDates(db, d)))).map((n) => n.next).filter((d): d is string => Boolean(d));
  }
  // The edition after a restored one is rebuilt too, so its 上一期 links to it.
  plan = planDaily(latest, prev, [...backfill, ...after]);

  // A gap behind the newest two: 上一期 skips it, the archive leaves it out; say so.
  if (inventory && prev && !request) {
    const { prev: before } = await getNeighborDates(db, prev);
    if (before && !keys.has(editionKey(before))) {
      warn(`edition ${before} is not on OSS; run the daily workflow with backfill "missing" to restore it`);
    }
  }
}

console.log(`[plan] ${JSON.stringify(plan)}`);
if (values.out) await writeFile(values.out, JSON.stringify(plan));
if (process.env.GITHUB_ENV) {
  await appendFile(process.env.GITHUB_ENV, `BUILD_MODE=${plan.mode}\nBUILD_DATES=${plan.dates.join(',')}\n`);
}
