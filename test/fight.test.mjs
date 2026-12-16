// Phase 3: fighter physics, attacks, arena, camera follow and poses. Run: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { arena, makeFighter, step, hit, resolve, follow, cpu, ATK } from '../src/core/fight.js';
import { poseFor, skeleton, BONES } from '../src/core/pose.js';
import { geometry, off, PRESETS } from '../src/core/presets.js';
import { rng } from '../src/core/noise.js';

const G = geometry(384, 224), ar = arena(G), u = ar.u, DT = 1 / 60;
const run = (p, inp, s) => { for (let i = 0; i < s * 60; i++) step(p, inp, DT, u); return p; };

test('walking moves at WALK speed; releasing stops', () => {
  const p = makeFighter(300, 1);
  run(p, { r: true }, 1);
  assert.ok(Math.abs(p.x - 372) < 2, `${p.x}`);
  assert.equal(p.state, 'walk');
  run(p, {}, .1);
  assert.equal(p.state, 'idle');
});

test('a jump leaves the ground and lands again', () => {
  const p = makeFighter(300, 1);
  step(p, { up: true }, DT, u);
  run(p, {}, .2);
  assert.ok(p.y < -20 && p.state === 'jump');
  run(p, {}, 1);
  assert.equal(p.y, 0); assert.equal(p.state, 'idle');
});

test('a punch lands once in range, never out of range', () => {
  for (const [gap, lands] of [[40, true], [120, false]]) {
    const a = makeFighter(300, 1), b = makeFighter(300 + gap, -1);
    step(a, { punch: true }, DT, u);
    let n = 0;
    for (let i = 0; i < 30; i++) { step(a, {}, DT, u); if (hit(a, b, u)) n++; }
    assert.equal(n, lands ? 1 : 0, `gap ${gap}`);
    assert.equal(b.hp, lands ? 100 - ATK.punch.dmg : 100);
  }
});

test('a punch passes over a crouching fighter, a kick does not', () => {
  for (const [atk, lands] of [['punch', false], ['kick', true]]) {
    const a = makeFighter(300, 1), b = makeFighter(340, -1);
    run(b, { down: true }, .1);
    step(a, { [atk]: true }, DT, u);
    let n = 0;
    for (let i = 0; i < 30; i++) { step(a, {}, DT, u); step(b, { down: true }, DT, u); if (hit(a, b, u)) n++; }
    assert.equal(n > 0, lands, atk);
  }
});

test('arena: fighters stay on the stage, apart, within one screen, facing each other', () => {
  const a = makeFighter(ar.lo - 50, 1), b = makeFighter(ar.lo - 40, 1);
  resolve(a, b, ar);
  assert.ok(a.x >= ar.lo && b.x >= ar.lo);
  const c = makeFighter(ar.lo, 1), d = makeFighter(ar.hi, 1);
  resolve(c, d, ar);
  assert.ok(d.x - c.x <= ar.span + 1e-9);
  assert.equal(c.face, 1); assert.equal(d.face, -1);
});

test('camera: centres the fighters and stays in its course, for every preset', () => {
  for (const P of PRESETS) {
    const g = geometry(P.w, P.h), a2 = arena(g);
    for (const mid of [a2.lo, (a2.lo + a2.hi) / 2, a2.hi]) {
      const cam = follow(g, a2, mid);
      assert.ok(cam >= 0 && cam <= g.CAM);
    }
    const mid = (a2.lo + a2.hi) / 2, cam = follow(g, a2, mid);
    assert.ok(Math.abs(mid - off(g, cam, a2.f) - g.W / 2) < 1.5, P.id);
  }
});

test('cpu: returns plain input and attacks when close', () => {
  const R = rng(5), a = makeFighter(300, 1), b = makeFighter(330, -1);
  let attacks = 0;
  for (let i = 0; i < 600; i++) { const inp = cpu(a, b, u, R); if (inp.punch || inp.kick) attacks++; }
  assert.ok(attacks > 3, `${attacks}`);
});

test('poses: feet on the ground, bones keep their length, punch reaches forward', () => {
  for (const st of ['idle', 'walk', 'crouch', 'punch', 'kick', 'hit']) {
    for (const face of [1, -1]) {
      const K = skeleton(poseFor(st, .3, .12), 1, face);
      const lowest = Math.max(K.backLeg[2][1], K.frontLeg[2][1]);
      assert.ok(Math.abs(lowest - (poseFor(st, .3, .12).bob || 0)) < 1.01, `${st} feet ${lowest}`);
      const len = (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]);
      assert.ok(Math.abs(len(K.frontArm[0], K.frontArm[1]) - BONES.upper) < 1e-6);
      assert.ok(Math.abs(len(K.frontLeg[1], K.frontLeg[2]) - BONES.shin) < 1e-6);
    }
  }
  const K = skeleton(poseFor('punch', 0, .12), 1, 1);
  assert.ok(K.frontArm[2][0] - K.sh[0] > (BONES.upper + BONES.fore) * .9, 'arm straight out');
  const L = skeleton(poseFor('punch', 0, .12), 1, -1);
  assert.ok(L.frontArm[2][0] < L.sh[0], 'facing left punches left');
});
