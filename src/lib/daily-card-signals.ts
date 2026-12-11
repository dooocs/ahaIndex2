// Build only. A single ordered snapshot drives planning, HTML and revision tracking.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fetchAllRows, type Db } from './queries.ts';
import type { CardSignal, DailySignals } from './daily-card.ts';

type SignalRow = CardSignal & { snapshot_date: string; processed_item_id: string };

export async function queryDailySignals(db: Db): Promise<DailySignals> {
  let rows: SignalRow[];
  try {
    rows = await fetchAllRows<SignalRow>((from, to) => db.from('daily_card_signals')
      .select('snapshot_date,processed_item_id,mode,target_path')
      .order('snapshot_date').order('processed_item_id').range(from, to));
  } catch (error) {
    // During rollout the legacy read-only news snapshot can predate this view.
    const code = (error as { code?: string }).code;
    if (code !== '42P01' && code !== 'PGRST205') throw error;
    console.warn('[daily cards] performance view is not installed; using editorial scores');
    return {};
  }
  const signals: DailySignals = Object.create(null);
  for (const { snapshot_date, processed_item_id, mode, target_path } of rows) {
    (signals[snapshot_date] ??= Object.create(null))[processed_item_id] = { mode, target_path };
  }
  return signals;
}

export function getDailySignals(db: Db): Promise<DailySignals> {
  const file = process.env.DAILY_CARD_SIGNALS_FILE;
  return file ? readFile(file, 'utf8').then(JSON.parse) : queryDailySignals(db);
}

// Increment the version when the cold-start rule or the card contract changes.
export function editionRevision(signals: DailySignals, date: string): string {
  return createHash('sha256').update('daily-card-v1\n' + JSON.stringify(signals[date] ?? {})).digest('hex');
}

export function changedEditionDates(signals: DailySignals, revisions: Record<string, string>, keys: Iterable<string>) {
  const changed: string[] = [];
  for (const key of keys) {
    const date = /^daily\/(\d{4}-\d{2}-\d{2})\/index\.html$/.exec(key)?.[1];
    if (date && editionRevision(signals, date) !== revisions[date]) changed.push(date);
  }
  return changed.sort().reverse();
}
