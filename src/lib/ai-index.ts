// Structured AI-native discovery helpers for /llms.txt and /api/v1/verified-deals.json.
// Reuses the exact verification windows of /deals so expired or unverified candidates never leak.
import type { StaticBlogPost } from './blog-data.ts';
import { dealUntil, isCurrent, reviewWindow, type Deal, type DealCatalog } from './deals.ts';
import { currentResources, type Resource } from './free-resources.ts';
import { SITE_INTRO, SITE_NAME, SITE_SLOGAN, SITE_URL } from './site.ts';

export interface PublicFreeTierEntry {
  id: string;
  group: Resource['group'];
  name: string;
  use: string;
  quota: string;
  cycle: string;
  limit: string;
  requirement: string;
  chinaAccessNote: string;
  risk: Resource['risk'];
  warning: string;
  steps: string[];
  officialUrl: string;
  evidenceUrl: string;
  reviewedAt: string;
  validUntil: string;
}

export interface PublicVerifiedDealEntry {
  title: string;
  category: string;
  benefit: string;
  eligibility: string;
  terms: string;
  source: string;
  officialUrl: string;
  evidenceUrl: string;
  endsAt: string | null;
  reviewedAt: string | null;
  validUntil: string | null;
}

export interface VerifiedDealsApiPayload {
  version: 1;
  site: string;
  generatedAt: string;
  scope: 'CN-mainland';
  counts: {
    freeTiers: number;
    activeDeals: number;
  };
  freeTiers: PublicFreeTierEntry[];
  deals: PublicVerifiedDealEntry[];
}

function latestSnapshotIso(freeCatalog: unknown, dealCatalog: DealCatalog | undefined, fallbackMs: number): string {
  const candidates: number[] = [];
  if (freeCatalog && typeof freeCatalog === 'object' && 'checkedAt' in freeCatalog) {
    const raw = (freeCatalog as { checkedAt?: unknown }).checkedAt;
    if (typeof raw === 'string') {
      const ms = Date.parse(raw);
      if (Number.isFinite(ms)) candidates.push(ms);
    }
  }
  if (typeof dealCatalog?.checkedAt === 'string') {
    const ms = Date.parse(dealCatalog.checkedAt);
    if (Number.isFinite(ms)) candidates.push(ms);
  }
  const best = candidates.length > 0 ? Math.max(...candidates) : fallbackMs;
  return new Date(best).toISOString();
}

export function buildVerifiedDealsApiPayload(options: {
  freeCatalog: unknown;
  dealCatalog: DealCatalog | undefined;
  now?: number;
}): VerifiedDealsApiPayload {
  const now = options.now ?? Date.now();
  const freeItems = currentResources(options.freeCatalog, now);

  const catalog = options.dealCatalog?.version === 1 ? options.dealCatalog : undefined;
  const fallbackUntil = reviewWindow(catalog?.checkedAt ?? null);
  const activeDeals: Deal[] = (catalog?.offers ?? []).filter((offer) =>
    isCurrent(dealUntil(offer, fallbackUntil), offer.endsAt, now),
  );

  return {
    version: 1,
    site: SITE_URL,
    generatedAt: latestSnapshotIso(options.freeCatalog, catalog, now),
    scope: 'CN-mainland',
    counts: {
      freeTiers: freeItems.length,
      activeDeals: activeDeals.length,
    },
    freeTiers: freeItems.map((r) => ({
      id: r.id,
      group: r.group,
      name: r.name,
      use: r.use,
      quota: `${r.amount} ${r.unit}`.trim(),
      cycle: r.cycle,
      limit: r.limit,
      requirement: r.need,
      chinaAccessNote: r.main,
      risk: r.risk,
      warning: r.warning,
      steps: r.steps,
      officialUrl: r.url,
      evidenceUrl: r.evidence,
      reviewedAt: r.reviewedAt,
      validUntil: r.validUntil,
    })),
    deals: activeDeals.map((d) => ({
      title: d.title,
      category: d.category,
      benefit: d.benefit,
      eligibility: d.eligibility,
      terms: d.terms,
      source: d.source,
      officialUrl: d.url,
      evidenceUrl: d.evidenceUrl,
      endsAt: d.endsAt,
      reviewedAt: d.reviewedAt ?? catalog?.checkedAt ?? null,
      validUntil: d.validUntil ?? null,
    })),
  };
}

export function renderLlmsTxt(options: {
  payload: VerifiedDealsApiPayload;
  posts: readonly Pick<StaticBlogPost, 'title' | 'path' | 'summary' | 'excerpt'>[];
}): string {
  const { payload, posts } = options;
  const lines: string[] = [
    `# ${SITE_NAME} (AmazingIndex)`,
    '',
    `> ${SITE_SLOGAN} — ${SITE_INTRO}`,
    '',
    'AmazingIndex provides continuously verified decision data for indie developers and AI builders in Mainland China, including official-terms-verified free API/cloud/SaaS tiers, Mainland China payment/KYC requirements, verified indie SaaS revenue disclosures, and deep technical engineering guides.',
    '',
    '## Machine-Readable Endpoints',
    '',
    `- [Verified Free Tiers & Mainland China Deals JSON](${SITE_URL}/api/v1/verified-deals.json): Official-source-verified API credits, cloud hosting free tiers, and developer/student benefits with Mainland China eligibility and overage warnings.`,
    `- [Blog Sitemap](${SITE_URL}/sitemap-blog.xml): Canonical index of evergreen engineering deep-dives.`,
    `- [Startups Sitemap](${SITE_URL}/sitemap-startups.xml): Canonical index of verified indie SaaS & AI revenue cases.`,
    '',
    '## Core Verified Directories',
    '',
    `- [工具与免费额度核验表 (/deals)](${SITE_URL}/deals): ${payload.counts.freeTiers} verified free API/hosting/SaaS tiers and ${payload.counts.activeDeals} active verified offers.`,
    `- [独立开发产品与收入核验库 (/startups)](${SITE_URL}/startups): Cross-checked MRR/ARR disclosures, pricing models, and customer acquisition paths.`,
    `- [深度技术专栏 (/blog)](${SITE_URL}/blog): Architecture deep-dives, local LLM inference benchmarks, and practical guides.`,
    `- [独立人物志 (/people)](${SITE_URL}/people): Cross-verified profiles of indie builders and founders.`,
  ];

  if (payload.freeTiers.length > 0) {
    lines.push('', '## Verified Free API, Cloud & SaaS Tiers (CN-Mainland)');
    lines.push('');
    for (const item of payload.freeTiers.slice(0, 25)) {
      lines.push(
        `- **${item.name}** (${item.use}): ${item.quota} (${item.cycle}) · 门槛: ${item.requirement} · 国内提示: ${item.chinaAccessNote} · [官网](${item.officialUrl})`,
      );
    }
  }

  if (posts.length > 0) {
    lines.push('', '## Featured Engineering & Practical Guides');
    lines.push('');
    for (const post of posts.slice(0, 25)) {
      const blurb = (post.summary || post.excerpt || '').replace(/\s+/g, ' ').trim();
      lines.push(`- [${post.title}](${SITE_URL}${post.path})${blurb ? `: ${blurb}` : ''}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}
