import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildHomeFeedPreview,
  feedPostAnchorId,
  formatRelativeFeedTime,
  HOME_FEED_MAX_ITEMS,
  summarizeFeedText,
} from '../src/lib/home-feed.ts';

const NOW = Date.parse('2026-12-27T12:00:00Z');

function makePost(id, author, displayName, hoursAgo, textZh, media = []) {
  const iso = new Date(NOW - hoursAgo * 3_600_000).toISOString();
  return {
    id,
    author,
    display_name: displayName,
    avatar_url: null,
    published_at: iso,
    updated_at: iso,
    url: `https://x.com/${author}/status/${id}`,
    text_original: `Original ${id}`,
    text_zh: textZh,
    media,
  };
}

test('buildHomeFeedPreview prefers 24h posts, caps single-author streaks, and builds in-page anchors', () => {
  const profiles = new Map([
    ['karpathy', { tag: 'AI 研究', types: ['ai'] }],
    ['sama', { tag: 'OpenAI', types: ['ai'] }],
    ['levelsio', { tag: '独立开发者', types: ['opc'] }],
    ['simonw', { tag: '开源构建者', types: ['ai'] }],
  ]);

  const recent = [
    makePost('101', 'sama', 'Sam Altman', 0.4, '第一条动态 https://openai.com/index/new-release'),
    makePost('102', 'sama', 'Sam Altman', 1.0, '第二条动态'),
    makePost('103', 'sama', 'Sam Altman', 1.5, '第三条同作者动态（应让位于其他创作者）'),
    makePost('104', 'karpathy', 'Andrej Karpathy', 2.0, '1/ 关于分词器的实验。\n\n字节级 BPE 在多语言推理上的表现。', [
      { type: 'photo', url: 'https://www.amazingindex.com/media/x/1.jpg', width: 800, height: 600, video_url: null, video_too_large: false, duration_ms: null },
    ]),
    makePost('105', 'levelsio', 'Levelsio', 3.5, '新功能上线 48 小时新增 $4.2k MRR'),
    makePost('106', 'simonw', 'Simon Willison', 5.0, '发布了新的 CLI 插件机制'),
    makePost('107', 'karpathy', 'Andrej Karpathy', 6.0, '补充一组对比实验数据'),
    makePost('108', 'levelsio', 'Levelsio', 8.0, '定价页去掉免费档后的转化复盘', [
      { type: 'video', url: 'https://www.amazingindex.com/media/x/v.jpg', width: 1280, height: 720, video_url: 'https://www.amazingindex.com/media/x/v.mp4', video_too_large: false, duration_ms: 42000 },
    ]),
  ];

  const preview = buildHomeFeedPreview({ recent, earlier: [], profiles, now: NOW });
  assert.equal(preview.isLive24h, true);
  assert.equal(preview.heading, '24H 动态');
  assert.equal(preview.kicker, '/ LIVE');
  assert.equal(preview.items.length, HOME_FEED_MAX_ITEMS);
  assert.ok(!preview.items.some((item) => item.id === '103'), '3rd post from same author yields to diverse authors');
  assert.equal(preview.items[0].href, '/feed#feed-item-101');
  assert.equal(preview.items[0].timeLabel, '24m');
  assert.ok(preview.items[0].excerpt.includes('openai.com/index/new-release'));
  assert.ok(!preview.items[0].excerpt.includes('https://'));

  const karpathyItem = preview.items.find((item) => item.id === '104');
  assert.equal(karpathyItem?.mediaTag, '[图]');
  assert.equal(karpathyItem?.tag, 'AI 研究');

  const videoItem = preview.items.find((item) => item.id === '108');
  assert.equal(videoItem?.mediaTag, '[视频]');
});

test('buildHomeFeedPreview backfills from earlier history when 24h window is quiet so sidebar never collapses', () => {
  const earlier = [
    makePost('e1', 'karpathy', 'Andrej Karpathy', 30, '昨日动态 1'),
    makePost('e2', 'levelsio', 'Levelsio', 36, '昨日动态 2'),
    makePost('e3', 'simonw', 'Simon Willison', 42, '前日动态 3'),
    makePost('e4', 'sama', 'Sam Altman', 48, '前日动态 4'),
    makePost('e5', 'gdb', 'Greg Brockman', 54, '前日动态 5'),
    makePost('e6', 'swyx', 'swyx', 60, '前日动态 6'),
  ];

  const quiet = buildHomeFeedPreview({ recent: [], earlier });
  assert.equal(quiet.isLive24h, false);
  assert.equal(quiet.heading, '近期动态');
  assert.equal(quiet.kicker, '/ FEED');
  assert.equal(quiet.ctaLabel, '查看全部动态');
  assert.equal(quiet.items.length, 6);
  assert.ok(quiet.items.every((item) => item.href === '/feed'));
  assert.deepEqual(
    buildHomeFeedPreview({ recent: [], earlier }),
    quiet,
    'omitting `now` produces byte-identical preview payloads for idempotent incremental deploys',
  );
});

test('helpers sanitize anchor IDs, empty media-only posts, and relative timestamps', () => {
  assert.equal(feedPostAnchorId('fitness:instagram:abc_123'), 'feed-item-fitness-instagram-abc_123');
  assert.equal(
    summarizeFeedText({
      text_zh: '',
      text_original: '',
      media: [{ type: 'photo', url: 'https://www.amazingindex.com/media/x/a.jpg', width: 100, height: 100, video_url: null, video_too_large: false, duration_ms: null }],
    }),
    '分享了 1 张图片动态',
  );
  assert.equal(formatRelativeFeedTime(new Date(NOW - 20_000).toISOString(), NOW), '刚刚');
  assert.equal(formatRelativeFeedTime(new Date(NOW - 3 * 3_600_000).toISOString(), NOW), '3h');
});
