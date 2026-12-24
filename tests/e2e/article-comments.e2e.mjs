import assert from 'node:assert/strict';
import test from 'node:test';
import { dev } from 'astro';
import { chromium } from 'playwright';
import { startMockSupabase } from '../../scripts/dev/mock-supabase.mjs';

test('only article details have comments, scoped by article ID across navigation and GitHub return', async (t) => {
  const db = await startMockSupabase({ port: 0, latestDate: '2026-02-20' });
  t.after(() => new Promise(resolve => db.close(resolve)));
  Object.assign(process.env, {
    SUPABASE_URL: 'http://127.0.0.1:' + db.address().port,
    SUPABASE_BUILD_KEY: 'sb_publishable_mock',
    PUBLIC_COMMUNITY_ENABLED: 'true',
    PUBLIC_COMMUNITY_MOCK_TEST: 'true',
    PUBLIC_COMMUNITY_SUPABASE_URL: 'https://community-preview.supabase.co',
    PUBLIC_COMMUNITY_SUPABASE_KEY: 'sb_publishable_preview',
  });
  const server = await dev({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error', devToolbar: { enabled: false } });
  t.after(() => server.stop());
  const origin = 'http://127.0.0.1:' + server.address.port;
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  // Run the real bundled client. Stub only the third-party iframe, never sign in or write to GitHub.
  let block = false;
  const widgets = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin && url.pathname === '/data/summary.json') {
      const editions = ['2026-02-20', '2026-02-19'].map(date => ({ date, count: 20, score: 70 }));
      return route.fulfill({ json: { v: 1, editions, stats: { total_editions: 2 } } });
    }
    if (url.origin === origin) return route.continue();
    if (url.origin !== 'https://giscus.app') return route.fulfill({ status: 204 });
    widgets.push(url);
    if (block) return route.abort();
    return route.fulfill({ contentType: 'text/html', body:
      '<script>parent.postMessage({giscus:{resizeHeight:280}}, "*")</script>' });
  });

  const checkThread = async (id) => {
    const frame = page.locator('#comments iframe');
    await frame.waitFor();
    await page.locator('#comments [data-loading]').waitFor({ state: 'hidden' });
    assert.equal(await frame.count(), 1);
    assert.equal(await page.locator('#comments [data-fallback]').isVisible(), false);
    const url = new URL(await frame.getAttribute('src'));
    assert.equal(url.origin + url.pathname, 'https://giscus.app/zh-CN/widget');
    const q = url.searchParams;
    assert.equal(q.get('repo'), 'dooocs/ahaIndex2');
    assert.equal(q.get('category'), '日报评论');
    assert.equal(q.get('categoryId'), 'DIC_kwDOR_pnTM4DNWLg');
    assert.equal(q.get('term'), '日报文章 · ' + id);
    assert.equal(q.get('strict'), '1');
    assert.equal(q.get('inputPosition'), 'top');
    assert.equal(q.get('backLink'), 'https://www.amazingindex.com/article/' + id + '#comments');
    assert.equal((await frame.boundingBox()).height, 280);
    return q;
  };
  const jump = page.getByRole('link', { name: '查看文章评论' });
  const assertNoThread = async () => {
    assert.equal(await page.locator('#comments, [href="#comments"], [name="giscus:backlink"], giscus-widget').count(), 0);
  };
  const first = 'p-20260220-01';
  const second = 'p-20260220-02';
  await page.goto(origin + '/');
  await page.locator('article.article').first().waitFor();
  assert.equal(await page.locator('a.article').count(), 0);
  assert.equal(await page.locator('article.article:visible').count(), 5);
  await page.locator('[data-briefing-toggle]').click();
  assert.ok(await page.locator('article.article:visible').count() > 5);
  await assertNoThread();
  await page.goto(origin + '/daily/2026-02-20');
  await page.locator('article.article').first().waitFor();
  assert.equal(await page.locator('a.article').count(), 0);
  await assertNoThread();
  assert.equal(widgets.length, 0);
  // Briefing lists do not link to article detail pages; visit the article route directly to test comments.
  await page.goto(origin + '/article/' + first);
  await jump.click();
  const initial = await checkThread(first);
  assert.equal(initial.get('session'), '');
  assert.equal(await page.locator('article.snapshot-main .snapshot-editor-note ~ #comments ~ nav.snapshot-same-day').count(), 1);
  for (const width of [1280, 841, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), width + 'px');
    const editor = await page.locator('#comments iframe').boundingBox();
    assert.ok(editor.width > 240 && editor.x + editor.width <= width, 'editor fits at ' + width);
    assert.ok((await jump.boundingBox()).width > 0);
  }

  await page.locator('.snapshot-day-link').filter({ hasText: '下一篇' }).click();
  await page.waitForURL('**/article/' + second);
  await jump.click();
  await checkThread(second);
  await page.locator('.snapshot-back').click();
  await page.waitForURL('**/daily/2026-02-20');
  await assertNoThread();
  await page.goto(origin + '/article/' + first + '/?from=mail&giscus=example-session');
  await page.waitForURL('**/?from=mail#comments');
  const returned = await checkThread(first);
  assert.equal(returned.get('term'), initial.get('term'));
  assert.equal(returned.get('session'), 'example-session');
  assert.ok(!returned.get('origin').includes('example-session'));
  assert.ok(!returned.get('backLink').includes('example-session'));

  block = true;
  await page.goto(origin + '/article/' + second + '#comments');
  await page.locator('#comments iframe').waitFor();
  const retry = page.getByRole('button', { name: '重试', exact: true });
  await retry.waitFor({ timeout: 20000 });
  block = false;
  await retry.click();
  await checkThread(second);
  await page.goto(origin + '/feed');
  await assertNoThread();
  assert.deepEqual(errors, []);
});
