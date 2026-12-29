// Generic UI quality E2E gate (see "Web UI & visual quality evals" in AGENTS.md).
// Uses the zero-dependency project-agnostic engine in scripts/lib/ui-quality-inspector.mjs.
// Production static-bundle audit across all site routes also runs via `npm run eval:ui`
// (.github/workflows/ui-quality.yml).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { dev } from 'astro';
import { chromium } from 'playwright';
import { buildFixture, startMockSupabase } from '../../scripts/dev/mock-supabase.mjs';
import { discoverDefaultRoutes, makeMockFixturePng } from '../../scripts/eval-ui-quality.mjs';
import { auditPlaywrightPage, evaluateAgainstBaseline } from '../../scripts/lib/ui-quality-inspector.mjs';

const baseline = JSON.parse(
  readFileSync(new URL('./ui-quality-baseline.json', import.meta.url), 'utf8'),
);

export async function auditPage(page, options = {}) {
  const res = await auditPlaywrightPage(page, options);
  return res.messages;
}

test('pages meet hardened contrast, gradient/overlay, clipping, layout, media, SVG and runtime gates', async t => {
  const routes = discoverDefaultRoutes();
  assert.ok(routes.filter(r => r.cover).length >= 10, 'editorial cover routes discovered');

  const db = await startMockSupabase({ port: 0, fixture: buildFixture() });
  t.after(() => new Promise(resolve => db.close(resolve)));
  Object.assign(process.env, {
    SUPABASE_URL: 'http://127.0.0.1:' + db.address().port,
    SUPABASE_BUILD_KEY: 'sb_publishable_mock',
  });
  const server = await dev({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error', devToolbar: { enabled: false } });
  t.after(() => server.stop());
  const origin = 'http://127.0.0.1:' + server.address.port;
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(30000);

  let activeRoute = { path: '', expectedStatuses: [200] };
  const runtime = [];
  page.on('pageerror', error => runtime.push({ category: 'runtime', message: 'pageerror: ' + error.message }));
  page.on('console', msg => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (/Failed to load resource: the server responded with a status of 404/i.test(text) && activeRoute.expectedStatuses.includes(404)) {
        return;
      }
      runtime.push({ category: 'runtime', message: 'console.error: ' + text });
    }
  });
  page.on('response', response => {
    const u = new URL(response.url());
    if (u.origin === origin && response.status() >= 400) {
      if (response.request().resourceType() === 'document' && u.pathname === activeRoute.path && activeRoute.expectedStatuses.includes(response.status())) {
        return;
      }
      runtime.push({ category: 'runtime', message: `${response.status()} ${response.url()}` });
    }
  });

  // Strict routes audited inside `npm run test:e2e` (full site + static build audited in `npm run eval:ui`).
  const strictRoutes = routes.filter(
    r => !Object.hasOwn(baseline.legacyContrastBudgets, `[1280px] ${r.path}`),
  );
  const mockImgBuf = makeMockFixturePng();
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.pathname.endsWith('/22222222-2222-4222-8222-222222222222.png')) {
      return route.fulfill({ status: 200, contentType: 'image/png', body: mockImgBuf });
    }
    if (u.origin === origin) return route.continue();
    if (route.request().resourceType() === 'image') {
      return route.fulfill({ status: 200, contentType: 'image/png', body: mockImgBuf });
    }
    return route.fulfill({ status: 204 });
  });

  const entries = [];
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    for (const route of strictRoutes) {
      const allowed = route.expectedStatuses || [200];
      activeRoute = { path: route.path, expectedStatuses: allowed };
      runtime.length = 0;
      const response = await page.goto(origin + route.path, { waitUntil: 'load' });
      assert.ok(allowed.includes(response.status()), `${route.path}: unexpected status ${response.status()}`);
      const audited = await auditPlaywrightPage(page, {
        requireCover: Boolean(route.cover),
        probeHover: viewport.width >= 1024,
      });
      entries.push({
        key: `[${viewport.width}px] ${route.path}`,
        problems: [...audited.problems, ...runtime],
      });
    }
  }

  // Re-audit after key interactive state transitions (embedded dark stage + expanded details + mobile TOC).
  const ppPath = '/blog/2026/perfectpixel-8-direction-game-sprites';
  await page.setViewportSize({ width: 1280, height: 800 });
  runtime.length = 0;
  await page.goto(origin + ppPath, { waitUntil: 'load' });
  await page.locator('[data-perfectpixel] #bg').click();
  for (const summary of await page.locator('[data-perfectpixel] details > summary').all()) {
    await summary.click();
  }
  const ppDesktop = await auditPlaywrightPage(page, { requireCover: true });
  entries.push({ key: `[1280px interactive] ${ppPath}`, problems: [...ppDesktop.problems, ...runtime] });

  await page.setViewportSize({ width: 390, height: 844 });
  runtime.length = 0;
  await page.locator('.blog-toc-mobile > summary').click();
  const ppMobile = await auditPlaywrightPage(page, { requireCover: true, probeHover: false });
  entries.push({ key: `[390px mobile-toc-open] ${ppPath}`, problems: [...ppMobile.problems, ...runtime] });

  // Audit open homepage Plan B briefing <dialog> modal across desktop (1280px), mobile (390px), and narrow (320px).
  for (const modalViewport of [
    { width: 1280, height: 800, probeHover: true },
    { width: 390, height: 844, probeHover: false },
    { width: 320, height: 640, probeHover: false },
  ]) {
    await page.setViewportSize({ width: modalViewport.width, height: modalViewport.height });
    activeRoute = { path: '/', expectedStatuses: [200] };
    runtime.length = 0;
    await page.goto(origin + '/', { waitUntil: 'load' });
    await page.locator('[data-briefing-open="0"]').first().click();
    await page.locator('#briefing-detail-dialog[open]').waitFor({ state: 'visible' });
    await page.locator('[data-briefing-next]').click();
    const modalAudit = await auditPlaywrightPage(page, {
      requireCover: false,
      probeHover: modalViewport.probeHover,
    });
    entries.push({
      key: `[${modalViewport.width}px modal-open] /`,
      problems: [...modalAudit.problems, ...runtime],
    });
  }

  const { hardFailures } = evaluateAgainstBaseline(entries, baseline);
  assert.deepEqual(hardFailures, [], '\n' + hardFailures.join('\n'));
});
