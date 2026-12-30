import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const appHtml = readFileSync(new URL('../public/race/app.html', import.meta.url), 'utf8');
const mainJs = readFileSync(new URL('../public/race/js/main.js', import.meta.url), 'utf8');
const raceAstro = readFileSync(new URL('../src/pages/race.astro', import.meta.url), 'utf8');

test('mobile touch HUD styles anchor to --hud-top and keep minimap lifted above road horizon', () => {
  assert.match(appHtml, /--hud-top:\s*max\(var\(--inset-top\),\s*env\(safe-area-inset-top,\s*0px\)\)/);
  assert.match(appHtml, /\.touch\s+\.tl\s*\{[^}]*top:\s*calc\(var\(--hud-top\)\s*\+\s*8px\)/);
  assert.match(appHtml, /\.touch\s+\.dial\s*\{[^}]*top:\s*calc\(var\(--hud-top\)\s*\+\s*74px\)/);
  assert.match(appHtml, /\.touch\s+#nitro\s*\{[^}]*top:\s*calc\(var\(--hud-top\)\s*\+\s*56px\)/);
  const miniMatch = appHtml.match(/\.touch\s+#mini\s*\{([^}]*)\}/);
  assert.ok(miniMatch, 'expected .touch #mini rule');
  const heightMatch = miniMatch[1].match(/height:\s*(\d+)px/);
  const topMatch = miniMatch[1].match(/top:\s*calc\(var\(--hud-top\)\s*\+\s*(\d+)px\)/);
  assert.ok(heightMatch && topMatch, 'expected numeric height and top offset on .touch #mini');
  assert.ok(Number(topMatch[1]) + Number(heightMatch[1]) <= 235, 'minimap bottom must remain <= 235px above horizon');
});

test('syncHostPlaying notifies parent frame on active racing and restores header on pause, result, or leaderboard', () => {
  const snippet = mainJs.slice(mainJs.indexOf('let lastHostPlaying = false;'), mainJs.indexOf('function frame()'));
  const posted = [];
  const elements = {
    result: { hidden: true },
    lb: { hidden: true },
  };
  const parent = {
    postMessage(payload, origin) {
      posted.push({ payload, origin });
    },
  };
  const ctx = vm.createContext({
    state: 'title',
    paused: false,
    $: (id) => elements[id],
    location: { origin: 'https://www.amazingindex.com' },
    window: { parent },
  });
  vm.runInContext(snippet, ctx);

  // Title screen: no message (still false)
  vm.runInContext('syncHostPlaying()', ctx);
  assert.equal(posted.length, 0);

  // Countdown & racing: emits playing=true once
  ctx.state = 'count';
  vm.runInContext('syncHostPlaying()', ctx);
  ctx.state = 'race';
  vm.runInContext('syncHostPlaying()', ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(posted)), [
    { payload: { type: 'race:playing', playing: true }, origin: 'https://www.amazingindex.com' },
  ]);

  // Paused: emits playing=false
  ctx.paused = true;
  vm.runInContext('syncHostPlaying()', ctx);
  assert.equal(posted.at(-1).payload.playing, false);

  // Unpaused: emits playing=true
  ctx.paused = false;
  vm.runInContext('syncHostPlaying()', ctx);
  assert.equal(posted.at(-1).payload.playing, true);

  // Finish coasting before result card opens stays true, then opening result card emits playing=false
  ctx.state = 'finish';
  vm.runInContext('syncHostPlaying()', ctx);
  assert.equal(posted.at(-1).payload.playing, true);
  elements.result.hidden = false;
  vm.runInContext('syncHostPlaying()', ctx);
  assert.equal(posted.at(-1).payload.playing, false);
});

test('race host page retracts overlay masthead and zeroes inset only on compact/touch active racing', () => {
  const scriptBody = raceAstro
    .match(/<script[^>]*>([\s\S]*?)<\/script>/)[1]
    .replace(/import\s+\{[^}]+\}\s+from\s+['"][^'"]+['"];?/, 'const advancedSearch = () => "";');

  const insets = [];
  let messageHandler = null;
  let compact = true;
  const classes = new Set();
  const contentWindow = {
    postMessage(msg) {
      if (msg?.type === 'race:inset') insets.push(msg.top);
    },
    focus() {},
  };
  const frame = {
    src: '/race/app.html',
    contentWindow,
    contentDocument: { readyState: 'complete', URL: 'https://www.amazingindex.com/race/app.html' },
    addEventListener() {},
    removeEventListener() {},
  };
  const head = {
    offsetHeight: 88,
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      },
      remove(name) {
        classes.delete(name);
      },
    },
    getBoundingClientRect: () => ({ bottom: classes.has('is-race-hidden') ? 0 : 88 }),
  };
  let guideHidden = 0;
  const guide = { hidePopover() { guideHidden++; } };

  class MockResizeObserver { observe() {} disconnect() {} }
  const win = {
    ResizeObserver: MockResizeObserver,
    matchMedia: () => ({
      get matches() { return compact; },
      addEventListener() {},
      removeEventListener() {},
    }),
    addEventListener(type, fn) {
      if (type === 'message') messageHandler = fn;
    },
    removeEventListener() {},
  };

  const ctx = vm.createContext({
    rest: null,
    window: win,
    ResizeObserver: MockResizeObserver,
    location: { origin: 'https://www.amazingindex.com', search: '' },
    document: {
      activeElement: null,
      body: {},
      addEventListener() {},
      getElementById: (id) => (id === 'race-app' ? frame : id === 'game-guide' ? guide : null),
      querySelector: (sel) => (sel === '.masthead' ? head : null),
    },
  });
  vm.runInContext(scriptBody, ctx);

  // Initial load on mobile title screen preserves masthead height (88px)
  assert.equal(insets.at(-1), 88);
  assert.equal(classes.has('is-race-hidden'), false);

  // Active race on mobile hides masthead, closes open guide popover, and posts top=0
  messageHandler({ origin: 'https://www.amazingindex.com', source: contentWindow, data: { type: 'race:playing', playing: true } });
  assert.equal(insets.at(-1), 0);
  assert.equal(classes.has('is-race-hidden'), true);
  assert.equal(guideHidden, 1);

  // Desktop viewport keeps masthead visible (top=88) even while racing
  compact = false;
  messageHandler({ origin: 'https://www.amazingindex.com', source: contentWindow, data: { type: 'race:playing', playing: true } });
  assert.equal(insets.at(-1), 88);
  assert.equal(classes.has('is-race-hidden'), false);

  // Returning to mobile race retracts again, then ending race restores masthead height immediately via offsetHeight
  compact = true;
  messageHandler({ origin: 'https://www.amazingindex.com', source: contentWindow, data: { type: 'race:playing', playing: true } });
  assert.equal(insets.at(-1), 0);
  messageHandler({ origin: 'https://www.amazingindex.com', source: contentWindow, data: { type: 'race:playing', playing: false } });
  assert.equal(insets.at(-1), 88);
  assert.equal(classes.has('is-race-hidden'), false);
});
