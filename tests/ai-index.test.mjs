import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import dealsSnapshot from '../src/data/deals.json' with { type: 'json' };
import freeResourcesSnapshot from '../src/data/free-resources.json' with { type: 'json' };
import {
  buildOpenApiDocument,
  buildVerifiedDealsApiPayload,
  buildVerifiedStartupsApiPayload,
  renderLlmsTxt,
} from '../src/lib/ai-index.ts';
import { getEditorialBlogPosts } from '../src/lib/blog-editorial.ts';
import { catalog } from '../src/lib/startups/model.ts';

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

test('indie-startups API payload and OpenAPI 3.1 document expose verified revenue cases for AI agents', () => {
  const startupsDir = new URL('../src/data/startups/', import.meta.url);
  const editions = Object.fromEntries(
    readdirSync(startupsDir)
      .filter((name) => name.endsWith('.json'))
      .map((name) => [`../../data/startups/${name}`, JSON.parse(readFileSync(new URL(name, startupsDir), 'utf8'))]),
  );
  const entries = catalog(editions, '2026-12-31');
  const payload = buildVerifiedStartupsApiPayload({ entries, generatedDate: '2026-12-23' });

  assert.equal(payload.version, 1);
  assert.ok(payload.count > 10, 'expected verified indie startup cases');
  assert.equal(payload.cases.length, payload.count);
  for (const item of payload.cases) {
    if (item.officialUrl !== null) assert.match(item.officialUrl, /^https:\/\//);
    assert.match(item.detailUrl, /^https:\/\/www\.amazingindex\.com\/startups\//);
    assert.ok(item.history.length > 0);
    assert.ok(Number.isFinite(item.latestObservation.usd));
  }

  const openapi = buildOpenApiDocument();
  assert.equal(openapi.openapi, '3.1.0');
  assert.ok('/llms.txt' in openapi.paths);
  assert.ok('/api/v1/verified-deals.json' in openapi.paths);
  assert.ok('/api/v1/indie-startups.json' in openapi.paths);
});

test('llms.txt exposes machine-readable endpoints, OpenAPI schema, verified directories, and Wave 1 editorial guides', () => {
  const checkedAtMs = Date.parse(freeResourcesSnapshot.checkedAt);
  const payload = buildVerifiedDealsApiPayload({
    freeCatalog: freeResourcesSnapshot,
    dealCatalog: dealsSnapshot,
    now: checkedAtMs + 60_000,
  });
  const posts = getEditorialBlogPosts();
  const txt = renderLlmsTxt({ payload, posts });

  assert.match(txt, /^# 向上研究所 \(AmazingIndex\)/);
  assert.ok(txt.includes('https://www.amazingindex.com/openapi.json'));
  assert.ok(txt.includes('https://www.amazingindex.com/api/v1/verified-deals.json'));
  assert.ok(txt.includes('https://www.amazingindex.com/api/v1/indie-startups.json'));
  assert.ok(txt.includes('https://www.amazingindex.com/deals'));
  assert.ok(txt.includes('https://www.amazingindex.com/startups'));
  assert.ok(txt.includes('https://www.amazingindex.com/lab'));
  assert.ok(txt.includes('/blog/2026/us-apple-gift-card-guide'));
  assert.ok(!txt.includes('/white-noise'), 'sub-experiment white-noise routes stay out of llms.txt');
});
