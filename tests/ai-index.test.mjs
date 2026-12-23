import assert from 'node:assert/strict';
import test from 'node:test';
import dealsSnapshot from '../src/data/deals.json' with { type: 'json' };
import freeResourcesSnapshot from '../src/data/free-resources.json' with { type: 'json' };
import { buildVerifiedDealsApiPayload, renderLlmsTxt } from '../src/lib/ai-index.ts';
import { getEditorialBlogPosts } from '../src/lib/blog-editorial.ts';

test('verified-deals API payload includes live verified items and excludes expired snapshots', () => {
  const checkedAtMs = Date.parse(freeResourcesSnapshot.checkedAt);
  assert.ok(Number.isFinite(checkedAtMs), 'free-resources.json checkedAt must be valid ISO timestamp');

  const livePayload = buildVerifiedDealsApiPayload({
    freeCatalog: freeResourcesSnapshot,
    dealCatalog: dealsSnapshot,
    now: checkedAtMs + 60_000,
  });

  assert.equal(livePayload.version, 1);
  assert.equal(livePayload.scope, 'CN-mainland');
  assert.ok(livePayload.counts.freeTiers > 0, 'expected live verified free tiers at snapshot timestamp');
  assert.equal(livePayload.freeTiers.length, livePayload.counts.freeTiers);
  assert.equal(livePayload.deals.length, livePayload.counts.activeDeals);
  for (const tier of livePayload.freeTiers) {
    assert.match(tier.officialUrl, /^https:\/\//);
    assert.match(tier.evidenceUrl, /^https:\/\//);
    assert.ok(tier.steps.length > 0);
  }

  // Fast-forward 10 days beyond verification windows: stale items must never be served as verified.
  const expiredPayload = buildVerifiedDealsApiPayload({
    freeCatalog: freeResourcesSnapshot,
    dealCatalog: dealsSnapshot,
    now: checkedAtMs + 10 * 24 * 3600_000,
  });
  assert.equal(expiredPayload.counts.freeTiers, 0);
  assert.equal(expiredPayload.counts.activeDeals, 0);
  assert.equal(livePayload.generatedAt, expiredPayload.generatedAt, 'generatedAt follows deterministic snapshot checkedAt');
});

test('llms.txt exposes machine-readable endpoints, verified directories, and Wave 1 editorial guides', () => {
  const checkedAtMs = Date.parse(freeResourcesSnapshot.checkedAt);
  const payload = buildVerifiedDealsApiPayload({
    freeCatalog: freeResourcesSnapshot,
    dealCatalog: dealsSnapshot,
    now: checkedAtMs + 60_000,
  });
  const posts = getEditorialBlogPosts();
  const txt = renderLlmsTxt({ payload, posts });

  assert.match(txt, /^# 向上研究所 \(AmazingIndex\)/);
  assert.ok(txt.includes('https://www.amazingindex.com/api/v1/verified-deals.json'));
  assert.ok(txt.includes('https://www.amazingindex.com/deals'));
  assert.ok(txt.includes('https://www.amazingindex.com/startups'));
  assert.ok(txt.includes('/blog/2026/us-apple-gift-card-guide'));
  assert.ok(!txt.includes('/white-noise'), 'hidden entertainment shelves stay out of llms.txt');
});
