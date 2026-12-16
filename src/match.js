// A test match on the stage: two fighters, fixed 60 Hz steps, round clock,
// KO and reset. Without input P1 is a CPU too (attract mode).

import { arena, makeFighter, step, hit, resolve, cpu, follow } from './core/fight.js';
import { off } from './core/presets.js';
import { rng } from './core/noise.js';
import { drawFighter, drawShadow, drawHUD, fighterColors } from './fight-draw.js';

const DT = 1 / 60;

export function makeMatch(S) {
  const G = S.G, ar = arena(G), c = (ar.lo + ar.hi) / 2;
  const M = { G, ar, acc: 0, clock: 99, ko: 0, R: rng(11), colors: fighterColors(S.pal), sparks: [] };
  reset(M, c);
  return M;
}

function reset(M, c = (M.ar.lo + M.ar.hi) / 2) {
  M.fighters = [makeFighter(c - 46 * M.ar.u, 1), makeFighter(c + 46 * M.ar.u, -1)];
  M.clock = 99; M.ko = 0;
}

/** Advance by dt seconds. inp: P1 input or null for CPU. Returns the camera target (0…CAM). */
export function tick(M, inp, dt) {
  const [a, b] = M.fighters, u = M.ar.u;
  M.acc = Math.min(.1, M.acc + dt);
  while (M.acc >= DT) {
    M.acc -= DT;
    a.human = !!inp;
    if (M.ko > 0) {
      M.ko -= DT;
      for (const p of M.fighters) step(p, {}, DT, u);
      if (M.ko <= 0) reset(M);
      continue;
    }
    const ia = inp ? { ...inp } : cpu(a, b, u, M.R), ib = cpu(b, a, u, M.R);
    if (inp) { inp.punch = false; inp.kick = false; }
    step(a, ia, DT, u); step(b, ib, DT, u);
    for (const [x, y] of [[a, b], [b, a]]) if (hit(x, y, u)) M.sparks.push({ x: y.x - 8 * u * x.face, y: y.y - (x.atk === 'kick' ? 44 : 72) * u, t: .18 });
    resolve(a, b, M.ar);
    M.clock -= DT;
    if (a.hp <= 0 || b.hp <= 0 || M.clock <= 0) M.ko = 2.2;
  }
  M.sparks = M.sparks.filter(s => (s.t -= dt) > 0);
  return follow(M.G, M.ar, (a.x + b.x) / 2);
}

/** Shadows and fighters, between the crowd and the front frame. */
export function drawMatch(g, M, cam) {
  const { ar } = M, o = off(M.G, cam, ar.f), u = ar.u;
  for (const p of M.fighters) drawShadow(g, Math.round(p.x - o), ar.feet, -p.y, u);
  const order = [...M.fighters].sort((p, q) => (p.atk ? 1 : 0) - (q.atk ? 1 : 0));
  for (const p of order) drawFighter(g, p, Math.round(p.x - o), Math.round(ar.feet + p.y), M.colors[M.fighters.indexOf(p)], u);
  g.fillStyle = M.colors[0].accent;
  for (const s of M.sparks) {
    const r = Math.round((1 - s.t / .18) * 7 * u) + 2, x = Math.round(s.x - o), y = Math.round(ar.feet + s.y);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]]) g.fillRect(x + Math.round(dx * r), y + Math.round(dy * r), Math.max(1, Math.round(2 * u)), Math.max(1, Math.round(2 * u)));
  }
}

export const drawOverlay = (g, M, pal) => drawHUD(g, M.G, M.fighters, M.clock, pal, M.ko > 0);
