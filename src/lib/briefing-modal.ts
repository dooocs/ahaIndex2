import type { ProcessedItem } from './types.ts';
import { buildV2exViewModel, isV2exItem } from './v2ex.ts';

export interface BriefingModalMetric {
  label: string;
  value: string;
}

export interface BriefingModalReplyHighlight {
  author: string;
  point: string;
}

export interface BriefingModalRawComment {
  author: string;
  badge: string;
  text: string;
}

export interface BriefingModalTweet {
  author: string;
  statsText: string;
  text: string;
}

export interface BriefingModalCompetitor {
  name: string;
  starsText: string;
  comparison: string;
}

export interface BriefingModalExternalSource {
  url: string;
  label: string;
  kind: 'repo' | 'tool';
}

export interface BriefingModalDigestSection {
  label: string;
  byline: string;
  overviewParagraphs: string[];
  keyPoints: string[];
  tweets: BriefingModalTweet[];
  rawPostDisclosure: {
    summaryLabel: string;
    paragraphs: string[];
    subtles: string[];
  } | null;
}

export interface BriefingModalEditorialSection {
  insightParagraphs: string[];
  ecosystem: {
    maturityLabel: string;
    maturityTone: 'production' | 'beta' | 'experimental' | 'neutral';
    position: string;
    uniqueValue: string;
    competitors: BriefingModalCompetitor[];
  } | null;
}

export interface BriefingModalCommunitySection {
  sentimentLabel: string;
  sentimentTone: 'positive' | 'mixed' | 'negative' | 'neutral';
  countLabel: string;
  coreDebate: string;
  summaryParagraphs: string[];
  highlights: BriefingModalReplyHighlight[];
  alternatives: string[];
  rawComments: BriefingModalRawComment[];
}

export interface BriefingModalNoveltySection {
  isDailyNewThing: boolean;
  kind: 'new_concept' | 'new_product' | 'new_repo';
  kindLabel: string;
  term: string;
  oneLiner: string;
  whyNew: string;
  scarcityLevel: 'zero_footprint' | 'sparse_footprint';
  footprintLabel: string;
  searchQuery: string;
  priorExternalHits: number;
  launchEchoHits: number;
  repoAgeLabel: string;
}

export interface BriefingModalItem {
  index: number;
  id: string;
  snapshotDate: string;
  numLabel: string;
  dateLabel: string;
  title: string;
  subtitle: string;
  category: string;
  tags: string[];
  sourceName: string;
  ahaScore: string;
  memberOnly: boolean;
  metrics: BriefingModalMetric[];
  novelty: BriefingModalNoveltySection | null;
  digest: BriefingModalDigestSection;
  editorial: BriefingModalEditorialSection | null;
  community: BriefingModalCommunitySection | null;
  externalSource: BriefingModalExternalSource | null;
}

const BLOCKED_COMMUNITY_HOSTS = new Set([
  'v2ex.com',
  'www.v2ex.com',
  'linux.do',
  'www.linux.do',
  'reddit.com',
  'www.reddit.com',
  'old.reddit.com',
  'redd.it',
  'news.ycombinator.com',
  'x.com',
  'www.x.com',
  'twitter.com',
  'www.twitter.com',
]);

const NON_REPO_GITHUB_ROOTS = new Set([
  'about',
  'blog',
  'collections',
  'customer-stories',
  'enterprise',
  'events',
  'explore',
  'features',
  'login',
  'marketplace',
  'notifications',
  'orgs',
  'pricing',
  'readme',
  'search',
  'security',
  'settings',
  'signup',
  'sponsors',
  'topics',
  'trending',
]);

const TOOL_DIRECTORY_SOURCES = new Set([
  'product hunt',
  'producthunt',
  'devhunt',
  'trustmrr',
  'uneed',
  'microlaunch',
  'betalist',
  'theresanaiforthat',
]);

const SENTIMENT_LABELS: Record<string, { label: string; tone: 'positive' | 'mixed' | 'negative' }> = {
  positive: { label: '整体偏正面', tone: 'positive' },
  mixed: { label: '观点分歧', tone: 'mixed' },
  negative: { label: '整体偏负面', tone: 'negative' },
};

const MATURITY_LABELS: Record<string, { label: string; tone: 'production' | 'beta' | 'experimental' }> = {
  production: { label: 'Production', tone: 'production' },
  beta: { label: 'Beta', tone: 'beta' },
  experimental: { label: 'Experimental', tone: 'experimental' },
};

function parseRecord(value: unknown): Record<string, any> {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, any>) : {};
    } catch {
      return {};
    }
  }
  return typeof value === 'object' ? (value as Record<string, any>) : {};
}

function cleanText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function toParagraphs(value: unknown): string[] {
  const text = cleanText(value);
  if (!text) return [];
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function toStringList(value: unknown, maxItems = 6): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => cleanText(entry))
    .filter(Boolean)
    .slice(0, maxItems);
}

function formatNumber(value: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value ?? '');
  if (Math.abs(num) >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}m`;
  if (Math.abs(num) >= 1_000) return `${(num / 1_000).toFixed(1)}k`;
  return String(num);
}

function cleanMetricLabel(label: string): string {
  return label.replace(/^[^A-Za-z0-9\u4e00-\u9fff]+/, '').trim() || label;
}

function isGithubRepoUrl(parsed: URL): boolean {
  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') return false;
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length < 2) return false;
  return !NON_REPO_GITHUB_ROOTS.has(parts[0].toLowerCase());
}

function isCodeHostRepoUrl(parsed: URL): boolean {
  if (isGithubRepoUrl(parsed)) return true;
  const host = parsed.hostname.toLowerCase();
  const parts = parsed.pathname.split('/').filter(Boolean);
  if ((host === 'gitlab.com' || host === 'codeberg.org') && parts.length >= 2) {
    return true;
  }
  return false;
}

/**
 * Plan B External Link Policy:
 * - Zero external links for V2EX, LINUX DO, Reddit, HackerNews discussions/articles,
 *   Twitter/X digests, and news/blog articles.
 * - Subtle secondary source link ONLY for open-source repositories and developer tools/products.
 */
export function resolveModalExternalSource(item: {
  source_name?: string | null;
  content_type?: string | null;
  original_url?: string | null;
  url?: string | null;
  extra?: unknown;
}): BriefingModalExternalSource | null {
  if (isV2exItem(item)) return null;

  const contentType = (item.content_type ?? '').trim().toLowerCase();
  if (contentType === 'tweet_digest' || contentType === 'v2ex_hot' || contentType === 'linuxdo_hot') {
    return null;
  }

  const sourceNorm = (item.source_name ?? '').trim().toLowerCase();
  if (sourceNorm === 'v2ex' || sourceNorm === 'linux do' || sourceNorm === 'linux.do' || sourceNorm === 'reddit') {
    return null;
  }

  const rawUrl = (item.original_url ?? item.url ?? '').trim();
  if (!rawUrl) return null;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (
    BLOCKED_COMMUNITY_HOSTS.has(host) ||
    host.endsWith('.v2ex.com') ||
    host.endsWith('.reddit.com')
  ) {
    return null;
  }

  if (isGithubRepoUrl(parsed)) {
    return { url: rawUrl, label: 'GitHub 仓库', kind: 'repo' };
  }
  if (host === 'huggingface.co' || host.endsWith('.huggingface.co') || contentType === 'hf_model') {
    return { url: rawUrl, label: 'HuggingFace 主页', kind: 'repo' };
  }
  if (contentType === 'repo' || isCodeHostRepoUrl(parsed)) {
    return { url: rawUrl, label: '代码仓库', kind: 'repo' };
  }

  if (
    contentType === 'product_hunt' ||
    contentType === 'product' ||
    TOOL_DIRECTORY_SOURCES.has(sourceNorm)
  ) {
    return { url: rawUrl, label: '产品主页', kind: 'tool' };
  }

  return null;
}

function buildMetrics(item: ProcessedItem, extra: Record<string, any>, rawMetrics: Record<string, any>, v2exReplyCount = 0, v2exNode = '', v2exAuthor = ''): BriefingModalMetric[] {
  const metrics: BriefingModalMetric[] = [];
  const seen = new Set<string>();

  const add = (label: string, value: unknown) => {
    if (value === undefined || value === null || value === '') return;
    const clean = cleanMetricLabel(label);
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) return;
    seen.add(key);
    metrics.push({
      label: clean,
      value: typeof value === 'number' ? formatNumber(value) : String(value),
    });
  };

  if (item.display_metrics?.items) {
    for (const m of item.display_metrics.items) {
      if (m.label !== '📖 来源') add(m.label, m.value);
    }
  }

  const lowerSource = (item.source_name ?? '').toLowerCase();
  if (lowerSource.includes('github') || (item.content_type ?? '').toLowerCase() === 'repo') {
    add('Stars', rawMetrics.stars ?? rawMetrics.stargazers_count);
    add('Forks', rawMetrics.forks ?? rawMetrics.forks_count);
    add('Language', extra.language ?? rawMetrics.language);
  }
  if (lowerSource.includes('hackernews') || lowerSource.includes('hacker news')) {
    add('Score', rawMetrics.score);
    add('Comments', rawMetrics.comments);
  }
  if (isV2exItem(item)) {
    if (v2exNode || extra.node) add('节点', v2exNode || extra.node);
    const replies = rawMetrics.replies ?? v2exReplyCount;
    if (Number(replies) > 0) add('回复', Number(replies));
    const op = (v2exAuthor || item.author || '').replace(/^@/, '').trim();
    if (op) add('楼主', `@${op}`);
  }

  return metrics.slice(0, 5);
}

function normalizeHighlights(raw: unknown, maxItems = 4): BriefingModalReplyHighlight[] {
  if (!Array.isArray(raw)) return [];
  const out: BriefingModalReplyHighlight[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string') {
      const point = cleanText(entry);
      if (point) out.push({ author: '', point });
    } else if (entry && typeof entry === 'object') {
      const point = cleanText((entry as Record<string, unknown>).point);
      if (!point) continue;
      const author = cleanText((entry as Record<string, unknown>).author).replace(/^@/, '');
      out.push({ author, point });
    }
    if (out.length >= maxItems) break;
  }
  return out;
}

function normalizeHnRawComments(raw: unknown, maxItems = 5): BriefingModalRawComment[] {
  if (!Array.isArray(raw)) return [];
  const out: BriefingModalRawComment[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const text = cleanText(rec.text);
    if (!text) continue;
    const author = cleanText(rec.author).replace(/^@/, '') || '匿名';
    const pts = Number(rec.points ?? rec.thanked ?? 0) || 0;
    const badge = pts > 0 ? `▲ ${formatNumber(pts)}` : '';
    out.push({ author, badge, text });
    if (out.length >= maxItems) break;
  }
  return out;
}

const NOVELTY_KIND_FALLBACK: Record<string, { kind: 'new_concept' | 'new_product' | 'new_repo'; label: string }> = {
  new_concept: { kind: 'new_concept', label: '新概念' },
  new_product: { kind: 'new_product', label: '新产品' },
  new_repo: { kind: 'new_repo', label: '新仓库' },
};

export function extractBriefingNovelty(item: Pick<ProcessedItem, 'extra'>): BriefingModalNoveltySection | null {
  const extra = parseRecord(item.extra);
  const enrichment = parseRecord(extra.enrichment);
  const rawNov = parseRecord(enrichment.novelty);
  if (!rawNov.is_verified_new_thing && !rawNov.is_daily_new_thing && extra.daily_new_thing !== true) {
    return null;
  }

  const term = cleanText(rawNov.term);
  const oneLiner = cleanText(rawNov.one_liner);
  if (!term || !oneLiner) {
    return null;
  }

  const kindRaw = cleanText(rawNov.novelty_kind).toLowerCase();
  const kindMeta = NOVELTY_KIND_FALLBACK[kindRaw] ?? NOVELTY_KIND_FALLBACK.new_product;
  const kindLabel = cleanText(rawNov.kind_label) || kindMeta.label;
  const whyNew = cleanText(rawNov.why_new);
  const scarcityRaw = cleanText(rawNov.scarcity_level).toLowerCase();
  const scarcityLevel: 'zero_footprint' | 'sparse_footprint' =
    scarcityRaw === 'zero_footprint' ? 'zero_footprint' : 'sparse_footprint';
  const priorExternalHits = Math.max(0, Number(rawNov.prior_external_hits ?? 0) || 0);
  const launchEchoHits = Math.max(0, Number(rawNov.launch_echo_hits ?? 0) || 0);
  const footprintLabel =
    cleanText(rawNov.footprint_label) ||
    (priorExternalHits === 0 ? '全网历史 0 收录' : `全网仅 ${priorExternalHits} 条早期记录`);
  const searchQuery = cleanText(rawNov.search_query) || `"${term}"`;

  let repoAgeLabel = '';
  if (rawNov.repo_age_days !== undefined && rawNov.repo_age_days !== null && rawNov.repo_age_days !== '') {
    const days = Number(rawNov.repo_age_days);
    if (Number.isFinite(days) && days >= 0) {
      repoAgeLabel = days === 0 ? '今日新建仓' : `建仓 ${Math.round(days)} 天`;
    }
  }

  return {
    isDailyNewThing: Boolean(rawNov.is_daily_new_thing === true || extra.daily_new_thing === true),
    kind: kindMeta.kind,
    kindLabel,
    term,
    oneLiner,
    whyNew,
    scarcityLevel,
    footprintLabel,
    searchQuery,
    priorExternalHits,
    launchEchoHits,
    repoAgeLabel,
  };
}

export function buildBriefingModalItem(item: ProcessedItem, index: number): BriefingModalItem {
  const extra = parseRecord(item.extra);
  const rawMetrics = parseRecord(item.raw_metrics);
  const enrichment = parseRecord(extra.enrichment);
  const contentDigest = parseRecord(enrichment.content_digest);
  const novelty = extractBriefingNovelty(item);
  const v2ex = buildV2exViewModel(item);
  const externalSource = resolveModalExternalSource(item);

  const title = cleanText(item.processed_title || item.title) || '无标题';
  const rawCandidate = cleanText(
    v2ex?.originalTitle || extra.repo_full_name || extra.original_title || item.title,
  );
  const subtitle =
    rawCandidate && rawCandidate.toLowerCase() !== title.toLowerCase() ? rawCandidate : '';

  const tagsAll = Array.isArray(item.tags) ? item.tags.map((t) => cleanText(t)).filter(Boolean) : [];
  const category = tagsAll[0] || cleanText(item.category) || '综合';
  const tags = tagsAll.slice(1, 4);
  const dateLabel = (item.snapshot_date || '').replace(/-/g, '.');
  const numLabel = `NO. ${String(index + 1).padStart(3, '0')}`;
  const ahaScore = ((Number(item.aha_index) || 0) * 100).toFixed(1);
  const memberOnly = extra.access === 'member';

  const metrics = buildMetrics(
    item,
    extra,
    rawMetrics,
    v2ex?.replyCount ?? 0,
    v2ex?.node ?? '',
    v2ex?.author ?? '',
  );

  // Layer 1: Original Content Reconstruction
  let digest: BriefingModalDigestSection;
  const rawTweets = Array.isArray(extra.tweets) ? extra.tweets : [];
  if (v2ex) {
    const overviewParagraphs =
      v2ex.postSummaryParagraphs.length > 0
        ? v2ex.postSummaryParagraphs
        : toParagraphs(item.summary);
    const byline = [
      v2ex.node,
      v2ex.author ? `@${v2ex.author}` : '',
      v2ex.replyCount > 0 ? `${v2ex.replyCount} 条回复` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const hasRawPost = v2ex.postContentParagraphs.length > 0 || v2ex.subtles.length > 0;
    digest = {
      label: '原帖内容还原',
      byline,
      overviewParagraphs: overviewParagraphs.length > 0 ? overviewParagraphs : ['暂无原帖摘要'],
      keyPoints: v2ex.postHighlights.slice(0, 5),
      tweets: [],
      rawPostDisclosure: hasRawPost
        ? {
            summaryLabel: `展开原帖原文${v2ex.subtles.length > 0 ? `（含 ${v2ex.subtles.length} 条附言）` : ''}`,
            paragraphs: v2ex.postContentParagraphs,
            subtles: v2ex.subtles,
          }
        : null,
    };
  } else if ((item.content_type ?? '').trim().toLowerCase() === 'tweet_digest' && rawTweets.length > 0) {
    const tweets: BriefingModalTweet[] = rawTweets
      .filter((t: unknown): t is Record<string, unknown> => Boolean(t) && typeof t === 'object')
      .map((t) => {
        const author = cleanText(t.author).replace(/^@/, '') || 'unknown';
        const likes = Number(t.likes) || 0;
        const retweets = Number(t.retweets) || 0;
        const statsParts = [
          likes > 0 ? `♥ ${formatNumber(likes)}` : '',
          retweets > 0 ? `↻ ${formatNumber(retweets)}` : '',
        ].filter(Boolean);
        return {
          author,
          statsText: statsParts.join(' · '),
          text: cleanText(t.text),
        };
      })
      .filter((t) => Boolean(t.text));
    digest = {
      label: `推文原帖整理 · ${tweets.length} 条`,
      byline: '',
      overviewParagraphs: toParagraphs(item.summary),
      keyPoints: [],
      tweets,
      rawPostDisclosure: null,
    };
  } else {
    const digestParagraphs = toParagraphs(contentDigest.overview);
    const keyPoints = toStringList(contentDigest.key_points, 5);
    const fidelity = cleanText(contentDigest.source_fidelity);
    const hasFullDigest = digestParagraphs.length > 0 && fidelity !== 'headline_only';

    let sectionLabel = '核心内容摘要';
    if (hasFullDigest) {
      if (externalSource?.kind === 'repo') {
        sectionLabel = '项目与 README 核心还原';
      } else if (externalSource?.kind === 'tool') {
        sectionLabel = '产品功能与机制还原';
      } else {
        sectionLabel = '原文核心内容还原';
      }
    }

    const fallbackParagraphs = toParagraphs(item.summary);
    const extraDesc = cleanText(extra.description);
    if (
      !hasFullDigest &&
      extraDesc &&
      extraDesc.length <= 280 &&
      !fallbackParagraphs.some((p) => p.includes(extraDesc))
    ) {
      fallbackParagraphs.push(extraDesc);
    }

    const finalParagraphs =
      digestParagraphs.length > 0
        ? digestParagraphs
        : fallbackParagraphs.length > 0
          ? fallbackParagraphs
          : ['暂无内容摘要'];

    digest = {
      label: sectionLabel,
      byline: '',
      overviewParagraphs: finalParagraphs,
      keyPoints,
      tweets: [],
      rawPostDisclosure: null,
    };
  }

  // Layer 2: Editorial Judgment & Ecosystem Comparison
  const insightParagraphs = toParagraphs(item.expert_insight);
  const rawCompetitors = Array.isArray(enrichment.competitors) ? enrichment.competitors : [];
  const competitors: BriefingModalCompetitor[] = rawCompetitors
    .filter((c: unknown): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
    .map((c) => ({
      name: cleanText(c.name),
      starsText: Number(c.stars) > 0 ? `★ ${formatNumber(c.stars)}` : '',
      comparison: cleanText(c.comparison),
    }))
    .filter((c) => Boolean(c.name))
    .slice(0, 4);

  const maturityKey = cleanText(enrichment.maturity).toLowerCase();
  const maturityMeta = MATURITY_LABELS[maturityKey] ?? null;
  const ecosystemPosition = cleanText(enrichment.ecosystem_position);
  const uniqueValue = cleanText(enrichment.unique_value);
  const hasEcosystem = Boolean(
    maturityMeta || ecosystemPosition || uniqueValue || competitors.length > 0,
  );

  const editorial: BriefingModalEditorialSection | null =
    insightParagraphs.length > 0 || hasEcosystem
      ? {
          insightParagraphs,
          ecosystem: hasEcosystem
            ? {
                maturityLabel: maturityMeta?.label ?? cleanText(enrichment.maturity),
                maturityTone: maturityMeta?.tone ?? 'neutral',
                position: ecosystemPosition,
                uniqueValue,
                competitors,
              }
            : null,
        }
      : null;

  // Layer 3: Community Feedback & Real-world Testing
  let community: BriefingModalCommunitySection | null = null;
  if (v2ex) {
    const sMeta = v2ex.sentiment ? SENTIMENT_LABELS[v2ex.sentiment] : null;
    const rawComments: BriefingModalRawComment[] = v2ex.topCommentsRaw.map((c) => ({
      author: c.author,
      badge: c.thanked > 0 ? `♥ ${formatNumber(c.thanked)}` : '',
      text: c.text,
    }));
    const alternatives = v2ex.keyResources
      .map((r) => (r.note ? `${r.name}（${r.note}）` : r.name))
      .slice(0, 5);
    const hasCommunity = Boolean(
      v2ex.coreDebate ||
        v2ex.discussionSummaryParagraphs.length > 0 ||
        v2ex.replyHighlights.length > 0 ||
        rawComments.length > 0 ||
        alternatives.length > 0,
    );
    if (hasCommunity) {
      community = {
        sentimentLabel: sMeta?.label ?? '',
        sentimentTone: sMeta?.tone ?? 'neutral',
        countLabel: v2ex.replyCount > 0 ? `共 ${v2ex.replyCount} 条回复` : '',
        coreDebate: v2ex.coreDebate,
        summaryParagraphs: v2ex.discussionSummaryParagraphs,
        highlights: v2ex.replyHighlights.slice(0, 4),
        alternatives,
        rawComments,
      };
    }
  } else {
    const sKey = cleanText(enrichment.sentiment).toLowerCase();
    const sMeta = SENTIMENT_LABELS[sKey] ?? null;
    const commentCount = Number(enrichment.comment_count ?? rawMetrics.comments ?? 0) || 0;
    const coreDebate = cleanText(enrichment.core_debate);
    const summaryParagraphs = toParagraphs(contentDigest.community_summary);
    const digestHighlights = normalizeHighlights(contentDigest.reply_highlights, 4);
    const hnInsights = normalizeHighlights(enrichment.top_insights, 4);
    const highlights = digestHighlights.length > 0 ? digestHighlights : hnInsights;
    const alternatives = toStringList(enrichment.alternatives, 5);
    const rawComments = normalizeHnRawComments(enrichment.top_comments_raw, 5);

    const hasCommunity = Boolean(
      coreDebate ||
        summaryParagraphs.length > 0 ||
        highlights.length > 0 ||
        alternatives.length > 0 ||
        rawComments.length > 0,
    );
    if (hasCommunity) {
      community = {
        sentimentLabel: sMeta?.label ?? '',
        sentimentTone: sMeta?.tone ?? 'neutral',
        countLabel: commentCount > 0 ? `共 ${commentCount} 条讨论` : '',
        coreDebate,
        summaryParagraphs,
        highlights,
        alternatives,
        rawComments,
      };
    }
  }

  return {
    index,
    id: String(item.processed_item_id || item.id || index),
    snapshotDate: String(item.snapshot_date || ''),
    numLabel,
    dateLabel,
    title,
    subtitle,
    category,
    tags,
    sourceName: cleanText(item.source_name),
    ahaScore,
    memberOnly,
    metrics,
    novelty,
    digest,
    editorial,
    community,
    externalSource,
  };
}

export function buildBriefingModalPayload(items: ProcessedItem[]): BriefingModalItem[] {
  return items.map((item, idx) => buildBriefingModalItem(item, idx));
}

/**
 * Safely serializes JSON for embedding inside `<script type="application/json">`.
 * Escapes `<`, `>`, `&`, U+2028, and U+2029 so embedded titles/bodies like `</script>` cannot break HTML parsing.
 */
export function serializeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
