import assert from 'node:assert/strict';
import test from 'node:test';
import { dev } from 'astro';
import { chromium } from 'playwright';

test('Lab plays white noise inline from the site and only loads video on demand', async t => {
  const server = await dev({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error', devToolbar: { enabled: false } });
  t.after(() => server.stop());
  const origin = `http://127.0.0.1:${server.address.port}`;
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const requests = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/media/white-noise/')) {
      requests.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(origin + '/lab');
  const entry = page.getByRole('link', { name: /白噪音/ });
  const cover = await entry.locator('img').getAttribute('src');
  assert.match(cover, /S7QGFa7tchE\.jpg/);
  assert.match(await entry.evaluate(el => getComputedStyle(el).backgroundImage), /^linear-gradient\(/);
  assert.match(await entry.locator('.cover').evaluate(el => getComputedStyle(el).maskImage), /^linear-gradient\(/);
  await page.setViewportSize({ width: 320, height: 680 });
  assert.match(await entry.evaluate(el => getComputedStyle(el).backgroundImage), /^linear-gradient\(/);
  await entry.click();
  await page.getByRole('button', { name: '播放视频' }).waitFor();
  const breadcrumb = page.getByRole('navigation', { name: '面包屑' });
  assert.equal(await breadcrumb.getByRole('link', { name: '首页' }).getAttribute('href'), '/');
  assert.equal(await breadcrumb.getByRole('link', { name: '实验室' }).getAttribute('href'), '/lab');
  assert.equal(await breadcrumb.locator('[aria-current="page"]').innerText(), '白噪音');
  assert.equal(await page.locator('.site-nav [aria-current]').getAttribute('href'), '/lab');
  // The global stable scrollbar gutter consumes part of the 320px viewport on Linux.
  assert.equal(await page.evaluate(() => innerWidth), 320);
  const overflow = await page.evaluate(() => {
    const root = document.scrollingElement;
    root.scrollLeft = 1000;
    return Math.max(root.scrollLeft, root.scrollWidth - root.clientWidth);
  });
  assert.equal(overflow, 0, 'the document must not scroll horizontally');
  const video = page.locator('video');
  const tracks = page.locator('.track');
  const thumbnails = await tracks.locator('img').evaluateAll(images => images.map(img => img.getAttribute('src')));
  assert.equal(thumbnails[0], cover);
  assert.match(thumbnails[1], /mSX3OyW9Rao\.jpg/);
  assert.equal(await video.getAttribute('poster'), cover);
  const src = await video.getAttribute('src');
  assert.match(src, /^\/media\/white-noise\/.+\.mp4$/);
  assert.ok(await video.evaluate(v => v.controls && v.playsInline && v.paused && v.loop));
  await page.getByRole('button', { name: '单曲循环' }).click();
  assert.equal(await video.evaluate(v => v.loop), false);
  assert.deepEqual(requests, []);
  await page.getByRole('button', { name: '播放视频' }).click();
  await page.getByRole('alert').filter({ hasText: '视频加载失败' }).waitFor();
  assert.equal(requests[0], src);
  await Promise.all([
    page.waitForRequest(origin + src),
    page.locator('.track[aria-current]').click(),
  ]);
  const next = tracks.nth(1);
  const nextSrc = await next.getAttribute('data-src');
  assert.notEqual(nextSrc, src);
  assert.match(await next.innerText(), /30:00/);
  await Promise.all([page.waitForRequest(origin + nextSrc), next.click()]);
  assert.equal(await video.getAttribute('src'), nextSrc);
  assert.equal(await video.evaluate(v => v.poster), new URL(thumbnails[1], origin).href);
  assert.equal(await next.getAttribute('aria-current'), 'true');
  assert.equal(await page.locator('.track[aria-current]').count(), 1);
  assert.equal(await video.count(), 1);
  await breadcrumb.getByRole('link', { name: '实验室' }).click();
  await page.waitForURL(origin + '/lab');
  await entry.waitFor();
});
