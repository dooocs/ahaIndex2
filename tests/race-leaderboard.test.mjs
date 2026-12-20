import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { handleRaceScore, validateRaceNickname, extractClientIp } from '../sql/race/edge.ts';

function board(fetchImpl) {
  const events = new EventTarget(), parent = {}, calls = [], storage = new Map();
  const context = vm.createContext({
    addEventListener: events.addEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events), Event,
    location: { origin: 'https://www.amazingindex.com' }, parent,
    localStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    crypto: webcrypto, TextEncoder, Uint8Array, AbortSignal, setTimeout() {},
    async fetch(url, options) {
      calls.push({ url, options });
      if (fetchImpl) return fetchImpl(url, options);
      if (options.method === 'POST') {
        return { ok: true, status: 200, json: async () => ({ best: { rank: 3, nickname: '西湖车手', total_ms: 180000, best_lap_ms: 89000, created_at: '2026-12-20T02:00:00Z' } }) };
      }
      return { ok: true, status: 200, json: async () => [] };
    },
  });
  vm.runInContext(readFileSync(new URL('../public/race/js/board.js', import.meta.url), 'utf8').replace(/export /g, ''), context);
  const message = (data, origin = context.location.origin, source = parent) => {
    const event = new Event('message');
    Object.assign(event, { data, origin, source });
    events.dispatchEvent(event);
  };
  return { context, calls, message };
}

test('guests submit scores without logging in via meet-api/race and keep read-only leaderboard queries', async () => {
  const { context, calls, message } = board();
  // Foreign or non-parent config messages are ignored.
  message({ type: 'race:config', rest: { url: 'https://evil.test', key: 'bad' } }, 'https://other.test');
  message({ type: 'race:config', rest: { url: 'https://evil.test', key: 'bad' } }, undefined, {});
  message({ type: 'race:config', rest: { url: 'https://example.test', key: 'eyJ-legacy-anon', captchaKey: '0x4AAAAAA-sitekey' } });

  assert.equal(await vm.runInContext('online()', context), true);
  assert.equal(await vm.runInContext('captchaSiteKey()', context), '0x4AAAAAA-sitekey');

  context.saveLocalBest(180, 89);
  assert.equal(context.localBest().total, 180);

  await context.top();
  assert.match(calls[0].url, /^https:\/\/example\.test\/rest\/v1\/race_leaderboard\?/);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer eyJ-legacy-anon');

  const best = await context.submit({ nick: '西湖车手', laps: [89, 91], captchaToken: 'ts-token-123' });
  assert.equal(best.rank, 3);
  assert.equal(calls[1].url, 'https://example.test/functions/v1/meet-api/race');
  assert.equal(calls[1].options.method, 'POST');
  const body = JSON.parse(calls[1].options.body);
  assert.equal(body.nickname, '西湖车手');
  assert.deepEqual(body.lap_ms, [89000, 91000]);
  assert.equal(body.total_ms, 180000);
  assert.equal(body.best_lap_ms, 89000);
  assert.equal(body.version, '2');
  assert.equal(body.captcha_token, 'ts-token-123');
});

test('board omits Authorization for sb_publishable keys, blocks bad nicknames locally, and translates error codes', async () => {
  const { context, calls, message } = board();
  message({ type: 'race:config', rest: { url: 'https://example.test', key: 'sb_publishable_demo' } });

  await context.top();
  assert.equal(calls[0].options.headers.apikey, 'sb_publishable_demo');
  assert.equal(calls[0].options.headers.Authorization, undefined);

  await assert.rejects(context.submit({ nick: 'https://spam.cn', laps: [89, 91] }), /invalid_nickname/);
  assert.equal(calls.length, 1);

  assert.match(context.why({ code: 'captcha_required' }), /安全验证/);
  assert.match(context.why({ code: 'captcha_failed' }), /未通过/);
  assert.match(context.why({ code: 'invalid_nickname' }), /1–12/);
  assert.match(context.why({ code: 'too_many_submissions' }), /一分多钟/);
  assert.match(context.why({ code: 'ip_rate_limited' }), /10 分钟/);
  assert.match(context.why({ code: 'global_rate_limited' }), /稍后再试/);
});

test('validateRaceNickname permits clean names and rejects ads, links, phones, invisible chars, and profanity', () => {
  for (const good of ['西湖车神', '白娘子', 'Gatsby', 'USB车手', 'SU7-Ultra', '911GT3', 'Kimi 2026', '阿明']) {
    assert.deepEqual(validateRaceNickname(good), { ok: true, value: good }, `expected valid: ${good}`);
  }
  for (const bad of [
    '', '   ', '......', '一二三四五六七八九十十一十二',
    'a.com', 'https://x.cn', 'www.test', 't.me/abc',
    '加微信123', '微.信联系', 'vx12345', 'wx_8888', 'qq123456',
    '13812345678', '代练刷榜', '外挂测试', '博彩棋牌',
    '大sb', 'fuck', '车手\u200B1', '车手\n换行',
  ]) {
    assert.equal(validateRaceNickname(bad).ok, false, `expected invalid: ${JSON.stringify(bad)}`);
  }
});

const baseEnv = (extra = {}) => name => ({
  SUPABASE_URL: 'https://db.example',
  SUPABASE_SERVICE_ROLE_KEY: 'service-secret-key',
  ...extra,
})[name];

const validPayload = {
  player_key: 'p0123456789abcdef0123456789abcdef0123456789abcdef',
  nickname: '西湖飞侠',
  lap_ms: [81200, 80480],
  total_ms: 161680,
  best_lap_ms: 80480,
  version: '2',
};

const raceRequest = (body, headers = {}, method = 'POST') => new Request('https://db.example/functions/v1/meet-api/race', {
  method,
  headers: {
    Origin: 'https://www.amazingindex.com',
    'Content-Type': 'application/json',
    'x-forwarded-for': '203.0.113.7, 10.0.0.1',
    ...headers,
  },
  body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
});

test('edge endpoint enforces origin, hashes IP, and delegates to race_submit_score RPC', async () => {
  const missingOrigin = await handleRaceScore(raceRequest(validPayload, { Origin: '' }), baseEnv(), () => assert.fail('must not call upstream'));
  assert.equal(missingOrigin.status, 403);
  const foreignOrigin = await handleRaceScore(raceRequest(validPayload, { Origin: 'https://evil.example' }), baseEnv(), () => assert.fail('must not call upstream'));
  assert.equal(foreignOrigin.status, 403);

  const preflight = await handleRaceScore(raceRequest(null, {}, 'OPTIONS'), baseEnv(), () => assert.fail('no upstream'));
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://www.amazingindex.com');

  let rpcCall = null;
  const okRes = await handleRaceScore(raceRequest(validPayload), baseEnv(), async (url, options) => {
    rpcCall = { url, options };
    return Response.json({ best: { rank: 1, nickname: '西湖飞侠', total_ms: 161680, best_lap_ms: 80480, created_at: '2026-12-20T02:40:00Z' } });
  });
  assert.equal(okRes.status, 200);
  assert.equal(rpcCall.url, 'https://db.example/rest/v1/rpc/race_submit_score');
  assert.equal(rpcCall.options.headers.Authorization, 'Bearer service-secret-key');
  const rpcBody = JSON.parse(rpcCall.options.body);
  assert.equal(rpcBody.p_nickname, '西湖飞侠');
  assert.match(rpcBody.p_ip_hash, /^[0-9a-f]{64}$/);
  assert.ok(!rpcBody.p_ip_hash.includes('203.0.113.7'));
  assert.equal(extractClientIp(raceRequest(validPayload)), '203.0.113.7');
  assert.equal((await okRes.json()).best.rank, 1);
});

test('edge endpoint enforces Turnstile verification when secret is configured', async () => {
  const env = baseEnv({ TURNSTILE_SECRET_KEY: 'ts-secret' });

  const missing = await handleRaceScore(raceRequest(validPayload), env, () => assert.fail('must fail before upstream'));
  assert.equal(missing.status, 400);
  assert.deepEqual(await missing.json(), { error: 'captcha_required' });

  const wrongHost = await handleRaceScore(raceRequest({ ...validPayload, captcha_token: 'tok-bad' }), env, async url => {
    assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    return Response.json({ success: true, hostname: 'attacker.example' });
  });
  assert.equal(wrongHost.status, 403);
  assert.deepEqual(await wrongHost.json(), { error: 'captcha_failed' });

  const calls = [];
  const verified = await handleRaceScore(raceRequest({ ...validPayload, captcha_token: 'tok-ok' }), env, async (url, options) => {
    calls.push({ url, options });
    if (url.includes('turnstile')) {
      assert.match(options.body, /secret=ts-secret/);
      assert.match(options.body, /response=tok-ok/);
      assert.match(options.body, /remoteip=203\.0\.113\.7/);
      return Response.json({ success: true, hostname: 'www.amazingindex.com' });
    }
    return Response.json({ best: { rank: 2, nickname: '西湖飞侠', total_ms: 161680, best_lap_ms: 80480, created_at: '2026-12-20T02:40:00Z' } });
  });
  assert.equal(verified.status, 200);
  assert.equal(calls.length, 2);
});

test('edge endpoint rejects invalid scores, oversized payloads, and maps DB rate limits to 429', async () => {
  const badScores = [
    { ...validPayload, lap_ms: [59999, 90000], total_ms: 149999, best_lap_ms: 59999 },
    { ...validPayload, total_ms: 150000 },
    { ...validPayload, best_lap_ms: 70000 },
    { ...validPayload, version: '1' },
    { ...validPayload, player_key: 'short' },
    { ...validPayload, nickname: '加微信888' },
  ];
  for (const payload of badScores) {
    const res = await handleRaceScore(raceRequest(payload), baseEnv(), () => assert.fail('must reject before DB'));
    assert.equal(res.status, 400);
  }

  const huge = await handleRaceScore(raceRequest('x'.repeat(5000)), baseEnv(), () => assert.fail('must reject huge body'));
  assert.equal(huge.status, 413);

  for (const [pgMessage, expected] of [
    ['race: too many submissions', 'too_many_submissions'],
    ['race: ip rate limited', 'ip_rate_limited'],
    ['race: global rate limited', 'global_rate_limited'],
  ]) {
    const res = await handleRaceScore(raceRequest(validPayload), baseEnv(), async () =>
      Response.json({ code: '54000', message: pgMessage }, { status: 400 }));
    assert.equal(res.status, 429);
    assert.deepEqual(await res.json(), { error: expected });
  }
});

test('race page and game markup remove login gate and wire Turnstile container', () => {
  const appHtml = readFileSync(new URL('../public/race/app.html', import.meta.url), 'utf8');
  const raceAstro = readFileSync(new URL('../src/pages/race.astro', import.meta.url), 'utf8');
  assert.ok(!appHtml.includes('登录后才能提交个人成绩'));
  assert.ok(!appHtml.includes('id="lb-login"'));
  assert.ok(appHtml.includes('id="race-captcha"'));
  assert.ok(!raceAstro.includes('race:auth'));
  assert.ok(raceAstro.includes('captchaKey'));
});
