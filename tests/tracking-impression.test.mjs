import { test, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { CONSOLIDATED_ORIGIN } from '../src/lib/consolidated-supabase.ts';
import { analyticsEnabled, trackSiteEvent } from '../src/lib/site-analytics.ts';

// Minimal DOM / IntersectionObserver fakes, installed before tracking.ts loads.
const listeners = {};
let observerCallback;
let cards = [];
const fetchCalls = [];
const publicKey = 'sb_publishable_tracking_fixture';
let trackingKey = publicKey;
let clock = 0;
let analyticsDisabled = false;
let communityView = '';
const gaCalls = [];
const store = new Map();

function makeCard(itemId) {
  return { dataset: { itemId, snapshotDate: '2026-10-13', trackImpression: 'true' } };
}

globalThis.document = {
  visibilityState: 'visible',
  cookie: '',
  referrer: 'https://external.example/article?private=1',
  addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
  querySelector(selector) {
    if (selector.includes('data-analytics-disabled') && analyticsDisabled) return {};
    if (communityView && selector.includes(`[data-view="${communityView}"]`)) return {};
    if (selector === 'meta[name="aha-supabase-tracking-origin"]') return { content: CONSOLIDATED_ORIGIN };
    if (selector === 'meta[name="aha-supabase-tracking-key"]' && trackingKey) return { content: trackingKey };
    return null;
  },
  querySelectorAll() { return cards; },
};
globalThis.window = globalThis;
window.addEventListener = document.addEventListener;
Object.defineProperty(window, 'sessionStorage', { configurable: true, value: {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
} });
window.gtag = (...args) => gaCalls.push(args);
globalThis.HTMLInputElement = class {
  dataset = { siteSearch: 'startups' };
  isConnected = true;
  value = '';
  hasAttribute(name) { return name === 'data-site-search'; }
};
globalThis.IntersectionObserver = class {
  constructor(cb) { observerCallback = cb; this.observed = new Set(); }
  observe(el) { this.observed.add(el); }
  unobserve(el) { this.observed.delete(el); }
  disconnect() { this.observed.clear(); }
};
globalThis.fetch = (url, opts) => {
  fetchCalls.push({ ...JSON.parse(opts.body), url, headers: opts.headers });
  return Promise.resolve();
};
if (!globalThis.crypto?.randomUUID) globalThis.crypto = { randomUUID: () => 'uid-test' };

mock.timers.enable({ apis: ['setTimeout'] });
mock.method(performance, 'now', () => clock);
await import('../src/scripts/tracking.ts');

const fire = (type, args = {}) => (listeners[type] || []).forEach((fn) => fn({ type, ...args }));
const advance = (ms) => { clock += ms; mock.timers.tick(ms); };
function visit(path, disabled = false) {
  fire('astro:before-swap');
  globalThis.location = new URL(path, 'https://www.amazingindex.com');
  analyticsDisabled = disabled;
  fire('astro:page-load');
}
const intersect = (el, visible) =>
  observerCallback([{ target: el, isIntersecting: visible, intersectionRatio: visible ? 1 : 0 }]);
const impressions = () => fetchCalls.filter((c) => c.event_type === 'impression').map((c) => c.item_id);

let n = 0;
beforeEach(() => {
  fire('pagehide');
  fetchCalls.length = 0;
  gaCalls.length = 0;
  clock = 0;
  analyticsDisabled = false;
  communityView = '';
  store.set('aha_site_session_v1', JSON.stringify({ id: crypto.randomUUID(), visibleMs: 0, visibleSent: false }));
  trackingKey = publicKey;
  globalThis.location = new URL('https://www.amazingindex.com/?utm_source=test&utm_medium=referral');
  document.visibilityState = 'visible';
  cards = [makeCard(`item-${++n}`)];
  fire('astro:page-load');
});

test('records an impression after 5s of continuous visibility', () => {
  intersect(cards[0], true);
  mock.timers.tick(4999);
  assert.deepEqual(impressions(), []);
  mock.timers.tick(1);
  assert.deepEqual(impressions(), [cards[0].dataset.itemId]);
  const impression = fetchCalls.find(event => event.event_type === 'impression');
  assert.equal(impression.url, CONSOLIDATED_ORIGIN + '/rest/v1/user_events');
  assert.equal(impression.headers.apikey, publicKey);
  assert.equal(impression.headers.Authorization, undefined);
});

test('an unconfigured tracking destination sends no events', () => {
  trackingKey = '';
  fetchCalls.length = 0;
  visit('/daily');
  intersect(cards[0], true);
  mock.timers.tick(5000);
  assert.deepEqual(fetchCalls, []);
});

test('leaving the viewport before 5s cancels the impression', () => {
  intersect(cards[0], true);
  mock.timers.tick(3000);
  intersect(cards[0], false);
  mock.timers.tick(10000);
  assert.deepEqual(impressions(), []);
});

test('dwell restarts from zero after the card comes back', () => {
  intersect(cards[0], true);
  mock.timers.tick(4000);
  intersect(cards[0], false);
  intersect(cards[0], true);
  mock.timers.tick(4000);
  assert.deepEqual(impressions(), []);
  mock.timers.tick(1000);
  assert.deepEqual(impressions(), [cards[0].dataset.itemId]);
});

test('hiding the tab cancels, and returning restarts the dwell', () => {
  intersect(cards[0], true);
  mock.timers.tick(3000);
  document.visibilityState = 'hidden';
  fire('visibilitychange');
  mock.timers.tick(10000);
  assert.deepEqual(impressions(), []);
  document.visibilityState = 'visible';
  fire('visibilitychange');
  mock.timers.tick(5000);
  assert.deepEqual(impressions(), [cards[0].dataset.itemId]);
});

test('an item is recorded at most once', () => {
  const card = cards[0];
  intersect(card, true);
  mock.timers.tick(5000);
  intersect(card, false);
  intersect(card, true);
  mock.timers.tick(5000);
  assert.deepEqual(impressions(), [card.dataset.itemId]);
});

const visibleEvents = () => gaCalls.filter(([, name]) => name === 'ai_visible_15s');

test('an early timer at 14,999ms schedules the missing millisecond and sends once', () => {
  clock += 14_999;
  mock.timers.tick(15_000);
  assert.equal(visibleEvents().length, 0);
  advance(1);
  assert.equal(visibleEvents().length, 1);
  visit('/daily');
  advance(20_000);
  assert.equal(visibleEvents().length, 1);
});

test('visible time survives navigation, excludes hidden/private time and resumes from bfcache', () => {
  advance(5_000);
  visit('/daily');
  advance(3_000);
  document.visibilityState = 'hidden';
  fire('visibilitychange');
  advance(60_000);
  document.visibilityState = 'visible';
  fire('visibilitychange');
  advance(1_000);
  visit('/account', true);
  advance(45_000);
  fire('input', { target: new HTMLInputElement() });
  trackSiteEvent('membership_cta_click');
  assert.equal(fetchCalls.some(event => event.path === '/account'), false);
  visit('/about');
  advance(2_000);
  fire('pagehide');
  advance(20_000);
  fire('pageshow', { persisted: true });
  advance(3_999);
  assert.equal(visibleEvents().length, 0);
  advance(1);
  assert.equal(visibleEvents().length, 1);
});

test('one page view per navigation uses distinct site and article destinations and a stable session', () => {
  fire('astro:page-load');
  assert.equal(fetchCalls.length, 1);
  const first = fetchCalls[0];
  assert.equal(first.event_type, 'page_view');
  assert.equal(first.url, CONSOLIDATED_ORIGIN + '/rest/v1/site_events');
  assert.equal(first.utm_source, 'test');
  assert.equal(first.utm_medium, 'referral');
  assert.equal(first.path, '/');
  assert.equal(first.referrer, 'https://external.example');
  visit('/startups');
  fire('astro:page-load');
  assert.equal(fetchCalls.length, 2);
  assert.equal(fetchCalls[1].referrer, 'https://www.amazingindex.com/');
  assert.equal(fetchCalls[1].session_id, first.session_id);
  assert.equal(fetchCalls[1].uid, first.uid);
  intersect(cards[0], true);
  advance(5000);
  assert.equal(fetchCalls[2].user_id, first.uid);
});

test('search ignores unfinished IME input, debounces edits and cancels stale queries on navigation', () => {
  const input = new HTMLInputElement();
  input.value = 'gong';
  fire('input', { target: input, isComposing: true });
  advance(1200);
  input.value = '工';
  fire('compositionend', { target: input });
  advance(600);
  input.value = ' 工具 ';
  fire('input', { target: input });
  advance(799);
  assert.equal(fetchCalls.length, 1);
  advance(1);
  assert.deepEqual(fetchCalls[1].payload, { query: '工具', section: 'startups' });
  input.value = 'pending';
  fire('input', { target: input });
  visit('/daily');
  advance(1000);
  assert.equal(fetchCalls.filter(event => event.event_type === 'search_query').length, 1);
});

test('new interaction types work without article IDs and a failed report leaves the page usable', () => {
  for (const type of ['paywall_view', 'membership_cta_click', 'subscribe_click']) {
    trackSiteEvent(type, { slug: 'product', placement: 'footer' });
    assert.equal(fetchCalls.at(-1).event_type, type);
    assert.equal(fetchCalls.at(-1).item_id, undefined);
  }
  const broken = mock.method(globalThis, 'fetch', () => Promise.reject(new Error('table unavailable')));
  try { assert.doesNotThrow(() => trackSiteEvent('page_view')); } finally { broken.mock.restore(); }
});

test('a readable but unwritable session store still measures an in-document visit once', () => {
  const write = mock.method(window.sessionStorage, 'setItem', () => { throw new Error('quota'); });
  try {
    advance(8_000);
    visit('/daily');
    advance(7_000);
    visit('/startups');
    advance(16_000);
    assert.equal(visibleEvents().length, 1);
  } finally { write.mock.restore(); }
});

test('public community pages allow analytics while private community views remain opted out', () => {
  for (const view of ['list', 'detail']) {
    communityView = view;
    assert.equal(analyticsEnabled(), true, `view=${view} should allow analytics`);
  }
  for (const view of ['login', 'callback', 'account', 'editor']) {
    communityView = view;
    assert.equal(analyticsEnabled(), false, `view=${view} should block analytics`);
  }
});
