import assert from 'node:assert/strict';
import test from 'node:test';
import { WHITE_NOISE_PATHS, trackList, whiteNoisePath } from '../src/lib/white-noise-tracks.ts';

test('white-noise tracks have unique kebab-case slugs and per-video paths', () => {
  const slugs = trackList.map((track) => track.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const slug of slugs) {
    assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(whiteNoisePath(slug), `/white-noise/${slug}`);
  }
  assert.deepEqual(WHITE_NOISE_PATHS, slugs.map((slug) => `/white-noise/${slug}`).sort());
});
