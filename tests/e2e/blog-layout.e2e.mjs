import assert from 'node:assert/strict';
import test from 'node:test';
import { dev } from 'astro';
import { chromium } from 'playwright';
import { startMockSupabase } from '../../scripts/dev/mock-supabase.mjs';

test('blog shares the masthead and filters published articles on desktop and mobile', async (t) => {
  const database = await startMockSupabase({ port: 0 });
  t.after(() => new Promise(resolve => database.close(resolve)));
  Object.assign(process.env, {
    SUPABASE_URL: `http://127.0.0.1:${database.address().port}`,
    SUPABASE_BUILD_KEY: 'sb_publishable_mock',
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

  const coverSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#e8e0cf"/></svg>';
  const coverUrl = 'https://spb-bp1i9c0v2h0d8a82.supabase.opentrust.net/storage/v1/object/sign/blog-media/cover.svg?token=test';
  const posts = [
    { title: '写给第一版的笔记', tags: ['随笔'], date: '2026-11-20', summary: '' },
    { title: '让日报读起来更轻松', tags: ['AI', '随笔'], date: '2026-11-29', summary: '把信息流整理成案头纸报。', cover: { id: 'cover.jpg', url: coverUrl, alt: '封面' } },
    { title: '一次周末散步', tags: [], date: '2026-11-25', summary: '' },
  ].map(({ title, tags, date, summary, cover }, index) => ({
    id: `00000000-0000-4000-8000-00000000000${index}`, publishedAt: date + 'T12:00:00Z',
    published: { title, tags, summary },
    ...(cover ? { cover } : {}),
  }));
  let result = posts;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.href === coverUrl) return route.fulfill({ contentType: 'image/svg+xml', body: coverSvg });
    if (url.pathname !== '/functions/v1/meet-api/blog') return route.fulfill({ status: 204 });
    const { action, id } = route.request().postDataJSON();
    if (action === 'read') {
      const post = posts.find(entry => entry.id === id);
      const doc = { type: 'doc', content: [{ type: 'paragraph' }] };
      return route.fulfill({ json: { ...post, published: { ...post.published, doc }, media: [] } });
    }
    assert.equal(action, 'list');
    return result ? route.fulfill({ json: result }) : route.fulfill({ status: 503, json: { error: 'unavailable' } });
  });

  const headerBounds = () => page.locator('.masthead-inner, .masthead .logo, .site-nav-link, .masthead-meta').evaluateAll(
    async elements => {
      await document.fonts.ready;
      return elements.map(element => element.getBoundingClientRect().toJSON());
    },
  );
  const articles = page.getByRole('list', { name: '文章列表' }).getByRole('link');
  const titles = [posts[1], posts[2], posts[0]].map(post => post.published.title);
  for (const width of [1365, 769, 375, 320]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(origin + '/feed');
    const header = await headerBounds();
    await page.locator('.site-nav a[href="/blog"]').click();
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
    await page.getByRole('heading', { name: titles[0], level: 1 }).waitFor();
    assert.deepEqual(await headerBounds(), header);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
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

  await page.setViewportSize({ width: 1365, height: 850 });
  result = [posts[2]];
  await page.goto(origin + '/blog');
  await page.getByText('暂无标签。').waitFor();
  assert.deepEqual(await articles.allTextContents(), [posts[2].published.title]);
  assert.equal(await page.getByRole('button', { name: /全部文章/ }).count(), 0);

  await page.setViewportSize({ width: 375, height: 850 });
  for (const [response, message] of [[[], '这里还没有已发布的文章。'], [null, '文章暂时无法加载，请稍后刷新。']]) {
    result = response;
    await page.goto(origin + '/blog');
    await page.getByText(message).waitFor();
    assert.equal(await page.getByRole('combobox').count(), 0);
    await page.getByText('邮件投稿', { exact: true }).click();
    assert.match(await page.getByRole('link', { name: 'hi@amazingindex.com' }).getAttribute('href'), /^mailto:/);
  }
  assert.deepEqual(errors, []);

  await t.test('focusing the article title leaves the editor frame intact', async () => {
    const owner = { id: '11111111-1111-4111-8111-111111111111', email: 'szqsunny@outlook.com', email_confirmed_at: '2026-11-01T00:00:00Z' };
    const api = process.env.PUBLIC_COMMUNITY_SUPABASE_URL;
    await page.route(api + '/auth/v1/user', route => route.fulfill({ json: owner }));
    await page.route(api + '/functions/v1/meet-api/blog', route => {
      assert.equal(route.request().postDataJSON().action, 'access');
      return route.fulfill({ json: { owner: true } });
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
});
