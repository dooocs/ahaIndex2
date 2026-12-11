import type { ProcessedItem } from './types.ts';

export interface CardSignal {
  mode: 'inline' | 'link';
  target_path: string | null;
}

export type EditionSignals = Record<string, CardSignal>;
export type DailySignals = Record<string, EditionSignals>;

export function dailyCardHref(item: ProcessedItem, signal?: CardSignal): string | null {
  if (signal?.mode === 'inline') return null;
  if (signal?.target_path && /^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+$/.test(signal.target_path)) {
    return signal.target_path;
  }
  if (!item.processed_item_id) return null;
  const insight = item.expert_insight?.trim();
  const hasDetail = Boolean(insight && insight !== item.summary?.trim());
  if (signal?.mode === 'link' || (item.aha_index >= 0.8 && hasDetail)) {
    return `/article/${encodeURIComponent(item.processed_item_id)}`;
  }
  return null;
}
