import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { dev } from 'astro';
import { chromium } from 'playwright';
import { buildFixture, startMockSupabase } from '../../scripts/dev/mock-supabase.mjs';

test('PerfectPixel guide works inside the article shell, including local inspection and downloads', async t => {
  const id = 'acd2e7ac80169f421de021c5eb09d7cb';
  const fixture = buildFixture();
  fixture.published_display_items.find(r => r.processed_item_id === 'p-20260220-02').processed_item_id = id;
  const db = await startMockSupabase({ port: 0, fixture, latestDate: '2026-02-20' });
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
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.fulfill({ status: 204 }));
  const path = '/article/' + id;
  const response = await page.goto(origin + path + '?utm_source=chatgpt.com');
  assert.equal(response.status(), 200);
  const guide = page.locator('[data-perfectpixel][data-ready]');
  await guide.waitFor();
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://www.amazingindex.com' + path);
  assert.equal(await guide.locator('h1').innerText(), 'AI 一键生成游戏角色 8 向动画');
  assert.equal(await page.locator('#comments').getAttribute('data-term'), '日报文章 · ' + id);
  assert.equal(await guide.locator('[data-dir]').count(), 8);
  assert.equal(await guide.locator('#freeze').innerText(), '继续走动');
  await guide.locator('[data-dir="2"]').click();
  assert.equal(await guide.locator('#kind').innerText(), '原始方向示范');
  await guide.locator('[data-dir="6"]').click();
  await guide.locator('#fix').check();
  assert.equal(await guide.locator('#kind').innerText(), '已校正帽徽');
  await guide.locator('#trim').click();
  assert.ok(await guide.locator('#thumbs button').last().isDisabled());
  await guide.locator('.thumb').nth(4).click();
  await guide.locator('#step').click();
  assert.equal(await guide.locator('#count').innerText(), '01 / 05');
  await guide.locator('#example').click();
  await guide.locator('#result canvas').nth(7).waitFor();
  assert.match(await guide.locator('#result').innerText(), /48 个帧位/);

  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 840 });
    assert.ok(await guide.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'guide overflow at ' + width);
  }
  const dir = 'public/guides/perfectpixel/';
  const links = guide.locator('a[download]');
  assert.equal(await links.count(), 3);
  const names = ['ParcelWalk-Godot.zip', 'courier-sprite-sheet.png', 'courier-manifest.json'];
  for (const [index, name] of names.entries()) {
    const link = links.nth(index);
    assert.equal(await link.getAttribute('download'), name);
    assert.equal(await link.getAttribute('href'), '/guides/perfectpixel/' + name);
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    assert.equal(download.suggestedFilename(), name);
    assert.equal(await download.failure(), null);
    const actual = await download.path();
    assert.ok(actual);
    assert.deepEqual(await readFile(actual), await readFile(dir + name));
    assert.equal(new URL(page.url()).pathname, path);
  }
  await guide.locator('#result button').last().click();
  const input = guide.locator('#localFiles');
  await input.setInputFiles([dir + 'courier-sprite-sheet.png', dir + 'courier-manifest.json']);
  await guide.locator('#result canvas').nth(7).waitFor();
  assert.match(await guide.locator('#result').innerText(), /切片边界检查通过/);
  await input.setInputFiles(dir + 'courier-manifest.json');
  assert.match(await guide.locator('#result').innerText(), /同时选择两个文件/);
  assert.deepEqual(errors, []);
});
