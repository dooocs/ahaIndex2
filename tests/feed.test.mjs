import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { queryRows } from '../scripts/dev/mock-supabase.mjs';
import { applyCreatorSettings, feedAuthorProfiles } from '../src/lib/feed-authors.ts';
import { containsBlockedFeedTerm } from '../src/lib/feed-blocklist.ts';
import { beijingTime, durationLabel, formatFollowers, getFeedPosts, getOverviewPosts, groupByAuthor, isXUrl, linkLabel, normalizePost, rankFeedAuthors, renderPostText } from '../src/lib/feed.ts';

const post = (author, updated, extra = {}) => normalizePost({
  id: `${author}-${updated}`, author, display_name: author.toUpperCase(), avatar_url: null,
  published_at: updated, updated_at: updated, url: `https://x.com/${author}/status/1`,
  text_original: 'hi', text_zh: '嗨', media: [], ...extra,
});

test('authors are ordered by their newest post, posts newest first, handles case-insensitive', () => {
  const authors = groupByAuthor([
    post('sama', '2026-10-17T01:00:00Z'),
    post('karpathy', '2026-10-17T03:00:00Z'),
    post('Sama', '2026-10-17T05:00:00Z', { display_name: 'Sam Altman', avatar_url: 'https://www.amazingindex.com/media/x/avatars/s.jpg' }),
  ]);
  assert.deepEqual(authors.map((a) => [a.handle, a.posts.length]), [['Sama', 2], ['karpathy', 1]]);
  assert.equal(authors[0].display_name, 'Sam Altman');
  assert.equal(authors[0].latest_at, '2026-10-17T05:00:00Z');
  assert.deepEqual(authors[0].posts.map((p) => p.updated_at), ['2026-10-17T05:00:00Z', '2026-10-17T01:00:00Z']);
});

test('only media and avatars archived on the site are shown', () => {
  const p = post('sama', '2026-10-17T01:00:00Z', {
    avatar_url: 'https://pbs.twimg.com/a.jpg',
    media: [
      { type: 'photo', url: 'https://www.amazingindex.com/media/x/a.jpg', width: 1200, height: '800' },
      { type: 'photo', url: 'https://pbs.twimg.com/media/b.jpg' },
      { type: 'video' },
      null,
    ],
  });
  assert.equal(p.avatar_url, null);
  assert.deepEqual(p.media, [{ type: 'photo', url: 'https://www.amazingindex.com/media/x/a.jpg', width: 1200, height: 800, video_url: null, video_too_large: false, duration_ms: null }]);
});

test('a video keeps its mp4 only when it is on the site', () => {
  const p = post('sama', '2026-10-17T01:00:00Z', {
    media: [
      { type: 'video', url: 'https://www.amazingindex.com/media/x/c.jpg', video_url: 'https://www.amazingindex.com/media/x/video/13_1.mp4', duration_ms: 65000 },
      { type: 'video', url: 'https://www.amazingindex.com/media/x/d.jpg', video_url: 'https://video.twimg.com/v.mp4' },
      { type: 'video', url: 'https://www.amazingindex.com/media/x/e.jpg', video_too_large: true },
    ],
  });
  assert.deepEqual(p.media.map((m) => [m.video_url, m.video_too_large, m.duration_ms]), [
    ['https://www.amazingindex.com/media/x/video/13_1.mp4', false, 65000],
    [null, false, null],
    [null, true, null],
  ]);
  assert.equal(durationLabel(65000), '1:05');
  assert.equal(durationLabel(3725000), '1:02:05');
  assert.equal(durationLabel(null), '');
});

test('links to X are never linked: @mentions and x.com / t.co URLs stay text', () => {
  const html = renderPostText('cc @sama https://x.com/sama/status/1 https://twitter.com/a https://t.co/abc https://xyz.com/ok');
  assert.ok(!html.includes('href="https://x.com'), html);
  assert.ok(!html.includes('href="https://twitter.com'), html);
  assert.ok(!html.includes('href="https://t.co'), html);
  assert.ok(html.includes('<span class="feed-mention">@sama</span>'), html);
  assert.ok(html.includes('<span class="feed-xlink">x.com/sama/status/1</span>'), html);
  assert.ok(html.includes('<a href="https://xyz.com/ok" '), html);
  assert.equal(isXUrl('https://mobile.x.com/a'), true);
  assert.equal(isXUrl('https://x.company.com/a'), false);
});

test('text is escaped, linked and split into paragraphs', () => {
  const html = renderPostText('Hi <b>&</b> @sama see https://example.com/a?x=1&y=2.\n\nline1\nline2 (https://en.wikipedia.org/wiki/Foo_(bar)) mail a@b.co');
  assert.equal(html,
    '<p>Hi &lt;b&gt;&amp;&lt;/b&gt; <span class="feed-mention">@sama</span> see '
    + '<a href="https://example.com/a?x=1&amp;y=2" target="_blank" rel="noopener nofollow ugc">example.com/a?x=1&amp;y=2</a>.</p>'
    + '<p>line1<br>line2 (<a href="https://en.wikipedia.org/wiki/Foo_(bar)" target="_blank" rel="noopener nofollow ugc">en.wikipedia.org/wiki/Foo_(bar)</a>) mail a@b.co</p>');
});

test('a Chinese full stop right after a link ends it', () => {
  const html = renderPostText('详情：https://openai.com/x，感谢');
  assert.ok(html.includes('<a href="https://openai.com/x" '), html);
  assert.ok(html.includes('>openai.com/x</a>，感谢'), html);
});

test('javascript: and other schemes are never linked', () => {
  assert.equal(renderPostText('javascript:alert(1)'), '<p>javascript:alert(1)</p>');
});

test('bare product domains are linked safely while emails, filenames, versions and bare X domains stay text', () => {
  const html = renderPostText(
    '试试 mole.fit 和（截图自 podcharts.fm）还有 github.com/astral-sh/uv. '
    + '邮箱 hi.com@gmail.com 代码 app.js main.py Grok 4.2 以及 x.com/sama/status/1 t.co/abc'
  );
  assert.ok(html.includes('<a href="https://mole.fit" target="_blank" rel="noopener nofollow ugc">mole.fit</a>'), html);
  assert.ok(html.includes('（截图自 <a href="https://podcharts.fm" target="_blank" rel="noopener nofollow ugc">podcharts.fm</a>）'), html);
  assert.ok(html.includes('<a href="https://github.com/astral-sh/uv" target="_blank" rel="noopener nofollow ugc">github.com/astral-sh/uv</a>.'), html);
  assert.ok(html.includes('hi.com@gmail.com'), html);
  assert.ok(!html.includes('href="https://gmail.com"'), html);
  assert.ok(!html.includes('href="https://hi.com"'), html);
  assert.ok(!html.includes('href="https://app.js"'), html);
  assert.ok(!html.includes('href="https://main.py"'), html);
  assert.ok(!html.includes('href="https://x.com'), html);
  assert.ok(!html.includes('href="https://t.co'), html);
  assert.ok(html.includes('<span class="feed-xlink">x.com/sama/status/1</span>'), html);
});

test('long URLs get a short label', () => {
  assert.equal(linkLabel('https://www.anthropic.com/research/designing-efficient-quantum-circuits'), 'anthropic.com/research/designing-ef…');
  assert.equal(linkLabel('https://github.com/nvlabs/aspire/'), 'github.com/nvlabs/aspire');
});

test('times are shown in Beijing time', () => {
  assert.equal(beijingTime('2026-10-16T16:24:26+00:00'), '10-17 00:24');
  assert.equal(beijingTime('2026-10-17T04:24:47Z'), '10-17 12:24');
});

test('the people pages read the 24 hours up to the latest update and report query failures', async () => {
  const calls = [];
  // results: one per query, in order (the newest post, then the window).
  const db = (...results) => ({
    from(table) {
      const q = {
        select(cols) { calls.push(['select', cols]); return q; },
        gte(col, value) { calls.push(['gte', col, value]); return q; },
        order(col, opts) { calls.push(['order', col, opts.ascending]); return q; },
        limit(n) { calls.push(['limit', n]); return Promise.resolve(results.shift()); },
      };
      return q;
    },
  });
  const rows = await getFeedPosts(db(
    { data: [{ updated_at: '2026-10-17T09:00:00+00:00' }], error: null },
    { data: [{ id: 'a', author: 'sama', updated_at: '2026-10-17T09:00:00+00:00' }], error: null },
  ));
  assert.equal(rows[0].display_name, 'sama');
  assert.deepEqual(calls.filter((c) => c[0] === 'gte'), [['gte', 'updated_at', '2026-10-16T09:00:00.000Z']]);
  calls.length = 0;
  assert.deepEqual(await getFeedPosts(db({ data: [], error: null })), [], 'an empty table needs no second query');
  assert.equal(calls.filter((c) => c[0] === 'gte').length, 0);
  await assert.rejects(getFeedPosts(db({ data: null, error: { message: 'permission denied' } })), /proc_feed_posts: permission denied/);
});

function overviewDatabase(rows) {
  return createClient('http://localhost', 'test', {
    global: { fetch: async url => Response.json(queryRows(rows.map(r => ({ prompt_version: 2, ...r })), new URL(url).searchParams)) },
  });
}

test('feed keywords match normalized literals while preserving ordinary AI, fitness and health language', () => {
  for (const text of [
    '打造人们使用的东西是世上最好的毒品', 'building something that people use is the BEST DRUG ON EARTH',
    '毒\u200b·品', '網路賭場', '刷 單 返 利', '有人发来裸聊邀请', '去死吧', '请看ＣＯＣＡＩＮＥ相关',
    'An online-casino bonus', '違法薬物', '온라인 카지노에서',
  ]) assert.equal(containsBlockedFeedTerm(text), true, text);
  for (const text of [
    '', '这个产品让人上头，运动后多巴胺也会上升', '给器材消毒。品质检查完成。',
    'AI for drug discovery', 'The best drug for this condition', 'The heroine tested the drugstore app',
    'The best. Drug on earth is a separate heading.', 'best 产品发布 drug on earth', '違法ではない新薬の研究',
  ]) assert.equal(containsBlockedFeedTerm(text), false, text);
});

test('feed and people queries omit the entire post before ranking, even when only its original or photo caption matches', async () => {
  const end = '2026-12-14T04:00:00.000Z';
  const db = overviewDatabase([
    post('maker', end, { id: 'visible', text_zh: '发布了新版本' }),
    post('maker', end, { id: 'translation', text_original: 'New release', text_zh: '打造人们使用的东西是世上最好的毒品' }),
    post('other', end, { id: 'original', text_original: 'The best drug on earth', text_zh: '做产品让人开心' }),
    post('other', end, { id: 'no-translation', text_original: '刷单返利', text_zh: '' }),
    post('other', end, { id: 'image', media: [{ type: 'photo', url: 'https://www.amazingindex.com/media/x/photo.jpg', alt: '博彩开户' }] }),
    post('other', end, { id: 'name', display_name: '裸聊' }),
    post('online_casino', end, { id: 'handle', display_name: 'Viewer' }),
    post('Tagged', end, { id: 'nickname' }),
  ]);
  const profiles = new Map([['tagged', { tag: '刷单返利' }]]);
  for (const posts of [(await getOverviewPosts(db, Date.parse(end), profiles)).recent, await getFeedPosts(db, profiles)]) {
    assert.deepEqual(posts.map(p => p.id), ['visible']);
    assert.deepEqual(rankFeedAuthors(posts).map(a => [a.handle, a.posts]), [['maker', 1]]);
  }
});

test('the public feed uses publication time, excludes the exact handle and goes empty after a pause', async () => {
  const end = '2026-12-11T03:00:00.000Z';
  const now = Date.parse(end);
  const db = overviewDatabase([
    post('first', end, { published_at: '2026-12-10T03:00:00.001Z' }),
    post('expired', end, { published_at: '2026-12-10T03:00:00.000Z' }),
    post('future', end, { published_at: '2026-12-11T03:00:00.001Z' }),
    post('cLeMeNtDeLaNgUe', end),
    post('ClementDelangueNews', end),
  ]);
  const profiles = new Map([['clementdelangue', { tag: '', visible: false }]]);
  const { recent, earlier } = await getOverviewPosts(db, now, profiles);
  assert.deepEqual(recent.map(p => p.author), ['ClementDelangueNews', 'first']);
  assert.deepEqual(earlier.map(p => p.author), ['expired']);
  const paused = await getOverviewPosts(db, now + 2 * 86_400_000, profiles);
  assert.deepEqual(paused.recent, []);
  assert.deepEqual(paused.earlier.map(p => p.author), ['future', 'ClementDelangueNews', 'first', 'expired']);
});

test('Who posted ranks by count, then latest send time, then handle', () => {
  const ranking = rankFeedAuthors([
    post('sama', '2026-10-17T01:00:00Z'),
    post('Sama', '2026-10-17T02:10:00Z'),
    post('ylecun', '2026-10-17T07:00:00Z', { published_at: '2026-10-17T03:00:00Z' }),
    post('drfeifei', '2026-10-17T03:00:00Z'),
    post('karpathy', '2026-10-17T05:00:00Z'),
  ]);
  assert.deepEqual(ranking.map((a) => [a.handle.toLowerCase(), a.posts]), [
    ['sama', 2], ['karpathy', 1], ['drfeifei', 1], ['ylecun', 1],
  ]);
  assert.equal(ranking[0].latest_at, '2026-10-17T02:10:00Z');
});

test('an empty window has no ranked authors', () => {
  assert.deepEqual(rankFeedAuthors([]), []);
});

test('author tags and overlapping types use published identities and fields', () => {
  const people = [
    { x_handle: '@Maker', person_group: '独立开发者', nickname: '工具作者', role: '创始人', fields: ['人工智能'] },
    { x_handle: 'coach', role: '力量训练教练 · 运动作者' },
    { x_handle: 'reader', role: 'Trail Atlas 作者' },
    { x_handle: 'archivist', fields: ['地方史'] },
    {},
  ];
  const profiles = feedAuthorProfiles(people.map(person => ({ payload: { person } })));
  assert.equal(profiles.size, 4);
  assert.deepEqual(profiles.get('maker'), { tag: '工具作者', types: ['ai', 'opc'] });
  assert.deepEqual(profiles.get('coach'), { tag: '力量训练教练', types: ['fitness'] });
  assert.deepEqual(profiles.get('reader'), { tag: 'Trail Atlas 作者', types: [] });
  assert.deepEqual(profiles.get('archivist'), { tag: '地方史', types: [] });
});

test('the fitness feed shows a recent original once and omits archived selections', async () => {
  const text = '  Hello  everybody\n\n#活动  🌞\n';
  function selection(key, published, code) {
    const image = { type: 'photo', url: 'https://www.amazingindex.com/media/feed/fitness/photo.jpg', alt: '' };
    return {
      ...post('fitness-' + key, published),
      id: 'fitness:' + key, author: 'fitness-' + key, published_at: published, updated_at: published,
      url: 'https://www.instagram.com/athlete/p/' + code + '/', text_original: text, text_zh: '大家好！', prompt_version: 3,
      media: [{ ...image, account: 'athlete', published, platform: 'instagram', tag: '运动日常', body_format: 'author_original' }, image],
    };
  }
  const newer = selection('b', '2026-12-09T10:00:00.000Z', 'new');
  const older = selection('a', '2025-01-22', 'old');
  const event = { ...newer, id: 'fitness-post:b:new' };
  const legacy = { ...newer, id: 'fitness:legacy', url: 'https://www.instagram.com/athlete/p/legacy/', prompt_version: 2, text_zh: 'old editorial text' };
  const { recent: result, earlier } = await getOverviewPosts(overviewDatabase([older, newer, event, legacy]), Date.parse('2026-12-10T09:59:59Z'));
  assert.deepEqual(result.map(p => p.id), [event.id]);
  assert.deepEqual(earlier.map(p => p.id), [older.id]);
  assert.equal(result[0].fitness.published, newer.published_at);
  assert.equal(result[0].media.length, 2);
  assert.equal(result[0].text_original, text);
  assert.equal(result[0].text_zh, '大家好！');
  for (const [blocked, clean] of [[newer, event], [event, newer]]) {
    const tagged = { ...blocked, media: [{ ...blocked.media[0], tag: '线上赌场' }, ...blocked.media.slice(1)] };
    const db = overviewDatabase([tagged, clean]);
    assert.deepEqual(await getOverviewPosts(db, Date.parse('2026-12-10T09:59:59Z')), { recent: [], earlier: [] });
    const acrossCutoff = overviewDatabase([clean, { ...tagged, published_at: older.published_at }]);
    assert.deepEqual(await getOverviewPosts(acrossCutoff, Date.parse('2026-12-10T09:59:59Z')), { recent: [], earlier: [] });
    assert.deepEqual(await getFeedPosts(db), []);
  }
  assert.equal(normalizePost({ ...newer, text_original: '今天训练', text_zh: '' }).text_original, '今天训练');
  assert.equal(normalizePost({ ...older, url: 'https://example.com/unrelated' }).fitness, undefined);
});

test('retired fitness author is absent from recent, history and people while other authors remain', async () => {
  const now = '2026-12-16T02:00:00.000Z';
  const older = '2026-12-14T02:00:00.000Z';
  function entry(key, account, published, id, number) {
    return {
      ...post('fitness-' + key, published), id, prompt_version: 4,
      url: `https://ameblo.jp/${account}/entry-${number}.html`,
      media: [{ platform: 'ameba', account, tag: '跑步', published, body_format: 'author_title' }],
    };
  }
  const db = overviewDatabase([
    entry('yuri-yasui', 'yuriyasui', now, 'fitness:yuri-yasui', 1),
    entry('yuri-yasui', 'yuriyasui', now, 'fitness-post:yuri-yasui:1', 1),
    entry('yuri-yasui', 'yuriyasui', older, 'fitness-post:yuri-yasui:2', 2),
    entry('runner', 'runner', older, 'fitness-post:runner:3', 3),
    post('maker', now, { text_original: '安井友梨' }),
  ]);
  const profiles = applyCreatorSettings(new Map(), [
    { creator_key: 'yuri-yasui', platform: 'ameba', account: 'yuriyasui', name: '安井友梨', category: 'fitness', tag: '', visible: false },
    { creator_key: 'runner', platform: 'ameba', account: 'runner', name: 'Runner', category: 'fitness', tag: '户外', visible: true, enabled: false },
  ]);
  const { recent, earlier } = await getOverviewPosts(db, Date.parse(now), profiles);
  assert.equal(earlier[0].display_name, 'Runner');
  assert.equal(earlier[0].fitness.tag, '户外');
  assert.deepEqual(recent.map(p => p.author), ['maker']);
  assert.deepEqual(earlier.map(p => p.author), ['fitness-runner']);
  assert.deepEqual((await getFeedPosts(db, profiles)).map(p => p.author), ['maker']);
  profiles.get('fitness-yuri-yasui').visible = true;
  assert.equal((await getOverviewPosts(db, Date.parse(now), profiles)).earlier.length, 2);
});

test('fitness blog cards link the original title and cover to the subscribed author', () => {
  const published = '2026-12-10T22:59:16+08:00';
  for (const [platform, label, url] of [
    ['ameba', 'Ameba', 'https://ameblo.jp/runner/entry-123.html'],
    ['naver', 'Naver', 'https://blog.naver.com/runner/123'],
  ]) {
    const meta = { platform, account: 'runner', tag: '跑步', published, body_format: 'author_title' };
    const row = { id: 'fitness-post:runner:123', url, text_original: 'Race day', text_zh: '比赛日', prompt_version: 3, media: [meta] };
    assert.equal(normalizePost(row).fitness.platform, label);
    assert.equal(normalizePost({ ...row, url: url.replace('/runner/', '/someone-else/') }).fitness, undefined);
    assert.equal(normalizePost({ ...row, url: url.replace('https://', 'https://wrong.') }).fitness, undefined);
    assert.equal(normalizePost({ ...row, media: [{ ...meta, body_format: 'author_original' }] }).fitness, undefined);
  }
});

test('sina/weibo fitness posts are excluded from feed and people queries', async () => {
  const now = '2026-12-19T02:00:00.000Z';
  const sinaRow = {
    ...post('fitness-tanshui-wu', now),
    id: 'fitness-post:tanshui-wu:5377665311704776',
    url: 'https://www.sina.cn/news/detail/5377665311704776.html',
    prompt_version: 4,
    media: [{ type: 'photo', url: 'https://www.amazingindex.com/media/feed/fitness/photo.jpg', platform: 'sina', account: '碳水吴W', tag: '健身日常', published: now, body_format: 'author_original' }],
  };
  const xRow = post('maker', now, { id: 'x-1', text_zh: '正常动态' });
  assert.equal(normalizePost(sinaRow).fitness, undefined);
  const db = overviewDatabase([sinaRow, xRow]);
  const { recent, earlier } = await getOverviewPosts(db, Date.parse(now));
  assert.deepEqual(recent.map(p => p.id), ['x-1']);
  assert.deepEqual(earlier, []);
  assert.deepEqual((await getFeedPosts(db)).map(p => p.id), ['x-1']);
});

test('follower counts format cleanly in Chinese and flow through creator settings', () => {
  assert.equal(formatFollowers(239_258_822), '2.4亿粉');
  assert.equal(formatFollowers(100_000_000), '1亿粉');
  assert.equal(formatFollowers(4_549_310), '455万粉');
  assert.equal(formatFollowers(947_078), '94.7万粉');
  assert.equal(formatFollowers(441_796), '44.2万粉');
  assert.equal(formatFollowers(10_000), '1万粉');
  assert.equal(formatFollowers(4_713), '4,713粉');
  assert.equal(formatFollowers(0), '');
  assert.equal(formatFollowers(null), '');

  const profiles = applyCreatorSettings(new Map(), [
    { creator_key: 'x-karpathy', platform: 'x', account: 'karpathy', name: 'Andrej Karpathy', category: 'ai', tag: 'AI 导师', visible: true, followers_count: 4_549_310 },
    { creator_key: 'aya-fitness', platform: 'instagram', account: 'aya_fitness', name: 'AYA', category: 'fitness', tag: '健身', visible: true, followers_count: 441_796 },
    { creator_key: 'x-unknown', platform: 'x', account: 'unknown', name: 'unknown', category: 'auto', tag: '', visible: true, followers_count: null },
  ]);
  assert.equal(profiles.get('karpathy')?.followers, 4_549_310);
  assert.equal(profiles.get('fitness-aya-fitness')?.followers, 441_796);
  assert.equal(profiles.get('unknown')?.followers, null);
});
