#!/usr/bin/env node
// Production-bundle & live-origin UI Quality Gate CLI (reusable across projects).
//
// Modes:
//   1. `--build-static`: runs a real `astro build` + `export-site-data.ts` +
//      `sync-blog-media.ts` against an isolated mock database and serves the
//      merged static output (`export/` + `.deploy/blog-media/` + `dist/`)
//      identically to production OSS, catching build-time CSS bundle order bugs.
//   2. `--origin http://127.0.0.1:PORT`: audits any already-running web app
//      (Vite, Next.js, Astro, static server) in any project.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import zlib from 'node:zlib';
import { chromium } from 'playwright';
import { buildFixture, startMockSupabase } from './dev/mock-supabase.mjs';
import { auditPlaywrightPage, evaluateAgainstBaseline } from './lib/ui-quality-inspector.mjs';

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
    // Strict zero-defect routes
    { path: '/' },
    { path: '/blog' },
    ...editorialSlugs.map(slug => ({ path: `/blog/${slug}`, cover: true })),
    { path: '/people' },
    { path: '/startups' },
    { path: '/lab' },
    // Site-wide core routes (0 layout/media/svg/runtime defects; ratcheted legacy contrast)
    { path: '/feed' },
    { path: '/deals' },
    { path: '/about' },
    { path: '/contact' },
    { path: '/privacy' },
    { path: '/terms' },
  ];
}

function startStaticMergedServer(roots) {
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
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const { pathname } = new URL(req.url || '/', 'http://127.0.0.1');
      const file = findFile(pathname);
      const target = file ?? findFile('/404.html');
      const ext = path.extname(target ?? '');
      res.writeHead(file ? 200 : 404, {
        'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      res.end(target ? readFileSync(target) : 'Not found');
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function main() {
  const { values } = parseArgs({
    options: {
      origin: { type: 'string', default: '' },
      'build-static': { type: 'boolean', default: false },
      baseline: { type: 'string', default: 'tests/e2e/ui-quality-baseline.json' },
      out: { type: 'string', default: '/tmp/ui-quality' },
    },
  });

  if (!values.origin && !values['build-static']) {
    throw new Error('Specify either --build-static or --origin http://127.0.0.1:PORT');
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
  let targetOrigin = values.origin;

  try {
    if (values['build-static']) {
      workDir = mkdtempSync(path.join(tmpdir(), 'aha-ui-static-'));
      const distDir = path.resolve(repoRoot, 'dist');
      const exportDir = path.join(workDir, 'export');
      const mediaDir = path.join(workDir, 'blog-media');
      const invFile = path.join(workDir, 'remote.json');
      writeFileSync(invFile, JSON.stringify({ objects: {} }));

      mockDb = await startMockSupabase({ port: 0, fixture: buildFixture() });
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

    const routes = discoverDefaultRoutes(repoRoot);
    const viewports = [{ width: 1280, height: 800 }, { width: 390, height: 844 }];
    const mockImgBuf = makeMockFixturePng();

    const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined });
    try {
      const page = await browser.newPage({ reducedMotion: 'reduce' });
      page.setDefaultTimeout(30000);
      const runtime = [];
      page.on('pageerror', error => runtime.push({ category: 'runtime', message: 'pageerror: ' + error.message }));
      page.on('console', msg => {
        if (msg.type() === 'error') runtime.push({ category: 'runtime', message: 'console.error: ' + msg.text() });
      });
      page.on('response', response => {
        if (new URL(response.url()).origin === targetOrigin && response.status() >= 400) {
          runtime.push({ category: 'runtime', message: `HTTP ${response.status()} ${response.url()}` });
        }
      });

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

      const entries = [];
      const captureIfFailed = async (key, problems) => {
        const budget = baseline.legacyContrastBudgets?.[key] ?? 0;
        const failed = problems.some(p => p.category !== 'contrast') || problems.filter(p => p.category === 'contrast').length > budget;
        if (failed) {
          const slug = key.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_|_$/g, '');
          await page.screenshot({ path: path.join(outDir, `fail-${slug}.png`), fullPage: true }).catch(() => {});
        }
      };

      for (const vp of viewports) {
        await page.setViewportSize(vp);
        for (const r of routes) {
          runtime.length = 0;
          const res = await page.goto(targetOrigin + r.path, { waitUntil: 'load' });
          const problems = [];
          if (!res || res.status() !== 200) {
            problems.push({ category: 'runtime', message: `route returned HTTP ${res?.status()}` });
          } else {
            const audited = await auditPlaywrightPage(page, {
              requireCover: Boolean(r.cover),
              probeHover: vp.width >= 1024 && !Object.hasOwn(baseline.legacyContrastBudgets || {}, `[${vp.width}px] ${r.path}`),
            });
            problems.push(...audited.problems, ...runtime);
          }
          const key = `[${vp.width}px] ${r.path}`;
          entries.push({ key, problems });
          await captureIfFailed(key, problems);
        }
      }

      // Interactive state re-audit on PerfectPixel embedded guide + mobile TOC drawer
      const ppPath = '/blog/2026/perfectpixel-8-direction-game-sprites';
      if (routes.some(r => r.path === ppPath)) {
        await page.setViewportSize({ width: 1280, height: 800 });
        runtime.length = 0;
        await page.goto(targetOrigin + ppPath, { waitUntil: 'load' });
        await page.locator('[data-perfectpixel] #bg').click();
        for (const summary of await page.locator('[data-perfectpixel] details > summary').all()) {
          await summary.click();
        }
        const ppDesktop = await auditPlaywrightPage(page, { requireCover: true });
        const k1 = `[1280px interactive] ${ppPath}`;
        entries.push({ key: k1, problems: [...ppDesktop.problems, ...runtime] });
        await captureIfFailed(k1, [...ppDesktop.problems, ...runtime]);

        await page.setViewportSize({ width: 390, height: 844 });
        runtime.length = 0;
        await page.locator('.blog-toc-mobile > summary').click();
        const ppMobile = await auditPlaywrightPage(page, { requireCover: true, probeHover: false });
        const k2 = `[390px mobile-toc-open] ${ppPath}`;
        entries.push({ key: k2, problems: [...ppMobile.problems, ...runtime] });
        await captureIfFailed(k2, [...ppMobile.problems, ...runtime]);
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
        console.log('::error title=UI Quality Gate::' + summary.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A'));
        console.error(`[eval-ui-quality] FAILED with ${evaluation.hardFailures.length} violation(s):`);
        for (const f of evaluation.hardFailures) console.error('  - ' + f);
        process.exitCode = 1;
      } else {
        console.log(`[eval-ui-quality] PASSED all ${entries.length} route x viewport & interactive state audits!`);
      }
    } finally {
      await browser.close();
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
