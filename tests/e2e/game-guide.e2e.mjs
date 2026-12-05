import assert from 'node:assert/strict';
import test from 'node:test';
import { dev } from 'astro';
import { chromium, devices } from 'playwright';

test('public game entries retain readable guides and playable mobile controls', async (t) => {
  const server = await dev({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error', devToolbar: { enabled: false } });
  t.after(() => server.stop());
  const origin = `http://127.0.0.1:${server.address.port}`;
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 700 } });
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  for (const [path, phrase] of [
    ['/dream', '西溪湿地'], ['/race', '龙翔桥'], ['/race/multiplayer', '加入排队'], ['/dark-room', '云存档'],
  ]) {
    await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    const guide = page.locator('#game-guide');
    assert.equal(await guide.isVisible(), false);
    await page.getByRole('button', { name: '玩法介绍' }).click();
    await guide.waitFor();
    assert.ok((await guide.innerText()).includes(phrase));
    await page.keyboard.press('Escape');
    await guide.waitFor({ state: 'hidden' });
  }

  await t.test('Android can continue from the mobile notice and light a fire in the embedded game', async () => {
    const mobile = await browser.newPage({ ...devices['Pixel 7'], locale: 'zh-CN' });
    await mobile.route('**/*', route =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await mobile.goto(origin + '/dark-room', { waitUntil: 'domcontentloaded' });
    const game = mobile.frameLocator('#dark-room-app');
    await game.getByRole('link', { name: '继续在此设备试玩' }).click();
    await mobile.waitForURL('**/dark-room?ignorebrowser=true');
    await game.getByText('保持静音', { exact: true }).click();
    await game.locator('#lightButton').click();
    await game.locator('#stokeButton').waitFor();
    await mobile.getByRole('button', { name: '玩法介绍' }).click();
    await mobile.getByRole('button', { name: '返回游戏' }).click();
    await game.locator('#stokeButton').waitFor();
    assert.ok((await game.locator('body').evaluate(el => el.ownerDocument.location.search)).includes('embedded=1'));
  });
});
