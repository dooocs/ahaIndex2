import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dev } from 'astro';
import { chromium } from 'playwright';
import { startMockSupabase } from '../../scripts/dev/mock-supabase.mjs';

async function openFeed(t) {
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

  return { page, origin };
}

test('the feed introduction and author ranking work on desktop and phones', async (t) => {
  const { page, origin } = await openFeed(t);
  const overview = page.locator('.feed-overview');
  const ranking = overview.locator('[data-feed-author]:visible');
  const types = overview.getByRole('group', { name: '按博主类型筛选' });
  const posts = page.locator('.feed-stream .feed-post:visible');
  const more = page.getByRole('button', { name: '查看更多', exact: true });
  const reset = page.getByRole('button', { name: '只看最近 24 小时' });
  let requests = 0;
  page.on('request', req => { if (req.url().includes('/feed/history/')) requests++; });
  for (const width of [1280, 390, 320]) {
    const before = requests;
    await page.setViewportSize({ width, height: 850 });
    await page.goto(origin + '/feed');
    assert.ok(await overview.getByText('最近 24 小时', { exact: true }).isVisible());
    assert.equal(await overview.locator('.panel-title').innerText(), '最近 24 小时');
    assert.doesNotMatch(await page.title(), /AI 博主/);
    assert.match(await overview.locator('.panel-text').innerText(), /积极向上的分享，包括学习心得、产品进展和运动日常/);
    assert.deepEqual(await overview.locator('.panel-label').allTextContents(), ['谁发得最多 / Who posted']);
    assert.equal(await page.locator('.panel-stats, .feed-updated, .feed-hours, .feed-mobile-meta').count(), 0);
    assert.equal(await ranking.first().getAttribute('data-feed-author'), 'sama');
    assert.equal(await ranking.first().locator('.feed-author-tag').innerText(), 'ChatGPT 之父');
    assert.equal(await ranking.last().locator('.feed-author-tag').innerText(), '@noavatar');
    assert.equal(await posts.count(), 6);
    const breadcrumb = page.getByRole('navigation', { name: '面包屑' });
    assert.equal(await breadcrumb.count(), 1);
    assert.equal(await breadcrumb.getByRole('link', { name: '回到首页' }).getAttribute('href'), '/');
    const panelBox = await overview.boundingBox();
    const streamBox = await page.locator('.feed-stream').boundingBox();
    if (width <= 768) assert.ok(panelBox.y + panelBox.height <= streamBox.y + 1);
    else assert.ok(panelBox.x >= streamBox.x + streamBox.width - 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    const dock = page.locator('[data-scroll-dock]');
    await page.evaluate(() => window.scrollTo(0, 360));
    await page.waitForFunction(() => document.querySelector('[data-scroll-dock]')?.classList.contains('is-on'));
    assert.equal(await dock.getByRole('link', { name: '回到首页' }).getAttribute('href'), '/');
    assert.ok(await dock.getByRole('button', { name: '回到顶部' }).isVisible());
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForFunction(() => !document.querySelector('[data-scroll-dock]')?.classList.contains('is-on'));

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

    await types.getByRole('button', { name: 'AI 博主' }).click();
    const visibleCreators = overview.locator('[data-feed-author]:visible');
    assert.deepEqual(await visibleCreators.evaluateAll(items => items.map(item => item.dataset.feedAuthor)), ['sama', 'svpino']);
    assert.equal(await posts.count(), 3);
    await visibleCreators.first().click();
    assert.equal(await posts.count(), 2);
    await page.getByRole('button', { name: '看该类型全部 ×' }).click();
    assert.equal(await posts.count(), 3);
    await visibleCreators.first().click();
    await types.getByRole('button', { name: '健身博主' }).click();
    assert.equal(await posts.count(), 0);
    assert.equal(await visibleCreators.count(), 0);
    assert.ok(await page.getByText('最近 24 小时还没有这类博主的动态。').isVisible());
    await types.getByRole('button', { name: '全部', exact: true }).click();
    assert.equal(await posts.count(), 6);
    assert.equal(await visibleCreators.count(), 5);
    assert.equal(await ranking.first().getAttribute('aria-pressed'), 'false');
    assert.equal(requests, before);
    assert.equal(await page.getByText('旧帖刚刚更新。').count(), 0);
    await more.click();
    await posts.nth(6).waitFor({ timeout: 5000 });
    assert.equal(requests, before + 1);
    assert.equal(await posts.count(), 7);
    assert.equal(await posts.last().getAttribute('data-author'), 'ylecun');
    assert.equal(await ranking.count(), 6);
    assert.ok(await more.isHidden());
    await posts.last().getByRole('button', { name: '查看原文' }).click();
    assert.ok(await page.getByRole('dialog').getByText('An older post updated an hour ago.').isVisible());
    await page.keyboard.press('Escape');
    await reset.click();
    assert.equal(await posts.count(), 6);
    assert.equal(await ranking.count(), 5);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }

  await t.test('an identity tag is fully visible beside the name or fully hidden', async () => {
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.goto(origin + '/feed');
    const samples = await ranking.first().evaluate(async button => {
      await document.fonts.ready;
      const info = button.querySelector('.feed-author-top');
      const name = info.querySelector('.feed-author-name');
      const tag = info.querySelector('.feed-author-tag');
      const count = button.querySelector('.feed-author-count');
      const width = el => el.getBoundingClientRect().width;
      const reservedWidth = width(button) - width(info);
      const fit = Math.ceil(reservedWidth + width(name) + parseFloat(getComputedStyle(info).columnGap) + width(tag));
      const measurements = [];
      for (const available of [fit, fit - 1, fit]) {
        button.style.inlineSize = available + 'px';
        const visibleFraction = await new Promise(resolve => {
          const observer = new IntersectionObserver(([entry]) => {
            observer.disconnect();
            resolve(entry.intersectionRatio);
          }, { root: info });
          observer.observe(tag);
        });
        const middle = el => el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2;
        measurements.push({
          visibleFraction,
          rowHeight: button.offsetHeight,
          inline: Math.abs(middle(name) - middle(tag)) < 1,
          nameAndCountFit: name.scrollWidth <= name.clientWidth && Math.abs(middle(name) - middle(count)) < 1
            && count.getBoundingClientRect().right <= button.getBoundingClientRect().right,
        });
      }
      return measurements;
    });
    assert.deepEqual(samples.map(s => s.visibleFraction), [1, 0, 1]);
    assert.ok(samples[0].inline && samples[2].inline);
    assert.ok(samples.every(s => s.nameAndCountFit && s.rowHeight === samples[0].rowHeight));
  });

  await t.test('an open feed expires posts, author counts and the selected filter at the 24-hour boundary', async () => {
    await page.clock.install();
    await page.goto(origin + '/feed?type=ai');
    const expiryTimes = await page.locator('.feed-post[data-author="sama"]').evaluateAll(items =>
      items.map(item => Number(item.dataset.expiresAt)).sort((a, b) => a - b));
    assert.equal(expiryTimes.length, 2);
    const sam = overview.locator('[data-feed-author="sama"]');
    await sam.click();
    await page.clock.fastForward(expiryTimes[0] - await page.evaluate(() => Date.now()));
    assert.equal(await posts.count(), 1);
    assert.equal(await sam.locator('.feed-author-count').innerText(), '1');
    await page.clock.fastForward(expiryTimes[1] - await page.evaluate(() => Date.now()));
    assert.equal(await posts.count(), 0);
    assert.equal(await overview.locator('[data-feed-author]:visible').count(), 0);
    assert.ok(await sam.isHidden());
    assert.ok(await page.locator('[data-feed-filter]').isHidden());
    assert.ok(await page.locator('[data-feed-type-empty]').isVisible());
    await types.getByRole('button', { name: '全部', exact: true }).click();
    assert.ok(await page.locator('[data-feed-empty]').isVisible());
    await more.click();
    await posts.nth(6).waitFor({ timeout: 5000 });
    assert.equal(await posts.count(), 7);
    assert.equal(await ranking.count(), 6);
    await reset.click();
    assert.equal(await posts.count(), 0);
    assert.ok(await more.isVisible());
  });
});

test('a quiet day supports retry, cross-fragment filtering, original text and reset', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'feed-history-'));
  const fixture = join(dir, 'history.json');
  const now = Date.now();
  const rows = Array.from({ length: 87 }, (_, i) => {
    const time = new Date(now - (25 + i) * 3600_000).toISOString();
    const author = i % 4 === 0 ? 'sama' : 'other';
    return {
      id: String(i), author, display_name: author, avatar_url: null, published_at: time, updated_at: time,
      url: `https://x.com/${author}/status/${i}`, text_original: `Update ${i}`, text_zh: `进展 ${i}`, media: [], prompt_version: 3,
    };
  });
  await writeFile(fixture, JSON.stringify(rows));
  const previous = process.env.MOCK_FEED_FILE;
  process.env.MOCK_FEED_FILE = fixture;
  t.after(async () => {
    if (previous === undefined) delete process.env.MOCK_FEED_FILE;
    else process.env.MOCK_FEED_FILE = previous;
    await rm(dir, { recursive: true, force: true });
  });
  const { page, origin } = await openFeed(t);
  const more = page.locator('[data-feed-more]');
  const posts = page.locator('.feed-post:visible');
  await page.goto(origin + '/feed?type=ai');
  assert.equal(await posts.count(), 0);
  await page.route('**/feed/history/**', route => route.fulfill({ status: 200, body: '<html>fallback</html>' }), { times: 1 });
  await more.click();
  await page.getByText('加载失败，请重试。').waitFor();
  assert.equal(await posts.count(), 0);
  await more.click();
  await posts.nth(19).waitFor();
  assert.deepEqual(await posts.locator('.feed-main').allTextContents(), rows.filter(r => r.author === 'sama').slice(0, 20).map(r => r.text_zh));
  await posts.first().getByRole('button', { name: '查看原文' }).click();
  assert.ok(await page.getByRole('dialog').getByText('Update 0').isVisible());
  await page.keyboard.press('Escape');
  const sam = page.locator('[data-feed-author="sama"]');
  await sam.click();
  await more.click();
  await posts.nth(21).waitFor();
  assert.equal(await posts.count(), 22);
  assert.equal(await sam.locator('.feed-author-count').innerText(), '22');
  assert.ok(await more.isHidden());
  await page.locator('[data-feed-reset]').click();
  assert.equal(await posts.count(), 0);
  assert.ok(await more.isVisible());
});
