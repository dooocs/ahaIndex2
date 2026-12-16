import assert from 'node:assert/strict';
import test from 'node:test';
import { SHELVES, labGroups, sectionForPath, visibleShelves } from '../src/lib/site.ts';

test('AI 情报 keeps the homepage tab and archive destination', () => {
  const daily = SHELVES.find(s => s.id === 'daily');
  assert.equal(daily.tab, 'AI 情报');
  assert.equal(daily.name, daily.tab);
  assert.equal(daily.tabHref, '/');
  assert.equal(daily.href, '/daily');
});

test('every path lights the tab of its section', () => {
  assert.equal(sectionForPath('/'), 'daily');
  assert.equal(sectionForPath('/daily/2026-10-19'), 'daily');
  assert.equal(sectionForPath('/article/abc'), 'daily');
  assert.equal(sectionForPath('/history'), 'daily');
  assert.equal(sectionForPath('/projects/x'), null);
  for (const path of ['/ai-timeline', '/ai-timeline/', '/ai-timeline/domain/learning/', '/ai-timeline/events/2018-bert/']) {
    assert.equal(sectionForPath(path), null, path);
  }
  assert.equal(sectionForPath('/deals/'), 'deals');
  assert.equal(sectionForPath('/feed'), 'feed');
  assert.equal(sectionForPath('/feed/'), 'feed');
  assert.equal(sectionForPath('/startups/bannerbear'), 'startups');
  assert.equal(sectionForPath('/people'), 'people');
  assert.equal(sectionForPath('/people/sam-altman'), 'people');
  assert.equal(sectionForPath('/blog/post'), 'blog');
  assert.equal(sectionForPath('/subjects/company:xiaomi'), null);
  assert.equal(sectionForPath('/lab'), 'lab');
  assert.equal(sectionForPath('/meet/new'), 'meet');
  assert.equal(sectionForPath('/dream'), 'dream');
  assert.equal(sectionForPath('/dream/app.html'), 'dream');
  assert.equal(sectionForPath('/race'), 'race');
  assert.equal(sectionForPath('/race/app.html'), 'race');
  assert.equal(sectionForPath('/dark-room'), 'dark-room');
  assert.equal(sectionForPath('/dark-room/app.html'), 'dark-room');
});

test('site pages outside a section have no active tab', () => {
  for (const p of ['/about', '/privacy', '/terms', '/login', '/dailyx', '/feeder', '/dreamer', '/racer', '/dark-roomer']) assert.equal(sectionForPath(p), null, p);
});

test('community-only sections are hidden until community is enabled', () => {
  assert.deepEqual(visibleShelves(false).map((s) => s.id), ['daily', 'feed', 'startups', 'people', 'blog', 'deals', 'lab', 'dream', 'race', 'dark-room']);
  assert.deepEqual(visibleShelves(true).map((s) => s.id), SHELVES.filter((s) => !s.hidden).map((s) => s.id));
});

test('the 相亲贴 tab shows only when community is enabled', () => {
  assert.ok(visibleShelves(true).some((s) => s.id === 'meet'));
  assert.ok(!visibleShelves(false).some((s) => s.id === 'meet'));
});

test('hidden sections stay out of navigation even with community enabled', () => {
  assert.ok(visibleShelves(true).every((s) => !s.hidden));
});

test('section ids are unique', () => {
  assert.equal(new Set(SHELVES.map((s) => s.id)).size, SHELVES.length);
});

test('Lab groups published games and shows the community group only when enabled', () => {
  assert.deepEqual(labGroups(visibleShelves(true)).map(g => g.items.map(s => s.id)), [['dream', 'race', 'dark-room'], ['meet']]);
  assert.deepEqual(labGroups(visibleShelves(false)).map(g => g.label), ['游戏']);
});
