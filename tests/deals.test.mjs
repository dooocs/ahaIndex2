import test from 'node:test';
import assert from 'node:assert/strict';
import { dealUntil, emptyMessage, isCurrent, reviewWindow } from '../src/lib/deals.ts';

test('a deal disappears at its claim deadline or when the last review goes stale', () => {
  const end = '2026-12-16T00:00:00+08:00';
  const until = reviewWindow('2026-12-15T08:00:00+08:00');
  assert.ok(isCurrent(until, end, Date.parse(end) - 1));
  assert.equal(isCurrent(until, end, Date.parse(end)), false);
  assert.ok(isCurrent(until, null, until - 1));
  assert.equal(isCurrent(until, null, until), false);
  assert.equal(isCurrent(0, null, Date.now()), false);
  assert.equal(isCurrent(until, 'invalid', until - 1), false);
});

test('a confirmed empty review, a missing first review and stale data have distinct public states', () => {
  const checked = '2026-12-14T09:00:00+08:00';
  const until = reviewWindow(checked);
  assert.equal(new Set([emptyMessage(null, 0, until), emptyMessage(checked, until, until - 1), emptyMessage(checked, until, until)]).size, 3);
});

test('carried benefits keep their own verification deadline, with a seven-day ceiling', () => {
  const reviewedAt = '2026-12-14T18:00:00+08:00';
  const fallback = reviewWindow(reviewedAt);
  const validUntil = '2026-12-21T18:00:00+08:00';
  const until = dealUntil({reviewedAt, validUntil}, fallback);
  assert.equal(dealUntil({}, fallback), fallback);
  assert.equal(until, Date.parse(validUntil));
  assert.equal(isCurrent(until, null, fallback + 1), true);
  assert.equal(isCurrent(until, null, until), false);
  assert.equal(isCurrent(until, reviewedAt, fallback), false);
  assert.equal(dealUntil({reviewedAt}, fallback), 0);
  assert.equal(dealUntil({validUntil}, fallback), 0);
  assert.equal(dealUntil({reviewedAt, validUntil:'2026-12-22T18:00:00+08:00'}, fallback), 0);
});
