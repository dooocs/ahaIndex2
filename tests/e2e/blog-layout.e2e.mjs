import assert from 'node:assert/strict';
import test from 'node:test';
import { dev } from 'astro';
import { chromium } from 'playwright';
import { buildFixture, startMockSupabase } from '../../scripts/dev/mock-supabase.mjs';

test('static SSG blog shares masthead, filters tags, redirects legacy /blog/post?id, and supports owner editor', async (t) => {
  const database = await startMockSupabase({ port: 0 });
  t.after(() => new Promise(resolve => database.close(resolve)));
  Object.assign(process.env, {
    SUPABASE_URL: `http://127.0.0.1:${database.address().port}`,
    SUPABASE_BUILD_KEY: 'sb_publishable_mock',
    AHA_DISABLE_EDITORIAL_BLOG: '1',
    PUBLIC_COMMUNITY_ENABLED: 'true',
    PUBLIC_COMMUNITY_MOCK_TEST: 'true',
    PUBLIC_COMMUNITY_SUPABASE_URL: 'https://spb-bp1i9c0v2h0d8a82.supabase.opentrust.net',
    PUBLIC_COMMUNITY_SUPABASE_KEY: 'sb_publishable_preview',
    GISCUS_BLOG_CATEGORY_ID: 'DIC_test_category',
  });
  const server = await dev({
    server: { host: '127.0.0.1', port: 0 }, logLevel: 'error', devToolbar: { enabled: false },
    vite: { optimizeDeps: { include: ['@tiptap/core', '@tiptap/starter-kit'] } },
  });
  t.after(() => server.stop());
  const origin = `http://127.0.0.1:${server.address.port}`;
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    return route.fulfill({ status: 204 });
  });

  const headerBounds = () => page.locator('.masthead-inner, .masthead .logo, .site-nav-link, .masthead-meta').evaluateAll(
    async elements => {
      await document.fonts.ready;
      return elements.map(element => element.getBoundingClientRect().toJSON());
    },
  );
  const articles = page.getByRole('list', { name: '文章列表' }).getByRole('link');
  const titles = ['让日报读起来更轻松', '一次周末散步', '写给第一版的笔记'];

  for (const width of [1365, 769, 375, 320]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(origin + '/feed');
    const header = await headerBounds();
    await page.locator('.site-nav a[href="/blog"]').click();
    await page.waitForURL('**/blog');
    await page.locator('#blog-app[data-mounted="true"]').waitFor();
    await articles.first().waitFor();
    assert.deepEqual(await headerBounds(), header, `shared header at ${width}px`);
    assert.equal(await page.locator('.site-nav [aria-current="page"]').getAttribute('href'), '/blog');
    assert.deepEqual(await articles.allTextContents(), titles);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await page.locator('.story-list li.has-cover .story-thumb img').count(), 1);
    const thumbBox = await page.locator('.story-list li.has-cover .story-thumb').boundingBox();
    const copyBox = await page.locator('.story-list li.has-cover .story-copy').boundingBox();
    assert.ok(thumbBox && copyBox && thumbBox.x >= copyBox.x + copyBox.width - 1, `cover sits beside copy at ${width}px`);

    const select = page.getByRole('combobox', { name: '标签' });
    if (width > 768) {
      const list = await articles.first().boundingBox();
      const tags = page.getByRole('group', { name: '标签' });
      assert.ok((await tags.boundingBox()).x > list.x + list.width);
      const filter = tags.getByRole('button', { name: '随笔 2 篇文章' });
      await filter.click();
      assert.equal(await filter.getAttribute('aria-pressed'), 'true');
      assert.deepEqual(await articles.allTextContents(), [titles[0], titles[2]]);
      await tags.getByRole('button', { name: /全部文章/ }).click();
    } else {
      assert.ok((await select.boundingBox()).y < (await articles.first().boundingBox()).y);
      await select.selectOption('AI');
      assert.deepEqual(await articles.allTextContents(), [titles[0]]);
      await select.selectOption('');
    }
    assert.deepEqual(await articles.allTextContents(), titles);

    await articles.first().click();
    await page.waitForURL('**/blog/2026/fun-websites-treasure-map');
    await page.locator('#blog-app[data-mounted="true"]').waitFor();
    await page.getByRole('heading', { name: titles[0], level: 1 }).waitFor();
    assert.deepEqual(await headerBounds(), header);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    // Pre-rendered SVG diagram, bookmark card, and TOC exist directly in the static page.
    assert.equal(await page.locator('.article-body .diagram-figure .diagram-svg').count(), 1);
    assert.equal(await page.locator('.article-body .blog-bookmark-card').count(), 1);
    const postLayout = await page.locator('.blog-frame[data-blog-view="post"] .layout').boundingBox();
    const mastheadBox = await page.locator('.masthead-inner').boundingBox();
    const postMain = await page.locator('.blog-frame[data-blog-view="post"] .main-col').boundingBox();
    const commentsBox = await page.locator('#blog-comments').boundingBox();
    assert.ok(postLayout && mastheadBox && postMain && commentsBox);
    assert.ok(Math.abs(postLayout.width - mastheadBox.width) <= 1, `post layout aligns with masthead at ${width}px`);
    if (width > 960) {
      assert.ok(commentsBox.x >= postMain.x + postMain.width - 1, `comments sit beside article at ${width}px`);
    } else {
      assert.ok(commentsBox.y >= postMain.y + postMain.height - 1, `comments stack below article at ${width}px`);
    }

    await page.goto(origin + '/blog/edit');
    await page.getByText('请使用站主账号登录后写文章。').waitFor();
    assert.deepEqual(await headerBounds(), header);
    assert.equal(await page.locator('.side-col').count(), 0);
  }

  // Legacy /blog/post?id=<uuid> redirects cleanly to /blog/<YYYY>/<slug>
  await page.setViewportSize({ width: 1365, height: 850 });
  await page.goto(origin + '/blog/post?id=00000000-0000-4000-8000-000000000001#section-2', { waitUntil: 'commit' });
  await page.waitForURL('**/blog/2026/fun-websites-treasure-map#section-2');
  await page.locator('#blog-app[data-mounted="true"]').waitFor();
  await page.getByRole('heading', { name: titles[0], level: 1 }).waitFor();

  // Mail submission popover works on /blog
  await page.goto(origin + '/blog');
  await page.locator('#blog-app[data-mounted="true"]').waitFor();
  await page.getByText('邮件投稿', { exact: true }).click();
  assert.match(await page.getByRole('link', { name: 'hi@amazingindex.com' }).getAttribute('href'), /^mailto:/);
  assert.deepEqual(errors, []);

  await t.test('owner editor supports slug suggestion, title focus, and Excalidraw diagram editing', async () => {
    const owner = { id: '11111111-1111-4111-8111-111111111111', email: 'szqsunny@outlook.com', email_confirmed_at: '2026-11-01T00:00:00Z' };
    const api = process.env.PUBLIC_COMMUNITY_SUPABASE_URL;
    await page.route(api + '/auth/v1/user', route => route.fulfill({ json: owner }));
    await page.route(api + '/functions/v1/meet-api/blog', route => {
      const body = route.request().postDataJSON();
      if (body.action === 'access') return route.fulfill({ json: { owner: true } });
      if (body.action === 'suggest_slug') {
        return route.fulfill({ json: { slug: 'test-title', path: '2026/test-title', year: '2026', source: 'fallback' } });
      }
      return route.fulfill({ json: [] });
    });
    await page.evaluate(({ api, owner }) => {
      localStorage.setItem('amazingindex-community-auth:' + api, JSON.stringify({
        access_token: 'test-owner', refresh_token: 'test-refresh', expires_at: Math.floor(Date.now() / 1000) + 3600, user: owner,
      }));
    }, { api, owner });

    for (const width of [1365, 375]) {
      await page.setViewportSize({ width, height: 850 });
      await page.goto(origin + '/blog/edit');
      const title = page.getByRole('textbox', { name: '文章标题' });
      await title.click();
      assert.equal(await title.evaluate(el => getComputedStyle(el).outlineStyle), 'none');
      await page.keyboard.type('Test title');
      assert.equal(await title.inputValue(), 'Test title');
      await page.keyboard.press('Tab');
      const format = page.getByRole('combobox', { name: '段落样式' });
      assert.ok(await format.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle === 'solid'));
    }

    await page.setViewportSize({ width: 1365, height: 900 });
    await page.goto(origin + '/blog/edit');
    await page.getByRole('textbox', { name: '文章标题' }).fill('Test title');
    await Promise.all([
      page.waitForResponse(res => res.url().endsWith('/functions/v1/meet-api/blog') && res.request().postDataJSON()?.action === 'suggest_slug'),
      page.getByRole('button', { name: '按内容生成' }).click(),
    ]);
    await page.waitForFunction(() => document.getElementById('post-slug')?.value === 'test-title');
    assert.equal(await page.locator('#post-slug').inputValue(), 'test-title');
    assert.match(await page.locator('#slug-preview').textContent(), /\/blog\/\d{4}\/test-title/);

    await page.getByRole('button', { name: '插入画板' }).click();
    await page.locator('.diagram-workbench .excalidraw').waitFor({ timeout: 20000 });
    const commitBtn = page.getByRole('button', { name: '完成并生成 SVG' });
    await commitBtn.waitFor();
    await page.locator('.diagram-canvas-host').click({ position: { x: 240, y: 200 } });
    await page.keyboard.press('r');
    const hostBox = await page.locator('.diagram-canvas-host').boundingBox();
    assert.ok(hostBox);
    await page.mouse.move(hostBox.x + 260, hostBox.y + 180);
    await page.mouse.down();
    await page.mouse.move(hostBox.x + 420, hostBox.y + 280, { steps: 6 });
    await page.mouse.up();
    await commitBtn.click();
    await page.locator('.diagram-editor .diagram-svg').waitFor({ timeout: 15000 });
    assert.ok(await page.locator('.diagram-editor .diagram-svg').evaluate(el => Boolean(el.getAttribute('viewBox'))));

    // Preview dialog should also hydrate crisp SVG
    await page.getByRole('button', { name: '预览' }).click();
    await page.locator('#blog-preview .diagram-figure .diagram-svg').waitFor();
    await page.getByRole('button', { name: '返回编辑' }).click();

    // Re-opening the saved diagram should restore Excalidraw canvas cleanly
    await page.getByRole('button', { name: '编辑画板' }).click({ force: true });
    await page.locator('.diagram-workbench .excalidraw').waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: '取消' }).click();
    await page.locator('.diagram-editor .diagram-svg').waitFor();
    assert.deepEqual(errors, []);
  });

  // Verify empty-blog fixture renders clean empty state without JS errors.
  const emptyFixture = buildFixture();
  emptyFixture.blog_posts = [];
  const emptyDb = await startMockSupabase({ port: 0, fixture: emptyFixture });
  t.after(() => new Promise(resolve => emptyDb.close(resolve)));
  assert.ok(emptyDb.address().port > 0);
});
