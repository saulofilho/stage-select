// Test fighters: physics, attacks, hits, arena limits, camera follow and a
// simple CPU. Pure: no DOM. Units are pixels at 224 lines tall, scaled by u.

import { off } from './presets.js';

export const WALK = 72, JUMP = 300, GRAV = 980, PUSH = 150;
export const ATK = {
  punch: { dur: .28, on: .07, off: .16, reach: 36, top: -90, bot: -64, dmg: 6 },
  kick: { dur: .40, on: .12, off: .24, reach: 46, top: -60, bot: -30, dmg: 9 },
};

/** Floor row the fighters stand on, and the floor's scroll factor there. */
export function arena(G) {
  const u = G.H / 224, FH = G.H - G.FLOOR, feet = G.H - Math.max(4, Math.round(12 * u));
  const f = .6 + .4 * (feet - G.FLOOR) / Math.max(1, FH - 1), m = Math.round(14 * u);
  return { u, feet, f, lo: off(G, 0, f) + m, hi: off(G, G.CAM, f) + G.W - m, span: G.W - 2 * m };
}

export const makeFighter = (x, face) =>
  ({ x, y: 0, vx: 0, vy: 0, face, state: 'idle', t: 0, hp: 100, atk: null, atkT: 0, hitDone: false, stun: 0, crouch: false });

/** Advance one fighter. inp: { l, r, up, down, punch, kick } (punch/kick = pressed this step). */
export function step(p, inp, dt, u) {
  p.t += dt;
  const ground = p.y >= 0;
  if (p.stun > 0) {
    p.stun -= dt; p.atk = null; p.crouch = false;
    p.vx *= Math.pow(.02, dt);
  } else if (p.atk) {
    p.atkT += dt;
    if (ground) p.vx = 0;
    if (p.atkT >= ATK[p.atk].dur) p.atk = null;
  } else if (ground) {
    p.crouch = !!inp.down;
    if (inp.punch || inp.kick) { p.atk = inp.kick ? 'kick' : 'punch'; p.atkT = 0; p.hitDone = false; p.vx = 0; }
    else if (inp.up && !p.crouch) { p.vy = -JUMP * u; p.vx = ((inp.r ? 1 : 0) - (inp.l ? 1 : 0)) * WALK * 1.2 * u; }
    else p.vx = p.crouch ? 0 : ((inp.r ? 1 : 0) - (inp.l ? 1 : 0)) * WALK * u;
  }
  p.vy += GRAV * u * dt;
  p.y += p.vy * dt;
  if (p.y >= 0) { p.y = 0; p.vy = 0; }
  p.x += p.vx * dt;
  p.state = p.stun > 0 ? 'hit' : p.atk ? p.atk : p.y < 0 ? 'jump' : p.crouch ? 'crouch' : Math.abs(p.vx) > 1 ? 'walk' : 'idle';
  return p;
}

/** Did att's attack land on def this step? Applies damage and knockback once per attack. */
export function hit(att, def, u) {
  if (!att.atk || att.hitDone || def.stun > 0) return false;
  const A = ATK[att.atk];
  if (att.atkT < A.on || att.atkT > A.off) return false;
  const dx = (def.x - att.x) * att.face;
  const defTop = def.crouch ? -62 * u : -96 * u;
  const aTop = att.y + A.top * u, aBot = att.y + A.bot * u;
  if (dx <= 0 || dx > (A.reach + 12) * u) return false;
  if (aBot < def.y + defTop || aTop > def.y) return false;
  def.hp = Math.max(0, def.hp - A.dmg);
  def.stun = .3; def.vx = PUSH * u * att.face; def.atk = null;
  att.hitDone = true;
  return true;
}

/** Keep both inside the stage, apart, within one screen, and facing each other. */
export function resolve(a, b, ar) {
  const minSep = 22 * ar.u;
  const d = b.x - a.x;
  if (Math.abs(d) < minSep && Math.abs(a.y - b.y) < 60 * ar.u) {
    const push = (minSep - Math.abs(d)) / 2 * (d >= 0 ? 1 : -1);
    a.x -= push; b.x += push;
  }
  if (Math.abs(b.x - a.x) > ar.span) {
    const mid = (a.x + b.x) / 2, s = Math.sign(b.x - a.x) * ar.span / 2;
    a.x = mid - s; b.x = mid + s;
  }
  for (const p of [a, b]) p.x = Math.max(ar.lo, Math.min(ar.hi, p.x));
  if (a.y >= 0 && !a.atk) a.face = b.x >= a.x ? 1 : -1;
  if (b.y >= 0 && !b.atk) b.face = a.x >= b.x ? 1 : -1;
}

/** Camera position (0…G.CAM) that centres the midpoint of the fighters. */
export function follow(G, ar, mid) {
  const cam = (mid - G.W / 2 - G.CAM * (1 - ar.f) / 2) / ar.f;
  return Math.max(0, Math.min(G.CAM, cam));
}

/** A simple opponent: approach, keep distance, attack in range, jump now and then. */
export function cpu(p, foe, u, R) {
  const d = (foe.x - p.x) * p.face, inp = {};
  if (p.ai === undefined || p.ai <= 0) { p.ai = .3 + R() * .6; p.plan = R(); }
  p.ai -= 1 / 60;
  if (d > 70 * u) { if (p.plan < .8) inp.r = p.face > 0, inp.l = p.face < 0; }
  else if (d < 28 * u && p.plan < .3) { inp.l = p.face > 0; inp.r = p.face < 0; }
  if (d < 52 * u && R() < .03) inp[R() < .55 ? 'punch' : 'kick'] = true;
  if (p.plan > .93 && R() < .02) inp.up = true;
  if (p.plan > .86 && p.plan <= .93) inp.down = true;
  return inp;
}
