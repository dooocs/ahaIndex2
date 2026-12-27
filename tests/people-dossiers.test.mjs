import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DELIVERABLE_TO_CATEGORY,
  DOSSIER_CATEGORIES,
  PEOPLE_FEATURED_LIMIT,
  PEOPLE_WEEKLY_CATALOG,
  RETIRED_FROM_DIRECTORY,
  deriveCategoryFromDeliverable,
  directoryCategoryOf,
  isCuratedOut,
  personTagsOf,
} from '../src/lib/people-curation.ts';
import {
  ALL_PERSON_DOSSIERS,
  PERSON_DOSSIERS,
  getPersonDossier,
  mergePersonDossiers,
} from '../src/lib/people-dossiers.ts';

test('every person dossier leads with verified works, transparent ledger, cross-web sources, and pitfalls', () => {
  assert.ok(PERSON_DOSSIERS.length >= 24);
  const slugs = new Set();
  const byCategory = new Map(DOSSIER_CATEGORIES.map((c) => [c, 0]));
  for (const d of PERSON_DOSSIERS) {
    assert.ok(!slugs.has(d.slug), `duplicate slug ${d.slug}`);
    assert.ok(!isCuratedOut(d.slug), `upgraded dossier must not be curated out: ${d.slug}`);
    slugs.add(d.slug);
    assert.equal(getPersonDossier(d.slug)?.slug, d.slug);
    assert.ok(DOSSIER_CATEGORIES.includes(d.category), `invalid category ${d.category}`);
    byCategory.set(d.category, (byCategory.get(d.category) ?? 0) + 1);
    assert.ok(d.cardWorks.length > 0 && d.cardSummary.length > 10, `${d.slug} needs directory card metadata`);
    assert.equal(d.cardFacts.length, 3, `${d.slug} needs 3 card facts`);
    assert.ok(d.works.length >= 1, `${d.slug} needs at least 1 work/deliverable`);
    assert.ok(d.ledger.items.length >= 3 && d.ledger.caveat.length > 10, `${d.slug} needs ledger items and caveat`);
    assert.ok(d.verdict.summary.length > 30, `${d.slug} needs editorial verdict`);
    assert.ok(d.steps.length >= 3, `${d.slug} needs at least 3 trajectory steps`);
    assert.ok(d.pitfalls.length >= 2, `${d.slug} needs at least 2 pitfalls/trade-offs`);
    assert.ok(d.toolkit.length >= 3, `${d.slug} needs toolkit items`);
    assert.ok(d.sources.length >= 2, `${d.slug} needs verified primary sources`);
    for (const s of [...d.profiles, ...d.sources, ...d.works.filter((w) => w.url)]) {
      assert.match(s.url, /^https:\/\//, `${d.slug} URL must be https: ${s.url}`);
    }
  }
  for (const [category, count] of byCategory) {
    assert.ok(count >= 3, `category ${category} should have at least 3 benchmark dossiers, got ${count}`);
  }
});

test('curation cleanly retires low-signal tips and maps all active profiles into the 3 categories', () => {
  assert.deepEqual(DOSSIER_CATEGORIES, ['独立开发者', '内容社区', '其他']);
  assert.ok(RETIRED_FROM_DIRECTORY.size >= 15);
  assert.equal(isCuratedOut('elijah-lee'), true);
  assert.equal(isCuratedOut('yuesite-putong'), true);
  assert.equal(isCuratedOut('bhanu-teja-pachipulusu'), false);
  for (const d of PERSON_DOSSIERS) {
    assert.equal(directoryCategoryOf(d.slug), d.category, `${d.slug} dossier category must match directoryCategoryOf`);
  }
  assert.equal(directoryCategoryOf('alex-hu-weplate', '独立开发'), '独立开发者');
  assert.equal(directoryCategoryOf('fangzheng-xunji', '日常习惯'), '独立开发者');
  assert.equal(directoryCategoryOf('kookybread', '职业转型'), '独立开发者');
  assert.equal(directoryCategoryOf('qin-shaowei', '一人经营'), '独立开发者');
  assert.equal(directoryCategoryOf('silou-teleread', '内容创作'), '内容社区');
  assert.equal(directoryCategoryOf('qiuqiu-openbuild', '职业转型'), '内容社区');
  assert.equal(directoryCategoryOf('huanxi-run', '日常习惯'), '其他');
  assert.equal(directoryCategoryOf('panpan-curtains', '一人经营'), '其他');
  assert.equal(directoryCategoryOf('yani-campus', '副业实践'), '其他');
});

test('people-weekly.json seeds 6D atomic tags for all active profiles and derives valid 3-way categories', () => {
  assert.equal(PEOPLE_WEEKLY_CATALOG.version, 1);
  assert.equal(PEOPLE_FEATURED_LIMIT, 100);
  const tagEntries = Object.entries(PEOPLE_WEEKLY_CATALOG.tagsBySlug);
  assert.ok(tagEntries.length >= 85, `expected at least 85 tagged profiles, got ${tagEntries.length}`);
  for (const d of PERSON_DOSSIERS) {
    assert.ok(d.slug in PEOPLE_WEEKLY_CATALOG.tagsBySlug, `${d.slug} must have 6D tags in people-weekly.json`);
  }

  const counts = { 独立开发者: 0, 内容社区: 0, 其他: 0 };
  for (const [slug, tags] of tagEntries) {
    assert.ok(tags.deliverable in DELIVERABLE_TO_CATEGORY, `unknown deliverable for ${slug}`);
    const derived = deriveCategoryFromDeliverable(tags.deliverable);
    assert.equal(tags.category, derived, `${slug} category must match 6D deliverable mapping`);
    assert.equal(directoryCategoryOf(slug), derived);
    counts[derived] += 1;
    assert.ok(tags.origins.length <= 2, `${slug} origins must be <= 2`);
  }
  assert.equal(counts.独立开发者 + counts.内容社区 + counts.其他, tagEntries.length);
  assert.ok(counts.独立开发者 >= 41 && counts.内容社区 >= 18 && counts.其他 >= 26, `unexpected category distribution: ${JSON.stringify(counts)}`);
  assert.equal(personTagsOf('fangzheng-xunji')?.org_scale, 'opc_solo');
  assert.equal(personTagsOf('alex-hu-weplate')?.freshness, 'honest_postmortem');
  assert.equal(personTagsOf('rourou-bakery')?.freshness, 'honest_postmortem');
});

test('weekly dossier merger promotes newcomers, applies ledger deltas, and preserves evicted detail routes', () => {
  const sampleBase = PERSON_DOSSIERS.slice(0, 2);
  const newcomer = {
    ...sampleBase[0],
    slug: 'lena-pulselog',
    name: 'Lena Chen',
    verifiedAt: '2026-12-27',
    category: '独立开发者',
  };
  const deltaUpdated = {
    ...sampleBase[1],
    headline: '周度增量更新后的最新里程碑标题',
    verifiedAt: '2026-12-27',
  };
  const rotatedOut = {
    ...sampleBase[0],
    slug: 'archived-weekly-maker',
    name: 'Archived Maker',
    verifiedAt: '2026-06-01',
  };

  const evicted = new Set(['archived-weekly-maker']);
  const merged = mergePersonDossiers(
    sampleBase,
    [newcomer, deltaUpdated, rotatedOut],
    sampleBase.map((d) => d.slug),
    (slug) => isCuratedOut(slug, evicted),
    (_slug, fallback) => fallback,
  );

  // Newcomer surfaces first on /people directory; delta overrides baseline in-place
  assert.equal(merged.activeDossiers[0].slug, 'lena-pulselog');
  assert.equal(merged.allBySlug.get(sampleBase[1].slug)?.headline, '周度增量更新后的最新里程碑标题');

  // Evicted weekly profile is hidden from active homepage list, yet still resolvable in allDossiers/allBySlug (0 SEO 404)
  assert.ok(!merged.activeDossiers.some((d) => d.slug === 'archived-weekly-maker'));
  assert.ok(merged.allDossiers.some((d) => d.slug === 'archived-weekly-maker'));
  assert.equal(merged.allBySlug.get('archived-weekly-maker')?.name, 'Archived Maker');
  assert.ok(ALL_PERSON_DOSSIERS.length >= PERSON_DOSSIERS.length);
});
