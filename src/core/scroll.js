// Endless scrolling for the side-scroller and the vertical shooter: tile
// offsets, the test runner's camera and the test ship. Pure: no DOM.

export const GENRES = [
  { id: 'fight', name: 'Fighting', note: 'Short camera course, line-scroll floor, crowd, two test fighters.' },
  { id: 'runner', name: 'Side-scroller', note: 'Every layer repeats without a seam (mirrored tiles); the camera runs forever.' },
  { id: 'shmup', name: 'Vertical shooter', note: 'Screen turned upright; depth layers stacked and scrolling down at their own speeds.' },
];

/** a mod m, always in [0, m). */
export const wrap = (a, m) => ((a % m) + m) % m;

/**
 * Where to draw a tile of length `len` so copies cover [0, view) when the
 * layer has scrolled by `pos` (px, any size). Returns start positions.
 */
export function tileStarts(pos, len, view) {
  const s = -wrap(pos, len), out = [];
  for (let x = s; x < view; x += len) out.push(x);
  return out;
}

/** Runner camera: keep the runner a third in from the left. Layer at factor f shifts by cam·f. */
export const runnerCam = (x, W, f) => (x - W * .35) / f;

/** CPU for the runner: run right, jump now and then. */
export function runnerAuto(p, t, R) {
  const inp = { r: true };
  if (p.y >= 0 && R() < .012) inp.up = true;
  return inp;
}

export const SHIP_SPEED = 120;

export const makeShip = (VW, VH) => ({ x: VW / 2, y: VH * .78, vx: 0, cool: 0, shots: [], t: 0 });

/**
 * Advance the ship. inp: { l, r, up, down, fire } or null for autopilot.
 * u: scale (screen width / 224). Shots fly up and are dropped off screen.
 */
export function stepShip(s, inp, dt, VW, VH, u) {
  s.t += dt;
  const auto = !inp;
  if (auto) inp = { fire: true, tx: VW / 2 + Math.sin(s.t * .7) * VW * .3, ty: VH * (.72 + Math.sin(s.t * .43) * .08) };
  let dx = 0, dy = 0;
  if (auto) { dx = Math.max(-1, Math.min(1, (inp.tx - s.x) / (20 * u))); dy = Math.max(-1, Math.min(1, (inp.ty - s.y) / (20 * u))); }
  else { dx = (inp.r ? 1 : 0) - (inp.l ? 1 : 0); dy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0); }
  s.vx = dx;
  s.x = Math.max(10 * u, Math.min(VW - 10 * u, s.x + dx * SHIP_SPEED * u * dt));
  s.y = Math.max(14 * u, Math.min(VH - 12 * u, s.y + dy * SHIP_SPEED * u * dt));
  s.cool -= dt;
  if (inp.fire && s.cool <= 0) { s.cool = .12; s.shots.push({ x: s.x - 4 * u, y: s.y - 10 * u }, { x: s.x + 4 * u, y: s.y - 10 * u }); }
  for (const b of s.shots) b.y -= 320 * u * dt;
  s.shots = s.shots.filter(b => b.y > -8 * u);
  return s;
}
