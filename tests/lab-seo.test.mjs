import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { STATIC_PATHS, getPagesSitemapEntries } from '../src/lib/sitemap.ts';
import { WHITE_NOISE_PATHS, trackList } from '../src/lib/white-noise-tracks.ts';

const readRepoFile = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('sitemap includes /lab and all indexable Lab projects (including /meet) while excluding auth and bare shell routes', () => {
  const expectedLabPaths = [
    '/lab',
    '/dream',
    '/race',
    '/race/multiplayer',
    '/dark-room',
    '/white-noise',
    ...WHITE_NOISE_PATHS,
    '/meet',
  ];
  for (const p of expectedLabPaths) {
    assert.ok(STATIC_PATHS.includes(p), `expected ${p} in STATIC_PATHS`);
  }
  for (const excluded of ['/meet/new', '/meet/post', '/meet/review', '/login', '/account']) {
    assert.ok(!STATIC_PATHS.includes(excluded), `${excluded} must stay out of STATIC_PATHS`);
  }

  const urls = getPagesSitemapEntries([], []).map((entry) => entry.url);
  assert.ok(urls.includes('https://www.amazingindex.com/meet'));
  assert.ok(urls.includes('https://www.amazingindex.com/race/multiplayer'));
});

test('white-noise tracks carry distinct summaries, ISO-8601 durations, and truthful upload timestamps for VideoObject schema', () => {
  const summaries = new Set();
  for (const track of trackList) {
    assert.match(track.isoDuration, /^PT(?:\d+H)?(?:\d+M)?(?:\d+S)?$/);
    assert.ok(Number.isFinite(Date.parse(track.uploadedAt)), `invalid uploadedAt on ${track.slug}`);
    assert.ok(track.summary.length >= 20, `summary too short on ${track.slug}`);
    summaries.add(track.summary);
  }
  assert.equal(summaries.size, trackList.length, 'each white-noise track must have a distinct summary');
});

test('Lab templates enforce clean <head> schemas, OG image dimensions, data-nosnippet, and community indexing boundaries', () => {
  const baseLayout = readRepoFile('src/layouts/BaseLayout.astro');
  assert.doesNotMatch(baseLayout, /\?q=\{search_term_string\}/, 'dead homepage SearchAction must not be emitted');
  assert.match(baseLayout, /og:image:width/);
  assert.match(baseLayout, /twitter:image:alt/);

  const gameLayout = readRepoFile('src/layouts/GameLayout.astro');
  assert.match(gameLayout, /'@type': 'VideoGame'/);
  assert.match(gameLayout, /'@type': 'BreadcrumbList'/);
  assert.match(gameLayout, /applicationCategory: 'Game'/);

  for (const gameFile of [
    'src/pages/dream.astro',
    'src/pages/race.astro',
    'src/pages/race/multiplayer.astro',
    'src/pages/dark-room.astro',
  ]) {
    const src = readRepoFile(gameFile);
    assert.match(src, /playMode="/, `${gameFile} must declare playMode`);
    assert.match(src, /cover=\{/, `${gameFile} must provide a dedicated cover image for OG & VideoGame schema`);
  }

  const darkRoom = readRepoFile('src/pages/dark-room.astro');
  assert.match(darkRoom, /class="dark-room-cloud"[^>]*data-nosnippet/);
  assert.match(darkRoom, /id="dark-room-start-note"[^>]*data-nosnippet/);

  const whiteNoise = readRepoFile('src/components/WhiteNoiseRoom.astro');
  assert.match(whiteNoise, /'@type': 'VideoObject'/);
  assert.match(whiteNoise, /'@type': 'BreadcrumbList'/);
  assert.match(whiteNoise, /data-track-heading/);

  const communityLayout = readRepoFile('src/layouts/CommunityLayout.astro');
  assert.match(communityLayout, /noindex = true/, 'CommunityLayout must default to noindex=true for login/account/editor routes');
  assert.match(communityLayout, /replace\(\/\\\/\$\/, ''\)/, 'CommunityLayout canonical must strip trailing slashes');

  const meetIndex = readRepoFile('src/pages/meet/index.astro');
  assert.match(meetIndex, /noindex=\{false\}/);
  assert.match(meetIndex, /data-nosnippet/);

  const meetPost = readRepoFile('src/pages/meet/post.astro');
  assert.match(meetPost, /noindex=\{false\}/);
  assert.match(meetPost, /data-nosnippet/);

  for (const privateRoute of [
    'src/pages/meet/new.astro',
    'src/pages/login.astro',
    'src/pages/account.astro',
    'src/pages/auth/callback.astro',
  ]) {
    assert.doesNotMatch(readRepoFile(privateRoute), /noindex=\{false\}/, `${privateRoute} must remain noindex`);
  }

  const communityScript = readRepoFile('src/scripts/community.ts');
  assert.match(communityScript, /DiscussionForumPosting/);
  assert.match(communityScript, /setRobotsMeta\('noindex'\)/);
});
