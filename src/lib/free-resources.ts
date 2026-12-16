export interface Resource {
  id: string;
  group: 'api' | 'host' | 'saas';
  name: string;
  use: string;
  amount: string;
  unit: string;
  cycle: string;
  limit: string;
  need: string;
  main: string;
  risk: 'pay' | 'wait' | 'plain';
  region: string;
  steps: string[];
  warning: string;
  url: string;
  evidence: string;
  identity: string;
  scope: 'CN-mainland';
  verification: 'official-terms';
  reviewedAt: string;
  validUntil: string;
}

const official = /^https:\/\/(?:help\.aliyun\.com|(?:edgeone\.)?cloud\.tencent\.com)\/[\w./-]+$/;
const maxAge = 30 * 3_600_000;
const required = ['name','use','amount','unit','cycle','limit','need','main','region',
  'warning','reviewedAt','validUntil'] as const;

function isVerified(item: unknown, checked: number, now: number): item is Resource {
  if (!item || typeof item !== 'object') return false;
  const r = item as Resource;
  if (r.scope !== 'CN-mainland' || r.verification !== 'official-terms' ||
      typeof r.id !== 'string' || !/^[a-z0-9-]+$/.test(r.id) ||
      !['api','host','saas'].includes(r.group) || !['pay','wait','plain'].includes(r.risk) ||
      !required.every(k => typeof r[k] === 'string' && r[k].trim()) ||
      !Array.isArray(r.steps) || !r.steps.length || !r.steps.every(s => typeof s === 'string' && s.trim()) ||
      ![r.url,r.evidence,r.identity].every(u => typeof u === 'string' && official.test(u))) return false;
  const start = Date.parse(r.reviewedAt);
  const end = Date.parse(r.validUntil);
  // New snapshots must never extend a carried item's own verification window.
  return start <= checked && checked <= now && now < end && end <= start + maxAge;
}

export function currentResources(data: unknown, now: number): Resource[] {
  const catalog = data as { version?: number; checkedAt?: string; offers?: unknown[] } | undefined;
  if (catalog?.version !== 1 || !Array.isArray(catalog.offers)) return [];
  const checked = Date.parse(catalog.checkedAt ?? '');
  const ids = new Set<string>();
  return catalog.offers.filter((item): item is Resource => {
    if (!isVerified(item, checked, now) || ids.has(item.id)) return false;
    ids.add(item.id);
    return true;
  });
}
