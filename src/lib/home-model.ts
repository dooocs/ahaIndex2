// Pure data curation model for the Case-First Homepage (/).
// Kept free of import.meta.glob so Node 22 unit tests and local preview renderers share exact logic.
import { existsSync } from 'node:fs';
import type { StaticBlogPost } from './blog-data.ts';
import { dealUntil, isCurrent, reviewWindow, type DealCatalog } from './deals.ts';
import type { PersonDossier } from './dossiers/types.ts';
import { currentResources, type Resource } from './free-resources.ts';
import startupIcons from './startups/icons.json' with { type: 'json' };
import { dollars, host, last, pathOf, topics, type Entry, type Observation } from './startups/model.ts';

export type MonogramTone = 'clay' | 'slate' | 'sage' | 'ochre' | 'walnut';

export interface HomeCaseCard {
  slug: string;
  name: string;
  path: string;
  domain: string;
  iconUrl: string | null;
  monogram: string;
  tone: MonogramTone;
  founders: string[];
  team: string;
  category: string;
  model: string;
  kind: string;
  metric: string;
  amountQualifier: string;
  amountValue: string;
  amountText: string;
  usd: number;
  evidenceDate: string;
  evidenceUrl: string;
  topics: string[];
  summary: string;
  takeaway: string;
}

export interface HomeSupplyItem {
  id: string;
  name: string;
  groupLabel: string;
  quotaBadge: string;
  accessNote: string;
  safeTier: boolean;
}

export interface HomeGuideItem {
  indexLabel: string;
  title: string;
  path: string;
  tag: string;
  summary: string;
}

export interface HomeBuilderItem {
  slug: string;
  path: string;
  name: string;
  avatarUrl: string | null;
  initial: string;
  tone: MonogramTone;
  category: string;
  headline: string;
  role: string;
}

export interface HomeTopicChip {
  label: string;
  value: string;
  count: number;
}

export interface HomeViewModel {
  stats: {
    totalCases: number;
    soloCases: number;
    verifiedSupplies: number;
    dossiersCount: number;
  };
  spotlight: HomeCaseCard | null;
  feedCases: HomeCaseCard[];
  topicChips: HomeTopicChip[];
  supplies: HomeSupplyItem[];
  guides: HomeGuideItem[];
  builders: HomeBuilderItem[];
}

const PREFERRED_TOPICS = [
  '一个人，一万元',
  '小而美的网站',
  'AI 赚钱了',
  '靠 API 赚钱',
  '从开源到商业化',
  '第一桶金',
  '低谷与转折',
] as const;

const TONES: readonly MonogramTone[] = ['clay', 'slate', 'sage', 'ochre', 'walnut'];

const GROUP_LABELS: Record<Resource['group'], string> = {
  api: 'API 额度',
  host: '云托管',
  saas: '开发工具',
};

const RISK_PRIORITY: Record<Resource['risk'], number> = {
  plain: 0,
  wait: 1,
  pay: 2,
};

const GROUP_PRIORITY: Record<Resource['group'], number> = {
  host: 0,
  saas: 1,
  api: 2,
};

const GENERIC_TAGS = new Set(['AI', '项目', '开源', '工具', '指南', '实战']);
const CORE_TECH_RE = /(LLM|推理|内核|上下文|Agent|Blackwell|代理|芯片|Virtuoso|架构|Rust)/i;
const OFF_TOPIC_RE = /(礼品卡|网盘|命理|八字|紫微斗数)/i;

export function deriveMonogram(name: string): string {
  const cleaned = name.replace(/\.ai$|\.io$|\.app$|\.com$/i, '').trim();
  const words = cleaned.split(/[\s._-]+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  const token = words[0] || cleaned || '?';
  const camelCaps = [...token.slice(1)].filter((ch) => /[A-Z]/.test(ch));
  if (camelCaps.length > 0) {
    return (token[0] + camelCaps[0]).toUpperCase();
  }
  if (/^[A-Za-z0-9]+$/.test(token) && token.length >= 2) {
    return token[0].toUpperCase() + token[1].toLowerCase();
  }
  return token.slice(0, 1).toUpperCase();
}

export function toneForSlug(slug: string): MonogramTone {
  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  return TONES[hash % TONES.length];
}

export function splitRevenueParts(obs: Observation): {
  qualifier: string;
  value: string;
  combined: string;
} {
  if (obs.qualifier === '五位数') {
    return { qualifier: '', value: '五位数美元', combined: '五位数美元' };
  }
  const q = (obs.qualifier || '').trim();
  const val = dollars(obs.usd);
  return {
    qualifier: q,
    value: val,
    combined: q ? `${q} ${val}` : val,
  };
}

function compactQuotaBadge(raw: string): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= 16) return clean;
  if (/免费使用|免费获取|免费申请/.test(clean)) return '教育免费授权';
  if (/100\s*美元|\$100/.test(clean)) return '$100 免费额度';
  return `${clean.slice(0, 14).trimEnd()}…`;
}

function guidePriorityScore(post: Pick<StaticBlogPost, 'title' | 'tags'>): number {
  const haystack = `${post.title} ${post.tags.join(' ')}`;
  let score = 0;
  if (CORE_TECH_RE.test(haystack)) score += 5;
  if (OFF_TOPIC_RE.test(haystack)) score -= 5;
  return score;
}

function specificGuideTag(post: Pick<StaticBlogPost, 'title' | 'tags'>): string {
  const specific = post.tags.find((t) => !GENERIC_TAGS.has(t.trim()));
  if (specific) return specific;
  if (/推理|内核|Blackwell/i.test(post.title)) return '推理引擎';
  if (/上下文|Context/i.test(post.title)) return '上下文工程';
  if (/芯片|Virtuoso/i.test(post.title)) return 'EDA 自动化';
  if (/Agent|代理/i.test(post.title)) return 'AI Agent';
  return post.tags[0] ?? '技术深潜';
}

export function toHomeCaseCard(entry: Entry): HomeCaseCard {
  const obs = last(entry);
  const cleanName = entry.name.trim();
  const hasLocalIcon = Object.hasOwn(startupIcons, entry.slug);
  const rev = splitRevenueParts(obs);
  return {
    slug: entry.slug,
    name: cleanName,
    path: pathOf(entry),
    domain: entry.url ? host(entry.url) : '',
    iconUrl: hasLocalIcon ? `/startup-icons/${entry.slug}.webp` : null,
    monogram: deriveMonogram(cleanName),
    tone: toneForSlug(entry.slug),
    founders: entry.founders,
    team: entry.team || '独立团队',
    category: entry.category,
    model: entry.model,
    kind: entry.kind,
    metric: entry.metric,
    amountQualifier: rev.qualifier,
    amountValue: rev.value,
    amountText: rev.combined,
    usd: obs.usd,
    evidenceDate: obs.date,
    evidenceUrl: obs.source,
    topics: topics(entry),
    summary: entry.summary,
    takeaway: entry.takeaway,
  };
}

function selectBuilderSupplies(
  resources: readonly Resource[],
  activeDeals: readonly { title: string; category: string; benefit: string; eligibility: string }[],
): HomeSupplyItem[] {
  const sorted = [...resources].sort((a, b) => {
    const riskDiff = RISK_PRIORITY[a.risk] - RISK_PRIORITY[b.risk];
    if (riskDiff !== 0) return riskDiff;
    return GROUP_PRIORITY[a.group] - GROUP_PRIORITY[b.group];
  });

  const picked: HomeSupplyItem[] = [];
  const seenProviders = new Set<string>();
  for (const r of sorted) {
    if (picked.length >= 4) break;
    const vendorKey = `${r.name.slice(0, 3)}-${r.group}`;
    if (seenProviders.has(vendorKey) && sorted.length > 6) continue;
    seenProviders.add(vendorKey);
    picked.push({
      id: r.id,
      name: r.name,
      groupLabel: GROUP_LABELS[r.group] ?? '已核验',
      quotaBadge: compactQuotaBadge(`${r.amount} ${r.unit}`.trim()),
      accessNote: r.main,
      safeTier: r.risk !== 'pay',
    });
  }

  for (const deal of activeDeals) {
    if (picked.length >= 5) break;
    picked.push({
      id: deal.title,
      name: deal.title,
      groupLabel: deal.category,
      quotaBadge: compactQuotaBadge(deal.benefit),
      accessNote: deal.eligibility,
      safeTier: true,
    });
  }

  return picked;
}

export function buildHomeView(options: {
  entries: readonly Entry[];
  featured?: Entry | null;
  freeCatalog: unknown;
  dealCatalog?: DealCatalog;
  posts: readonly Pick<StaticBlogPost, 'title' | 'path' | 'summary' | 'excerpt' | 'tags'>[];
  dossiers: readonly Pick<PersonDossier, 'slug' | 'name' | 'category' | 'headline' | 'role' | 'avatarUrl'>[];
  now?: number;
  feedLimit?: number;
}): HomeViewModel {
  const now = options.now ?? Date.now();
  // C8: 8 curated rows + 1 spotlight = 9 cases, balancing left column height against the 4-module right rail
  const feedLimit = options.feedLimit ?? 8;
  const allCards = options.entries.map(toHomeCaseCard);

  const spotlightEntry = options.featured ?? options.entries[0] ?? null;
  const spotlight = spotlightEntry ? toHomeCaseCard(spotlightEntry) : null;

  const remaining = spotlight
    ? allCards.filter((item) => item.slug !== spotlight.slug)
    : allCards;
  const feedCases = remaining.slice(0, feedLimit);

  const topicChips: HomeTopicChip[] = [
    { label: '全部精选', value: '', count: feedCases.length },
  ];
  for (const topic of PREFERRED_TOPICS) {
    const count = feedCases.filter((c) => c.topics.includes(topic)).length;
    if (count > 0 && topicChips.length < 6) {
      topicChips.push({ label: topic, value: topic, count });
    }
  }

  const verifiedResources = currentResources(options.freeCatalog, now);
  const catalog = options.dealCatalog?.version === 1 ? options.dealCatalog : undefined;
  const fallbackUntil = reviewWindow(catalog?.checkedAt ?? null);
  const activeDeals = (catalog?.offers ?? []).filter((offer) =>
    isCurrent(dealUntil(offer, fallbackUntil), offer.endsAt, now),
  );

  const supplies = selectBuilderSupplies(verifiedResources, activeDeals);

  const rankedPosts = [...options.posts].sort((a, b) => guidePriorityScore(b) - guidePriorityScore(a));
  const guides: HomeGuideItem[] = rankedPosts.slice(0, 4).map((p, idx) => ({
    indexLabel: String(idx + 1).padStart(2, '0'),
    title: p.title,
    path: p.path,
    tag: specificGuideTag(p),
    summary: (p.summary || p.excerpt || '').trim(),
  }));

  const builders: HomeBuilderItem[] = options.dossiers.slice(0, 4).map((d) => {
    const localAvatarRel = `/people/avatars/${d.slug}.webp`;
    const localAvatarAbs = new URL(`../../public${localAvatarRel}`, import.meta.url);
    const avatarUrl = d.avatarUrl?.startsWith('/')
      ? d.avatarUrl
      : existsSync(localAvatarAbs)
        ? localAvatarRel
        : null;
    return {
      slug: d.slug,
      path: `/people/${d.slug}`,
      name: d.name,
      avatarUrl,
      initial: d.name.trim().slice(0, 1).toUpperCase(),
      tone: toneForSlug(d.slug),
      category: d.category,
      headline: d.headline,
      role: d.role,
    };
  });

  const soloCases = options.entries.filter((e) => e.team === '独立开发' || /^[1-3]\s*人$/.test(e.team)).length;

  return {
    stats: {
      totalCases: options.entries.length,
      soloCases,
      verifiedSupplies: verifiedResources.length + activeDeals.length,
      dossiersCount: options.dossiers.length,
    },
    spotlight,
    feedCases,
    topicChips,
    supplies,
    guides,
    builders,
  };
}
