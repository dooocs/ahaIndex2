import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildWeeklyBriefingStream,
  formatWeekdayZh,
  selectDailyItems,
} from '../src/lib/daily-items.ts';

function makeItem(overrides = {}) {
  return {
    id: 'id-1',
    processed_item_id: 'pid-1',
    snapshot_date: '2026-12-30',
    source_name: 'GitHub Trending',
    content_type: 'repo',
    title: 'acme/repo',
    original_url: 'https://github.com/acme/repo',
    author: 'acme',
    processed_title: '示例项目',
    summary: '示例摘要',
    category: 'tech',
    tags: ['Agent'],
    keywords: [],
    aha_index: 0.85,
    expert_insight: '示例点评',
    display_metrics: null,
    raw_metrics: null,
    extra: null,
    rank: 1,
    model: 'deepseek-flash',
    created_at: '2026-12-30T00:00:00Z',
    ...overrides,
  };
}

test('selectDailyItems preserves default 3 HN limit for RSS and supports custom 8 HN limit', () => {
  const hnItems = Array.from({ length: 10 }, (_, idx) =>
    makeItem({
      processed_item_id: `hn-${idx + 1}`,
      source_name: 'HackerNews',
      content_type: 'article',
      original_url: `https://example.com/hn-${idx + 1}`,
    }),
  );
  const paperItem = makeItem({
    processed_item_id: 'paper-1',
    source_name: 'HuggingFace Papers',
    content_type: 'paper',
    original_url: 'https://huggingface.co/papers/1',
  });

  assert.equal(selectDailyItems([...hnItems, paperItem]).length, 3);
  assert.equal(selectDailyItems([...hnItems, paperItem], { maxHackerNews: 8 }).length, 8);
});

test('buildWeeklyBriefingStream groups up to 7 editions newest-first, deduplicates across days, and maintains continuous globalIndex', () => {
  const editions = Array.from({ length: 8 }, (_, dayOffset) => {
    const dayNum = 30 - dayOffset;
    const date = `2026-12-${String(dayNum).padStart(2, '0')}`;
    const items = [
      makeItem({
        processed_item_id: `unique-${date}`,
        snapshot_date: date,
        original_url: `https://github.com/acme/unique-${date}`,
      }),
      // Duplicate PID across days should only appear on the newest edition (2026-12-30)
      makeItem({
        processed_item_id: 'recurring-pid',
        snapshot_date: date,
        original_url: 'https://github.com/acme/recurring/',
      }),
      // Same URL with different trailing slash / www prefix on older day should also deduplicate
      makeItem({
        processed_item_id: `same-url-${date}`,
        snapshot_date: date,
        original_url: 'https://www.github.com/acme/same-repo/',
      }),
    ];
    return { date, items };
  });

  const stream = buildWeeklyBriefingStream(editions, { maxDays: 7, maxHackerNewsPerDay: 8 });
  assert.equal(stream.groups.length, 7);
  assert.equal(stream.groups[0].date, '2026-12-30');
  assert.equal(stream.groups[0].isLatest, true);
  assert.equal(stream.groups[0].weekdayLabel, formatWeekdayZh('2026-12-30'));
  assert.equal(stream.groups[0].entries.length, 3);

  // Days 2..7 only retain their unique item (recurring PID and recurring URL deduplicated)
  for (let i = 1; i < stream.groups.length; i++) {
    assert.equal(stream.groups[i].isLatest, false);
    assert.equal(stream.groups[i].entries.length, 1);
  }

  assert.equal(stream.allItems.length, 3 + 6 * 1);
  const flatIndices = stream.groups.flatMap((g) => g.entries.map((e) => e.globalIndex));
  assert.deepEqual(
    flatIndices,
    Array.from({ length: stream.allItems.length }, (_, i) => i),
  );
});
