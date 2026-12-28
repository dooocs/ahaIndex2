import type { Candidate } from './deal-candidates.ts';
import { dealUntil, type Deal } from './deals.ts';
import type { Resource } from './free-resources.ts';
import {
  capacityLabels,
  capacityRank,
  categories,
  classifyCandidateDemand,
  domainGuidance,
  domainSubDimensions,
  isBuilderCandidate,
  profileForDeal,
  profileForResource,
  subDimensionEmptyAdvice,
  subDimensionRank,
  type BarrelBreakdown,
  type CapacityLevel,
  type CompareTable,
  type Group,
  type SubDimension,
} from './deal-taxonomy.ts';

export {
  capacityLabels,
  capacityRank,
  categories,
  classifyCandidateDemand,
  domainGuidance,
  domainSubDimensions,
  isBuilderCandidate,
  subDimensionEmptyAdvice,
  subDimensionRank,
  type BarrelBreakdown,
  type CapacityLevel,
  type CompareTable,
  type Group,
  type SubDimension,
};

export const markets = {
  cn: '国内',
  overseas: '海外',
} as const;

export type Market = keyof typeof markets;
export const defaultMarket: Market = 'cn';
export const pageSize = 20;
export const subPreviewSize = 3;
export const brevoLimit = '部分邮件可能被判为垃圾邮件';
const date = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
export const clock = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const accessLabels = {
  account: '可注册申请',
  identity: '需实名认证',
  filing: '需备案域名',
  card: '需银行卡验证',
  open: '可直接使用',
};

// Global/overseas developer platforms, cloud vendors, and cross-border deal channels
// remain classified as 'overseas' even when they publish localized zh-CN landing pages.
const OVERSEAS_HOSTS = [
  'github.com', 'jetbrains.com', 'jetbrains.com.cn', 'microsoft.com',
  'amazon.com', 'amazonaws.com', 'google.com', 'cloudflare.com', 'oracle.com', 'ibm.com',
  'vercel.com', 'netlify.com', 'render.com', 'supabase.com', 'linear.app', 'stripe.com',
  'brevo.com', 'resend.com', 'tavily.com', 'firecrawl.dev',
  'openrouter.ai', 'groq.com', 'huggingface.co', 'postman.com', 'figma.com', 'notion.com', 'notion.so',
  'epicgames.com', 'steampowered.com', 'gog.com', 'indiegala.com', 'gamerpower.com',
  '55haitao.com', 'unionpayintl.com',
];

// Mainland China cloud providers, developer platforms, domestic banks, and domestic deal issuers/portals
// that operate on non-.cn TLDs (.com / .org). All *.cn domains (except OVERSEAS_HOSTS) also match 'cn'.
const CN_HOSTS = [
  'aliyun.com', 'tencent.com', 'qcloud.com', 'myqcloud.com', 'edgeone.ai', 'huaweicloud.com', 'huawei.com',
  'baidu.com', 'bdstatic.com', 'amap.com', 'qweather.com', 'volcengine.com', 'gitee.com',
  'deepseek.com', 'minimaxi.com', 'baichuan-ai.com', 'stepfun.com', 'qiniu.com', 'upyun.com',
  'bitiful.com', 'cnb.cool', 'sqlpub.com', 'sendcloud.net',
  'easemob.com', 'apifox.com', 'eolink.com',
  'meituan.com', 'abchina.com', 'ccb.com', 'psbc.com', 'czbank.com', 'cmbchina.com',
  'bankcomm.com', 'cebbank.com', 'pingan.com', 'citicbank.com',
  'smzdm.com', 'manmanbuy.com', 'vooqqqm.com', 'ithome.com', 'yangmaodui.com', 'mfzy.org', 'v2ex.com',
];

// App/software deal aggregators carry both domestic Chinese apps and overseas foreign-language apps.
const APP_CURATION_HOSTS = [
  'zw.applecompare.com', 'mergeek.com', 'appinn.com', 'apps.apple.com',
];

const CJK_RE = /[\u4e00-\u9fff]/;
const FOREIGN_SCRIPT_RE = /[\uac00-\ud7af\u3040-\u30ff]/;
const OVERSEAS_DEAL_RE = /境外(?:消费|满|返|刷|立减|返现|用卡|出行|线下)|海淘|跨境|美区|日区|港区\s*App|外区|Epic\s*喜加一|Steam\s*喜加一|赛博领鸡蛋|和外国人/i;

function hostOf(url: string): string {
  const raw = url.split('/')[2] || '';
  return raw.toLowerCase().replace(/:\d+$/, '').replace(/\.+$/, '');
}

function matchesHost(host: string, list: readonly string[]): boolean {
  const clean = host.toLowerCase().replace(/\.+$/, '');
  if (!clean) return false;
  return list.some(domain => clean === domain || clean.endsWith('.' + domain));
}

function isCnHost(host: string): boolean {
  const clean = host.toLowerCase().replace(/\.+$/, '');
  if (!clean || matchesHost(clean, OVERSEAS_HOSTS)) return false;
  if (clean.endsWith('.cn')) return true;
  return matchesHost(clean, CN_HOSTS);
}

function isDomesticAppTitle(title: string): boolean {
  if (FOREIGN_SCRIPT_RE.test(title)) return false;
  return CJK_RE.test(title);
}

export function resourceMarket(r: Pick<Resource, 'url' | 'name'> & { market?: Market }): Market {
  if (r.market === 'cn' || r.market === 'overseas') return r.market;
  return isCnHost(hostOf(r.url)) ? 'cn' : 'overseas';
}

export function dealMarket(o: Pick<Deal, 'title' | 'benefit' | 'eligibility' | 'source' | 'url'> & { market?: Market }): Market {
  if (o.market === 'cn' || o.market === 'overseas') return o.market;
  const host = hostOf(o.url);
  if (matchesHost(host, OVERSEAS_HOSTS)) return 'overseas';
  if (OVERSEAS_DEAL_RE.test(`${o.title} ${o.source} ${o.benefit}`)) return 'overseas';
  if (matchesHost(host, APP_CURATION_HOSTS)) return isDomesticAppTitle(o.title) ? 'cn' : 'overseas';
  if (isCnHost(host)) return 'cn';
  return 'overseas';
}

export function candidateMarket(c: Pick<Candidate, 'name' | 'domain' | 'url' | 'source' | 'group' | 'summary'> & { market?: Market }): Market {
  if (c.market === 'cn' || c.market === 'overseas') return c.market;
  const domain = c.domain.toLowerCase().replace(/\.+$/, '');
  const urlHost = hostOf(c.url);
  if (c.source === 'pack' || matchesHost(domain, OVERSEAS_HOSTS) || matchesHost(urlHost, OVERSEAS_HOSTS)) {
    return 'overseas';
  }
  if (c.group === 'deal' || c.group === 'edu') {
    if (OVERSEAS_DEAL_RE.test(c.name)) return 'overseas';
    if (matchesHost(domain, APP_CURATION_HOSTS) || matchesHost(urlHost, APP_CURATION_HOSTS)) {
      return isDomesticAppTitle(c.name) ? 'cn' : 'overseas';
    }
  }
  if (isCnHost(domain) || isCnHost(urlHost)) return 'cn';
  return 'overseas';
}

export interface BoardRow {
  key: string;
  anchor: string;
  group: Group;
  sub: SubDimension;
  market: Market;
  name: string;
  use: string;
  logo: string;
  amount: string;
  unit: string;
  cycle: string;
  level: Exclude<CapacityLevel, 'pending'>;
  levelLabel: string;
  plankCell: string;
  main: string;
  risk: 'pay' | 'wait' | 'plain';
  conditions?: readonly string[];
  barrel: BarrelBreakdown;
  compare: CompareTable;
  steps: string[];
  warning: string;
  source: string;
  url: string;
  evidence: string;
  identity: string;
  reviewedAt: string | null;
  expires: number;
  free: boolean;
}

export function freeRow(r: Resource): BoardRow {
  const profile = profileForResource(r);
  const plankCell = /^Brevo\b/i.test(r.name) ? brevoLimit : profile.plankCell;
  return {
    key: 'free-' + r.id,
    anchor: 'free-' + r.id,
    group: profile.group,
    sub: profile.sub,
    market: resourceMarket(r),
    name: r.name,
    use: r.use,
    logo: r.id.startsWith('ali-') ? 'alibabacloud' : r.id.startsWith('tc-') ? 'tencentcloud' : '',
    amount: r.amount,
    unit: r.unit,
    cycle: r.cycle,
    level: profile.level,
    levelLabel: capacityLabels[profile.level],
    plankCell,
    main: r.main,
    risk: r.risk,
    conditions: profile.conditions,
    barrel: profile.barrel,
    compare: profile.compare,
    steps: r.steps,
    warning: r.warning,
    source: r.access ? '官方条款 · ' + accessLabels[r.access] : '官方条款',
    url: r.url,
    evidence: r.evidence,
    identity: r.identity,
    reviewedAt: r.reviewedAt,
    expires: Date.parse(r.validUntil),
    free: true,
  };
}

export function dealRow(
  o: Deal & { origin?: string },
  index: number,
  until: number,
  checked: string | null
): BoardRow | null {
  const profile = profileForDeal(o);
  if (!profile) return null;
  const logo = /JetBrains/i.test(o.title) ? 'jetbrains' : /Azure/i.test(o.title) ? 'azure' : '';
  const plankCell = /\bBrevo\b/i.test(o.title) ? brevoLimit : profile.plankCell;
  return {
    key: 'deal-' + (o.origin || o.url),
    anchor: 'offer-' + (index + 1),
    group: profile.group,
    sub: profile.sub,
    market: dealMarket(o),
    name: o.title,
    use: o.category,
    logo,
    amount: o.benefit.split(/[，。；]/)[0],
    unit: '',
    cycle: o.endsAt ? '限时活动' : '长期权益',
    level: profile.level,
    levelLabel: capacityLabels[profile.level],
    plankCell,
    main: o.endsAt ? date.format(new Date(o.endsAt)) : '按年核验',
    risk: 'plain',
    conditions: profile.conditions,
    barrel: profile.barrel,
    compare: profile.compare,
    steps: o.research?.steps || ['查看活动说明，按服务方要求申请。'],
    warning: o.research?.caution || '请在领取前核对资格和费用。',
    source: o.source + (o.research ? ' · 推荐度 ' + o.research.score + ' / 100' : ''),
    url: o.url,
    evidence: o.evidenceUrl,
    identity: '',
    reviewedAt: o.reviewedAt || checked,
    expires: Math.min(dealUntil(o, until), o.endsAt ? Date.parse(o.endsAt) : Infinity),
    free: false,
  };
}

export function sortVerifiedRows<T extends Pick<BoardRow, 'sub' | 'level'>>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    const subDiff = (subDimensionRank[a.sub] ?? 999) - (subDimensionRank[b.sub] ?? 999);
    if (subDiff !== 0) return subDiff;
    return capacityRank[a.level] - capacityRank[b.level];
  });
}

export function initialGroupedPreview<T extends Pick<BoardRow, 'sub' | 'level'>>(
  rows: readonly T[],
  group: Group,
  limit = subPreviewSize
): T[] {
  const sorted = sortVerifiedRows(rows);
  const out: T[] = [];
  for (const sub of domainSubDimensions[group]) {
    out.push(...sorted.filter(r => r.sub === sub).slice(0, limit));
  }
  return out;
}
