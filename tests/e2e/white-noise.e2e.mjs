import assert from 'node:assert/strict';
import test from 'node:test';
import { dev } from 'astro';
import { chromium } from 'playwright';

test('Lab plays white noise inline with a dedicated link per video and only loads video on demand', async t => {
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

  const assertNoHorizontalOverflow = async () => {
    const overflow = await page.evaluate(() => {
      const root = document.scrollingElement;
      root.scrollLeft = 1000;
      return Math.max(root.scrollLeft, root.scrollWidth - root.clientWidth);
    });
    assert.equal(overflow, 0, 'the document must not scroll horizontally');
  };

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
  await assertNoHorizontalOverflow();
  const video = page.locator('video');
  const tracks = page.locator('a.track');
  assert.deepEqual(
    await tracks.evaluateAll(links => links.map(a => a.getAttribute('href'))),
    ['/white-noise/kirin-camp-rain', '/white-noise/fireplace', '/white-noise/go4x4-rain'],
  );
  const thumbnails = await tracks.locator('img').evaluateAll(images => images.map(img => img.getAttribute('src')));
  assert.equal(thumbnails[0], cover);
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
  assert.equal(new URL(page.url()).pathname, '/white-noise/kirin-camp-rain');
  assert.equal(await breadcrumb.getByRole('link', { name: '白噪音' }).getAttribute('href'), '/white-noise');
  assert.equal(await breadcrumb.locator('[aria-current="page"]').innerText(), '暴雨中使用三室充气帐篷露营');
  await assertNoHorizontalOverflow();

  const sources = new Set([src]);
  const expectedTracks = [
    [1, 'fireplace', '壁炉之夜，听柴火噼啪作响', '30:00', 'Fireplace 4K', 'mSX3OyW9Rao'],
    [2, 'go4x4-rain', '和两只狗在双层帐篷里听雨', '31:14', 'Go4x4', '8-b_WRQo1TI'],
  ];
  for (const [index, slug, title, duration, author, id] of expectedTracks) {
    assert.ok(thumbnails[index]?.includes(id + '.jpg'), 'missing original thumbnail for ' + id);
    const row = page.locator('.listening-room li').nth(index);
    const next = row.locator('a.track');
    assert.equal(await next.getAttribute('href'), '/white-noise/' + slug);
    const nextSrc = await next.getAttribute('data-src');
    assert.match(nextSrc, /^\/media\/white-noise\/.+\.mp4$/);
    assert.ok(!sources.has(nextSrc));
    sources.add(nextSrc);
    assert.equal(await next.locator('.duration').innerText(), duration);
    assert.equal(await row.getByRole('link', { name: author + ' 的原视频' }).getAttribute('href'),
      'https://www.youtube.com/watch?v=' + id);
    await Promise.all([page.waitForRequest(origin + nextSrc), next.click()]);
    assert.equal(new URL(page.url()).pathname, '/white-noise/' + slug);
    assert.equal(await page.title(), `${title} · 白噪音 | 向上研究所`);
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), `https://www.amazingindex.com/white-noise/${slug}`);
    assert.equal(await breadcrumb.locator('[aria-current="page"]').innerText(), title);
    assert.equal(await video.getAttribute('src'), nextSrc);
    assert.equal(await video.evaluate(v => v.poster), new URL(thumbnails[index], origin).href);
    assert.equal(await next.getAttribute('aria-current'), 'page');
    assert.equal(await page.locator('.track[aria-current]').count(), 1);
    await assertNoHorizontalOverflow();
  }
  assert.equal(await video.count(), 1);

  // Browser back/forward switches tracks without fetching video while paused.
  const requestsBeforeHistory = requests.length;
  await page.goBack();
  assert.equal(new URL(page.url()).pathname, '/white-noise/fireplace');
  assert.match(await video.getAttribute('src'), /fireplace-/);
  assert.equal(await page.locator('.track[aria-current]').getAttribute('href'), '/white-noise/fireplace');
  assert.equal(await breadcrumb.locator('[aria-current="page"]').innerText(), '壁炉之夜，听柴火噼啪作响');
  assert.equal(await page.title(), '壁炉之夜，听柴火噼啪作响 · 白噪音 | 向上研究所');
  assert.equal(requests.length, requestsBeforeHistory);

  await page.goBack();
  assert.equal(new URL(page.url()).pathname, '/white-noise/kirin-camp-rain');
  assert.match(await video.getAttribute('src'), /kirin-camp-rain-/);
  assert.equal(await page.locator('.track[aria-current]').getAttribute('href'), '/white-noise/kirin-camp-rain');
  assert.equal(await breadcrumb.locator('[aria-current="page"]').innerText(), '暴雨中使用三室充气帐篷露营');
  assert.equal(requests.length, requestsBeforeHistory);

  await page.goBack();
  await page.waitForFunction(() => location.pathname === '/white-noise' && document.title === '白噪音 | 向上研究所');
  assert.equal(await breadcrumb.locator('[aria-current="page"]').innerText(), '白噪音');
  assert.match(await video.getAttribute('src'), /kirin-camp-rain-/);
  assert.equal(requests.length, requestsBeforeHistory);

  await page.goForward();
  assert.equal(new URL(page.url()).pathname, '/white-noise/kirin-camp-rain');
  await page.goForward();
  assert.equal(new URL(page.url()).pathname, '/white-noise/fireplace');
  assert.match(await video.getAttribute('src'), /fireplace-/);
  await page.goForward();
  assert.equal(new URL(page.url()).pathname, '/white-noise/go4x4-rain');
  assert.match(await video.getAttribute('src'), /go4x4-rain-/);
  assert.equal(await page.locator('.track[aria-current]').getAttribute('href'), '/white-noise/go4x4-rain');
  assert.equal(requests.length, requestsBeforeHistory);

  // Direct visit to a dedicated video URL renders that video immediately and still loads media on demand.
  requests.length = 0;
  await page.goto(origin + '/white-noise/fireplace');
  await page.getByRole('button', { name: '播放视频' }).waitFor();
  assert.equal(await page.title(), '壁炉之夜，听柴火噼啪作响 · 白噪音 | 向上研究所');
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://www.amazingindex.com/white-noise/fireplace');
  assert.match(await page.locator('meta[property="og:image"]').getAttribute('content'), /mSX3OyW9Rao\.jpg/);
  assert.equal(await page.locator('.site-nav [aria-current]').getAttribute('href'), '/lab');
  assert.equal(await breadcrumb.getByRole('link', { name: '白噪音' }).getAttribute('href'), '/white-noise');
  assert.equal(await breadcrumb.locator('[aria-current="page"]').innerText(), '壁炉之夜，听柴火噼啪作响');
  const fireSrc = await video.getAttribute('src');
  assert.match(fireSrc, /^\/media\/white-noise\/fireplace-.+\.mp4$/);
  assert.match(await video.getAttribute('poster'), /mSX3OyW9Rao\.jpg/);
  assert.equal(await page.locator('.track[aria-current]').getAttribute('href'), '/white-noise/fireplace');
  assert.equal(await page.locator('.track[aria-current]').count(), 1);
  assert.deepEqual(requests, []);
  await assertNoHorizontalOverflow();
  await Promise.all([
    page.waitForRequest(origin + fireSrc),
    page.getByRole('button', { name: '播放视频' }).click(),
  ]);
  await breadcrumb.getByRole('link', { name: '白噪音' }).click();
  await page.waitForURL(origin + '/white-noise');
  assert.equal(await breadcrumb.locator('[aria-current="page"]').innerText(), '白噪音');
  await breadcrumb.getByRole('link', { name: '实验室' }).click();
  await page.waitForURL(origin + '/lab');
  await entry.waitFor();
});
