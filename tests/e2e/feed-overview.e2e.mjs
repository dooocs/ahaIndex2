import assert from 'node:assert/strict';
import test from 'node:test';
import { dev } from 'astro';
import { chromium } from 'playwright';
import { startMockSupabase } from '../../scripts/dev/mock-supabase.mjs';

test('the feed introduction and author ranking work on desktop and phones', async (t) => {
  const db = await startMockSupabase({ port: 0 });
  t.after(() => new Promise(resolve => db.close(resolve)));
  process.env.SUPABASE_URL = `http://127.0.0.1:${db.address().port}`;
  process.env.SUPABASE_BUILD_KEY = 'sb_publishable_mock';
  const server = await dev({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error', devToolbar: { enabled: false } });
  t.after(() => server.stop());
  const origin = `http://127.0.0.1:${server.address.port}`;
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());

  const overview = page.locator('.feed-overview');
  const ranking = overview.locator('[data-feed-author]');
  const posts = page.locator('.feed-stream .feed-post:visible');
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(origin + '/feed');
    assert.ok(await overview.getByText('最近 24 小时', { exact: true }).isVisible());
    assert.deepEqual(await overview.locator('.panel-label').allTextContents(), ['谁发得最多 / Who posted']);
    assert.equal(await page.locator('.panel-stats, .feed-updated, .feed-hours, .feed-mobile-meta').count(), 0);
    assert.equal(await ranking.first().getAttribute('data-feed-author'), 'sama');
    assert.equal(await posts.count(), 6);
    const panelBox = await overview.boundingBox();
    const streamBox = await page.locator('.feed-stream').boundingBox();
    if (width <= 768) assert.ok(panelBox.y + panelBox.height <= streamBox.y + 1);
    else assert.ok(panelBox.x >= streamBox.x + streamBox.width - 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    await ranking.first().click();
    assert.equal(await ranking.first().getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await posts.evaluateAll(items => items.map(item => item.dataset.author)), ['sama', 'sama']);
    await posts.first().getByRole('button', { name: '查看原文' }).click();
    assert.ok(await page.getByRole('dialog').getByText('Shipping a new model today.', { exact: false }).isVisible());
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: '看全部 ×' }).click();
    assert.equal(await posts.count(), 6);

    await ranking.last().click();
    assert.equal(await posts.count(), 1);
    assert.equal(await posts.first().getAttribute('data-author'), 'noavatar');
    await ranking.last().click();
    assert.equal(await posts.count(), 6);
  }
});
