import assert from 'node:assert/strict';
import test from 'node:test';
import { dailyCardHref } from '../src/lib/daily-card.ts';
import { changedEditionDates, editionRevision } from '../src/lib/daily-card-signals.ts';

const item = { processed_item_id: 'story', aha_index: .83, expert_insight: '解读', summary: '摘要' };
test('new, thin and previously ranked stories use the appropriate daily interaction', () => {
  assert.equal(dailyCardHref(item), '/article/story');
  assert.equal(dailyCardHref({ ...item, aha_index: .6 }), null);
  assert.equal(dailyCardHref({ ...item, expert_insight: ' 摘要 ' }), null);
  assert.equal(dailyCardHref({ ...item, processed_item_id: '' }), null);
  assert.equal(dailyCardHref(item, { mode: 'inline' }), null);
  assert.equal(dailyCardHref({ ...item, aha_index: .1 }, { mode: 'link' }), '/article/story');
  assert.equal(dailyCardHref(item, { mode: 'link', target_path: '/ai-topics/pricing' }), '/ai-topics/pricing');
  assert.equal(dailyCardHref(item, { mode: 'link', target_path: '//other.example/path' }), '/article/story');
});
test('an older edition is refreshed on a verdict change, removal or initial rollout', () => {
  const date = '2026-11-09';
  const keys = [`daily/${date}/index.html`, 'article/story/index.html'];
  const signals = { [date]: { story: { mode: 'inline', target_path: null } } };
  const rev = { [date]: editionRevision(signals, date) };
  assert.deepEqual(changedEditionDates(signals, {}, keys), [date]);
  assert.deepEqual(changedEditionDates(signals, rev, keys), []);
  assert.deepEqual(changedEditionDates({}, rev, keys), [date]);
});
