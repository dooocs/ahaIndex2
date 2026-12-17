import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getItemsByDate } from '../src/lib/queries.ts';
import { appleGiftCard } from '../src/data/articles/apple-gift-card.ts';
import { perfectPixel } from '../src/data/articles/guides.ts';
import { checkSheet } from '../src/lib/perfectpixel.js';

const assets = name => readFileSync(new URL('../public/guides/perfectpixel/' + name, import.meta.url));
const sample = () => JSON.parse(assets('courier-manifest.json').toString());
const check = (data) => checkSheet(data, 768, 1024, 'courier-sprite-sheet.png');

test('only existing published entries receive edited copy, preserving IDs and surrounding stories', async () => {
  const data = [perfectPixel.id, appleGiftCard.id, 'ordinary'].map(processed_item_id => ({
    processed_item_id, snapshot_date: '2026-06-16', original_url: 'https://example.com/', processed_title: 'old',
  }));
  const db = {
    from() { return this; }, select() { return this; }, eq() { return this; }, order() { return this; },
    async range() { return { data }; },
  };
  for (const details of [false, true]) {
    const items = await getItemsByDate(db, '2026-06-16', details);
    assert.deepEqual(items.map(row => row.processed_item_id), data.map(row => row.processed_item_id));
    assert.equal(items[0].processed_title, perfectPixel.title);
    assert.equal(items[0].original_url, '');
    assert.equal(items[1].processed_title, appleGiftCard.title);
    assert.equal(items[2], data[2]);
  }
  assert.equal(data[0].processed_title, 'old');
});

test('both demo sheets match the 48 slice manifest', () => {
  const { clips, notes, total } = check(sample());
  assert.deepEqual(notes, []);
  assert.equal(total, 48);
  assert.equal(clips.length, 8);
  assert.ok(clips.every(c => c.fps === 10 && c.rects.length === 6));
  for (const name of ['courier-mirror.png', 'courier-sprite-sheet.png']) {
    const png = assets(name);
    assert.equal(png.readUInt32BE(16), 768);
    assert.equal(png.readUInt32BE(20), 1024);
  }
});

test('local inspection skips out-of-bounds clips and reports missing diagonals and malformed metadata', () => {
  const data = sample();
  delete data.animations['walk-south-east'];
  data.animations['walk-north'].rects[1].x = 765;
  data.animations['walk-east'].fps = 0;
  data.animations['walk-west'].loop = false;
  const { total, notes } = check(data);
  assert.equal(total, 36);
  for (const clue of ['右下', '超出图集', '帧率', '循环']) assert.ok(notes.some(n => n.includes(clue)));
  assert.throws(() => check({ frames: [] }), /manifest/);
  assert.throws(() => check({ sheet: {}, animations: { walk: {} } }), /方向后缀/);
});
