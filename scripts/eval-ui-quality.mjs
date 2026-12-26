#!/usr/bin/env node
// Production-bundle & live-origin UI Quality Gate CLI (reusable across projects).
//
// Modes:
//   1. `--build-static`: runs a real `astro build` + `export-site-data.ts` +
//      `sync-blog-media.ts` against an isolated mock database and serves the
//      merged static output (`export/` + `.deploy/blog-media/` + `dist/`)
//      identically to production OSS, catching build-time CSS bundle order bugs.
//   2. `--origin https://...` (or `http://127.0.0.1:PORT`): audits any live or
//      locally running web app across desktop, mobile, narrow 320px, and
//      interactive states. Uses Playwright when installed, falling back to
//      zero-dependency `cdp-lite.mjs` when `--origin` runs without `node_modules`.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import zlib from 'node:zlib';
import { buildFixture, buildMockTopicReports, startMockSupabase } from './dev/mock-supabase.mjs';
import { findChromeBinary, launchCdpBrowser } from './lib/cdp-lite.mjs';
import { auditCdpPage, auditPlaywrightPage, evaluateAgainstBaseline } from './lib/ui-quality-inspector.mjs';

function runAsync(cmd, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { ...options, stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`));
    });
  });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};

export function makeMockFixturePng(width = 1200, height = 800, [r, g, b] = [214, 201, 184]) {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  const crc32 = buf => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const rowLen = 1 + width * 3;
  const raw = Buffer.alloc(rowLen * height);
  const row = Buffer.alloc(rowLen);
  for (let x = 0; x < width; x++) {
    row[1 + x * 3] = r;
    row[2 + x * 3] = g;
    row[3 + x * 3] = b;
  }
  for (let y = 0; y < height; y++) row.copy(raw, y * rowLen);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export function discoverDefaultRoutes(repoRoot = process.cwd()) {
  const editorialSlugs = [];
  const blogDataDir = path.join(repoRoot, 'src/data/blog');
  if (existsSync(blogDataDir)) {
    for (const entry of readdirSync(blogDataDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !/^wave\d+$/.test(entry.name)) continue;
      const wavePath = path.join(blogDataDir, entry.name);
      for (const name of readdirSync(wavePath).sort()) {
        if (!/^[ab]\d+-.*\.ts$/.test(name)) continue;
        const slug = readFileSync(path.join(wavePath, name), 'utf8').match(/^\s*slug:\s*'(\d{4}\/[^']+)'/m)?.[1];
        if (slug) editorialSlugs.push(slug);
      }
    }
  }
  return [
    // Strict zero-defect shelves, detail templates, and utility routes
    { path: '/', narrowMobile: true },
    { path: '/daily/2026-02-19' },
    { path: '/blog', narrowMobile: true },
    ...editorialSlugs.map(slug => ({ path: `/blog/${slug}`, cover: true })),
    { path: '/people', narrowMobile: true },
    { path: '/people/bhanu-teja-pachipulusu' },
    { path: '/people/fangzheng-xunji' },
    { path: '/startups', narrowMobile: true },
    { path: '/startups/klipy-ai' },
    { path: '/startups/founders/jung-hong-kim' },
    { path: '/deals', narrowMobile: true },
    { path: '/lab', narrowMobile: true },
    { path: '/white-noise' },
    { path: '/membership' },
    { path: '/login' },
    { path: '/404', expectedStatuses: [200, 404] },
    // Site-wide legacy routes (0 layout/media/svg/runtime defects; ratcheted legacy contrast)
    { path: '/feed' },
    { path: '/about' },
    { path: '/contact' },
    { path: '/privacy' },
    { path: '/terms' },
  ];
}

export function startStaticMergedServer(roots, { inventoryKeys = null, mockImgBuf = null } = {}) {
  const findFile = urlPath => {
    const rel = path.normalize(decodeURIComponent(urlPath)).replace(/^[/\\]+/, '');
    if (rel.startsWith('..') || rel.startsWith('shell')) return null;
    for (const root of roots) {
      for (const candidate of [path.join(root, rel), path.join(root, rel, 'index.html')]) {
        if (!candidate.startsWith(root)) continue;
        try {
          if (statSync(candidate).isFile()) return candidate;
        } catch {}
      }
    }
    return null;
  };
  const IMAGE_MEDIA_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif']);
  const VIDEO_MEDIA_EXTS = new Set(['.mp4', '.webm', '.mov']);
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const { pathname } = new URL(req.url || '/', 'http://127.0.0.1');
      const file = findFile(pathname);
      if (file) {
        const ext = path.extname(file);
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
          'Cache-Control': 'no-cache',
        });
        res.end(readFileSync(file));
        return;
      }
      const relPosix = path.posix.normalize(decodeURIComponent(pathname)).replace(/^\/+/, '');
      if (inventoryKeys?.has(relPosix) && relPosix.startsWith('blog/media/')) {
        const mediaExt = path.posix.extname(relPosix).toLowerCase();
        if (IMAGE_MEDIA_EXTS.has(mediaExt) && mockImgBuf) {
          res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' });
          res.end(mockImgBuf);
          return;
        }
        if (VIDEO_MEDIA_EXTS.has(mediaExt)) {
          res.writeHead(204, { 'Cache-Control': 'no-cache' });
          res.end();
          return;
        }
      }
      const fallback404 = findFile('/404.html');
      const ext = path.extname(fallback404 ?? '');
      res.writeHead(404, {
        'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      res.end(fallback404 ? readFileSync(fallback404) : 'Not found');
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function createBrowserSession({ targetOrigin, useOfflineStubs, mockImgBuf }) {
  const pw = await import('playwright').catch(() => null);
  if (pw?.chromium) {
    let browser;
    try {
      browser = await pw.chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined });
    } catch (err) {
      const fallbackBin = findChromeBinary();
      if (!fallbackBin) throw err;
      browser = await pw.chromium.launch({ executablePath: fallbackBin });
    }
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    page.setDefaultTimeout(30000);
    let runtimeWatch = { allowedDocPath: '', allowedStatuses: [200] };
    const runtime = [];

    page.on('pageerror', error => runtime.push({ category: 'runtime', message: 'pageerror: ' + error.message }));
    page.on('console', msg => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Failed to load resource: the server responded with a status of 404/i.test(text) && runtimeWatch.allowedStatuses.includes(404)) {
          return;
        }
        runtime.push({ category: 'runtime', message: 'console.error: ' + text });
      }
    });
    page.on('response', response => {
      const u = new URL(response.url());
      if (u.origin === targetOrigin && response.status() >= 400) {
        if (response.request().resourceType() === 'document' && u.pathname === runtimeWatch.allowedDocPath && runtimeWatch.allowedStatuses.includes(response.status())) {
          return;
        }
        runtime.push({ category: 'runtime', message: `HTTP ${response.status()} ${response.url()}` });
      }
    });

    if (useOfflineStubs) {
      await page.route('**/*', route => {
        const u = new URL(route.request().url());
        if (u.pathname.endsWith('/22222222-2222-4222-8222-222222222222.png')) {
          return route.fulfill({ status: 200, contentType: 'image/png', body: mockImgBuf });
        }
        if (u.origin === targetOrigin) return route.continue();
        if (route.request().resourceType() === 'image') {
          return route.fulfill({ status: 200, contentType: 'image/png', body: mockImgBuf });
        }
        return route.fulfill({ status: 204 });
      });
    }

    return {
      resetRuntime(watch = {}) {
        runtime.length = 0;
        runtimeWatch = {
          allowedDocPath: watch.allowedDocPath || '',
          allowedStatuses: watch.allowedStatuses || [200],
        };
      },
      getRuntimeProblems() {
        return [...runtime];
      },
      async setViewport(vp) {
        await page.setViewportSize(vp);
      },
      async goto(url) {
        return page.goto(url, { waitUntil: 'load' });
      },
      async audit(opts) {
        return auditPlaywrightPage(page, opts);
      },
      async clickSelector(sel) {
        const loc = page.locator(sel).first();
        if ((await loc.count()) === 0) return false;
        await loc.click();
        return true;
      },
      async clickAllSelectors(sel) {
        const all = await page.locator(sel).all();
        for (const loc of all) await loc.click();
        return all.length;
      },
      async screenshot(filePath) {
        await page.screenshot({ path: filePath, fullPage: true }).catch(() => {});
      },
      async close() {
        await browser.close();
      },
    };
  }

  if (useOfflineStubs) {
    throw new Error('Playwright is required for --build-static / --offline cross-origin request stubbing.');
  }

  const cdp = await launchCdpBrowser();
  return {
    resetRuntime(watch = {}) {
      cdp.resetRuntime({
        origin: targetOrigin,
        allowedDocPath: watch.allowedDocPath || '',
        allowedStatuses: watch.allowedStatuses || [200],
      });
    },
    getRuntimeProblems() {
      return cdp.getRuntimeProblems();
    },
    async setViewport(vp) {
      await cdp.setViewport(vp);
    },
    async goto(url) {
      return cdp.goto(url);
    },
    async audit(opts) {
      return auditCdpPage(cdp, opts);
    },
    async clickSelector(sel) {
      return cdp.clickSelector(sel);
    },
    async clickAllSelectors(sel) {
      return cdp.clickAllSelectors(sel);
    },
    async screenshot(filePath) {
      await cdp.screenshot(filePath).catch(() => {});
    },
    async close() {
      await cdp.close();
    },
  };
}

async function main() {
  const { values } = parseArgs({
    options: {
      origin: { type: 'string', default: '' },
      'build-static': { type: 'boolean', default: false },
      'prebuilt-dist': { type: 'string', default: '' },
      'prebuilt-export': { type: 'string', default: '' },
      'prebuilt-media': { type: 'string', default: '' },
      'prebuilt-inventory': { type: 'string', default: '' },
      routes: { type: 'string', default: '' },
      offline: { type: 'boolean', default: false },
      baseline: { type: 'string', default: 'tests/e2e/ui-quality-baseline.json' },
      out: { type: 'string', default: '/tmp/ui-quality' },
    },
  });

  if (!values.origin && !values['build-static'] && !values['prebuilt-dist']) {
    throw new Error('Specify --build-static, --prebuilt-dist <dir>, or --origin https://...');
  }

  const repoRoot = process.cwd();
  const outDir = path.resolve(values.out);
  mkdirSync(outDir, { recursive: true });
  const baseline = existsSync(values.baseline)
    ? JSON.parse(readFileSync(values.baseline, 'utf8'))
    : { legacyContrastBudgets: {} };

  let mockDb = null;
  let staticServer = null;
  let workDir = null;
  let targetOrigin = values.origin.replace(/\/+$/, '');
  const useOfflineStubs = Boolean(values['build-static'] || values['prebuilt-dist'] || values.offline);

  const mockImgBuf = makeMockFixturePng();

  try {
    if (values['prebuilt-dist']) {
      const roots = [
        values['prebuilt-export'] ? path.resolve(repoRoot, values['prebuilt-export']) : '',
        values['prebuilt-media'] ? path.resolve(repoRoot, values['prebuilt-media']) : '',
        path.resolve(repoRoot, values['prebuilt-dist']),
      ].filter(dir => dir && existsSync(dir));
      let inventoryKeys = null;
      if (values['prebuilt-inventory']) {
        const invPath = path.resolve(repoRoot, values['prebuilt-inventory']);
        if (existsSync(invPath)) {
          const parsed = JSON.parse(readFileSync(invPath, 'utf8'));
          if (parsed && typeof parsed.objects === 'object' && parsed.objects !== null) {
            inventoryKeys = new Set(Object.keys(parsed.objects));
          }
        }
      }
      staticServer = await startStaticMergedServer(roots, { inventoryKeys, mockImgBuf });
      targetOrigin = `http://127.0.0.1:${staticServer.address().port}`;
      console.log(`[eval-ui-quality] Serving prebuilt production bundle at ${targetOrigin}`);
    } else if (values['build-static']) {
      workDir = mkdtempSync(path.join(tmpdir(), 'aha-ui-static-'));
      const distDir = path.resolve(repoRoot, 'dist');
      const exportDir = path.join(workDir, 'export');
      const mediaDir = path.join(workDir, 'blog-media');
      const invFile = path.join(workDir, 'remote.json');
      writeFileSync(invFile, JSON.stringify({ objects: {} }));

      const baseFixture = buildFixture();
      const staticFixture = {
        ...baseFixture,
        published_daily_topic_reports: buildMockTopicReports('2026-02-20'),
      };
      mockDb = await startMockSupabase({ port: 0, fixture: staticFixture });
      const buildEnv = {
        ...process.env,
        SUPABASE_URL: `http://127.0.0.1:${mockDb.address().port}`,
        SUPABASE_BUILD_KEY: 'sb_publishable_mock',
        BAIDU_SITE_VERIFICATION: 'ui-eval-baidu',
        PUBLIC_CLARITY_PROJECT_ID: '',
        BUILD_MODE: 'full',
        BUILD_DATES: '',
        DEPLOY_INVENTORY: invFile,
      };
      console.log('[eval-ui-quality] Building production static bundle (`npm run build` + `export-site-data`)...');
      await runAsync('npm', ['run', 'build'], { cwd: repoRoot, env: buildEnv });
      await runAsync(
        'node',
        ['--experimental-strip-types', '--no-warnings', 'scripts/export-site-data.ts', '--dist', distDir, '--out', exportDir, '--mode', 'full', '--inventory', invFile],
        { cwd: repoRoot, env: buildEnv },
      );
      await runAsync(
        'node',
        ['--experimental-strip-types', '--no-warnings', 'scripts/sync-blog-media.ts', '--inventory', invFile, '--out', mediaDir],
        { cwd: repoRoot, env: buildEnv },
      );

      staticServer = await startStaticMergedServer([exportDir, mediaDir, distDir]);
      targetOrigin = `http://127.0.0.1:${staticServer.address().port}`;
      console.log(`[eval-ui-quality] Serving static production bundle at ${targetOrigin}`);
    }

    const explicitRoutes = values.routes
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const routes = explicitRoutes.length > 0
      ? explicitRoutes.map(p => ({ path: p, narrowMobile: true }))
      : discoverDefaultRoutes(repoRoot);
    const viewports = [{ width: 1280, height: 800 }, { width: 390, height: 844 }];

    const session = await createBrowserSession({ targetOrigin, useOfflineStubs, mockImgBuf });
    try {
      const entries = [];
      const captureIfFailed = async (key, problems) => {
        const budget = baseline.legacyContrastBudgets?.[key] ?? 0;
        const failed = problems.some(p => p.category !== 'contrast') || problems.filter(p => p.category === 'contrast').length > budget;
        if (failed) {
          const slug = key.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_|_$/g, '');
          await session.screenshot(path.join(outDir, `fail-${slug}.png`));
        }
      };

      const auditRouteAtViewport = async (r, vp) => {
        const allowedStatuses = r.expectedStatuses || [200];
        session.resetRuntime({ allowedDocPath: r.path, allowedStatuses });
        const res = await session.goto(targetOrigin + r.path);
        const problems = [];
        const status = res?.status?.() ?? 0;
        if (!res || !allowedStatuses.includes(status)) {
          problems.push({ category: 'runtime', message: `route returned HTTP ${status}` });
        } else {
          const key = `[${vp.width}px] ${r.path}`;
          const audited = await session.audit({
            requireCover: Boolean(r.cover),
            probeHover: vp.width >= 1024 && !Object.hasOwn(baseline.legacyContrastBudgets || {}, key),
          });
          problems.push(...audited.problems, ...session.getRuntimeProblems());
        }
        const key = `[${vp.width}px] ${r.path}`;
        entries.push({ key, problems });
        await captureIfFailed(key, problems);
      };

      for (const vp of viewports) {
        await session.setViewport(vp);
        for (const r of routes) {
          await auditRouteAtViewport(r, vp);
        }
      }

      // Narrow 1024px split-screen desktop & 320px mobile overflow/track-blowout stress tests on primary shelves
      for (const stressVp of [{ width: 1024, height: 768 }, { width: 320, height: 640 }]) {
        await session.setViewport(stressVp);
        for (const r of routes.filter(route => route.narrowMobile)) {
          await auditRouteAtViewport(r, stressVp);
        }
      }

      // Interactive filter/tab transition re-audits on primary shelves
      await session.setViewport({ width: 1280, height: 800 });
      const shelfInteractions = [
        { path: '/', selector: '[data-briefing-toggle]', label: 'expand-more' },
        { path: '/', selector: '.bp-details > summary', label: 'expand-blueprint' },
        { path: '/', selector: '.watchlist-fold > summary', label: 'expand-watchlist' },
        { path: '/deals', selector: '[role="tab"]:nth-of-type(2)', label: 'tab-switch' },
        { path: '/people', selector: '.practice-filters button:nth-of-type(2)', label: 'filter' },
        { path: '/blog', selector: '#blog-tags button:nth-of-type(2)', label: 'tag-filter' },
      ];
      for (const item of shelfInteractions) {
        if (!routes.some(r => r.path === item.path)) continue;
        session.resetRuntime({ allowedDocPath: item.path, allowedStatuses: [200] });
        await session.goto(targetOrigin + item.path);
        const clicked = await session.clickSelector(item.selector);
        if (!clicked) continue;
        const audited = await session.audit({ requireCover: false, probeHover: true });
        const probs = [...audited.problems, ...session.getRuntimeProblems()];
        const key = `[1280px ${item.label}] ${item.path}`;
        entries.push({ key, problems: probs });
        await captureIfFailed(key, probs);
      }

      // Interactive state re-audit on PerfectPixel embedded guide + mobile TOC drawer
      const ppPath = '/blog/2026/perfectpixel-8-direction-game-sprites';
      if (routes.some(r => r.path === ppPath)) {
        await session.setViewport({ width: 1280, height: 800 });
        session.resetRuntime({ allowedDocPath: ppPath, allowedStatuses: [200] });
        await session.goto(targetOrigin + ppPath);
        await session.clickSelector('[data-perfectpixel] #bg');
        await session.clickAllSelectors('[data-perfectpixel] details > summary');
        const ppDesktop = await session.audit({ requireCover: true });
        const k1 = `[1280px interactive] ${ppPath}`;
        const p1 = [...ppDesktop.problems, ...session.getRuntimeProblems()];
        entries.push({ key: k1, problems: p1 });
        await captureIfFailed(k1, p1);

        await session.setViewport({ width: 390, height: 844 });
        session.resetRuntime({ allowedDocPath: ppPath, allowedStatuses: [200] });
        await session.clickSelector('.blog-toc-mobile > summary');
        const ppMobile = await session.audit({ requireCover: true, probeHover: false });
        const k2 = `[390px mobile-toc-open] ${ppPath}`;
        const p2 = [...ppMobile.problems, ...session.getRuntimeProblems()];
        entries.push({ key: k2, problems: p2 });
        await captureIfFailed(k2, p2);
      }

      const evaluation = evaluateAgainstBaseline(entries, baseline);
      writeFileSync(
        path.join(outDir, 'ui-quality-report.json'),
        JSON.stringify({ totalAudits: entries.length, ...evaluation, entries }, null, 2),
      );

      for (const note of evaluation.ratchetNotes) {
        console.log(`[ratchet] ${note}`);
      }
      if (evaluation.hardFailures.length > 0) {
        const summary = evaluation.hardFailures.slice(0, 25).join('\n');
        if (process.env.GITHUB_ACTIONS) {
          console.log('::error title=UI Quality Gate::' + summary.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A'));
        }
        console.error(`[eval-ui-quality] FAILED with ${evaluation.hardFailures.length} violation(s):`);
        for (const f of evaluation.hardFailures) console.error('  - ' + f);
        process.exitCode = 1;
      } else {
        console.log(`[eval-ui-quality] PASSED all ${entries.length} route x viewport & interactive state audits!`);
      }
    } finally {
      await session.close();
    }
  } finally {
    if (staticServer) await new Promise(resolve => staticServer.close(resolve));
    if (mockDb) await new Promise(resolve => mockDb.close(resolve));
    if (workDir) rmSync(workDir, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
