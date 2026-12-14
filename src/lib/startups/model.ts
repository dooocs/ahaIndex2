export interface Observation {
  date: string;
  usd: number;
  source: string;
  qualifier?: string;
}

export interface Startup {
  slug: string;
  name: string;
  url: string;
  founders: string[];
  role?: string;
  team: string;
  category: string;
  model: string;
  kind: string;
  metric: string;
  history: Observation[];
  topics?: string[];
  summary: string;
  story: string;
  takeaway: string;
}

export type Entry = Startup & { added: string };
export const metrics = ['MRR', '月营收', 'ARR'];
const collections = ['一个人，一万元', '小而美的网站', '第一桶金', 'AI 赚钱了', '靠广告赚钱', '靠 API 赚钱', '从开源到商业化', '低谷与转折'];
export const last = (p: Startup) => p.history[p.history.length - 1];
export const pathOf = (p: Startup) => '/startups/' + p.slug;
export const dollars = (value: number) => '$' + value.toLocaleString('en-US', { maximumFractionDigits: 2 });
export const amount = (o: Observation) => o.qualifier === '五位数' ? '五位数美元'
  : (o.qualifier === '峰值' ? '峰值 ' : o.qualifier || '') + dollars(o.usd);
export const host = (link: string) => new URL(link).hostname.replace(/^www\./, '');
export const shanghaiDate = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(now);

function dated(value: string) {
  if (!/^\d{4}(-(?:0[1-9]|1[012])(-\d{2})?)?$/.test(value)) return false;
  const d = new Date(value);
  return Number.isFinite(+d) && d.toISOString().startsWith(value);
}

function external(url: string) {
  const u = new URL(url);
  return u.protocol === 'https:' && !u.username && !u.password &&
    u.hostname.includes('.') && !/(^|\.)trustmrr\.com$/.test(u.hostname);
}

// Newer editions may extend an existing series but must not silently rewrite evidence.
export function catalog(editions: Record<string, Startup[]>, date: string): Entry[] {
  const entries = new Map<string, Entry>();
  const products = new Map<string, string>();
  for (const [file, rows] of Object.entries(editions).sort(([a], [b]) => a.localeCompare(b))) {
    const day = file.split('/').pop()!.replace(/\.json$/, '');
    if (day.length !== 10 || !dated(day)) throw Error('Invalid edition ' + file);
    if (day > date) continue;
    const seen = new Set<string>();
    for (const p of rows) {
      const fail = (why: string) => { throw Error(day + ' ' + p.slug + ': ' + why); };
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug) || !Array.isArray(p.founders) || !p.founders.length ||
          typeof p.team !== 'string' || typeof p.url !== 'string' ||
          ![p.name, ...p.founders, p.category, p.model, p.summary, p.story, p.takeaway].every(s => s?.trim()) ||
          !p.history.length || ![...metrics, '月度估算', '阶段收入'].includes(p.metric) ||
          !['创始人自述', '官方公开', '媒体访谈'].includes(p.kind)) fail('incomplete case');
      if (seen.has(p.slug)) fail('duplicate product in edition');
      seen.add(p.slug);
      if (p.topics && (!Array.isArray(p.topics) || p.topics.some(t => t === collections[0] || !collections.includes(t)))) fail('invalid collection');
      if (p.url) {
        if (!external(p.url)) fail('invalid product link');
        const domain = host(p.url);
        if (products.has(domain) && products.get(domain) !== p.slug) fail('duplicate domain');
        products.set(domain, p.slug);
      }
      p.history.forEach((h, i) => {
        if (!dated(h.date) || h.date > day || (i && h.date <= p.history[i-1].date) ||
            !Number.isFinite(h.usd) || h.usd < 0 || !external(h.source) ||
            !['', '超过', '约', '五位数', '突破', '峰值'].includes(h.qualifier ?? '')) fail('invalid observation');
      });
      const old = entries.get(p.slug);
      if (old && (old.metric !== p.metric || old.kind !== p.kind ||
          old.history.length >= p.history.length ||
          old.history.some((o, i) => JSON.stringify(o) !== JSON.stringify(p.history[i])))) fail('duplicate or conflicting series');
      entries.set(p.slug, { ...p, added: old?.added ?? day });
    }
  }
  return [...entries.values()].sort((a,b) => b.added.localeCompare(a.added));
}

// Keep historical recommendations stable when a new edition is added.
export function pick(entries: Entry[], date: string) {
  const pool = entries.filter(p => p.added <= date);
  const fresh = pool.filter(p => p.added === date);
  if (fresh.length) return fresh[0];
  if (!pool.length) return undefined;
  const days = Math.floor((Date.parse(date) - Date.parse(pool.at(-1)!.added)) / 86400000);
  return pool[days % pool.length];
}

export function growth(p: Startup) {
  // No interpolation, annualisation or comparison of thresholds, estimates and peaks.
  const exact = p.history.filter(h => !h.qualifier);
  if (!metrics.includes(p.metric) || exact.length < 2 || !exact[0].usd) return;
  const start = exact[0], end = exact.at(-1)!;
  const days = start.date.length === 10 && end.date.length === 10
    ? (Date.parse(end.date) - Date.parse(start.date)) / 86400000 : undefined;
  return { start, end, days, percent: (end.usd / start.usd - 1) * 100 };
}

export function topics(p: Startup) {
  const tags: string[] = [...(p.topics ?? [])];
  if (p.team === '独立开发' && ['MRR','月营收'].includes(p.metric) && last(p).usd >= 1500) tags.push('一个人，一万元');
  if (p.category === 'AI 应用') tags.push('AI 赚钱了');
  if (p.model.includes('赞助')) tags.push('靠广告赚钱');
  return collections.filter(t => tags.includes(t));
}

export function founderSlug(name: string): string {
  const latin = name.toLowerCase().normalize('NFKD').replace(/\p{M}|[’']/gu,'')
    .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  return latin || 'id-' + Array.from(name, c => c.codePointAt(0)!.toString(16)).join('-');
}
export const founderPath = (name: string) => '/startups/founders/' + founderSlug(name);

export function groupFounders(entries: Entry[]) {
  const grouped = new Map<string, Entry[]>();
  const slugs = new Set<string>();
  for (const p of entries) {
    for (const name of new Set(p.founders)) {
      if (!grouped.has(name)) {
        const slug = founderSlug(name);
        if (slugs.has(slug)) throw Error('Ambiguous founder URL for ' + name);
        slugs.add(slug);
        grouped.set(name, []);
      }
      grouped.get(name)!.push(p);
    }
  }
  return grouped;
}
