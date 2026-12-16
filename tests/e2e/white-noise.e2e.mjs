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
  const page = await browser.newPage({ viewport: { width: 320, height: 680 } });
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
  await page.getByRole('link', { name: /白噪音/ }).click();
  await page.getByRole('button', { name: '播放视频' }).waitFor();
  assert.equal(await page.locator('.site-nav [aria-current]').getAttribute('href'), '/lab');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  const video = page.locator('video');
  const src = await video.getAttribute('src');
  assert.match(src, /^\/media\/white-noise\/.+\.mp4$/);
  assert.ok(await video.evaluate(v => v.controls && v.playsInline && v.paused && v.loop));
  await page.getByRole('button', { name: '单曲循环' }).click();
  assert.equal(await video.evaluate(v => v.loop), false);
  assert.deepEqual(requests, []);
  await page.getByRole('button', { name: '播放视频' }).click();
  await page.getByRole('alert').filter({ hasText: '视频加载失败' }).waitFor();
  assert.equal(requests[0], src);
  const retry = page.waitForRequest(origin + src);
  await page.locator('.track[aria-current]').click();
  await retry;
});
