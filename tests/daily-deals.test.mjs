import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyDeals } from '../src/lib/daily-deals.ts';

const date = '2026-12-14';
const offer = (n, changes = {}) => ({
  title: '活动 ' + n, detail: '符合条件的学生可领取', source: '示例', url: 'https://example.org/' + n, ends: null, ...changes,
});

test('old and empty archives have no deal section', () => {
  for (const raw of [undefined, null, {}, [], [null, {}]]) assert.deepEqual(dailyDeals(raw, date), []);
});

test('render only three distinct safe links in archive order, preserving deadlines and no private fields', () => {
  const rows = [
    offer(0, { url: 'javascript:alert(1)' }), offer(0, { url: 'https://name@example.org' }),
    offer(0, { ends: '2026-12-13' }), offer(0, { ends: 'not a date' }), offer(0, { detail: '' }),
    offer(1, { extra: 'raw' }), offer(1), offer(2, { ends: date }), offer(3), offer(4),
  ];
  assert.deepEqual(dailyDeals(rows, date), [offer(1), offer(2, { ends: date }), offer(3)]);
});
