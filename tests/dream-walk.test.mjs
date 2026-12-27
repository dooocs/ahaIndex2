// Walk core of the 梦想人生 scene (public/dream/js/walk): collide-and-slide on a small planet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWalkField, createController, shapes } from '../public/dream/js/walk/index.js';
import { normalize, addScaled, scale, tangent, cross, dot } from '../public/dream/js/walk/vec.js';

const R = 50;
// one site whose local plane sits on the north pole: x → +X, z → +Z
const SITE = { dir: { x: 0, y: 1, z: 0 }, ex: { x: 1, y: 0, z: 0 }, ez: { x: 0, y: 0, z: 1 } };
const at = (x, z) => normalize(addScaled(addScaled(scale(SITE.dir, R), SITE.ex, x), SITE.ez, z));
const heading = (p, dx, dz) => normalize(tangent(p, addScaled(scale(SITE.ex, dx), SITE.ez, dz)));
const pose = (x, z, dx, dz) => { const p = at(x, z); return { p, f: heading(p, dx, dz) }; };

function world({ water = -Infinity, terrain = () => 0 } = {}) {
  return createWalkField({ radius: R, water }).setTerrain(terrain);
}
/** Hold "forward" for `secs` at `fps`, like the keyboard loop does (0.2 rad/s). */
function walk(ctl, ps, secs, { fps = 60, speed = 0.2, strafe = 0 } = {}) {
  const dt = 1 / fps;
  for (let i = 0; i < secs * fps; i++) ps = ctl.move(ps, { forward: speed * dt, strafe: strafe * dt });
  return ps;
}

test('walking straight into a building stops at its wall, never inside', () => {
  const f = world().footprint(SITE, shapes.box(-2, 2, -6, -2));
  const ctl = createController(f);
  const end = walk(ctl, pose(0, 3, 0, -1), 3);
  const p = f.local(SITE, end.p);
  assert.ok(f.clearance(end.p) >= 0, 'ended outside');
  assert.ok(p.z > -2 && p.z < -1.7, `stopped right at the wall (z=${p.z.toFixed(3)})`);
});

test('walking into a wall at an angle slides along it instead of stopping', () => {
  const f = world().footprint(SITE, shapes.box(-20, 20, -6, -2));
  const ctl = createController(f);
  const start = pose(0, 0, 1, -1);                       // 45° into the long wall
  const end = walk(ctl, start, 2);                      // ~14 units of wall: stays short of its far end
  const p = f.local(SITE, end.p);
  assert.ok(f.clearance(end.p) >= 0);
  assert.ok(p.x > 5, `kept moving along the wall (x=${p.x.toFixed(2)})`);
  assert.ok(Math.abs(p.z - -1.9) < 0.1, `hugging the wall (z=${p.z.toFixed(3)})`);
});

test('sliding off the end of a wall rounds the corner and carries on', () => {
  const f = world().footprint(SITE, shapes.box(-4, 0, -6, -2));
  const ctl = createController(f);
  const end = walk(ctl, pose(1.5, 1, -1, -1), 1.2);      // hits the front, slides to the corner, goes round
  const p = f.local(SITE, end.p);
  assert.ok(f.clearance(end.p) >= 0);
  assert.ok(p.x < -5 && p.z < -4, `got past the building (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
});

test('a concave corner holds you, and you can always back out of it', () => {
  const f = world().footprint(SITE, shapes.box(-6, 6, -6, -2)).footprint(SITE, shapes.box(2, 6, -6, 6));
  const ctl = createController(f);
  let ps = walk(ctl, pose(0, 2, 1, -1), 4);              // drive into the inside corner
  const stuck = f.local(SITE, ps.p);
  assert.ok(f.clearance(ps.p) >= 0);
  assert.ok(stuck.x > 1.5 && stuck.z > -2 && stuck.z < -1.5, `wedged in the corner (${stuck.x.toFixed(2)}, ${stuck.z.toFixed(2)})`);
  ps = walk(ctl, ps, 1, { speed: -0.2 });                // back out
  const out = f.local(SITE, ps.p);
  assert.ok(Math.hypot(out.x - stuck.x, out.z - stuck.z) > 2, 'backed away');
});

test('starting inside a footprint (e.g. an autopilot stop) never locks: any input gets you out', () => {
  const f = world().footprint(SITE, shapes.circle(0, 0, 1.3));
  const ctl = createController(f);
  for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const start = pose(0.3, 0.2, dx, dz);                // inside the fountain, facing any way
    assert.ok(f.clearance(start.p) < 0);
    const end = walk(ctl, start, 1.5);
    assert.ok(f.clearance(end.p) >= 0, `escaped when facing (${dx}, ${dz})`);
  }
});

test('a thin railing cannot be tunnelled through at low fps or by a long drag', () => {
  const rail = shapes.polyline([[-10, 0], [10, 0]], 0.1);
  const f = world().barrier(SITE, rail);
  const ctl = createController(f);
  let ps = walk(ctl, pose(0, 2, 0, -1), 3, { fps: 12 });  // 12 fps: 0.83 units per frame
  assert.ok(f.local(SITE, ps.p).z > 0, 'low fps: still on the near side');
  ps = ctl.move(pose(0, 2, 0, -1), { forward: 0.3 });    // one drag of 15 units
  assert.ok(f.local(SITE, ps.p).z > 0, 'long drag: still on the near side');
});

test('a gap in the railing lets you through', () => {
  const f = world()
    .barrier(SITE, shapes.polyline([[-10, 0], [-1.2, 0]], 0.1))
    .barrier(SITE, shapes.polyline([[1.2, 0], [10, 0]], 0.1));
  const ctl = createController(f);
  const end = walk(ctl, pose(0, 2, 0, -1), 2);
  assert.ok(f.local(SITE, end.p).z < -3);
});

test('decks carry you over water; stepping off the side slides along the edge', () => {
  const f = world({ water: -0.55, terrain: () => -1 });   // water everywhere
  const dk = f.deck(SITE, [0, 4], [0, -8], 0.42, 0, -0.13);
  const ctl = createController(f);
  assert.ok(f.surfaceH(at(0, 0)) === dk.heightAt(0.5));
  let ps = walk(ctl, pose(0, 3, 0, -1), 1.5);
  assert.ok(f.local(SITE, ps.p).z < -2, 'walked along the deck');
  ps = walk(ctl, pose(0, 3, 1, -1), 1.5);                // veer toward the water
  const p = f.local(SITE, ps.p);
  assert.ok(Math.abs(p.x) < 0.42 && p.z < -2, `kept on the deck, slid along it (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
});

test('turn > 0 turns right (toward heading × up), matching the old planet-yaw convention', () => {
  const f = world();
  const ctl = createController(f);
  const ps = pose(0, 0, 0, -1);
  const right = cross(ps.f, ps.p);
  const r = ctl.move(ps, { turn: 0.3 });
  assert.ok(dot(r.f, right) > 0.29);
});

test('advanced reports the arc covered along the heading (drives the sky drift)', () => {
  const ctl = createController(world());
  const r = ctl.move(pose(0, 0, 0, -1), { forward: 0.01 });
  assert.ok(Math.abs(r.advanced - 0.01) < 1e-9);
});

test('inFootprint keeps the old square-cornered footprint test for scatter', () => {
  const f = world().footprint(SITE, shapes.box(-1, 1, -1, 1)).footprint(SITE, shapes.circle(5, 0, 1));
  assert.equal(f.inFootprint(at(1.1, 1.1), 0.15), true);   // corner region of the grown square
  assert.equal(f.inFootprint(at(1.2, 0), 0.15), false);
  assert.equal(f.inFootprint(at(5, 1.1), 0.15), true);
  assert.equal(f.inFootprint(at(5, 1.2), 0.15), false);
});

// ---------- click-to-walk routes ----------
import { findPath } from '../public/dream/js/walk/index.js';
/** follow a route with the controller like the app does: turn toward the next waypoint, walk */
function follow(f, route, secs = 6) {
  const ctl = createController(f);
  return start => {
    let ps = start, i = 0;
    for (let k = 0; k < secs * 60 && i < route.length; k++) {
      const w = route[i], t = normalize(tangent(ps.p, w)), right = cross(ps.f, ps.p);
      const ang = Math.atan2(dot(t, right), dot(t, ps.f));
      ps = ctl.move(ps, { turn: Math.max(-0.07, Math.min(0.07, ang)), forward: (10 / R / 60) * Math.max(0, Math.cos(ang)) });
      if (Math.acos(Math.min(1, dot(ps.p, w))) * R < 0.3) i++;
    }
    return { ps, done: i >= route.length };
  };
}

test('a route goes round a building instead of into it, and the controller can follow it', () => {
  const f = world().footprint(SITE, shapes.box(-3, 3, -2, 2));
  const route = findPath(f, at(0, 6), at(0, -6));
  assert.ok(route && route.length >= 2, 'needs at least one corner');
  assert.ok(route.every(w => f.clearance(w) >= 0));
  const { ps, done } = follow(f, route)(pose(0, 6, 0, -1));
  assert.ok(done, 'reached the end');
  const p = f.local(SITE, ps.p);
  assert.ok(Math.hypot(p.x, p.z + 6) < 0.5, `ended near the goal (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
});

test('a route finds the gate in a railing', () => {
  const f = world()
    .barrier(SITE, shapes.polyline([[-10, 0], [-1.2, 0]], 0.1))
    .barrier(SITE, shapes.polyline([[1.2, 0], [10, 0]], 0.1));
  const route = findPath(f, at(-6, 3), at(-6, -3));
  assert.ok(route);
  const { ps, done } = follow(f, route, 8)(pose(-6, 3, 0, -1));
  assert.ok(done && f.local(SITE, ps.p).z < -2.5, 'went through the gate and back along the far side');
});

test('clicking a building walks to the nearest spot beside it', () => {
  const f = world().footprint(SITE, shapes.box(-3, 3, -2, 2));
  const route = findPath(f, at(0, 6), at(0, 0));
  assert.ok(route);
  const end = f.local(SITE, route[route.length - 1]);
  assert.ok(f.clearance(route[route.length - 1]) >= 0 && end.z > 1.9 && end.z < 2.6, `stops at the wall facing us (${end.x.toFixed(2)}, ${end.z.toFixed(2)})`);
});

test('a fenced-off goal is unreachable', () => {
  const f = world().barrier(SITE, shapes.polyline([[-2, -2], [2, -2], [2, 2], [-2, 2], [-2, -2]], 0.1));
  assert.equal(findPath(f, at(0, 6), at(0, 0)), null);
});

test('occluderHeight: the tallest footprint with a height that covers a point', () => {
  const f = world()
    .footprint(SITE, shapes.box(-2, 2, -2, 2), { h: 6 })
    .footprint(SITE, shapes.circle(0, 0, 1), { h: 9 })
    .footprint(SITE, shapes.box(5, 6, 0, 1));                         // no height: never hides the avatar
  assert.equal(f.occluderHeight(at(0, 0)), 9);
  assert.equal(f.occluderHeight(at(1.5, 1.5)), 6);
  assert.equal(f.occluderHeight(at(5.5, 0.5)), 0);
  assert.equal(f.occluderHeight(at(3, 3)), 0);
  assert.equal(f.inFootprint(at(5.5, 0.5)), true, 'still a footprint for walking and scatter');
});

test('app.html: deferred resize before render and no keyboard turnaround camera-yaw jerk', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../public/dream/app.html', import.meta.url), 'utf8');

  // resize() must run at the start of frame() via resizePending, never after renderer.render(postScene, postCam)
  const frameIdx = html.indexOf('function frame() {');
  assert.ok(frameIdx > 0, 'frame() exists');
  const frameBody = html.slice(frameIdx, html.indexOf('// boot: build the first planet', frameIdx));
  const resizeCheckIdx = frameBody.indexOf('if (resizePending) resize();');
  const finalRenderIdx = frameBody.indexOf('renderer.render(postScene, postCam);');
  assert.ok(resizeCheckIdx > 0 && resizeCheckIdx < finalRenderIdx, 'resizePending runs before final render pass');
  assert.ok(!frameBody.slice(finalRenderIdx).includes('resize();'), 'no direct resize() after final render pass');
  assert.ok(frameBody.includes('!(fw || sd)'), 'keyboard movement never triggers transitional-heading orbit');
});

test('app.html: courtyard pavilion lounger with reclining partner and 3-tent campsite with 8 busy NPCs', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../public/dream/app.html', import.meta.url), 'utf8');

  assert.ok(html.includes('const HOME_LOUNGER ='), 'defines courtyard pavilion lounger coordinates');
  assert.ok(html.includes('homeLife.partner ='), 'mounts reclining partner on the pavilion lounger');

  const tentsMatch = html.match(/const CAMP_TENTS = \[([\s\S]*?)\];/);
  assert.ok(tentsMatch, 'defines CAMP_TENTS array');
  const tentCount = (tentsMatch[1].match(/\{\s*x:/g) || []).length;
  assert.equal(tentCount, 3, 'builds exactly 3 glamping tents at the campsite');

  const expectedNpcRoles = ['chopVeggie', 'chopWood', 'carryWood', 'roastSkewer', 'playGuitar', 'pegTent', 'brewSoup', 'readDrink'];
  for (const role of expectedNpcRoles) {
    assert.ok(html.includes(`kind: '${role}'`), `builds and animates camp NPC role ${role}`);
  }
});

test('app.html: replaces Xixi with Sunset Lighthouse Coast and auto-matches day/dusk/night to visitor local time', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../public/dream/app.html', import.meta.url), 'utf8');

  assert.ok(!html.includes('西溪湿地'), 'removes awkward Xixi rural-row scene');
  assert.ok(html.includes("name: '日落海岸'") && html.includes("name: '海角灯塔'") && html.includes("name: '海风咖啡车'"), 'adds Sunset Coast stop, lighthouse and beach coffee van landmarks');

  const fnMatch = html.match(/function clockMoodKey\(date = new Date\(\)\) \{[\s\S]*?\n\}/);
  assert.ok(fnMatch, 'defines clockMoodKey(date)');
  const clockMoodKey = new Function(`return (${fnMatch[0]});`)();
  assert.equal(clockMoodKey(new Date('2026-12-27T05:59:00')), 'night');
  assert.equal(clockMoodKey(new Date('2026-12-27T06:00:00')), 'day');
  assert.equal(clockMoodKey(new Date('2026-12-27T14:30:00')), 'day');
  assert.equal(clockMoodKey(new Date('2026-12-27T17:29:00')), 'day');
  assert.equal(clockMoodKey(new Date('2026-12-27T17:30:00')), 'dusk');
  assert.equal(clockMoodKey(new Date('2026-12-27T18:59:00')), 'dusk');
  assert.equal(clockMoodKey(new Date('2026-12-27T19:00:00')), 'night');
  assert.equal(clockMoodKey(new Date('2026-12-27T20:35:00')), 'night');
});

test('app.html: hides home partner and pets indoors at night and supports lateral camera follow + Q/E orbit without forward/back yaw jitter', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../public/dream/app.html', import.meta.url), 'utf8');

  const homeIdx = html.indexOf('function updateHomeLife(t) {');
  assert.ok(homeIdx > 0, 'defines updateHomeLife(t)');
  const homeBody = html.slice(homeIdx, html.indexOf('function updateCampLife(t) {', homeIdx));
  assert.ok(homeBody.includes("MOODS[moodIdx].key === 'night'"), 'detects night mood in updateHomeLife');
  assert.ok(homeBody.includes('homeLife.partner.a.root.visible = !asleep'), 'hides pavilion partner indoors at night');
  assert.ok(homeBody.includes('homeLife.dog.root.visible = !asleep'), 'hides courtyard dog indoors at night');
  assert.ok(homeBody.includes('homeLife.cat.root.visible = !asleep'), 'hides porch cat indoors at night');

  assert.ok(html.includes("k === 'q' || k === 'e'"), 'registers Q/E manual camera orbit keys');
  assert.ok(html.includes('if (travel || lookKey || (sd === 0 && fw !== 0))'), 'pure forward/backward walking immediately zeroes lateral camera yaw');
});
