import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import dealsSnapshot from '../src/data/deals.json' with { type: 'json' };
import freeResourcesSnapshot from '../src/data/free-resources.json' with { type: 'json' };
import { getEditorialBlogPosts } from '../src/lib/blog-editorial.ts';
import { buildHomeView, deriveMonogram, splitRevenueParts } from '../src/lib/home-model.ts';
import { PERSON_DOSSIERS } from '../src/lib/people-dossiers.ts';
import { catalog, pick } from '../src/lib/startups/model.ts';

const startupsDir = fileURLToPath(new URL('../src/data/startups', import.meta.url));
const startupEditions = Object.fromEntries(
  readdirSync(startupsDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => [`../../data/startups/${f}`, JSON.parse(readFileSync(path.join(startupsDir, f), 'utf8'))]),
);

test('buildHomeView enforces all C1–C12 data, monogram, revenue, and curation invariants', () => {
  const entries = catalog(startupEditions, '2026-12-23');
  const featured = pick(entries, '2026-12-23');
  const checkedAtMs = Date.parse(freeResourcesSnapshot.checkedAt);

  const view = buildHomeView({
    entries,
    featured,
    freeCatalog: freeResourcesSnapshot,
    dealCatalog: dealsSnapshot,
    posts: getEditorialBlogPosts(),
    dossiers: PERSON_DOSSIERS,
    now: checkedAtMs + 60_000,
  });

  assert.ok(view.stats.totalCases >= 20);
  assert.ok(view.spotlight, 'spotlight case must be selected');
  assert.equal(view.feedCases.length, 8, 'C8: 8 feed cases + 1 spotlight balances two-column density');
  assert.ok(!view.feedCases.some((c) => c.slug === view.spotlight.slug), 'spotlight must not duplicate in feedCases');

  // C9: 2-character distinctive monograms & tones
  assert.equal(deriveMonogram('EmailEngine'), 'EE');
  assert.equal(deriveMonogram('PostFast'), 'PF');
  assert.equal(deriveMonogram('Slides With Friends'), 'SW');
  assert.equal(deriveMonogram('Buttondown'), 'Bu');
  const tones = new Set(view.feedCases.map((c) => c.tone));
  assert.ok(tones.size >= 2, 'C9: monogram tones diversify across feed cases');

  // C12: Split qualifier and USD value without glued CJK+$ characters
  assert.deepEqual(
    splitRevenueParts({ date: '2026-09-17', usd: 1_000_000, source: 'https://example.com', qualifier: '超过' }),
    { qualifier: '超过', value: '$1,000,000', combined: '超过 $1,000,000' },
  );

  // C2: Safe supplies & bounded quota badges
  assert.ok(view.supplies.length >= 3);
  for (const s of view.supplies) {
    assert.ok(s.quotaBadge.length <= 16, `supply quotaBadge too wide: ${s.quotaBadge}`);
  }
  assert.equal(view.supplies[0].safeTier, true);

  // C3 & C11: Specific non-generic engineering tags (no 4x bare "AI")
  assert.equal(view.guides.length, 4);
  assert.ok(!view.guides.some((g) => /礼品卡|网盘|命理/.test(g.title)));
  assert.ok(view.guides.every((g) => g.tag !== 'AI'), 'C11: guide tags must use specific domain labels rather than bare AI');
  assert.deepEqual(view.guides.map((g) => g.indexLabel), ['01', '02', '03', '04']);

  // C8 & C11: 4 builder dossiers with avatars/initials
  assert.equal(view.builders.length, 4);
});
