// Generic UI quality gate (see "Web UI & visual quality evals" in AGENTS.md).
// Add a route to ROUTES and it is audited for contrast, overflow, covered
// controls, broken/distorted images, SVG text overflow and runtime errors.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { dev } from 'astro';
import { chromium } from 'playwright';
import { buildFixture, startMockSupabase } from '../../scripts/dev/mock-supabase.mjs';

const wave1Dir = new URL('../../src/data/blog/wave1/', import.meta.url);
const editorialSlugs = readdirSync(wave1Dir)
  .filter(name => /^a\d+-.*\.ts$/.test(name))
  .map(name => readFileSync(new URL(name, wave1Dir), 'utf8').match(/^\s*slug: '(\d{4}\/[^']+)'/m)?.[1])
  .filter(Boolean);

// Routes that must stay clean. `cover: true` = must show a primary visual.
const ROUTES = [
  { path: '/blog' },
  ...editorialSlugs.map(slug => ({ path: '/blog/' + slug, cover: true })),
];
const VIEWPORTS = [{ width: 1280, height: 800 }, { width: 390, height: 844 }];

/** Runs inside the page; returns a list of human-readable problems. */
function audit({ requireCover }) {
  const problems = [];
  const parse = value => {
    const m = value.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const over = (top, bottom) => {
    const a = top.a + bottom.a * (1 - top.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    const mix = k => (top[k] * top.a + bottom[k] * bottom.a * (1 - top.a)) / a;
    return { r: mix('r'), g: mix('g'), b: mix('b'), a };
  };
  const lum = ({ r, g, b }) => {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  // Opaque background behind el, or null when an image/gradient makes it unknowable.
  const backdrop = el => {
    let acc = { r: 0, g: 0, b: 0, a: 0 };
    for (let node = el; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== 'none') return null;
      const bg = parse(style.backgroundColor);
      if (bg && bg.a > 0) acc = over(acc, bg);
      if (acc.a >= 0.999) return acc;
    }
    return over(acc, { r: 255, g: 255, b: 255, a: 1 });
  };
  const visible = el => {
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0.05
      && box.width > 1 && box.height > 1;
  };
  const label = el => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''} "${(el.textContent || '').trim().slice(0, 24)}"`;

  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (!text.nodeValue.trim()) continue;
    const el = text.parentElement;
    if (!el || seen.has(el) || el.closest('svg, script, style, noscript, [hidden]') || !visible(el)) continue;
    seen.add(el);
    if (el.closest(':disabled, [aria-disabled="true"]')) continue;
    const style = getComputedStyle(el);
    const fg = parse(style.color);
    const bg = backdrop(el);
    if (!fg || !bg) continue;
    const solidFg = over(fg, bg);
    const size = parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    const need = large ? 3 : 4.5;
    const got = ratio(solidFg, bg);
    if (got < need) problems.push(`contrast ${got.toFixed(2)}:1 < ${need} on ${label(el)}`);
  }

  if (document.documentElement.scrollWidth > innerWidth + 1) {
    problems.push(`horizontal overflow ${document.documentElement.scrollWidth} > ${innerWidth}`);
  }

  for (const el of document.querySelectorAll('button, a[href], summary, [role="button"]')) {
    if (!visible(el) || el.closest('[hidden], details:not([open]) > :not(summary)')) continue;
    const box = el.getBoundingClientRect();
    if (box.bottom < 0 || box.top > innerHeight || box.right < 0 || box.left > innerWidth) continue;
    const hit = document.elementFromPoint(
      Math.min(innerWidth - 1, Math.max(0, box.left + box.width / 2)),
      Math.min(innerHeight - 1, Math.max(0, box.top + box.height / 2)),
    );
    // Sticky headers legitimately overlap scrolled content; only flag modal-like covers.
    if (hit && !el.contains(hit) && !hit.contains(el) && !hit.closest('header, nav, .masthead')) {
      problems.push(`control covered by ${label(hit)}: ${label(el)}`);
    }
  }

  const images = [...document.images].filter(visible);
  for (const img of images) {
    if (!img.complete || img.naturalWidth === 0) { problems.push(`broken image ${img.currentSrc || img.src}`); continue; }
    if (!img.getAttribute('alt') && img.getAttribute('role') !== 'presentation') problems.push(`image without alt ${img.src}`);
    const box = img.getBoundingClientRect();
    const drift = Math.abs(box.width / box.height - img.naturalWidth / img.naturalHeight) / (img.naturalWidth / img.naturalHeight);
    if (getComputedStyle(img).objectFit === 'fill' && drift > 0.12) problems.push(`distorted image ${img.src}`);
  }
  if (requireCover) {
    if (!images.some(img => img.naturalWidth >= 1200)) problems.push('missing primary visual (>=1200px wide image)');
    if (!document.querySelector('meta[property="og:image"]')?.content) problems.push('missing og:image');
  }

  for (const t of document.querySelectorAll('svg text')) {
    const svg = t.ownerSVGElement;
    if (!svg || !svg.viewBox?.baseVal?.width) continue;
    let box;
    try { box = t.getBBox(); } catch { continue; }
    const vb = svg.viewBox.baseVal;
    if (box.x < vb.x - 1 || box.y < vb.y - 1 || box.x + box.width > vb.x + vb.width + 1 || box.y + box.height > vb.y + vb.height + 1) {
      problems.push(`svg text outside viewBox: "${t.textContent.trim().slice(0, 24)}"`);
    }
  }
  return problems;
}

test('pages meet contrast, layout, media and runtime quality gates', async t => {
  assert.ok(editorialSlugs.length >= 10, 'editorial slugs discovered');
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
  const runtime = [];
  page.on('pageerror', error => runtime.push('pageerror: ' + error.message));
  page.on('response', response => {
    if (new URL(response.url()).origin === origin && response.status() >= 400) runtime.push(`${response.status()} ${response.url()}`);
  });
  await page.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.fulfill({ status: 204 }));

  const failures = [];
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    for (const route of ROUTES) {
      runtime.length = 0;
      const response = await page.goto(origin + route.path, { waitUntil: 'load' });
      assert.equal(response.status(), 200, route.path);
      await page.evaluate(async () => { await document.fonts.ready; });
      await page.waitForTimeout(250);
      const problems = await page.evaluate(audit, { requireCover: Boolean(route.cover) });
      for (const message of [...problems, ...runtime]) failures.push(`[${viewport.width}px] ${route.path}: ${message}`);
    }
  }
  assert.deepEqual(failures, [], '\n' + failures.join('\n'));
});
