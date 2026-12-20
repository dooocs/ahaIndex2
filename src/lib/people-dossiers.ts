// 人物深度档案入口：聚合各批次全网交叉核验标杆，按首页展示节奏交错排序。
import { BATCH_1_BUILDERS } from './dossiers/batch-1-builders.ts';
import { BATCH_1_DEPTH } from './dossiers/batch-1-depth.ts';
import { BATCH_1_LIFE_CAMPUS } from './dossiers/batch-1-life-campus.ts';
import type { PersonDossier } from './dossiers/types.ts';

export { DOSSIER_CATEGORIES, type DossierCategory } from './people-curation.ts';
export type { DossierStage, DossierStep, DossierWork, LedgerItem, PersonDossier, WorkStatus } from './dossiers/types.ts';

const ALL_BY_SLUG = new Map<string, PersonDossier>(
  [...BATCH_1_BUILDERS, ...BATCH_1_DEPTH, ...BATCH_1_LIFE_CAMPUS].map((d) => [d.slug, d]),
);

/** 首页置顶展示顺序：让第一页 9 格与第二页自然覆盖全部 5 大分类，避免同一分类连续堆叠。 */
const SHOWCASE_ORDER: readonly string[] = [
  'bhanu-teja-pachipulusu', // 独立创造 / 创业
  'dai-canglong',           // 校园起步
  'huanxi-run',             // 身体与精力重塑
  'wilson-wilson',          // 独立创造 / 创业
  'zhao-chunxiang',         // 转型与破局
  'brian-casel',            // 专业深耕 / 内容复利
  'tao-xinle',              // 独立创造 / 创业
  'phoebe-voong-fadel',     // 转型与破局
  'ali-abouelatta',         // 专业深耕 / 内容复利
  'kai-qwerty',             // 独立创造 / 创业
  'xiaobao-sports',         // 身体与精力重塑
  'alex-hu-weplate',        // 校园起步
];

export const PERSON_DOSSIERS: readonly PersonDossier[] = [
  ...SHOWCASE_ORDER.map((slug) => ALL_BY_SLUG.get(slug)).filter((d): d is PersonDossier => Boolean(d)),
  ...[...ALL_BY_SLUG.values()].filter((d) => !SHOWCASE_ORDER.includes(d.slug)),
];

export function getPersonDossier(slug: string): PersonDossier | undefined {
  return ALL_BY_SLUG.get(slug);
}
