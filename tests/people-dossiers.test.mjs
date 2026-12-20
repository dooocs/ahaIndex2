import assert from 'node:assert/strict';
import test from 'node:test';
import { DOSSIER_CATEGORIES, PERSON_DOSSIERS, getPersonDossier } from '../src/lib/people-dossiers.ts';

test('every person dossier leads with verified works, transparent ledger, cross-web sources, and pitfalls', () => {
  assert.ok(PERSON_DOSSIERS.length >= 3);
  const slugs = new Set();
  for (const d of PERSON_DOSSIERS) {
    assert.ok(!slugs.has(d.slug), `duplicate slug ${d.slug}`);
    slugs.add(d.slug);
    assert.equal(getPersonDossier(d.slug)?.slug, d.slug);
    assert.ok(DOSSIER_CATEGORIES.includes(d.category), `invalid category ${d.category}`);
    assert.ok(d.filterGroup.length > 0 && d.cardWorks.length > 0 && d.cardSummary.length > 10, `${d.slug} needs directory card metadata`);
    assert.equal(d.cardFacts.length, 3, `${d.slug} needs 3 card facts`);
    assert.ok(d.works.length >= 2, `${d.slug} needs at least 2 works/deliverables`);
    assert.ok(d.ledger.items.length >= 3 && d.ledger.caveat.length > 10, `${d.slug} needs ledger items and caveat`);
    assert.ok(d.verdict.summary.length > 30, `${d.slug} needs editorial verdict`);
    assert.ok(d.steps.length >= 3, `${d.slug} needs at least 3 trajectory steps`);
    assert.ok(d.pitfalls.length >= 2, `${d.slug} needs at least 2 pitfalls/trade-offs`);
    assert.ok(d.toolkit.length >= 3, `${d.slug} needs toolkit items`);
    assert.ok(d.sources.length >= 4, `${d.slug} needs multi-source cross-web verification`);
    for (const s of [...d.profiles, ...d.sources, ...d.works.filter((w) => w.url)]) {
      assert.match(s.url, /^https:\/\//, `${d.slug} URL must be https: ${s.url}`);
    }
  }
});
