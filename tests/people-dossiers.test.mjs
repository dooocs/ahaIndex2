import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DOSSIER_CATEGORIES,
  RETIRED_FROM_DIRECTORY,
  directoryCategoryOf,
  isCuratedOut,
} from '../src/lib/people-curation.ts';
import { PERSON_DOSSIERS, getPersonDossier } from '../src/lib/people-dossiers.ts';

test('every person dossier leads with verified works, transparent ledger, cross-web sources, and pitfalls', () => {
  assert.ok(PERSON_DOSSIERS.length >= 12);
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
    assert.ok(count >= 2, `category ${category} should have at least 2 benchmark dossiers, got ${count}`);
  }
});

test('curation cleanly retires low-signal tips and maps legacy groups into the 5 categories', () => {
  assert.ok(RETIRED_FROM_DIRECTORY.size >= 15);
  assert.equal(isCuratedOut('elijah-lee'), true);
  assert.equal(isCuratedOut('yuesite-putong'), true);
  assert.equal(isCuratedOut('bhanu-teja-pachipulusu'), false);
  assert.equal(directoryCategoryOf('alex-hu-weplate', '独立开发'), '校园起步');
  assert.equal(directoryCategoryOf('huanxi-run', '日常习惯'), '身体与精力重塑');
  assert.equal(directoryCategoryOf('kookybread', '职业转型'), '转型与破局');
  assert.equal(directoryCategoryOf('qin-shaowei', '一人经营'), '独立创造 / 创业');
  assert.equal(directoryCategoryOf('silou-teleread', '内容创作'), '专业深耕 / 内容复利');
});
