import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blank,
  snapshot,
  readAlbum,
  rewindTo,
  fundsAt29,
  remaining,
  canKeepBoth,
  locationOf,
} from '../public/dream/js/nanfeng/model.js';

const finished = { phase: 9, roll: 'class', plant: true, route: 'duo', seen: 7, date: false, fair: false };

test('keeping two businesses requires the class order and the existing plant', () => {
  assert.equal(fundsAt29(finished), 9);
  assert.equal(remaining(finished), 0);
  const withoutOrder = { ...finished, roll: 'lin' };
  assert.equal(fundsAt29(withoutOrder), 7);
  assert.equal(canKeepBoth(withoutOrder), false);
  assert.throws(() => remaining(withoutOrder), /Unavailable/);
  assert.equal(remaining({ ...withoutOrder, route: 'studio' }), 0);
  assert.equal(remaining({ ...withoutOrder, route: 'lab' }), 5);
  const freelance = { ...finished, plant: false };
  assert.equal(fundsAt29(freelance), 12);
  assert.equal(canKeepBoth(freelance), false);
  assert.equal(remaining({ ...freelance, route: 'studio' }), 3);
});

test('all 26 decision histories can be saved, replayed and reopened without duplicate prints', () => {
  let album = readAlbum(null);
  for (const roll of ['lin', 'class']) {
    for (const plant of [false, true]) {
      for (const date of roll === 'lin' ? [true, false] : [false]) {
        const routes = roll === 'class' && plant ? ['duo', 'studio', 'lab'] : ['studio', 'lab'];
        for (const route of routes) {
          for (const fair of [true, false]) {
            const life = { phase: 9, roll, plant, date, route, seen: 7, fair };
            assert.ok(remaining(life) >= 0);
            album = snapshot(life, album.photos);
            assert.deepEqual(readAlbum(JSON.stringify(album)), album);
            for (const phase of [9, 10, 11]) assert.deepEqual(snapshot({ ...life, phase }, album.photos), album);
          }
        }
      }
    }
  }
  assert.equal(album.photos.length, 26);
});

test('rewind keeps earlier choices and the album, and restores the corresponding street marker', () => {
  const end = { ...finished, roll: 'lin', date: true, route: 'lab' };
  const { photos } = snapshot(end, []);
  const points = [
    [18, blank(), 'school'],
    [26, { ...blank(), phase: 3, roll: 'lin' }, 'factory'],
    [29, { ...blank(), phase: 4, roll: 'lin', plant: true }, 'store'],
    [40, { ...end, phase: 7, fair: true }, 'factory'],
  ];
  for (const [age, expected, site] of points) {
    const save = snapshot(rewindTo(end, age), photos);
    assert.deepEqual(save.current, expected);
    assert.equal(locationOf(save.current), site);
    assert.deepEqual(save.photos, [end]);
  }
  assert.equal(locationOf(rewindTo(finished, 40)), 'studio');
});

test('a half-searched store survives reload and malformed saves cannot unlock an ending', () => {
  const inStore = { ...blank(), phase: 5, seen: 2, roll: 'lin', date: true };
  assert.deepEqual(readAlbum(JSON.stringify(snapshot(inStore, []))).current, inStore);
  assert.deepEqual(readAlbum('{').current, blank());
  for (const bad of [{ phase: 10 }, { date: true }, { plant: false }, { route: 'unknown' }, { seen: 6 }]) {
    const invalid = { ...finished, ...bad };
    assert.deepEqual(readAlbum(JSON.stringify({ current: invalid, photos: [invalid, finished, finished] })), {
      current: blank(),
      photos: [finished],
    });
  }
});
