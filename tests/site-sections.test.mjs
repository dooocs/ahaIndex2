import assert from 'node:assert/strict';
import test from 'node:test';
import { SHELVES, labGroups, sectionForPath, visibleShelves } from '../src/lib/site.ts';

test('every path lights the tab of its section', () => {
  assert.equal(sectionForPath('/'), 'home');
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

test('navigation focuses on home, startups, deals, people, and blog while retiring AI 日报 from top bar', () => {
  assert.deepEqual(visibleShelves(false).map((s) => s.id), ['home', 'startups', 'deals', 'people', 'blog']);
  assert.deepEqual(visibleShelves(true).map((s) => s.id), ['home', 'startups', 'deals', 'people', 'blog']);
  assert.deepEqual(visibleShelves(true).map((s) => s.tab), ['首页', '创业', '福利', '人物', '博客']);
});

test('hidden sections stay out of navigation even with community enabled while retaining routes', () => {
  assert.ok(visibleShelves(true).every((s) => !s.hidden));
  for (const id of ['daily', 'feed', 'meet', 'lab', 'dream', 'race', 'dark-room', 'white-noise']) {
    assert.ok(!visibleShelves(true).some((s) => s.id === id), id);
  }
  const meet = SHELVES.find((s) => s.id === 'meet');
  assert.equal(meet?.name, '社区');
  assert.equal(meet?.tabHref, '/meet');
  assert.equal(meet?.hidden, true);
});

test('section ids are unique', () => {
  assert.equal(new Set(SHELVES.map((s) => s.id)).size, SHELVES.length);
});

test('Lab directory still groups games and white noise from SHELVES while staying hidden from visibleShelves', () => {
  assert.deepEqual(labGroups(visibleShelves(true)), []);
  assert.deepEqual(labGroups(SHELVES).map(g => g.items.map(s => s.id)), [['dream', 'race', 'dark-room'], ['white-noise']]);
  assert.deepEqual(labGroups(SHELVES).map(g => g.label), ['游戏', '放松']);
});
