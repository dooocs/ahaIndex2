// 人物深度档案入口：聚合各批次全网交叉核验标杆，按首页展示节奏交错排序。
import { BATCH_1_BUILDERS } from './dossiers/batch-1-builders.ts';
import { BATCH_1_DEPTH } from './dossiers/batch-1-depth.ts';
import { BATCH_1_LIFE_CAMPUS } from './dossiers/batch-1-life-campus.ts';
import { BATCH_2_BUILDERS } from './dossiers/batch-2-builders.ts';
import { BATCH_2_DEPTH } from './dossiers/batch-2-depth.ts';
import { BATCH_2_LIFE_CAMPUS } from './dossiers/batch-2-life-campus.ts';
import type { PersonDossier } from './dossiers/types.ts';

export { DOSSIER_CATEGORIES, type DossierCategory } from './people-curation.ts';
export type { DossierStage, DossierStep, DossierWork, LedgerItem, PersonDossier, WorkStatus } from './dossiers/types.ts';

const ALL_BY_SLUG = new Map<string, PersonDossier>(
  [
    ...BATCH_1_BUILDERS,
    ...BATCH_1_DEPTH,
    ...BATCH_1_LIFE_CAMPUS,
    ...BATCH_2_BUILDERS,
    ...BATCH_2_DEPTH,
    ...BATCH_2_LIFE_CAMPUS,
  ].map((d) => [d.slug, d]),
);

/** 首页置顶展示顺序：前 3 页（共 24 位深度标杆）自然交错覆盖全部 5 大分类，避免同类连续堆叠。 */
const SHOWCASE_ORDER: readonly string[] = [
  // 第 1 页（9 格）：新老王牌交错，5 大类全覆盖
  'bhanu-teja-pachipulusu', // 独立创造 / 创业
  'dai-canglong',           // 校园起步
  'fangzheng-xunji',        // 身体与精力重塑（Batch 2 旗舰新增）
  'jason-zigelbaum',        // 独立创造 / 创业（Batch 2）
  'kookybread',             // 转型与破局（Batch 2）
  'milly-tamati',           // 专业深耕 / 内容复利（Batch 2）
  'zhong-ying',             // 独立创造 / 创业（Batch 2）
  'zach-yadegari',          // 校园起步（Batch 2 旗舰新增）
  'huanxi-run',             // 身体与精力重塑

  // 第 2 页（9 格）：持续交错覆盖 5 大类
  'wilson-wilson',          // 独立创造 / 创业
  'brock-mcgoff',           // 专业深耕 / 内容复利（Batch 2）
  'zhao-chunxiang',         // 转型与破局
  'jinzhou-antdv',          // 独立创造 / 创业（Batch 2）
  'ivan-first-marathon',    // 身体与精力重塑（Batch 2）
  'brian-casel',            // 专业深耕 / 内容复利
  'philip-baretto',         // 独立创造 / 创业（Batch 2 · Elston Baretto）
  'kaleb-garner',           // 转型与破局（Batch 2）
  'alex-hu-weplate',        // 校园起步

  // 第 3 页前半（6 格）：收齐其余 6 位深度核验标杆
  'tao-xinle',              // 独立创造 / 创业
  'ali-abouelatta',         // 专业深耕 / 内容复利
  'phoebe-voong-fadel',     // 转型与破局
  'keith-perhac',           // 独立创造 / 创业（Batch 2）
  'xiaobao-sports',         // 身体与精力重塑
  'kai-qwerty',             // 独立创造 / 创业
];

export const PERSON_DOSSIERS: readonly PersonDossier[] = [
  ...SHOWCASE_ORDER.map((slug) => ALL_BY_SLUG.get(slug)).filter((d): d is PersonDossier => Boolean(d)),
  ...[...ALL_BY_SLUG.values()].filter((d) => !SHOWCASE_ORDER.includes(d.slug)),
];

export function getPersonDossier(slug: string): PersonDossier | undefined {
  return ALL_BY_SLUG.get(slug);
}
