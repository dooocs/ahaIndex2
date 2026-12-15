import assert from 'node:assert/strict';
import test from 'node:test';
import { directoryPage } from '../src/lib/people-pagination.ts';

test('100 ranked profiles fill 11 pages of nine and a final page of one', () => {
  const ranks = Array.from({ length: 100 }, (_, i) => i + 1);
  const seen = [];
  for (let page = 1; page <= 12; page++) {
    const { start, end, pages, numbers } = directoryPage(ranks.length, page);
    assert.equal(pages, 12);
    assert.equal(end - start, page === 12 ? 1 : 9);
    assert.equal(numbers[0], 1);
    assert.equal(numbers.at(-1), 12);
    assert.ok(numbers.includes(page) && numbers.length <= 7);
    seen.push(...ranks.slice(start, end));
  }
  assert.deepEqual(seen, ranks);
});

test('filtered results clamp out-of-range pages and tolerate invalid URLs', () => {
  assert.deepEqual(directoryPage(17, 12), { page: 2, pages: 2, start: 9, end: 17, numbers: [1, 2] });
  assert.deepEqual(directoryPage(0, 12), { page: 1, pages: 0, start: 0, end: 0, numbers: [] });
  assert.deepEqual(directoryPage(9, 2).numbers, [1]);
  assert.equal(directoryPage(18, 2).end, 18);
  for (const invalid of [NaN, Infinity, -1, 0, 1.5]) assert.equal(directoryPage(100, invalid).page, 1);
});
