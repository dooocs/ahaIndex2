// 人物首页清洗规则、6D 受控原子标签与 3 大分类动态派生（独立开发者 / 内容社区 / 其他）：
// - 顶栏 3 分类由 6D 原子标签中的 `deliverable`（核心交付物）单向确定性派生；
//   未来新增顶栏分类时仅需修改 DELIVERABLE_TO_CATEGORY 映射，无需重抓历史人物。
// - RETIRED_FROM_DIRECTORY 与 people-weekly.json 中的 evictedSlugs 仅从 /people 首页 100 席移出，
//   不删除详情页路由（避免 SEO 404）。
import peopleWeeklyRaw from '../data/people-weekly.json' with { type: 'json' };
import type { PersonDossier } from './dossiers/types.ts';
import type { PracticeGroup } from './people.ts';

export const DOSSIER_CATEGORIES = [
  '独立开发者',
  '内容社区',
  '其他',
] as const;

export type DossierCategory = (typeof DOSSIER_CATEGORIES)[number];

export type DeliverableType =
  | 'software_saas_app'
  | 'open_source_tool'
  | 'newsletter_media'
  | 'podcast_video'
  | 'community_network'
  | 'digital_asset'
  | 'consulting_design'
  | 'offline_shop_craft'
  | 'career_transition'
  | 'body_personal_os';

export type OrgScale = 'opc_solo' | 'micro_team_2_5' | 'in_job_builder' | 'career_role';
export type ProofLevel = 'tier1_platform_verified' | 'tier2_cross_interview' | 'tier3_self_ledger';
export type PersonStageTag =
  | 'S3_compounding_exit'
  | 'S2_fulltime_closed_loop'
  | 'S1_first_revenue_loop'
  | 'S0_zero_to_one_or_postmortem';
export type OriginContextTag =
  | 'student_campus'
  | 'non_cs_self_taught'
  | 'ai_assisted_coder'
  | 'parenting_high_load'
  | 'reboot_after_loss'
  | 'low_cost_geo';
export type PersonFreshness =
  | 'active_growing'
  | 'steady_running'
  | 'pivoted_new'
  | 'honest_postmortem'
  | 'stale_inactive'
  | 'disqualified';

export interface PersonAtomicTags {
  deliverable: DeliverableType;
  category?: DossierCategory;
  org_scale: OrgScale;
  proof_level: ProofLevel;
  stage: PersonStageTag;
  origins: OriginContextTag[];
  market: 'cn' | 'overseas';
  freshness: PersonFreshness;
  updatedAt?: string;
}

export interface PeopleWeeklyWatchlistItem {
  slug: string;
  name: string;
  workUrl: string;
  sourceUrl: string;
  firstSeen: string;
  reason: string;
}

export interface PeopleWeeklyCatalog {
  version: number;
  checkedAt: string;
  featuredLimit: number;
  dossiers: PersonDossier[];
  tagsBySlug: Record<string, PersonAtomicTags>;
  evictedSlugs: string[];
  watchlist: PeopleWeeklyWatchlistItem[];
}

export const DELIVERABLE_TO_CATEGORY: Readonly<Record<DeliverableType, DossierCategory>> = {
  software_saas_app: '独立开发者',
  open_source_tool: '独立开发者',
  newsletter_media: '内容社区',
  podcast_video: '内容社区',
  community_network: '内容社区',
  digital_asset: '内容社区',
  consulting_design: '其他',
  offline_shop_craft: '其他',
  career_transition: '其他',
  body_personal_os: '其他',
};

export function deriveCategoryFromDeliverable(deliverable: DeliverableType): DossierCategory {
  return DELIVERABLE_TO_CATEGORY[deliverable] ?? '其他';
}

export const PEOPLE_WEEKLY_CATALOG = peopleWeeklyRaw as unknown as PeopleWeeklyCatalog;
export const PEOPLE_FEATURED_LIMIT =
  typeof PEOPLE_WEEKLY_CATALOG.featuredLimit === 'number' && PEOPLE_WEEKLY_CATALOG.featuredLimit > 0
    ? PEOPLE_WEEKLY_CATALOG.featuredLimit
    : 100;

export const WEEKLY_EVICTED_SLUGS: ReadonlySet<string> = new Set(
  Array.isArray(PEOPLE_WEEKLY_CATALOG.evictedSlugs) ? PEOPLE_WEEKLY_CATALOG.evictedSlugs : [],
);

export function personTagsOf(slug: string): PersonAtomicTags | undefined {
  return PEOPLE_WEEKLY_CATALOG.tagsBySlug?.[slug];
}

/** 经第一批全量审阅，不符合标杆门槛、从 /people 首页移出的 18 位存量条目（原 URL 保留不 404）。 */
export const RETIRED_FROM_DIRECTORY: ReadonlySet<string> = new Set([
  'elijah-lee',      // 提前十分钟坐地铁写稿（生活效率小贴士）
  'morton-five',     // 双职工家庭接送娃排班（家庭日程分工）
  'tansuo-zhou',     // 办公室同事拼单手冲咖啡（省咖啡钱妙招）
  'yuesite-putong',  // 家用车兼职跑 56 单送货（纯体力无复利流水账）
  'journey-workday', // 午休运动改早饭前（单条时间调整贴士）
  'tania-james',     // 留出一天最先开始的半小时（单条写作随感）
  'hanfeng-run',     // 两座体育场开门时间选择（单条场地经验）
  'hallee',          // 租房常搬家怎么读纸质书（单条读书习惯）
  'goukonglan',      // 北京七年通勤距离记录（生活流水账）
  'jensding',        // 带孩子去超市给数字找参照（亲子小贴士）
  'zhili-xingzou',   // 翻相册补写年终总结（个人随笔）
  'qiao-miao',       // 给年度目标定一场考试（单条计划技巧）
  'jenny-xie',       // 咖啡馆坐六小时写两句话（单条写作片段）
  'jeff-notes',      // 「焦虑盒子」笔记清单（单条笔记小技巧）
  'lillian-li',      // 等人几分钟给故事留空白（单条创作随感）
  'xuan-playlist',   // 追剧整理歌单（零壁垒个人爱好）
  'mou-hui',         // 练字停一天第二天继续提笔（单条打卡心态）
  'james-tu',        // 每日一张照片 365 天打卡（轻打卡习惯）
]);

/** 存量 85 位在架人物的兜底三分类归属（当 tagsBySlug 尚未收录新条目时作为回退）。 */
const SLUG_CATEGORY_OVERRIDE: Readonly<Record<string, DossierCategory>> = {
  // ─── 1. 独立开发者（41 位）───
  'bhanu-teja-pachipulusu': '独立开发者',
  'dai-canglong': '独立开发者',
  'fangzheng-xunji': '独立开发者',
  'jason-zigelbaum': '独立开发者',
  'kookybread': '独立开发者',
  'zhong-ying': '独立开发者',
  'zach-yadegari': '独立开发者',
  'wilson-wilson': '独立开发者',
  'zhao-chunxiang': '独立开发者',
  'jinzhou-antdv': '独立开发者',
  'philip-baretto': '独立开发者',
  'alex-hu-weplate': '独立开发者',
  'tao-xinle': '独立开发者',
  'keith-perhac': '独立开发者',
  'kai-qwerty': '独立开发者',
  'sanqiao-sankyu': '独立开发者',
  'yali-resumex': '独立开发者',
  'qin-shaowei': '独立开发者',
  'andrew-young-truss': '独立开发者',
  'miaomiao-nenrin': '独立开发者',
  'lola-ojabowale': '独立开发者',
  'su-lisheng': '独立开发者',
  'megatron-reqable': '独立开发者',
  'amos-moze': '独立开发者',
  'sharath-kuruganty': '独立开发者',
  'ivone-flashgo': '独立开发者',
  'celianjun': '独立开发者',
  'natagon-profitabilly': '独立开发者',
  'chen-suiyi': '独立开发者',
  'han-zhongzan': '独立开发者',
  'zhiqiang-haye': '独立开发者',
  'saga-su': '独立开发者',
  'bluesky-shuangpin': '独立开发者',
  'ivan-nedelkovski': '独立开发者',
  'daoge-clock': '独立开发者',
  'jackie-worlds': '独立开发者',
  'kyle-connors': '独立开发者',
  'daniel-abebe': '独立开发者',
  'omer-taban': '独立开发者',
  'lav-crnobrnja': '独立开发者',
  'francois-mommens': '独立开发者',

  // ─── 2. 内容社区（18 位）───
  'milly-tamati': '内容社区',
  'brock-mcgoff': '内容社区',
  'ali-abouelatta': '内容社区',
  'brian-casel': '内容社区',
  'yunying-xiaowanzi': '内容社区',
  'silou-teleread': '内容社区',
  'qiuqiu-openbuild': '内容社区',
  'cui-qiwen': '内容社区',
  'nina-jervis': '内容社区',
  'wang-fanqiao': '内容社区',
  'xingmei-morningrocks': '内容社区',
  'tiancai-nini': '内容社区',
  'yan-lu-photo': '内容社区',
  'jojo-chulong': '内容社区',
  'weixin-shenzhen': '内容社区',
  'simon-awen': '内容社区',
  'dabaodan-yiwu': '内容社区',
  'emma-kershaw': '内容社区',

  // ─── 3. 其他（26 位）───
  'huanxi-run': '其他',
  'ivan-first-marathon': '其他',
  'xiaobao-sports': '其他',
  'kaleb-garner': '其他',
  'phoebe-voong-fadel': '其他',
  'panpan-curtains': '其他',
  'wu-yinglan': '其他',
  'yani-campus': '其他',
  'dan-hendriksen': '其他',
  'virginia-balseiro': '其他',
  'cai-xiaomi': '其他',
  'vlad-priadko': '其他',
  'jessica-freeman': '其他',
  'ke-li-ang-art': '其他',
  'joshua-silver': '其他',
  'li-jie-consulting': '其他',
  'rourou-bakery': '其他',
  'dahuang-surf': '其他',
  'anuo-shanghai': '其他',
  'lain-ux': '其他',
  'komal-pandya-rao': '其他',
  'dan-brown-ux': '其他',
  'lauren-martin': '其他',
  'zailushang-chengdu': '其他',
  'preeti-nigam': '其他',
  'ashley-dreyfus': '其他',
};

const LEGACY_GROUP_MAP: Readonly<Record<PracticeGroup, DossierCategory>> = {
  '独立开发': '独立开发者',
  '内容创作': '内容社区',
  '一人经营': '其他',
  '副业实践': '其他',
  '职业转型': '其他',
  '日常习惯': '其他',
};

export function isCuratedOut(
  slug: string,
  weeklyEvicted: ReadonlySet<string> = WEEKLY_EVICTED_SLUGS,
): boolean {
  return RETIRED_FROM_DIRECTORY.has(slug) || weeklyEvicted.has(slug);
}

export function directoryCategoryOf(slug: string, legacyGroup?: PracticeGroup): DossierCategory {
  const atomic = personTagsOf(slug);
  if (atomic && atomic.deliverable in DELIVERABLE_TO_CATEGORY) {
    return deriveCategoryFromDeliverable(atomic.deliverable);
  }
  if (slug in SLUG_CATEGORY_OVERRIDE) return SLUG_CATEGORY_OVERRIDE[slug];
  if (legacyGroup && legacyGroup in LEGACY_GROUP_MAP) return LEGACY_GROUP_MAP[legacyGroup];
  return '其他';
}
