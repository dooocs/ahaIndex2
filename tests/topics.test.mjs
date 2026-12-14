import test from 'node:test';
import assert from 'node:assert/strict';
import { articlesWithChangedTopicLinks, topicCatalog } from '../src/lib/topics.ts';

test('eight distinct public article IDs qualify, sorted by score with stable slugs', () => {
  const rows = Array.from({length: 8}, (_, i) => ({ processed_item_id: 'p' + i,
    snapshot_date: '2026-12-14', processed_title: '文章 ' + i, aha_index: i / 10,
    tags: ['AI', 'ai', '中文主题', ...(i ? ['七篇'] : [])] }));
  const older = { ...rows[0], snapshot_date: '2026-12-13', tags: ['七篇'], aha_index: 1 };
  const {topics, byTag} = topicCatalog([...rows, older]);
  assert.equal(topics.length, 2);
  // A missing newest edition cannot accidentally publish an older copy of the same PID.
  assert.equal(topicCatalog([...rows, older], a => a.snapshot_date === older.snapshot_date).articles.length, 0);
  const { articles } = topicCatalog([...rows, older]);
  const unchanged = new Set(topics.map(t => t.slug));
  assert.equal(articlesWithChangedTopicLinks(articles, topics, unchanged).length, 0);
  assert.equal(articlesWithChangedTopicLinks(articles, topics, new Set(['ai'])).length, 8);
  assert.equal(articlesWithChangedTopicLinks(articles, topics.filter(t => t.slug !== 'ai'), unchanged).length, 8);
  assert.equal(byTag.get('ai').slug, 'ai');
  assert.match(byTag.get('中文主题').slug, /^tag-[a-f0-9]+$/);
  assert.deepEqual(byTag.get('ai').articles.map(a => a.processed_item_id), rows.map(r => r.processed_item_id).reverse());
});
