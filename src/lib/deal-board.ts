import { dealUntil, type Deal } from './deals';
import type { Resource } from './free-resources';

export const categories = {
  api:  ['免费 API', '用途', '免费额度', '开通条件', '额度用尽后', '额度周期'],
  host: ['免费服务器', '类型', '免费资源', '开通条件', '运行规则', '资源周期'],
  saas: ['免费 SaaS', '用途', '免费方案', '开通条件', '使用规则', '额度周期'],
  edu:  ['学生福利', '类型', '学生权益', '申请资格', '有效期', '活动期限'],
  deal: ['折扣优惠', '类型', '优惠内容', '适用对象', '有效期', '活动期限'],
  saved:['我的收藏', '类型', '权益内容', '适用条件', '使用规则', '全部分类'],
} as const;

export type Group = keyof typeof categories;
export const pageSize = 20;
export const brevoLimit = '部分邮件可能被判为垃圾邮件';
const date = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit' });
export const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23' });

const accessLabels = {
  account: '可注册申请', identity: '需实名认证', filing: '需备案域名',
  card: '需银行卡验证', open: '可直接使用',
};

export function freeRow(r: Resource) {
  return {
    ...r, anchor: 'free-' + r.id, key: 'free-' + r.id, expires: Date.parse(r.validUntil),
    logo: r.id.startsWith('ali-') ? 'alibabacloud' : r.id.startsWith('tc-') ? 'tencentcloud' : '',
    limit: /^Brevo\b/i.test(r.name) ? brevoLimit : r.limit,
    info: [r.use + ' · ' + r.region, r.amount + ' ' + r.unit + '，' + r.limit + '。', r.need + '。'],
    extra: '', source: r.access ? '官方条款 · ' + accessLabels[r.access] : '官方条款', free: true,
  };
}

export function dealRow(o: Deal & { origin?: string }, index: number, until: number, checked: string | null) {
  const student = /学生|在读|在校|教育优惠/.test(o.title + o.eligibility);
  const risk = 'plain' as const;
  const group: Group = student ? 'edu' : 'deal';
  const basis = o.terms.split(/[。；]/)[0];
  const logo = /JetBrains/i.test(o.title) ? 'jetbrains' : /Azure/i.test(o.title) ? 'azure' : /千岛湖/.test(o.title) ? 'lake' : '';
  return {
    group, risk, logo, anchor:'offer-' + (index + 1), key:'deal-' + (o.origin || o.url),
    name:o.title, use:o.category, amount:o.benefit.split(/[，。；]/)[0], unit:'',
    cycle:o.endsAt ? '限时活动' : '未标截止日期',
    limit:/\bBrevo\b/i.test(o.title) ? brevoLimit : basis || o.terms,
    need:o.eligibility.replace(/^中国大陆\s*·\s*/, ''), main:o.endsAt ? date.format(new Date(o.endsAt)) : '见活动说明',
    info:[o.benefit, o.eligibility, o.terms, o.endsAt ? '领取截止 ' + clock.format(new Date(o.endsAt)) + '（北京时间）' : '', o.research?.why],
    steps:o.research?.steps || ['查看活动说明，按服务方要求申请。'],
    warning:o.research?.caution || '请在领取前核对资格和费用。', extra:o.research?.alternative,
    source:o.source + (o.research ? ' · 推荐度 ' + o.research.score + ' / 100' : ''),
    url:o.url, evidence:o.evidenceUrl, identity:'', reviewedAt:o.reviewedAt || checked,
    expires: Math.min(dealUntil(o, until), o.endsAt ? Date.parse(o.endsAt) : Infinity), free:false,
  };
}
