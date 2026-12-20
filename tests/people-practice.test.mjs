import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { accountAvatar } from '../src/lib/people-account-avatars.ts';
import test from 'node:test';
import { directoryCards, featuredCards, lighthouseCards } from '../src/lib/people-home.ts';
import { directoryEditorial, LIGHTHOUSE_ORDER } from '../src/lib/people-editorial.ts';
import { practiceHighlight, reviewedHighlights } from '../src/lib/people-highlights.ts';
import { rowsFromSnapshots } from '../src/lib/people-snapshots.ts';
import { peopleFromRows, PRACTICE_GROUPS, practiceText } from '../src/lib/people.ts';

const snapshot = (i) => ({
  person_id: String(i), slug: 'profile-' + i, synced_at: '2026-12-15',
  payload: {
    person: {
      name: '作者' + i, role: '撰稿人', featured_rank: i, added_at: '2026-12-15',
      person_group: PRACTICE_GROUPS[i % PRACTICE_GROUPS.length],
      take_text: '下班后如何写作？\n\n先试写一段。',
      sources: [{ title: '公开访谈', url: 'https://example.org/story' }],
    },
    achievements: [{ period: '起点', text: '业余写作。' }, { period: '实践', text: '发表文章。' }],
  },
});
function read(snapshots, warn = assert.fail) {
  const { people: rows, profiles } = rowsFromSnapshots(snapshots);
  const people = peopleFromRows(rows, profiles, warn);
  const slugs = new Set(people.map(p => p.slug));
  return { people, cards: directoryCards(featuredCards(snapshots, slug => slugs.has(slug)), people) };
}

test('a full directory keeps rank, real sources and the owner portrait without a static portrait list', () => {
  const snapshots = Array.from({ length: 100 }, (_, i) => snapshot(i + 1));
  snapshots[0].payload.person.avatar_url = 'https://www.amazingindex.com/media/me.jpg';
  const { people, cards } = read(snapshots.reverse());
  assert.equal(cards.length, 100);
  assert.equal(cards[0].cover, 'https://www.amazingindex.com/media/me.jpg');
  assert.equal(cards[1].cover, '');
  assert.equal(cards[99].slug, 'profile-100');
  assert.equal(cards[0].reason, '下班后如何写作？');
  assert.equal(new Set(cards.map(c => c.category)).size, 6);
  assert.deepEqual(people[0].sources, snapshots[0].payload.person.sources);
  assert.deepEqual(practiceText('题目\r\n\r\n试一试'), ['题目', '试一试']);
});

test('reject incomplete or unsafe profiles without affecting a valid neighbour', () => {
  const data = [1, 2, 3, 4, 5, 6].map(snapshot);
  data[0].payload.person.sources = [];
  data[1].payload.person.sources[0].url = 'javascript:alert(1)';
  data[2].payload.achievements.pop();
  data[3].payload.person.take_text = '没有行动建议';
  data[4].payload.person.sources[0].url = 'https://???';
  const warnings = [];
  const { cards } = read(data, (warning) => warnings.push(warning));
  assert.equal(warnings.length, 5);
  assert.deepEqual(cards.map(c => c.slug), ['profile-6']);
});

test('reviewed account pictures follow slugs and leave manual photo edits untouched', () => {
  const account = { ...snapshot(2), slug: 'kookybread' };
  const unrelated = snapshot(1);
  unrelated.payload.person.name = account.payload.person.name = 'KookyBread';
  const { cards } = read([account, unrelated]);
  assert.equal(cards[0].cover, '');
  assert.equal(cards[1].cover, '/people/avatars/kookybread.webp');
  assert.equal(cards[1].avatar, null);
  const manual = 'https://www.amazingindex.com/media/uploaded.jpg';
  account.payload.person.avatar_url = manual;
  const [edited] = read([account]).cards;
  assert.equal(edited.avatar, manual);
  assert.equal(edited.cover, manual);
});

test('all bundled account pictures have a source and unapproved profiles keep initials', () => {
  const files = readdirSync(new URL('../public/people/avatars/', import.meta.url));
  for (const file of files) {
    const avatar = accountAvatar(file.replace(/\.webp$/, ''));
    assert.equal(avatar?.src, '/people/avatars/' + file);
    assert.equal(new URL(avatar.source).protocol, 'https:');
    assert.ok(avatar.credit.trim());
  }
  assert.equal(accountAvatar('kookybread', 'https://www.amazingindex.com/media/uploaded.jpg'), null);
  assert.equal(accountAvatar('unknown-person'), null);
});

test('a directory summary and facts follow the reviewed profile, not the rank', () => {
  const profile = snapshot(2);
  profile.slug = 'huanxi-run';
  const headline = '每天通勤八十分钟，带娃的程序员怎样一年跑完一千公里？';
  profile.payload.person.take_text = headline + '\n\n可以试试。';
  profile.payload.achievements = [
    { period: '起点', text: '欢喜往返通勤约八十分钟，家里还有年幼的女儿。一度连续三年几乎没有运动，直到 2022 年 2 月重新开始跑步，当年累计跑了一千公里。' },
    { period: '实践', text: '复盘这一年时，欢喜先讨论怎样选一项容易开始的运动、怎样把动机写下来，再谈如何制订个人计划。' },
  ];
  const { cards } = read([profile, snapshot(1)]);
  assert.equal(cards[0].highlight, undefined);
  assert.equal(cards[1].reason, headline);
  assert.match(cards[1].highlight.summary, /重新开始跑步/);
  assert.deepEqual(cards[1].highlight.facts, [
    ['每天通勤', '约 80 分钟'], ['复跑', '2022.02'], ['当年跑量', '1,000 公里'],
  ]);
  const record = profile.payload.achievements;
  assert.equal(practiceHighlight('huanxi-run', '更新后的标题', record), undefined);
  assert.equal(practiceHighlight('another-runner', headline, record), undefined);
  record[0].text = '更正后的跑量。';
  const [updated] = read([profile]).cards;
  assert.equal(updated.highlight, undefined);
  assert.equal(updated.reason, headline);
});

test('each reviewed card has two or three distinct, nonempty facts', () => {
  assert.ok(reviewedHighlights.size);
  for (const [slug, card] of reviewedHighlights) {
    assert.ok(card.summary.trim(), slug);
    assert.ok([2, 3].includes(card.facts.length), slug);
    assert.equal(new Set(card.facts.map(([label]) => label)).size, card.facts.length, slug);
    for (const [label, value] of card.facts) assert.ok(label.trim() && value.trim(), slug);
  }
});

test('delivery amounts are gross receipts and the averages use the stated days and orders', () => {
  const { summary, facts } = reviewedHighlights.get('yuesite-putong');
  assert.match(summary, /20 天跑了 56 单.*自述.*未扣电费和车损/);
  assert.deepEqual(facts, [
    ['累计流水', '2,627 元'], ['日均流水', (2627 / 20).toFixed(2) + ' 元'],
    ['单均流水', '约 ' + (2627 / 56).toFixed(2) + ' 元'],
  ]);
});

test('lighthouseCards orders life-grid benchmarks, prefers career facts over age, and uses reachable portraits', () => {
  const makeGrid = (slug, nameZh, eventsCount, extraFacts = []) => ({
    slug, name: slug, nameZh, role: `${nameZh}简介`, group: '掌舵人', nickname: null,
    avatarUrl: null, xHandle: null, fields: [], take: `${nameZh}的第一句话。第二句话。`,
    takeUpdatedAt: null, lifeText: '', updatedAt: null, featuredRank: null,
    labels: [], achievements: [], rows: [], lanes: 1, dimensions: [], valences: [], hasEstimate: false,
    arcs: Array.from({ length: 3 }, (_, i) => ({ id: `a${i}` })),
    events: Array.from({ length: eventsCount }, (_, i) => ({ id: `e${i}` })),
    facts: [{ value: '57岁', label: '今年' }, ...extraFacts, { value: String(eventsCount), label: '个事件' }],
  });
  const cards = lighthouseCards([
    makeGrid('xu-xiake', '徐霞客', 28, [{ value: '30年', label: '考察' }]),
    makeGrid('lei-jun', '雷军', 43, [{ value: '16年+', label: '小米' }, { value: '16年', label: '金山' }]),
    makeGrid('new-benchmark', '新灯塔', 15, []),
  ]);
  assert.deepEqual(cards.map(c => c.slug), ['lei-jun', 'xu-xiake', 'new-benchmark']);
  assert.deepEqual(cards[0].facts.map(f => f.label), ['小米', '金山', '收录事件']);
  assert.equal(cards[0].facts[2].value, '43 个');
  assert.deepEqual(cards[2].facts.map(f => f.label), ['人生主线', '收录事件']);
  assert.equal(cards[2].reason, '新灯塔的第一句话。');
  for (const slug of LIGHTHOUSE_ORDER) {
    const portrait = directoryEditorial[slug]?.portrait.src;
    assert.ok(portrait, `missing editorial portrait for ${slug}`);
    if (portrait.startsWith('/')) {
      assert.ok(existsSync(new URL('../public' + portrait, import.meta.url)), `missing local portrait ${portrait}`);
    } else {
      assert.match(portrait, /^https:\/\/spb-/, `portrait for ${slug} must not rely on external wikimedia host`);
    }
  }
});
