import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const origin = process.env.COMMUNITY_TEST_URL || 'http://127.0.0.1:4328';
const service = process.env.PUBLIC_COMMUNITY_SUPABASE_URL || 'https://community-preview.supabase.co';

for (let attempt = 0; ; attempt++) {
  try { if ((await fetch(`${origin}/account`)).ok) break; } catch {}
  if (attempt >= 30) throw new Error('Start the community test dev server first.');
  await new Promise(resolve => setTimeout(resolve, 1000));
}

const makeJwt = (sub) => [
  Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
  Buffer.from(JSON.stringify({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'),
  'test-signature',
].join('.');

const regularUser = {
  id: '22222222-2222-4222-8222-222222222222',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'reader@example.test',
  email_confirmed_at: new Date().toISOString(),
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: {},
  identities: [],
  created_at: new Date().toISOString(),
};
const ownerUser = {
  id: '11111111-1111-4111-8111-111111111111',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'szqsunny@outlook.com',
  email_confirmed_at: new Date().toISOString(),
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: {},
  identities: [],
  created_at: new Date().toISOString(),
};

const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
let page;
try {
  const context = await browser.newContext({ viewport: { width: 1365, height: 960 } });
  await context.route(`${origin}/`, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="zh-CN"><title>首页</title><h1>首页</h1></html>' }));
  page = await context.newPage();
  page.setDefaultTimeout(15000);

  const errors = [];
  const reviewCalls = [];
  let activeUser = regularUser;
  let ownerAllowed = false;
  let stale = false;
  let detailUnavailable = true;
  let decisions = 0;
  let version = '1'.repeat(32);
  let post = {
    id: 41,
    nickname: '审核测试用户',
    city: '杭州',
    age: 28,
    gender: '女',
    title: '喜欢散步，也喜欢认真生活',
    occupation: '设计师',
    about: '周末喜欢看展和阅读。希望认识真诚友善的人。<img src=x onerror=alert(1)>',
    looking_for: '认真沟通，尊重彼此。',
    status: 'pending',
    review_reason: '',
  };
  const photoUrl = `${service}/storage/v1/object/sign/meet-photos/test/photo.jpg?token=fixture`;
  const counts = () => ({
    pending: post.status === 'pending' ? 1 : 0,
    published: post.status === 'published' ? 1 : 0,
    rejected: post.status === 'rejected' ? 1 : 0,
    withdrawn: post.status === 'withdrawn' ? 1 : 0,
  });

  page.on('pageerror', err => errors.push(err.message));

  await context.route(`${service}/**`, async route => {
    const url = new URL(route.request().url());
    const body = route.request().headers()['content-type']?.includes('application/json') ? route.request().postDataJSON() : undefined;
    const reply = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

    if (url.pathname.startsWith('/storage/')) {
      return route.fulfill({
        contentType: 'image/png',
        body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=', 'base64'),
      });
    }
    if (url.pathname.endsWith('/user')) return reply(activeUser);
    if (url.pathname.endsWith('/logout')) return route.fulfill({ status: 204 });
    if (url.pathname.endsWith('/meet_posts')) return reply([]);
    if (url.pathname.endsWith('/functions/v1/meet-photos')) return reply({ photos: [] });
    if (url.pathname.endsWith('/functions/v1/meet-api/membership')) {
      return reply(body?.action === 'catalog' ? { offers: [] } : { active: false, expiresAt: null });
    }
    if (url.pathname.endsWith('/functions/v1/meet-api/meet-review')) {
      reviewCalls.push(body?.action);
      if (!ownerAllowed || activeUser.id !== ownerUser.id) return reply({ error: 'owner_required' }, 403);
      if (body.action === 'access') return reply({ owner: true, pendingCount: counts().pending });
      if (body.action === 'list') return reply({ posts: post.status === body.status ? [post] : [], more: false, counts: counts() });
      if (body.action === 'detail') {
        if (detailUnavailable) {
          detailUnavailable = false;
          return reply({ error: 'photos_not_ready' }, 409);
        }
        return reply({
          post,
          version,
          contact: { contact: 'wechat-owner-test', share_contact: true, public_contact: true },
          photos: Array.from({ length: 6 }, (_, i) => ({ id: `photo-${i + 1}`, url: photoUrl, thumb: photoUrl })),
        });
      }
      if (body.action === 'review') {
        if (stale) {
          stale = false;
          post = { ...post, about: '用户刚刚修改了内容，需要重新查看。' };
          version = '2'.repeat(32);
          return reply({ error: 'post_changed' }, 409);
        }
        assert.equal(body.version, version);
        decisions++;
        post = { ...post, status: body.status, review_reason: body.reason };
        version = '3'.repeat(32);
        return reply({ ok: true });
      }
    }
    throw new Error(`Unexpected API ${url.pathname}`);
  });

  async function signInAs(user, next = '/account') {
    activeUser = user;
    const token = makeJwt(user.id);
    const hash = new URLSearchParams({
      access_token: token,
      refresh_token: 'test-refresh-token',
      expires_in: '3600',
      token_type: 'bearer',
      type: 'magiclink',
    }).toString();
    await page.goto(`${origin}/auth/callback?next=${encodeURIComponent(next)}#${hash}`);
    await page.waitForURL(`${origin}${next}`);
  }

  // 1. Ordinary user must never see owner review panel or trigger any review API call.
  await signInAs(regularUser, '/account');
  await page.locator('#account-content').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#account-email').textContent(), regularUser.email);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#account-admin').isVisible(), false);
  assert.deepEqual(reviewCalls, []);

  // Ordinary user visiting /meet/review must be refused without calling meet-review API.
  await page.goto(`${origin}/meet/review`);
  await page.getByText('当前账号没有社区帖审核权限，请使用站主账号登录。').waitFor();
  assert.equal(await page.locator('#review-workspace').isVisible(), false);
  assert.deepEqual(reviewCalls, []);

  // 2. Owner email whose server check fails (403) must fail closed.
  ownerAllowed = false;
  await signInAs(ownerUser, '/account');
  await page.locator('#account-content').waitFor({ state: 'visible' });
  await page.waitForFunction(() => true);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#account-admin').isVisible(), false);
  assert.deepEqual(reviewCalls, ['access']);

  // 3. Verified owner on /account sees embedded review workbench, auto-opened with pending post.
  ownerAllowed = true;
  await page.reload();
  await page.locator('#account-admin').waitFor({ state: 'visible' });
  await page.locator('#account-review-badge').filter({ hasText: '1 条待审核' }).waitFor();
  await page.locator('#account-review-detail').getByText('照片尚未就绪，暂不能审核。').waitFor();
  await page.locator('#account-review-detail').getByRole('button', { name: '重试', exact: true }).click();
  await page.locator('#account-review-detail h2').filter({ hasText: post.title }).waitFor();
  assert.equal(await page.locator('#account-review-detail .review-text img').count(), 0, 'XSS payload must stay text');
  assert.equal(await page.locator('#account-review-detail .photo-button').count(), 6);
  await page.waitForFunction(() => !document.querySelector('#account-review-detail [data-decision="published"]')?.disabled);

  // Lightbox full-image viewing works inside /account.
  await page.locator('#account-review-detail').getByRole('button', { name: '查看第 1 张原图' }).click();
  await page.locator('.lightbox[open]').waitFor();
  assert.equal(await page.locator('.lightbox-count').textContent(), '1 / 6');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('.lightbox-count').textContent(), '2 / 6');
  await page.locator('.lightbox').getByRole('button', { name: '关闭', exact: true }).click();
  assert.equal(await page.locator('.lightbox[open]').count(), 0);

  // Reason required on reject, cancel confirm does nothing, stale version reloads.
  await page.locator('#account-review-detail').getByRole('button', { name: '拒绝', exact: true }).click();
  await page.getByText('请填写拒绝或下架原因。', { exact: true }).waitFor();
  assert.equal(decisions, 0);

  await page.locator('#account-review-detail').getByRole('button', { name: '审核通过' }).click();
  await page.getByRole('dialog', { name: '确认审核决定' }).getByRole('button', { name: '取消', exact: true }).click();
  assert.equal(decisions, 0);

  stale = true;
  await page.locator('#account-review-detail').getByRole('button', { name: '审核通过' }).click();
  await page.getByRole('dialog', { name: '确认审核决定' }).getByRole('button', { name: '确认', exact: true }).click();
  await page.getByText('帖子已被修改或处理，请重新查看最新内容后再审核。').waitFor();
  await page.getByText('用户刚刚修改了内容，需要重新查看。').waitFor();
  assert.equal(decisions, 0);

  // Approve post -> pending count drops to 0.
  await page.locator('#account-review-detail').getByRole('button', { name: '审核通过' }).click();
  await page.getByRole('dialog', { name: '确认审核决定' }).getByRole('button', { name: '确认', exact: true }).click();
  await page.getByText('帖子 #41：已发布。').waitFor();
  await page.locator('#account-review-badge').filter({ hasText: '暂无待审核' }).waitFor();
  assert.equal(decisions, 1);

  // Switch to published tab and withdraw with reason.
  await page.locator('#account-admin [data-review-status="published"]').click();
  await page.locator('#account-review-detail').getByRole('button', { name: '下架', exact: true }).waitFor();
  await page.locator('#account-review-reason').fill('资料需要进一步核实');
  await page.locator('#account-review-detail').getByRole('button', { name: '下架', exact: true }).click();
  await page.getByRole('dialog', { name: '确认审核决定' }).getByRole('button', { name: '确认', exact: true }).click();
  await page.getByText('帖子 #41：已下架。').waitFor();
  assert.equal(decisions, 2);

  await page.locator('#account-admin [data-review-status="withdrawn"]').click();
  await page.locator('#account-review-detail').getByText('资料需要进一步核实', { exact: true }).waitFor();
  assert.equal(await page.locator('#account-review-detail [data-decision]').count(), 0);

  // Responsive check (1365 / 375 / 320) with no horizontal overflow.
  for (const width of [1365, 375, 320]) {
    await page.setViewportSize({ width, height: 840 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false, `Account review overflow at ${width}px`);
  }
  await page.setViewportSize({ width: 1365, height: 960 });

  // 4. Standalone /meet/review works seamlessly for signed-in owner without #key=.
  await page.goto(`${origin}/meet/review`);
  await page.locator('#review-workspace').waitFor({ state: 'visible' });
  await page.getByText('站主审核权限已验证', { exact: true }).waitFor();
  assert.equal(await page.locator('#review-account-link').isVisible(), true);
  await page.locator('[data-status="withdrawn"]').click();
  await page.locator('#review-detail').getByText('资料需要进一步核实', { exact: true }).waitFor();

  // Sign out from /account hides owner panel.
  await page.goto(`${origin}/account`);
  await page.locator('#account-admin').waitFor({ state: 'visible' });
  await page.getByRole('button', { name: '退出登录' }).click();
  await page.waitForURL(`${origin}/`);

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    result: 'PASS',
    checks: [
      'ordinary user hidden panel and zero review API calls',
      'owner server 403 fail closed',
      'owner auto-expanded workbench in /account with pending badge',
      'photos_not_ready retry + 6 thumbnails + lightbox navigation',
      'XSS escaped as text',
      'reason required + confirm cancel + stale version 409 reload',
      'approve -> published -> withdraw -> withdrawn full lifecycle',
      'responsive 1365/375/320 zero overflow',
      'standalone /meet/review owner login without key fragment',
      'sign out flow clean',
    ],
  }));
} catch (error) {
  if (page) {
    await page.screenshot({ path: join(tmpdir(), 'account-review-failure.png'), fullPage: true });
    console.error('Failure message:', await page.locator('#account-review-message, #review-message').first().textContent().catch(() => null));
  }
  throw error;
} finally {
  await browser.close();
}
