// Meta-Eval ("Eval the Eval"): adversarial fault-injection tests proving that
// ui-quality-inspector catches all 11 classes of visual/contrast/layout/media/SVG
// defects with 100% recall AND produces 0 false positives on clean controls + real SVGs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import { makeMockFixturePng, startStaticMergedServer } from '../scripts/eval-ui-quality.mjs';
import { findChromeBinary, launchCdpBrowser } from '../scripts/lib/cdp-lite.mjs';
import {
  evaluateAgainstBaseline,
  inPageAudit,
  preparePageForAudit,
} from '../scripts/lib/ui-quality-inspector.mjs';
import { getEditorialBlogPosts } from '../src/lib/blog-editorial.ts';
import { renderBlogDoc } from '../src/lib/blog-render.ts';

/** Minimal solid-color PNG encoder using pure Node zlib (zero external deps). */
function makeSolidPng(width, height, [r, g, b]) {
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
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 2; // RGB
  const rowLen = 1 + width * 3;
  const raw = Buffer.alloc(rowLen * height);
  const oneRow = Buffer.alloc(rowLen);
  oneRow[0] = 0;
  for (let x = 0; x < width; x++) {
    oneRow[1 + x * 3] = r;
    oneRow[2 + x * 3] = g;
    oneRow[3 + x * 3] = b;
  }
  for (let y = 0; y < height; y++) oneRow.copy(raw, y * rowLen);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const DARK_HERO_PNG = makeSolidPng(1280, 720, [26, 22, 18]);
const WARM_HERO_PNG = makeSolidPng(1280, 720, [238, 228, 212]);
const TINY_BLUR_PNG = makeSolidPng(60, 34, [90, 120, 140]);
const PIXEL_SPRITE_PNG = makeSolidPng(32, 32, [160, 60, 48]);

const CLEAN_CONTROL_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta property="og:image" content="https://www.amazingindex.com/blog/covers/demo.webp" />
  <style>
    body { margin: 0; padding: 24px; background: #faf7ef; color: #241d16; font: 16px/1.6 system-ui, sans-serif; }
    .hero { position: relative; max-width: 760px; aspect-ratio: 16 / 9; overflow: hidden; margin-bottom: 20px; }
    .hero img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .hero-scrim { position: absolute; inset: 0; background: rgba(20, 16, 12, 0.68); display: flex; align-items: flex-end; padding: 20px; }
    .hero-scrim h1 { margin: 0; color: #faf7ef; font-size: 26px; }
    .grad-btn { padding: 8px 16px; border: 0; background: linear-gradient(90deg, #241d16, #3d3126); color: #faf7ef; font-size: 14px; }
    .grad-btn:hover { background: #9f392e; color: #ffffff; }
    .ellipsis-tag { display: inline-block; max-width: 90px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: #efeae2; color: #5f5447; padding: 2px 8px; }
    .sprite { width: 128px; height: 128px; image-rendering: pixelated; }
    input.clean { padding: 6px 10px; background: #fffdf8; color: #241d16; border: 1px solid #b7a692; }
    input.clean::placeholder { color: #6f6458; opacity: 1; }
  </style>
</head>
<body>
  <div class="hero">
    <img src="/dark-hero.png" alt="深色主视觉封面" width="1280" height="720" />
    <div class="hero-scrim"><h1>带深色遮罩的可读白色标题</h1></div>
  </div>
  <p>一段标准正文，用来确认高对比度暖纸排版在默认状态下 0 误报。</p>
  <nav aria-label="面包屑"><a href="/" style="color:#9f392e">首页</a> <span aria-hidden="true" style="color:#bfb8ad">/</span> <span>当前页</span></nav>
  <button class="grad-btn" type="button">深色渐变高对比按钮</button>
  <span class="ellipsis-tag">带省略号的合法截断标签文案</span>
  <input class="clean" value="清晰输入内容" placeholder="清晰占位提示" aria-label="搜索" />
  <img class="sprite" src="/sprite.png" alt="像素角色精灵" width="32" height="32" />
</body>
</html>`;

const FAULT_INJECTION_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <style>
    body { margin: 0; padding: 20px; background: #faf7ef; color: #241d16; font: 15px/1.5 system-ui, sans-serif; display: grid; gap: 12px; }
    /* Fault 1: CSS specificity dark-on-dark button (screenshot bug) */
    .f1-dark-btn { background: #39332d; color: #534f49; padding: 8px 14px; border: 0; width: max-content; }
    /* Fault 2: Tailwind v4 oklch dark-on-dark */
    .f2-oklch-btn { background: oklch(0.24 0.02 255); color: oklch(0.31 0.02 255); padding: 8px 14px; border: 0; width: max-content; }
    /* Fault 3: Gradient half-dark half-light with white text */
    .f3-grad-btn { background: linear-gradient(90deg, #1b1714 0%, #f4efe6 100%); color: #faf7ef; padding: 8px 14px; border: 0; width: max-content; }
    /* Fault 4: Dark text overlaid directly on dark <img> without light scrim */
    .f4-img-overlay { position: relative; width: 320px; height: 90px; overflow: hidden; }
    .f4-img-overlay img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .f4-img-overlay span { position: absolute; inset: 12px; color: #241d16; font-size: 15px; }
    /* Fault 5: Dark text over dark CSS background-image url(...) */
    .f5-bg-url { width: 320px; padding: 12px; background: url('/dark-hero.png') center/cover no-repeat; color: #241d16; }
    /* Fault 6: Readable at rest, low-contrast child span or gradient on :hover */
    .f6-hover-bad { background: #241d16; color: #faf7ef; padding: 8px 14px; border: 0; width: max-content; }
    .f6-hover-bad:hover { background: linear-gradient(90deg, #1b1714 0%, #f4efe6 100%); }
    .f6-hover-bad:hover span { color: #faf7ef; }
    /* Fault 7: Low-contrast input value & placeholder */
    .f7-input-val { background: #3a342e; color: #4a433c; padding: 6px; border: 1px solid #666; width: 200px; }
    .f7-input-ph { background: #faf7ef; color: #241d16; padding: 6px; border: 1px solid #ccc; width: 200px; }
    .f7-input-ph::placeholder { color: #dfd8cc; opacity: 1; }
    /* Fault 8: Fixed-width button chopping label with overflow:hidden and no ellipsis */
    .f8-clipped-btn { width: 68px; overflow: hidden; white-space: nowrap; padding: 6px 8px; background: #241d16; color: #faf7ef; border: 0; }
    /* Fault 9: Floating banner covering clickable button center */
    .f9-wrap { position: relative; width: 200px; height: 42px; }
    .f9-target { width: 200px; height: 40px; background: #215c4c; color: #ffffff; border: 0; }
    .f9-blocker { position: absolute; inset: 0; background: #efeae2; color: #241d16; display: flex; align-items: center; justify-content: center; }
    /* Fault 10: Media defects (404, missing alt, stretched fill, collapsed sliver, blurry upscaled) */
    .f10-stretched { width: 320px; height: 60px; object-fit: fill; }
    .f10-collapsed { width: 360px; height: 14px; object-fit: cover; }
    .f10-upscaled { width: 360px; height: 202px; object-fit: cover; }
    /* Fault 12: Unhidden faint slash + aria-hidden real words must still be caught */
    .f12-unhidden-sep { color: #bfb8ad; }
    .f12-hidden-words { color: #bfb8ad; }
    /* Fault 13: Global CSS grid collision (48px crushed narrow column + .layout child track blowout) */
    .f13-bad-grid { display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: 16px; width: 420px; }
    .layout.f13-layout-blowout { display: grid; grid-template-columns: 1fr 220px; max-width: 640px; }
    .f13-wide-table { min-width: 560px; }
  </style>
</head>
<body>
  <button class="f1-dark-btn" type="button">F1 深底深字按钮</button>
  <button class="f2-oklch-btn" type="button">F2 OKLCH 低对比按钮</button>
  <button class="f3-grad-btn" type="button">F3 渐变右半边白字消失</button>
  <div class="f4-img-overlay">
    <img src="/dark-hero.png" alt="深色背景图" width="1280" height="720" />
    <span>F4 深色照片上直接叠深色字</span>
  </div>
  <div class="f5-bg-url">F5 CSS背景图叠深色字</div>
  <button id="hover-fault" class="f6-hover-bad" type="button"><span>F6 悬停渐变子标签撞色按钮</span></button>
  <input class="f7-input-val" value="F7 看不清的输入值" aria-label="低对比输入" />
  <input class="f7-input-ph" placeholder="F7 看不清的占位符" aria-label="低对比占位" />
  <button class="f8-clipped-btn" type="button">F8 立即下载完整工程包与清单</button>
  <div class="f9-wrap">
    <button class="f9-target" type="button">F9 被遮挡按钮</button>
    <div class="f9-blocker">浮层遮挡物</div>
  </div>
  <span class="f12-unhidden-sep">/</span>
  <span class="f12-hidden-words" aria-hidden="true">F12 真实文字不能借aria-hidden逃避对比度</span>
  <div class="f13-bad-grid">
    <p class="f13-crushed-prose">F13 被全局 48px Grid 窄列挤成一字一列竖排乱码的长段落文案测试</p>
    <div>右侧正常宽度列</div>
  </div>
  <div class="layout f13-layout-blowout">
    <div class="main-col"><div class="f13-wide-table">过宽无收缩约束的主栏表格</div></div>
    <aside class="side-col">被顶出 .layout 版心右边界的侧边栏</aside>
  </div>
  <img src="/missing-404.png" alt="破图" width="120" height="80" />
  <img src="/warm-hero.png" width="160" height="90" />
  <img class="f10-stretched" src="/warm-hero.png" alt="拉伸变形图" width="1280" height="720" />
  <img class="f10-collapsed" src="/warm-hero.png" alt="高度塌缩成细条的封面" width="1280" height="720" />
  <img class="f10-upscaled" src="/tiny-blur.png" alt="低清放大糊图" width="60" height="34" />

  <!-- Fault 11: SVG low-contrast text, box overflow, and text overlap -->
  <svg viewBox="0 0 500 140" width="500" height="140">
    <rect x="0" y="0" width="500" height="140" fill="#faf7ef" />
    <rect x="16" y="16" width="130" height="48" fill="#241d16" />
    <text x="26" y="45" font-size="13" fill="#3a322c">SVG深底暗字</text>
    <rect x="170" y="16" width="80" height="48" fill="#fffdf8" stroke="#b7a692" />
    <text x="176" y="45" font-size="14" fill="#241d16">这段SVG文字明显撑破了80px窄框</text>
    <text x="26" y="105" font-size="15" fill="#241d16">重叠标签第一行内容</text>
    <text x="32" y="107" font-size="15" fill="#9f392e">重叠标签第二行压字</text>
  </svg>
</body>
</html>`;

test('evaluateAgainstBaseline enforces 0 tolerance on strict routes and ratchets data-volume-invariant legacy contrast rules', () => {
  const res = evaluateAgainstBaseline(
    [
      { key: '[1280px] /blog', problems: [] },
      {
        key: '[1280px] /legacy-feed',
        problems: [
          { category: 'contrast', message: 'contrast 2.98:1 < 4.5 on time.feed-time "12:01"' },
          { category: 'contrast', message: 'contrast 2.98:1 < 4.5 on time.feed-time "12:02"' },
          { category: 'contrast', message: 'contrast 2.98:1 < 4.5 on span.feed-handle "@a"' },
        ],
      },
      { key: '[1280px] /legacy-regressed', problems: [{ category: 'contrast', message: 'c1' }, { category: 'contrast', message: 'c2' }] },
      { key: '[1280px] /legacy-broken-img', problems: [{ category: 'media', message: 'broken image' }] },
    ],
    {
      legacyContrastBudgets: {
        '[1280px] /legacy-feed': 3,
        '[1280px] /legacy-regressed': 1,
        '[1280px] /legacy-broken-img': 5,
      },
    },
  );
  assert.equal(res.ratchetNotes.length, 2);
  assert.match(res.ratchetNotes[0], /3 -> 2/);
  assert.equal(res.hardFailures.length, 3);
  assert.ok(res.hardFailures.some(m => m.includes('/legacy-regressed [contrast rules 2 > budget 1]')));
  assert.ok(res.hardFailures.some(m => m.includes('/legacy-broken-img [media]: broken image')));
});

test('Meta-Eval: browser inspector passes clean control + all 20 real Wave 1 SVGs and catches all 11 injected visual defect classes', async t => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chrome/Chromium binary available outside Playwright CI');
    return;
  }

  const editorialSvgGallery = getEditorialBlogPosts()
    .map(p => `<section><h2>${p.title}</h2>${renderBlogDoc(p.id, p.doc).bodyHtml}</section>`)
    .join('\n');
  const galleryHtml = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8" /><style>
    body { margin: 0; padding: 24px; background: #faf7ef; color: #241d16; font: 16px/1.7 system-ui, sans-serif; max-width: 820px; }
    svg, img { display: block; max-width: 100%; height: auto; margin: 16px 0; }
    svg { width: 100%; }
    a { color: #9f392e; }
    blockquote { margin: 12px 0; padding: 8px 14px; background: #f5ecdf; border-left: 3px solid #9f392e; }
    code { background: #efe7da; color: #554638; padding: 1px 5px; }
    .blog-table-shell { overflow-x: auto; max-width: 100%; }
    .blog-table { width: 100%; border-collapse: collapse; }
    .blog-table th, .blog-table td { padding: 8px 10px; border-bottom: 1px solid #d6c9b8; text-align: left; }
  </style></head><body>${editorialSvgGallery}</body></html>`;

  const publicBlogDir = path.resolve(process.cwd(), 'public/blog');
  const mimeByExt = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };
  const server = http.createServer((req, res) => {
    if (req.url === '/dark-hero.png') {
      res.writeHead(200, { 'Content-Type': 'image/png' }).end(DARK_HERO_PNG);
    } else if (req.url === '/warm-hero.png') {
      res.writeHead(200, { 'Content-Type': 'image/png' }).end(WARM_HERO_PNG);
    } else if (req.url === '/tiny-blur.png') {
      res.writeHead(200, { 'Content-Type': 'image/png' }).end(TINY_BLUR_PNG);
    } else if (req.url === '/sprite.png') {
      res.writeHead(200, { 'Content-Type': 'image/png' }).end(PIXEL_SPRITE_PNG);
    } else if (req.url?.startsWith('/blog/')) {
      const target = path.resolve(publicBlogDir, req.url.slice('/blog/'.length));
      if (target.startsWith(publicBlogDir + path.sep) && fs.existsSync(target) && fs.statSync(target).isFile()) {
        const ext = path.extname(target).toLowerCase();
        res.writeHead(200, { 'Content-Type': mimeByExt[ext] || 'application/octet-stream' }).end(fs.readFileSync(target));
      } else {
        res.writeHead(404).end('not found');
      }
    } else if (req.url === '/clean') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(CLEAN_CONTROL_HTML);
    } else if (req.url === '/gallery') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(galleryHtml);
    } else if (req.url === '/faults') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(FAULT_INJECTION_HTML);
    } else {
      res.writeHead(404).end('not found');
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;

  const browser = await launchCdpBrowser(chromeBin);
  t.after(() => browser.close());
  await browser.setViewport({ width: 1280, height: 900 });

  // 1. Zero false positives on clean control page
  await browser.goto(`${origin}/clean`);
  await browser.evaluate(preparePageForAudit);
  const cleanProblems = await browser.evaluate(inPageAudit, { requireCover: true });
  assert.deepEqual(cleanProblems, [], `Clean control had false positives:\n${JSON.stringify(cleanProblems, null, 2)}`);

  // 2. Zero false positives across all 10 Wave 1 posts & 20 real rendered SVGs
  await browser.goto(`${origin}/gallery`);
  await browser.evaluate(preparePageForAudit);
  const galleryProblems = await browser.evaluate(inPageAudit, { requireCover: false });
  assert.deepEqual(galleryProblems, [], `Wave 1 SVG gallery had issues:\n${JSON.stringify(galleryProblems, null, 2)}`);

  // 3. 100% recall across all 12 injected visual defect classes (21 distinct assertions)
  await browser.goto(`${origin}/faults`);
  const faultProblems = await browser.evaluate(inPageAudit, { requireCover: true });
  await browser.hoverSelector('#hover-fault');
  const hoverProbs = await browser.evaluate(inPageAudit, { hoverRootSelector: '#hover-fault' });
  faultProblems.push(...hoverProbs);

  const msgs = faultProblems.map(p => p.message);
  const expectMatch = (pattern, desc) => {
    assert.ok(msgs.some(m => pattern.test(m)), `MISSED injected fault [${desc}]! Actual messages:\n${msgs.join('\n')}`);
  };

  expectMatch(/contrast .* on button\.f1-dark-btn/, 'F1 dark-on-dark CSS button');
  expectMatch(/contrast .* on button\.f2-oklch-btn/, 'F2 Tailwind v4 oklch dark-on-dark');
  expectMatch(/contrast .* on button\.f3-grad-btn/, 'F3 half-light gradient white text');
  expectMatch(/contrast .*F4 深色照片上直接叠深色字/, 'F4 dark text over dark <img> overlay');
  expectMatch(/contrast .*F5 CSS背景图叠深色字/, 'F5 dark text over dark CSS background-image url()');
  expectMatch(/hover contrast .*F6 悬停渐变子标签撞色按钮/, 'F6 :hover gradient + child span low-contrast button');
  expectMatch(/input contrast .*f7-input-val/, 'F7 low-contrast <input> value');
  expectMatch(/placeholder contrast .*f7-input-ph/, 'F7 low-contrast ::placeholder');
  expectMatch(/text clipped horizontally .*f8-clipped-btn/, 'F8 overflow:hidden chopped button label');
  expectMatch(/control covered by .*f9-blocker.*f9-target/, 'F9 floating element covering button');
  expectMatch(/broken image .*missing-404\.png/, 'F10a broken 404 image');
  expectMatch(/image without alt .*warm-hero\.png/, 'F10b missing alt attribute');
  expectMatch(/distorted image .*warm-hero\.png/, 'F10c stretched aspect ratio');
  expectMatch(/collapsed image container .*warm-hero\.png/, 'F10d collapsed sliver hero image');
  expectMatch(/low-res upscaled image .*tiny-blur\.png/, 'F10e blurry >2x upscaled image');
  expectMatch(/missing og:image/, 'F10f missing og:image on requireCover route');
  expectMatch(/svg text contrast .*SVG深底暗字/, 'F11a SVG low-contrast text on rect');
  expectMatch(/svg text overflows enclosing box .*这段SVG文字明显撑破了80px窄框/, 'F11b SVG text overflowing enclosing rect');
  expectMatch(/svg text overlap between "重叠标签第一行内容" and "重叠标签第二行压字"/, 'F11c overlapping sibling SVG text');
  expectMatch(/contrast .*span\.f12-unhidden-sep "\/"/, 'F12a faint divider missing aria-hidden="true"');
  expectMatch(/contrast .*span\.f12-hidden-words "F12 真实文字/, 'F12b real words inside aria-hidden="true" cannot bypass contrast');
  expectMatch(/crushed narrow text column .*p\.f13-crushed-prose/, 'F13a 48px global grid cascade crushing prose into vertical tower');
  expectMatch(/container track overflow .*aside\.side-col/, 'F13b missing min-width:0 pushing .side-col outside .layout container');
});

test('startStaticMergedServer stubs OSS-verified incremental blog media while preserving 404 for unverified missing media', async t => {
  const inventoryKeys = new Set([
    'blog/media/bda576cb-16a5-4f77-b14c-6b85867a10c6/f793e4b1-8449-4777-bccf-df94df7096bf.jpg',
  ]);
  const srv = await startStaticMergedServer([], {
    inventoryKeys,
    mockImgBuf: makeMockFixturePng(64, 48),
  });
  t.after(() => new Promise(resolve => srv.close(resolve)));
  const base = `http://127.0.0.1:${srv.address().port}`;

  const okRes = await fetch(`${base}/blog/media/bda576cb-16a5-4f77-b14c-6b85867a10c6/f793e4b1-8449-4777-bccf-df94df7096bf.jpg`);
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers.get('content-type'), 'image/png');
  const buf = new Uint8Array(await okRes.arrayBuffer());
  assert.ok(buf.byteLength > 64);

  const missingRes = await fetch(`${base}/blog/media/bda576cb-16a5-4f77-b14c-6b85867a10c6/00000000-0000-4000-8000-000000000000.jpg`);
  assert.equal(missingRes.status, 404);
});
