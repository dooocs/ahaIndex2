import assert from 'node:assert/strict';
import test from 'node:test';
import { SHELVES, labGroups, sectionForPath, visibleShelves } from '../src/lib/site.ts';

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

test('community-only sections are hidden until community is enabled', () => {
  assert.deepEqual(visibleShelves(false).map((s) => s.id), ['daily', 'feed', 'startups', 'people', 'blog', 'deals', 'lab', 'dream', 'race', 'dark-room', 'white-noise']);
  assert.deepEqual(visibleShelves(true).map((s) => s.id), SHELVES.filter((s) => !s.hidden).map((s) => s.id));
});

test('the 社区 tab sits after 动态 and shows only when community is enabled', () => {
  const enabledTabs = visibleShelves(true).filter((s) => !s.labGroup);
  assert.deepEqual(enabledTabs.map((s) => s.id), ['daily', 'feed', 'meet', 'startups', 'people', 'blog', 'deals', 'lab']);
  assert.deepEqual(enabledTabs.map((s) => s.tab), ['AI 日报', '动态', '社区', '创业', '人物', '博客', '福利', '实验室']);
  const meet = enabledTabs.find((s) => s.id === 'meet');
  assert.equal(meet?.name, '社区');
  assert.equal(meet?.tabHref, '/meet');
  assert.ok(!visibleShelves(false).some((s) => s.id === 'meet'));
});

test('hidden sections stay out of navigation even with community enabled', () => {
  assert.ok(visibleShelves(true).every((s) => !s.hidden));
});

test('section ids are unique', () => {
  assert.equal(new Set(SHELVES.map((s) => s.id)).size, SHELVES.length);
});

test('Lab lists games and white noise, without community', () => {
  assert.deepEqual(labGroups(visibleShelves(true)).map(g => g.items.map(s => s.id)), [['dream', 'race', 'dark-room'], ['white-noise']]);
  assert.deepEqual(labGroups(visibleShelves(true)).map(g => g.label), ['游戏', '放松']);
  assert.deepEqual(labGroups(visibleShelves(false)).map(g => g.label), ['游戏', '放松']);
});
