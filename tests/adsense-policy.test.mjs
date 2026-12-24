import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADSENSE_CLIENT,
  ADSENSE_SCRIPT_SRC,
  containsAdsenseScript,
  htmlHasNoindex,
  isAdsenseAllowedPath,
  normalizeAdsensePath,
  routeFromDistFile,
  shouldLoadAdsense,
} from '../src/lib/adsense.mjs';

test('allowlists only editorial publisher-content routes for AdSense', () => {
  const allowed = [
    '/',
    '/startups',
    '/startups/',
    '/startups/klipy-ai',
    '/startups/founders/luke-thomas',
    '/deals',
    '/deals/',
    '/people',
    '/people/alex-hu-weplate',
    '/blog',
    '/blog/2026/us-apple-gift-card-guide',
    '/blog/2026/rsinfer-hot-reload-llm-engine/',
    '/article/ed5f315105059f6ef9cded5d4d58943c',
  ];
  for (const route of allowed) {
    assert.equal(isAdsenseAllowedPath(route), true, `expected allowed: ${route}`);
    assert.equal(shouldLoadAdsense(route), true, `expected load allowed: ${route}`);
  }
});

test('denies AdSense on error, auth, account, shell, legal, hidden, tool, and game routes', () => {
  const denied = [
    '/404',
    '/404.html',
    '/500',
    '/login',
    '/auth/callback',
    '/account',
    '/membership',
    '/meet',
    '/meet/new',
    '/meet/post',
    '/meet/review',
    '/blog/edit',
    '/blog/post',
    '/history',
    '/shell/daily-year',
    '/shell/daily-month',
    '/daily',
    '/daily/2026-10',
    '/daily/2026-10-07',
    '/feed',
    '/feed/history/0',
    '/subjects',
    '/subjects/company:openai',
    '/lab',
    '/dream',
    '/dream/app.html',
    '/race',
    '/race/multiplayer',
    '/race/app.html',
    '/dark-room',
    '/dark-room/app.html',
    '/white-noise',
    '/white-noise/fireplace',
    '/white-noise/kirin-camp-rain',
    '/about',
    '/contact',
    '/privacy',
    '/terms',
    '/future-unapproved-tool',
    '/startups/founders',
    '/blog/drafts/foo',
  ];
  for (const route of denied) {
    assert.equal(isAdsenseAllowedPath(route), false, `expected denied: ${route}`);
    assert.equal(shouldLoadAdsense(route), false, `expected no AdSense: ${route}`);
  }
});

test('never loads AdSense on noindex pages or explicit ads=false opt-out even on content routes', () => {
  for (const route of ['/', '/blog/2026/us-apple-gift-card-guide', '/people/unwritten', '/startups/founders/thin']) {
    assert.equal(shouldLoadAdsense(route, { noindex: true }), false, `noindex must block AdSense on ${route}`);
    assert.equal(shouldLoadAdsense(route, { ads: false }), false, `ads=false must block AdSense on ${route}`);
  }
});

test('path normalization, dist route mapping, and HTML detectors handle edge cases', () => {
  assert.equal(normalizeAdsensePath('/Blog/2026/My-Post/?ref=1#top'), '/blog/2026/my-post');
  assert.equal(routeFromDistFile('index.html'), '/');
  assert.equal(routeFromDistFile('404.html'), '/404');
  assert.equal(routeFromDistFile('white-noise/fireplace/index.html'), '/white-noise/fireplace');
  assert.equal(routeFromDistFile('dream/app.html'), '/dream/app.html');

  assert.equal(containsAdsenseScript(`<script src="${ADSENSE_SCRIPT_SRC}"></script>`), true);
  assert.equal(containsAdsenseScript(`<ins class="adsbygoogle" data-ad-client="${ADSENSE_CLIENT}"></ins>`), true);
  assert.equal(containsAdsenseScript('<script src="/assets/app.js"></script>'), false);

  assert.equal(htmlHasNoindex('<meta name="robots" content="noindex, nofollow" />'), true);
  assert.equal(htmlHasNoindex('<meta content="NOINDEX" name="ROBOTS">'), true);
  assert.equal(htmlHasNoindex('<meta name="robots" content="index, follow">'), false);
  assert.equal(htmlHasNoindex('<meta name="description" content="noindex mentioned in prose">'), false);
});
