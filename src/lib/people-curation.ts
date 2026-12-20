// 人物首页清洗规则与 5 大新分类映射：
// - RETIRED_FROM_DIRECTORY：不符合“人物标杆”门槛的生活小窍门、纯体力流水账或单条打卡随感，
//   仅从 /people 列表移出，不删除已有详情页路由（避免 SEO 404）。
// - directoryCategoryOf：将存量人物与新版深度档案统一归入 5 大核心分类。
import type { PracticeGroup } from './people.ts';

export const DOSSIER_CATEGORIES = [
  '独立创造 / 创业',
  '专业深耕 / 内容复利',
  '转型与破局',
  '身体与精力重塑',
  '校园起步',
] as const;

export type DossierCategory = (typeof DOSSIER_CATEGORIES)[number];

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

/** 按人物真实路径精确修正的 5 大类归属（覆盖旧 6 分类默认映射）。 */
const SLUG_CATEGORY_OVERRIDE: Readonly<Record<string, DossierCategory>> = {
  // 校园起步
  'dai-canglong': '校园起步',
  'zach-yadegari': '校园起步',
  'alex-hu-weplate': '校园起步',
  'yani-campus': '校园起步',
  'rourou-bakery': '校园起步',

  // 身体与精力重塑
  'huanxi-run': '身体与精力重塑',
  'fangzheng-xunji': '身体与精力重塑',
  'xiaobao-sports': '身体与精力重塑',
  'ivan-first-marathon': '身体与精力重塑',

  // 专业深耕 / 内容复利（含设计模板、咨询、播客、游学与垂直社群复利）
  'milly-tamati': '专业深耕 / 内容复利',
  'brock-mcgoff': '专业深耕 / 内容复利',
  'tiancai-nini': '专业深耕 / 内容复利',
  'simon-awen': '专业深耕 / 内容复利',
  'weixin-shenzhen': '专业深耕 / 内容复利',
  'li-jie-consulting': '专业深耕 / 内容复利',
  'dabaodan-yiwu': '专业深耕 / 内容复利',
  'jessica-freeman': '专业深耕 / 内容复利',

  // 转型与破局（含跨界改行与打破单一职业轨道）
  'cai-xiaomi': '转型与破局',
  'zailushang-chengdu': '转型与破局',
  'wu-yinglan': '转型与破局',
};

const LEGACY_GROUP_MAP: Readonly<Record<PracticeGroup, DossierCategory>> = {
  '独立开发': '独立创造 / 创业',
  '一人经营': '独立创造 / 创业',
  '副业实践': '独立创造 / 创业',
  '内容创作': '专业深耕 / 内容复利',
  '职业转型': '转型与破局',
  '日常习惯': '身体与精力重塑',
};

export function isCuratedOut(slug: string): boolean {
  return RETIRED_FROM_DIRECTORY.has(slug);
}

export function directoryCategoryOf(slug: string, legacyGroup?: PracticeGroup): DossierCategory {
  if (slug in SLUG_CATEGORY_OVERRIDE) return SLUG_CATEGORY_OVERRIDE[slug];
  if (legacyGroup && legacyGroup in LEGACY_GROUP_MAP) return LEGACY_GROUP_MAP[legacyGroup];
  return '独立创造 / 创业';
}
