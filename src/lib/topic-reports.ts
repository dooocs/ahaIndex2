// Pure data model, normalizers, and archive-ledger adapters for Proposition-Driven Daily Reports
// (Topic 01: GitHub Repo SaaS Commercialization Opportunities).
// Free of Vite macros so Node 22 unit tests and scripts/export-site-data.ts import it directly.
import type { ScoreRow } from './queries.ts';

export type PlaybookId = 'CHINA_ARBITRAGE' | 'AI_REBUILD' | 'AGENT_INFRA' | 'CLASSIC_CLOUD';
export type LicenseTier = 'GREEN' | 'YELLOW_STRICT' | 'RED_RESTRICTED';
export type TopicGrade = 'S' | 'A' | 'B' | 'C';

export interface TopicExternalFacts {
  has_official_saas: boolean;
  official_pricing_anchor: string;
  pricing_probe_url: string;
  china_giant_free_monopoly: boolean;
  china_market_status: string;
  compliance_risk_notes: string;
}

export interface TopicBlueprintCard {
  repo_key: string;
  repo_full_name: string;
  html_url: string;
  homepage_url: string;
  stars_count: number;
  stars_delta_24h: number;
  primary_language: string;
  license_spdx: string;
  license_tier: LicenseTier;
  grade: 'S' | 'A';
  final_score: number;
  primary_playbook: PlaybookId;
  primary_playbook_label: string;
  secondary_playbooks: PlaybookId[];
  secondary_playbook_labels: string[];
  domain_tags: string[];
  one_line_commercial_pitch: string;
  external_facts_verified: TopicExternalFacts;
  target_buyer_persona: string;
  why_they_pay: string;
  must_build_cloud_features: string[];
  pricing_strategy: string;
  gtm_cold_start: string;
  fatal_risks_and_pitfalls: string;
}

export interface TopicWatchlistItem {
  repo_full_name: string;
  html_url: string;
  homepage_url: string;
  stars_count: number;
  stars_delta_24h: number;
  license_spdx: string;
  license_tier: LicenseTier;
  grade: TopicGrade;
  final_score: number;
  primary_playbook: PlaybookId;
  primary_playbook_label: string;
  domain_tags: string[];
  highlight: string;
  blocker: string;
}

export interface TopicClusterRepoSample {
  repo_full_name: string;
  html_url: string;
  final_score: number;
  grade: TopicGrade;
  primary_playbook: PlaybookId;
  pitch: string;
}

export interface TopicClusterSignal {
  track_name: string;
  repo_count: number;
  avg_score: number;
  dominant_playbook: PlaybookId;
  dominant_playbook_label: string;
  signal_summary: string;
  sample_repos: TopicClusterRepoSample[];
}

export interface TopicStatsSummary {
  total_scanned: number;
  dedup_skipped: number;
  rule_filtered: number;
  triage_filtered: number;
  deep_evaluated: number;
  featured_count: number;
  watchlist_count: number;
}

export interface DailyTopicReport {
  report_date: string;
  topic_id: string;
  topic_order: number;
  topic_title: string;
  topic_subtitle: string;
  stats_summary: TopicStatsSummary;
  featured_blueprints: TopicBlueprintCard[];
  watchlist_items: TopicWatchlistItem[];
  cluster_signals: TopicClusterSignal[];
  updated_at?: string | null;
}

export const PLAYBOOK_LABELS: Record<PlaybookId, string> = {
  CHINA_ARBITRAGE: '出海反哺 · 国内版 SaaS',
  AI_REBUILD: 'AI 化重构 · 降维自动驾驶',
  AGENT_INFRA: 'Agent 基建 · 云端 MCP/API',
  CLASSIC_CLOUD: '经典平替 · 一键托管云',
};

export const LICENSE_TIER_LABELS: Record<
  LicenseTier,
  { badge: string; shortBadge: string; tone: 'safe' | 'caution' | 'restricted' }
> = {
  GREEN: { badge: '可商用托管', shortBadge: '可商用', tone: 'safe' },
  YELLOW_STRICT: { badge: '开源传染约束', shortBadge: '传染约束', tone: 'caution' },
  RED_RESTRICTED: { badge: '限直接托管 · 仅借鉴重写', shortBadge: '仅借鉴重写', tone: 'restricted' },
};

const VALID_PLAYBOOKS = new Set<string>(Object.keys(PLAYBOOK_LABELS));
const VALID_LICENSES = new Set<string>(Object.keys(LICENSE_TIER_LABELS));

function asPlaybook(val: unknown): PlaybookId {
  const s = typeof val === 'string' ? val.trim() : '';
  return (VALID_PLAYBOOKS.has(s) ? s : 'CLASSIC_CLOUD') as PlaybookId;
}

function asLicenseTier(val: unknown): LicenseTier {
  const s = typeof val === 'string' ? val.trim() : '';
  return (VALID_LICENSES.has(s) ? s : 'RED_RESTRICTED') as LicenseTier;
}

const META_PREFIX_RE =
  /^(?:基于\s*(?:tavily\s*)?搜索结果(?:与现行公开生态)?|搜索结果显示|据搜索结果|检索结果显示|官网探测(?:结果)?(?:显示|仅见)?|探测页面显示)[，,：:\s]*/i;

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val.trim() : fallback;
}

function asCleanCopy(val: unknown, fallback = ''): string {
  const raw = asStr(val, fallback);
  return raw ? raw.replace(META_PREFIX_RE, '').trim() : fallback;
}

function asNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function asStrArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((item) => asStr(item)).filter(Boolean);
}

function safeHttpsGithubOrWebUrl(raw: unknown, repoFullName = ''): string {
  const candidate = asStr(raw);
  if (/^https:\/\/[a-z0-9.-]+\//i.test(candidate)) return candidate;
  if (repoFullName && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repoFullName)) {
    return `https://github.com/${repoFullName}`;
  }
  return '';
}

export function normalizeTopicReport(raw: unknown): DailyTopicReport | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const reportDate = asStr(row.report_date).slice(0, 10);
  const topicId = asStr(row.topic_id);
  const topicTitle = asStr(row.topic_title);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate) || !topicId || !topicTitle) return null;

  const rawStats = (row.stats_summary && typeof row.stats_summary === 'object'
    ? row.stats_summary
    : {}) as Record<string, unknown>;

  const rawBlueprints = Array.isArray(row.featured_blueprints) ? row.featured_blueprints : [];
  const featured_blueprints: TopicBlueprintCard[] = [];
  for (const item of rawBlueprints) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Record<string, unknown>;
    const repoFullName = asStr(b.repo_full_name);
    const pitch = asStr(b.one_line_commercial_pitch);
    if (!repoFullName || !pitch) continue;
    const pb = asPlaybook(b.primary_playbook);
    const secPbs = asStrArray(b.secondary_playbooks)
      .filter((p): p is PlaybookId => VALID_PLAYBOOKS.has(p) && p !== pb);
    const facts = (b.external_facts_verified && typeof b.external_facts_verified === 'object'
      ? b.external_facts_verified
      : {}) as Record<string, unknown>;
    const grade = asStr(b.grade) === 'S' ? 'S' : 'A';
    const features = asStrArray(b.must_build_cloud_features);

    featured_blueprints.push({
      repo_key: asStr(b.repo_key, repoFullName.toLowerCase()),
      repo_full_name: repoFullName,
      html_url: safeHttpsGithubOrWebUrl(b.html_url, repoFullName),
      homepage_url: safeHttpsGithubOrWebUrl(b.homepage_url),
      stars_count: Math.max(0, Math.round(asNum(b.stars_count))),
      stars_delta_24h: Math.round(asNum(b.stars_delta_24h)),
      primary_language: asStr(b.primary_language),
      license_spdx: asStr(b.license_spdx, 'NOASSERTION'),
      license_tier: asLicenseTier(b.license_tier),
      grade,
      final_score: Math.round(asNum(b.final_score) * 10) / 10,
      primary_playbook: pb,
      primary_playbook_label: asStr(b.primary_playbook_label, PLAYBOOK_LABELS[pb]),
      secondary_playbooks: secPbs,
      secondary_playbook_labels: secPbs.map((p) => PLAYBOOK_LABELS[p]),
      domain_tags: asStrArray(b.domain_tags).slice(0, 3),
      one_line_commercial_pitch: asCleanCopy(pitch),
      external_facts_verified: {
        has_official_saas: Boolean(facts.has_official_saas),
        official_pricing_anchor: asCleanCopy(facts.official_pricing_anchor, '暂无官方付费云'),
        pricing_probe_url: safeHttpsGithubOrWebUrl(facts.pricing_probe_url),
        china_giant_free_monopoly: Boolean(facts.china_giant_free_monopoly),
        china_market_status: asCleanCopy(facts.china_market_status),
        compliance_risk_notes: asCleanCopy(facts.compliance_risk_notes),
      },
      target_buyer_persona: asCleanCopy(b.target_buyer_persona, '业务团队与独立企业'),
      why_they_pay: asCleanCopy(b.why_they_pay),
      must_build_cloud_features: features.length > 0 ? features.map((f) => asCleanCopy(f)) : ['多租户账号体系与高可用云端托管服务'],
      pricing_strategy: asCleanCopy(b.pricing_strategy),
      gtm_cold_start: asCleanCopy(b.gtm_cold_start),
      fatal_risks_and_pitfalls: asCleanCopy(b.fatal_risks_and_pitfalls),
    });
  }

  const rawWatchlist = Array.isArray(row.watchlist_items) ? row.watchlist_items : [];
  const watchlist_items: TopicWatchlistItem[] = [];
  for (const item of rawWatchlist) {
    if (!item || typeof item !== 'object') continue;
    const w = item as Record<string, unknown>;
    const repoFullName = asStr(w.repo_full_name);
    const highlight = asStr(w.highlight);
    if (!repoFullName || !highlight) continue;
    const pb = asPlaybook(w.primary_playbook);
    const rawGrade = asStr(w.grade);
    const grade: TopicGrade = rawGrade === 'S' || rawGrade === 'A' || rawGrade === 'C' ? rawGrade : 'B';

    watchlist_items.push({
      repo_full_name: repoFullName,
      html_url: safeHttpsGithubOrWebUrl(w.html_url, repoFullName),
      homepage_url: safeHttpsGithubOrWebUrl(w.homepage_url),
      stars_count: Math.max(0, Math.round(asNum(w.stars_count))),
      stars_delta_24h: Math.round(asNum(w.stars_delta_24h)),
      license_spdx: asStr(w.license_spdx, 'NOASSERTION'),
      license_tier: asLicenseTier(w.license_tier),
      grade,
      final_score: Math.round(asNum(w.final_score) * 10) / 10,
      primary_playbook: pb,
      primary_playbook_label: asStr(w.primary_playbook_label, PLAYBOOK_LABELS[pb]),
      domain_tags: asStrArray(w.domain_tags).slice(0, 3),
      highlight,
      blocker: asStr(w.blocker, '需补充二开评估'),
    });
  }

  const rawClusters = Array.isArray(row.cluster_signals) ? row.cluster_signals : [];
  const cluster_signals: TopicClusterSignal[] = [];
  for (const item of rawClusters) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const trackName = asStr(c.track_name);
    if (!trackName) continue;
    const pb = asPlaybook(c.dominant_playbook);
    const rawSamples = Array.isArray(c.sample_repos) ? c.sample_repos : [];
    const sample_repos: TopicClusterRepoSample[] = rawSamples
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s) => {
        const rf = asStr(s.repo_full_name);
        const sg = asStr(s.grade);
        return {
          repo_full_name: rf,
          html_url: safeHttpsGithubOrWebUrl(s.html_url, rf),
          final_score: Math.round(asNum(s.final_score) * 10) / 10,
          grade: (sg === 'S' || sg === 'A' || sg === 'C' ? sg : 'B') as TopicGrade,
          primary_playbook: asPlaybook(s.primary_playbook),
          pitch: asStr(s.pitch),
        };
      })
      .filter((s) => Boolean(s.repo_full_name));

    cluster_signals.push({
      track_name: trackName,
      repo_count: Math.max(sample_repos.length, Math.round(asNum(c.repo_count))),
      avg_score: Math.round(asNum(c.avg_score) * 10) / 10,
      dominant_playbook: pb,
      dominant_playbook_label: asStr(c.dominant_playbook_label, PLAYBOOK_LABELS[pb]),
      signal_summary: asStr(c.signal_summary),
      sample_repos,
    });
  }

  return {
    report_date: reportDate,
    topic_id: topicId,
    topic_order: Math.max(1, Math.round(asNum(row.topic_order, 1))),
    topic_title: topicTitle,
    topic_subtitle: asStr(row.topic_subtitle),
    stats_summary: {
      total_scanned: Math.max(0, Math.round(asNum(rawStats.total_scanned))),
      dedup_skipped: Math.max(0, Math.round(asNum(rawStats.dedup_skipped))),
      rule_filtered: Math.max(0, Math.round(asNum(rawStats.rule_filtered))),
      triage_filtered: Math.max(0, Math.round(asNum(rawStats.triage_filtered))),
      deep_evaluated: Math.max(0, Math.round(asNum(rawStats.deep_evaluated))),
      featured_count: featured_blueprints.length,
      watchlist_count: watchlist_items.length,
    },
    featured_blueprints,
    watchlist_items,
    cluster_signals,
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : null,
  };
}

/**
 * Converts proposition reports into synthetic ScoreRow entries for edition dates
 * that do not exist in legacy `published_edition_items`, keeping summary.json,
 * monthly archive calendars, and Sidebar stats consistent.
 */
export function topicReportsToScoreRows(
  reports: readonly DailyTopicReport[],
  existingLegacyDates: ReadonlySet<string> = new Set(),
): ScoreRow[] {
  const byDate = new Map<string, DailyTopicReport[]>();
  for (const rep of reports) {
    if (existingLegacyDates.has(rep.report_date)) continue;
    const list = byDate.get(rep.report_date) ?? [];
    list.push(rep);
    byDate.set(rep.report_date, list);
  }

  const dates = [...byDate.keys()].sort((a, b) => b.localeCompare(a));
  const out: ScoreRow[] = [];

  for (const date of dates) {
    const dayReports = (byDate.get(date) ?? []).sort((a, b) => a.topic_order - b.topic_order);
    let rank = 1;
    for (const rep of dayReports) {
      for (const bp of rep.featured_blueprints) {
        out.push({
          snapshot_date: date,
          processed_item_id: `topic-${rep.topic_id}-${date}-${bp.repo_key.replace('/', '-')}`,
          rank: rank++,
          aha_index: Math.min(1, Math.max(0, bp.final_score / 100)),
          processed_title: `${bp.repo_full_name}：${bp.one_line_commercial_pitch}`,
          source_name: bp.primary_playbook_label,
          tags: [`${bp.grade}级立项`, ...bp.domain_tags].slice(0, 3),
          original_url: bp.html_url,
        });
      }
      for (const wl of rep.watchlist_items) {
        out.push({
          snapshot_date: date,
          processed_item_id: `topic-${rep.topic_id}-${date}-${wl.repo_full_name.toLowerCase().replace('/', '-')}`,
          rank: rank++,
          aha_index: Math.min(1, Math.max(0, wl.final_score / 100)),
          processed_title: `${wl.repo_full_name}：${wl.highlight}`,
          source_name: wl.primary_playbook_label,
          tags: ['观察池', ...wl.domain_tags].slice(0, 3),
          original_url: wl.html_url,
        });
      }
    }

    if (rank === 1 && dayReports.length > 0) {
      const first = dayReports[0];
      out.push({
        snapshot_date: date,
        processed_item_id: `topic-${first.topic_id}-${date}-summary`,
        rank: 1,
        aha_index: 0.6,
        processed_title: `${first.topic_title}（扫描 ${first.stats_summary.total_scanned} 项 · 今日无 S/A 级标的）`,
        source_name: '命题研判',
        tags: ['SaaS机会'],
        original_url: '',
      });
    }
  }

  return out;
}
