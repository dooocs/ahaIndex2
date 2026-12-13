import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { releaseGuard, verifyVisibility } from '../scripts/lib/release-guard.mjs';
import { handleDailyReview } from '../sql/dark-room/edge/index.ts';

test('guard unavailable or wrong batch always fails closed', async () => {
  const db = (rows) => ({
    from() {
      return this;
    },
    select() {
      return this;
    },
    order() {
      return this;
    },
    range(start) {
      return { data: rows.slice(start, start + 2) };
    },
  });
  const rows = [
    { kind: 'article', value: 'old' },
    { kind: 'daily', value: '2026-01-01' },
    { kind: 'deploying', value: 'pending' },
    { kind: 'schema', value: '1' },
  ];
  await assert.rejects(releaseGuard(db([])));
  await assert.rejects(releaseGuard(db(rows)));
  assert.deepEqual([...(await releaseGuard(db(rows), 'pending'))], ['article/old', 'daily/2026-01-01']);
});

test('block internal links, feed links and archive records, not a longer slug', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'release-'));
  const guard = new Set(['article/old']);
  try {
    for (const [file, body] of [
      ['a.html', 'href="/article/old/"'],
      ['b.xml', 'https://www.amazingindex.com/article/old'],
      ['c.json', '{"processed_item_id":"old"}'],
    ]) {
      await writeFile(join(dir, file), body);
      await assert.rejects(verifyVisibility(guard, dir));
      await rm(join(dir, file));
    }
    await writeFile(join(dir, 'allowed.html'), '/article/old-new');
    await verifyVisibility(guard, dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('review function rejects guest, ignores forged actor and never exposes release RPC', async () => {
  const request = (op, auth) =>
    new Request('https://example.org/daily-review', {
      method: 'POST',
      headers: auth ? { Authorization: 'Bearer test' } : {},
      body: JSON.stringify({ op, p_actor: 'fake' }),
    });
  assert.equal((await handleDailyReview(request('report'), () => '')).status, 401);
  const calls = [];
  const fetcher = async (url, params) => {
    calls.push(url);
    if (url.endsWith('/user'))
      return Response.json({ id: 'uuid', email: 'szqsunny@outlook.com', email_confirmed_at: 'now' });
    if (url.endsWith('authorize')) return Response.json(true);
    assert.equal(JSON.parse(params.body).p_actor, 'uuid');
    return Response.json({ state: 'ready' });
  };
  assert.equal((await handleDailyReview(request('report', true), () => 'mock', fetcher)).status, 200);
  assert.equal((await handleDailyReview(request('commit', true), () => 'mock', fetcher)).status, 400);
  assert.equal(calls.filter((s) => s.endsWith('/daily_owner_action')).length, 1);
});
