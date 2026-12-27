// 人物深度档案入口：聚合静态核验批次与每周自动化流水线（people-weekly.json）产出的动态标杆。
// - PERSON_DOSSIERS：当前在架（未进 evictedSlugs）的深度档案，供 /people 首页 100 席展示；
// - ALL_PERSON_DOSSIERS / getPersonDossier：包含因席位轮换下首页的历史动态档案，确保 /people/<slug> 永不 404。
import { BATCH_1_BUILDERS } from './dossiers/batch-1-builders.ts';
import { BATCH_1_DEPTH } from './dossiers/batch-1-depth.ts';
import { BATCH_1_LIFE_CAMPUS } from './dossiers/batch-1-life-campus.ts';
import { BATCH_2_BUILDERS } from './dossiers/batch-2-builders.ts';
import { BATCH_2_DEPTH } from './dossiers/batch-2-depth.ts';
import { BATCH_2_LIFE_CAMPUS } from './dossiers/batch-2-life-campus.ts';
import type { PersonDossier } from './dossiers/types.ts';
import {
  DOSSIER_CATEGORIES,
  PEOPLE_WEEKLY_CATALOG,
  directoryCategoryOf,
  isCuratedOut,
  type DossierCategory,
} from './people-curation.ts';

export { DOSSIER_CATEGORIES, type DossierCategory };
export type { DossierStage, DossierStep, DossierWork, LedgerItem, PersonDossier, WorkStatus } from './dossiers/types.ts';

const BASELINE_DOSSIERS: readonly PersonDossier[] = [
  ...BATCH_1_BUILDERS,
  ...BATCH_1_DEPTH,
  ...BATCH_1_LIFE_CAMPUS,
  ...BATCH_2_BUILDERS,
  ...BATCH_2_DEPTH,
  ...BATCH_2_LIFE_CAMPUS,
];

/** 首页基准展示顺序：前 3 页（共 24 位深度标杆）自然交错覆盖全部 3 大分类（独立开发者 / 内容社区 / 其他）。 */
export const SHOWCASE_ORDER: readonly string[] = [
  // 第 1 页（9 格）：新老王牌交错，3 大类全覆盖
  'bhanu-teja-pachipulusu', // 独立开发者
  'dai-canglong',           // 独立开发者
  'fangzheng-xunji',        // 独立开发者
  'jason-zigelbaum',        // 独立开发者
  'kookybread',             // 独立开发者
  'milly-tamati',           // 内容社区
  'zhong-ying',             // 独立开发者
  'zach-yadegari',          // 独立开发者
  'huanxi-run',             // 其他

  // 第 2 页（9 格）：持续交错覆盖 3 大类
  'wilson-wilson',          // 独立开发者
  'brock-mcgoff',           // 内容社区
  'zhao-chunxiang',         // 独立开发者
  'jinzhou-antdv',          // 独立开发者
  'ivan-first-marathon',    // 其他
  'brian-casel',            // 内容社区
  'philip-baretto',         // 独立开发者
  'kaleb-garner',           // 其他
  'alex-hu-weplate',        // 独立开发者

  // 第 3 页前半（6 格）：收齐其余 6 位深度核验标杆
  'tao-xinle',              // 独立开发者
  'ali-abouelatta',         // 内容社区
  'phoebe-voong-fadel',     // 其他
  'keith-perhac',           // 独立开发者
  'xiaobao-sports',         // 其他
  'kai-qwerty',             // 独立开发者
];

export function mergePersonDossiers(
  baseline: readonly PersonDossier[],
  weekly: readonly PersonDossier[],
  showcaseOrder: readonly string[] = SHOWCASE_ORDER,
  evictedCheck: (slug: string) => boolean = (slug) => isCuratedOut(slug),
  resolveCategory: (slug: string, fallback: DossierCategory) => DossierCategory = (slug, fallback) =>
    DOSSIER_CATEGORIES.includes(directoryCategoryOf(slug)) ? directoryCategoryOf(slug) : fallback,
) {
  const baselineSlugs = new Set(baseline.map((d) => d.slug));
  const allBySlug = new Map<string, PersonDossier>();

  for (const d of baseline) {
    allBySlug.set(d.slug, { ...d, category: resolveCategory(d.slug, d.category) });
  }

  const newcomerDossiers: PersonDossier[] = [];
  for (const d of weekly) {
    if (!d || typeof d.slug !== 'string') continue;
    const normalized: PersonDossier = { ...d, category: resolveCategory(d.slug, d.category) };
    allBySlug.set(d.slug, normalized);
    if (!baselineSlugs.has(d.slug)) {
      newcomerDossiers.push(normalized);
    }
  }

  // 新晋周度核验人物按核验日期倒序排在前面，实现真正的首页“迎新”感知
  newcomerDossiers.sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt));
  const newcomerSlugs = newcomerDossiers.map((d) => d.slug);
  const orderedActiveSlugs = [
    ...newcomerSlugs,
    ...showcaseOrder.filter((slug) => !newcomerSlugs.includes(slug)),
    ...[...allBySlug.keys()].filter((slug) => !newcomerSlugs.includes(slug) && !showcaseOrder.includes(slug)),
  ].filter((slug) => !evictedCheck(slug));

  const activeDossiers = orderedActiveSlugs
    .map((slug) => allBySlug.get(slug))
    .filter((d): d is PersonDossier => Boolean(d));

  return {
    allBySlug,
    allDossiers: [...allBySlug.values()],
    activeDossiers,
  };
}

const MERGED = mergePersonDossiers(
  BASELINE_DOSSIERS,
  Array.isArray(PEOPLE_WEEKLY_CATALOG.dossiers) ? PEOPLE_WEEKLY_CATALOG.dossiers : [],
);

export const PERSON_DOSSIERS: readonly PersonDossier[] = MERGED.activeDossiers;
export const ALL_PERSON_DOSSIERS: readonly PersonDossier[] = MERGED.allDossiers;

export function getPersonDossier(slug: string): PersonDossier | undefined {
  return MERGED.allBySlug.get(slug);
}
