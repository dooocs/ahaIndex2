import assert from 'node:assert/strict';
import test from 'node:test';
import { buildV2exViewModel, isV2exItem, isV2exUrl } from '../src/lib/v2ex.ts';
import { editionRecord } from '../src/lib/edition-ledger.ts';
import { renderMonthWeeks } from '../src/lib/archive-render.ts';

function sampleV2exItem(overrides = {}) {
  return {
    id: 'row-1',
    processed_item_id: 'v2ex-pid-1',
    snapshot_date: '2026-12-20',
    source_name: 'V2EX',
    content_type: 'v2ex_hot',
    original_url: 'https://www.v2ex.com/t/1265956',
    author: 'kevinreadonly',
    processed_title: '64G Mac 跑 35B 模型实测',
    summary: '摘要文本',
    category: 'tech',
    tags: ['Local LLM'],
    keywords: ['Qwen4'],
    aha_index: 0.72,
    expert_insight: '编辑判断',
    display_metrics: { items: [] },
    raw_metrics: { replies: 19, clicks: 3200 },
    extra: {
      node: 'Local LLM',
      original_title: '大家跑本地模型吗？',
      post_content: '都用啥配置机器，我有一台 64G 的 MBP M4PRO 可以吗？',
      top_comments: [
        { author: 'spam', text: '分母+1', thanked: 0 },
        { author: 'ahdw', text: '64GB M1 Max 跑 Qwen4-35B-A3B 实测 decode 50-60t/s。', thanked: 4 },
      ],
    },
    rank: 9,
    model: 'deepseek-flash',
    created_at: '2026-12-20T01:00:00Z',
    ...overrides,
  };
}

test('identifies V2EX items and URLs across source, content type, and host', () => {
  assert.equal(isV2exUrl('https://www.v2ex.com/t/1265956'), true);
  assert.equal(isV2exUrl('https://v2ex.com/go/ai'), true);
  assert.equal(isV2exUrl('https://github.com/demo/repo'), false);

  assert.equal(isV2exItem({ source_name: 'V2EX' }), true);
  assert.equal(isV2exItem({ content_type: 'v2ex_hot' }), true);
  assert.equal(isV2exItem({ original_url: 'https://www.v2ex.com/t/123' }), true);
  assert.equal(isV2exItem({ source_name: 'HackerNews', original_url: 'https://example.com' }), false);
});

test('builds a structured V2EX view model from v2ex_digest and strips v2ex outbound links', () => {
  const item = sampleV2exItem({
    extra: {
      node: '程序员',
      enrichment: {
        v2ex_digest: {
          original_title: '用 Rust、GPUI 写了一个 B 站桌面客户端',
          author: 'wenmou',
          node: '程序员',
          reply_count: 54,
          post_content: '第一段原帖。\n\n第二段原帖。',
          subtles: ['补充了 macOS 安装包'],
          post_summary: '楼主开源了 Rust + GPUI 客户端。\n\n4K 播放仅占 282MB 内存。',
          post_highlights: ['4K 播放内存 282MB', '支持多账号与弹幕'],
          discussion_summary: '评论区普遍认可性能表现。',
          reply_highlights: [{ author: '@wupeaking', point: '建议试试 gpui-kit 组件库。' }],
          sentiment: 'positive',
          core_debate: '社区关注性能优势与移动端支持。',
          key_resources: [
            { name: 'GiliGili', url: 'https://github.com/demo/giligili', note: '开源仓库' },
            { name: 'V2EX原帖', url: 'https://www.v2ex.com/t/1265458', note: '应去掉外链' },
          ],
          top_comments_raw: [{ author: 'wupeaking', thanked: 2, text: '试一试 gpui-kit' }],
        },
      },
    },
  });

  const vm = buildV2exViewModel(item);
  assert.ok(vm);
  assert.equal(vm.originalTitle, '用 Rust、GPUI 写了一个 B 站桌面客户端');
  assert.deepEqual(vm.postSummaryParagraphs, ['楼主开源了 Rust + GPUI 客户端。', '4K 播放仅占 282MB 内存。']);
  assert.deepEqual(vm.postContentParagraphs, ['第一段原帖。', '第二段原帖。']);
  assert.deepEqual(vm.subtles, ['补充了 macOS 安装包']);
  assert.equal(vm.replyHighlights[0].author, 'wupeaking');
  assert.equal(vm.keyResources[0].url, 'https://github.com/demo/giligili');
  assert.equal(vm.keyResources[1].url, '');
});

test('falls back to backfilled original post and filtered comments when v2ex_digest is absent', () => {
  const vm = buildV2exViewModel(sampleV2exItem());
  assert.ok(vm);
  assert.equal(vm.postSummaryParagraphs.length, 0);
  assert.deepEqual(vm.postContentParagraphs, ['都用啥配置机器，我有一台 64G 的 MBP M4PRO 可以吗？']);
  assert.equal(vm.topCommentsRaw.length, 1);
  assert.equal(vm.topCommentsRaw[0].author, 'ahdw');
  assert.equal(vm.topCommentsRaw[0].thanked, 4);
});

test('routes V2EX archive top stories to internal article pages instead of v2ex.com', () => {
  const record = editionRecord('2026-12-20', [
    {
      snapshot_date: '2026-12-20',
      processed_item_id: 'v2ex-pid-1',
      rank: 1,
      aha_index: 0.8,
      processed_title: '64G Mac 跑 35B 模型实测',
      source_name: 'V2EX',
      tags: ['Local LLM'],
      original_url: 'https://www.v2ex.com/t/1265956',
    },
  ]);
  assert.equal(record.first[0].url, '/article/v2ex-pid-1');

  const html = renderMonthWeeks({
    month: '2026-12',
    summary: { item_count: 1 },
    weeks: [{ week_number: 51, start_date: '2026-12-14', end_date: '2026-12-20', avg_aha_score: 80 }],
    days: [{ snapshot_date: '2026-12-20', aha_score: 80, aha_delta: '', item_count: 1, top_story_title: '64G Mac 跑 35B 模型实测' }],
    top_items: { '2026-12-20': record.first },
  });
  assert.ok(html.includes('href="/article/v2ex-pid-1" class="ir-link"'));
  assert.ok(!html.includes('v2ex.com'));
});
