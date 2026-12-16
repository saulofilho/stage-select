// Phase 5: endless scrolling, the runner camera and the test ship. Run: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { wrap, tileStarts, runnerCam, makeShip, stepShip, GENRES } from '../src/core/scroll.js';

test('wrap stays in [0, m) for any sign and size', () => {
  for (const a of [-1e7, -301, -1, 0, 5, 299, 300, 1e9]) { const v = wrap(a, 300); assert.ok(v >= 0 && v < 300, `${a} → ${v}`); }
});

test('tiles cover the view with no gap at any scroll position', () => {
  for (const len of [180, 320, 500]) for (const view of [224, 384]) for (const pos of [-12345.6, -1, 0, 7, 319.5, 98765.4]) {
    const xs = tileStarts(pos, len, view);
    assert.ok(xs[0] <= 0 && xs[0] > -len, 'first tile starts at or left of 0');
    for (let i = 1; i < xs.length; i++) assert.equal(xs[i] - xs[i - 1], len);
    assert.ok(xs.at(-1) + len >= view, 'last tile reaches the far edge');
  }
});

test('scrolling is continuous: one more pixel moves every tile one pixel', () => {
  const a = tileStarts(1000, 320, 384), b = tileStarts(1001, 320, 384);
  assert.ok(Math.abs((a[0] - b[0]) - 1) < 1e-9 || Math.abs((a[0] - b[0]) - 1 + 320) < 1e-9);
});

test('runner camera keeps the runner a third in', () => {
  for (const f of [.6, .95, 1]) for (const x of [0, 500, 1e6]) {
    const cam = runnerCam(x, 384, f);
    assert.ok(Math.abs(x - cam * f - 384 * .35) < 1e-6);
  }
});

test('ship: moves to a corner, stays on screen, fires shots that leave the top', () => {
  const s = makeShip(224, 384);
  for (let i = 0; i < 300; i++) stepShip(s, { l: true, down: true, fire: true }, 1 / 60, 224, 384, 1);
  assert.ok(s.x >= 10 && s.x < 30 && s.y <= 384 - 12 && s.y > 340, `${s.x},${s.y}`);
  assert.ok(s.shots.length > 0 && s.shots.every(b => b.y > -8));
  const before = s.shots.length;
  for (let i = 0; i < 120; i++) stepShip(s, { fire: false }, 1 / 60, 224, 384, 1);
  assert.equal(s.shots.length, 0, `all ${before} shots flew off`);
});

test('ship autopilot weaves and fires on its own', () => {
  const s = makeShip(224, 384), xs = [];
  let shots = 0;
  for (let i = 0; i < 600; i++) { stepShip(s, null, 1 / 60, 224, 384, 1); xs.push(s.x); shots = Math.max(shots, s.shots.length); }
  assert.ok(Math.max(...xs) - Math.min(...xs) > 60, 'moves side to side');
  assert.ok(shots > 0);
});

test('three genres are listed', () => {
  assert.deepEqual(GENRES.map(g => g.id), ['fight', 'runner', 'shmup']);
});
