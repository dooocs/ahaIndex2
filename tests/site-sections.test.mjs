import assert from 'node:assert/strict';
import test from 'node:test';
import { SHELVES, labGroups, sectionForPath, visibleShelves } from '../src/lib/site.ts';

test('every path lights the tab of its section', () => {
  assert.equal(sectionForPath('/'), 'daily');
  assert.equal(sectionForPath('/daily/2026-10-19'), null);
  assert.equal(sectionForPath('/article/abc'), 'daily');
  assert.equal(sectionForPath('/history'), null);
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
  assert.equal(sectionForPath('/blog/2026/interesting-websites'), 'blog');
  assert.equal(sectionForPath('/subjects/company:xiaomi'), null);
  assert.equal(sectionForPath('/lab'), 'lab');
  assert.equal(sectionForPath('/white-noise/'), 'white-noise');
  assert.equal(sectionForPath('/white-noise/fireplace'), 'white-noise');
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

test('navigation shows 每周情报, startups, deals, people, blog, and lab tabs', () => {
  const topTabs = (community) => visibleShelves(community).filter((s) => !s.labGroup);
  assert.deepEqual(topTabs(false).map((s) => s.id), ['daily', 'startups', 'deals', 'people', 'blog', 'lab']);
  assert.deepEqual(topTabs(true).map((s) => s.id), ['daily', 'startups', 'deals', 'people', 'blog', 'lab']);
  assert.deepEqual(topTabs(true).map((s) => s.tab), ['每周情报', '项目', '福利', '人物', '博客', '实验室']);
  assert.equal(topTabs(true)[0].tabHref, '/');
});

test('hidden sections stay out of navigation while community广场 lives under Lab when enabled', () => {
  assert.ok(visibleShelves(true).every((s) => !s.hidden));
  assert.ok(!visibleShelves(true).some((s) => s.id === 'feed'));
  assert.ok(!visibleShelves(false).some((s) => s.id === 'meet'));
  const meet = visibleShelves(true).find((s) => s.id === 'meet');
  assert.equal(meet?.name, '社区广场');
  assert.equal(meet?.tab, '社区广场');
  assert.equal(meet?.labGroup, '社区');
  assert.equal(meet?.tabHref, '/meet');
});

test('section ids are unique', () => {
  assert.equal(new Set(SHELVES.map((s) => s.id)).size, SHELVES.length);
});

test('Lab directory groups games, white noise, and community广场 when community is enabled', () => {
  assert.deepEqual(labGroups(visibleShelves(false)).map(g => g.items.map(s => s.id)), [['dream', 'race', 'dark-room'], ['white-noise']]);
  assert.deepEqual(labGroups(visibleShelves(false)).map(g => g.label), ['游戏', '放松']);
  assert.deepEqual(labGroups(visibleShelves(true)).map(g => g.items.map(s => s.id)), [['dream', 'race', 'dark-room'], ['white-noise'], ['meet']]);
  assert.deepEqual(labGroups(SHELVES).map(g => g.items.map(s => s.id)), [['dream', 'race', 'dark-room'], ['white-noise'], ['meet']]);
  assert.deepEqual(labGroups(SHELVES).map(g => g.label), ['游戏', '放松', '社区']);
});
