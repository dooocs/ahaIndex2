import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { accountAvatar } from '../src/lib/people-account-avatars.ts';
import test from 'node:test';
import { directoryCards, featuredCards } from '../src/lib/people-home.ts';
import { practiceHighlight } from '../src/lib/people-highlights.ts';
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

test('a directory highlight never masks a new headline or moves to another person', () => {
  const headline = '每天通勤八十分钟，带娃的程序员怎样一年跑完一千公里？';
  assert.deepEqual(practiceHighlight('huanxi-run', headline), [
    '每天通勤约 80 分钟，', '带娃之余一年跑了 1,000 公里',
  ]);
  assert.deepEqual(practiceHighlight('huanxi-run', '更新后的标题'), ['更新后的标题']);
  assert.deepEqual(practiceHighlight('another-runner', headline), [headline]);
});
