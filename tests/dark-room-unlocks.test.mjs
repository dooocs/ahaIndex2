import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

function roomGame(state) {
  const storage = new Map([['amazingindex.dark-room.gameState', JSON.stringify(state)]]);
  const notifications = [];
  const dom = { css() { return this; }, animate() { return this; } };
  const jquery = Object.assign(() => dom, { Dispatch: () => ({ publish() {} }) });
  const context = vm.createContext({
    _: text => text, $: jquery, Storage: function () {}, AudioLibrary: {},
    Notifications: { notify: (_room, text) => notifications.push(text) },
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
  });
  context.window = context;
  for (const script of ['site-storage', 'engine', 'state_manager', 'room']) {
    vm.runInContext(readFileSync(new URL(`../public/dark-room/script/${script}.js`, import.meta.url), 'utf8'), context);
  }
  context.$.Dispatch = () => ({ publish() {} });
  context.Engine.loadGame();
  return { context, notifications, saved: () => JSON.parse(context.GameStorage.gameState) };
}

const state = (stores, buildings = {}) => ({ version: 1.3, stores, game: { builder: { level: 4 }, buildings } });

test('discovered buildings survive resource spending and a full save/load cycle', () => {
  const first = roomGame(state({ wood: 250, fur: 9, meat: 5 }));
  assert.equal(first.context.Room.craftUnlocked('trading post'), true);
  assert.equal(first.context.Room.craftUnlocked('lodge'), true);
  first.context.$SM.set('stores.wood', 28);
  first.context.$SM.set('stores.fur', 0);
  const reloaded = roomGame(first.saved());
  assert.equal(reloaded.context.Room.craftUnlocked('trading post'), true);
  assert.equal(reloaded.context.Room.craftUnlocked('lodge'), true);
  assert.equal(reloaded.context.State.stores.wood, 28);
  assert.equal(reloaded.context.State.stores.fur, 0);
  assert.deepEqual(reloaded.notifications, [], 'restoring a discovery does not announce it again');
});

test('new discoveries enter the local save immediately and do not unlock future buildings', () => {
  const game = roomGame(state({ wood: 200, fur: 1 }));
  assert.equal(game.context.Room.craftUnlocked('trading post'), true);
  assert.equal(game.saved().features.craftables['trading post'], true);
  assert.equal(game.context.Room.craftUnlocked('tannery'), false);
  assert.equal(game.context.Room.craftUnlocked('workshop'), false);
  assert.equal(game.notifications.length, 1);
});

test('older saves retain their original discovery thresholds and restore built buildings', () => {
  const game = roomGame(state({ wood: 28, fur: 9 }, { cart: 1, hut: 3, 'trading post': 1 }));
  assert.equal(game.context.Room.craftUnlocked('trading post'), true);
  assert.equal(game.saved().features.craftables['trading post'], true);
  assert.equal(game.context.Room.craftUnlocked('lodge'), false);
  assert.equal(game.context.Room.craftUnlocked('tannery'), false);
});

test('a new game has no discoveries from the previous game', () => {
  const game = roomGame(state({ wood: 28, fur: 9 }));
  assert.equal(game.context.Room.craftUnlocked('trading post'), false);
  assert.equal(game.context.Room.craftUnlocked('workshop'), false);
});

test('path embark hint explains why embark is disabled and clears once cured meat is packed', () => {
  const notifications = [];
  const elements = new Map();
  const makeEl = (id) => {
    const el = {
      id, textValue: '', visible: true, disabled: false,
      attr(k, v) { if (typeof k === 'object') { if (k.id) this.id = k.id; return this; } if (v !== undefined) { this[k] = v; return this; } return this[k]; },
      addClass() { return this; },
      appendTo() { if (this.id) elements.set(`#${this.id}`, this); return this; },
      text(v) { if (v === undefined) return this.textValue; this.textValue = v; return this; },
      show() { this.visible = true; return this; },
      hide() { this.visible = false; return this; },
    };
    return el;
  };
  let translator = text => text;
  const _ = Object.assign((text, ...args) => translator(text).replace(/\{(\d+)\}/g, (_, i) => args[i] ?? ''), {
    setDynamicTranslator(fn) { translator = fn; },
  });
  const jquery = Object.assign(sel => {
    if (sel === '<div>') return makeEl('');
    if (!elements.has(sel)) elements.set(sel, makeEl(sel.replace(/^#/, '')));
    return elements.get(sel);
  }, { extend: Object.assign, Dispatch: () => ({ subscribe() {} }) });

  let meatStock = 0;
  const context = vm.createContext({
    _, $: jquery,
    World: { dir: 'north', DEATH_COOLDOWN: 120, init() {} },
    Header: { addLocation() { return makeEl('tab'); } },
    Button: {
      Button: function (opts) { return makeEl(opts.id); },
      setDisabled(el, disabled) { el.disabled = disabled; },
    },
    Engine: { updateSlider() {}, event() {} },
    Notifications: { notify: (_room, text) => notifications.push(text) },
    Room: {},
    $SM: { get: (key) => (key === 'stores["cured meat"]' ? meatStock : key === 'outfit' ? {} : 0) },
  });
  vm.runInContext(readFileSync(new URL('../public/dark-room/lang/zh_cn/site-strings.js', import.meta.url), 'utf8'), context);
  vm.runInContext(readFileSync(new URL('../public/dark-room/script/path.js', import.meta.url), 'utf8'), context);

  context.Path.openPath();
  assert.equal(notifications.at(-1), '村外浮现出一条漫漫尘途，可以带上补给启程了。');

  const btn = elements.get('#embarkButton');
  const hint = elements.get('#embarkHint');

  context.Path.outfit = {};
  context.Path.updateBagSpace(0);
  assert.equal(btn.disabled, true);
  assert.equal(hint.visible, true);
  assert.equal(hint.textValue, '需要先备好熏肉，带上才能出发。');

  meatStock = 10;
  context.Path.updateBagSpace(0);
  assert.equal(btn.disabled, true);
  assert.equal(hint.visible, true);
  assert.equal(hint.textValue, '需要带上熏肉才能出发。');

  context.Path.outfit = { 'cured meat': 5 };
  context.Path.updateBagSpace(5);
  assert.equal(btn.disabled, false);
  assert.equal(hint.visible, false);
  assert.equal(hint.textValue, '');
});
