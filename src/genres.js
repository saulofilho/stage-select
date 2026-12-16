// The side-scroller and vertical-shooter templates, made from a built stage.
// Layers become mirrored tiles, so they repeat without a seam. Browser only.

import { drawSky, frameOf, weatherDraw } from './render.js';
import { tileStarts, wrap } from './core/scroll.js';
import { arena } from './core/fight.js';
import { bay, fbm } from './core/noise.js';
import { hex } from './core/color.js';
import { drawFighter, drawShadow } from './fight-draw.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** [crop | crop mirrored] along x (or y): a tile that repeats without a seam. */
function mirrorTile(src, sx, sy, sw, sh, axis, scale = 1) {
  const w = Math.round(sw * scale), h = Math.round(sh * scale);
  const c = mk(axis === 'x' ? 2 * w : w, axis === 'y' ? 2 * h : h), g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  g.save();
  if (axis === 'x') { g.translate(2 * w, 0); g.scale(-1, 1); } else { g.translate(0, 2 * h); g.scale(1, -1); }
  g.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  g.restore();
  return c;
}
const weatherOf = (S, o) => o.weather && o.weather !== 'auto' ? o.weather : S.life.weather;
/**
 * A crop that repeats along x without mirroring: its first `ov` columns are
 * blended into its far end with an ordered-dither cross-fade, so tile n's end
 * runs straight into tile n+1's start. Picks whole pixels, so the palette holds.
 */
function crossTile(src, sx, sy, sw, sh, ov, axis = 'x') {
  const a = src.getContext('2d', { willReadFrequently: true }).getImageData(sx, sy, sw, sh).data;
  const X = axis === 'x', PW = X ? sw - ov : sw, PH = X ? sh : sh - ov;
  const c = mk(PW, PH), g = c.getContext('2d'), o = g.createImageData(PW, PH), d = o.data;
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const q = X ? x : y, P = X ? PW : PH;
    const pick = q < ov && (q + .5) / ov < .5 + bay(x, y);   // near the start: mostly the crop's end
    const fx = X && pick ? x + P : x, fy = !X && pick ? y + P : y;
    const i = (fy * sw + fx) * 4, j = (y * PW + x) * 4;
    d[j] = a[i]; d[j + 1] = a[i + 1]; d[j + 2] = a[i + 2]; d[j + 3] = a[i + 3];
  }
  g.putImageData(o, 0, 0);
  return c;
}
const each = (L, fn) => Array.isArray(L) ? L.map(fn) : fn(L);

/** Side-scroller tiles: the image bands cropped to the picture and cross-faded end to start; hills and floor mirrored. */
export function runnerTiles(S) {
  if (S._runner) return S._runner;
  const { SW } = S.G, T = {};
  for (const id of ['far2', 'far', 'floor']) { const c = S.layers[id]; T[id] = mirrorTile(c, 0, 0, c.width, c.height, 'x'); }
  for (const l of S.list) if (l.band !== undefined) {
    T[l.id] = each(S.layers[l.id], c => crossTile(c, Math.round((c.width - SW) / 2), 0, SW, c.height, Math.round(SW * .22)));
  }
  return (S._runner = T);
}

/**
 * Vertical-shooter tiles on a VW×VH upright screen: the middle VW columns of
 * each band, pixel for pixel, cross-faded bottom into top so they repeat down.
 */
export function shmupTiles(S) {
  if (S._shmup) return S._shmup;
  const { W: VH, H: VW } = S.G, T = { VW, VH };
  for (const l of S.list) if (l.band !== undefined) {
    T[l.id] = each(S.layers[l.id], c => crossTile(c, Math.round((c.width - VW) / 2), 0, VW, c.height, Math.round(c.height * .3), 'y'));
  }
  // a cloud deck: ordered-dither coverage of a soft noise field, in the stage's light
  const ch = Math.round(VH * .75), cl = mk(VW, ch), g = cl.getContext('2d'), k = VW / 224;
  g.fillStyle = hex(S.light);
  for (let y = 0; y < ch; y++) for (let x = 0; x < VW; x++) {
    const v = fbm(x / (34 * k), y / (26 * k)) * 1.25 - .55 + Math.sin(y / ch * Math.PI) * .12;
    if (v > .5 + bay(x, y) * .3) g.fillRect(x, y, 1, 1);
  }
  T.clouds = mirrorTile(cl, 0, 0, VW, ch, 'y');
  return (S._shmup = T);
}

/** Draw the endless side-scroller. cam: world camera (px, any size). */
export function drawRunner(g, S, cam, t, on, hooks, opts) {
  const G = S.G, { W, H, FLOOR, MID_Y } = G, T = runnerTiles(S), lifeOn = opts.life !== false;
  g.fillStyle = hex(S.dark); g.fillRect(0, 0, W, H);
  if (on.sky) drawSky(g, S, cam, t, S.layers);
  const strip = (c, f, y) => { for (const x of tileStarts(cam * f, c.width, W)) g.drawImage(c, Math.round(x), y); };
  if (on.far2) strip(T.far2, .18, 0);
  if (on.far) strip(T.far, .32, 0);
  for (const l of S.list) if (l.band !== undefined && on[l.id] !== false) strip(frameOf(T[l.id], t, lifeOn), l.f, MID_Y);
  if (on.floor) {
    const FH = H - FLOOR, F = T.floor;
    for (let r = 0; r < FH; r++) {
      const f = .6 + .4 * r / Math.max(1, FH - 1);
      for (const x of tileStarts(cam * f, F.width, W)) g.drawImage(F, 0, r, F.width, 1, Math.round(x), FLOOR + r, F.width, 1);
    }
  }
  hooks?.front?.(g);
  weatherDraw(g, S, weatherOf(S, opts), t, cam);
}

/** Draw the vertical shooter. pos: how far it has scrolled (px, any size). */
export function drawShmup(g, S, pos, t, on, hooks, opts) {
  const T = shmupTiles(S), { VW, VH } = T, lifeOn = opts.life !== false;
  g.fillStyle = hex(S.dark); g.fillRect(0, 0, VW, VH);
  if (on.sky) drawSky(g, S, 0, t, S.layers, VW, VH);
  const col = (c, f) => { for (const y of tileStarts(-pos * f, c.height, VH)) g.drawImage(c, 0, Math.round(y)); };
  for (const l of S.list) if (l.band !== undefined && on[l.id] !== false) col(frameOf(T[l.id], t, lifeOn), l.f);
  col(T.clouds, 1.25);
  hooks?.front?.(g);
  weatherDraw(g, S, weatherOf(S, opts), t, 0, VW, VH);
}

/** The test runner (a test fighter seen side-on) at its world x. */
export function drawRunnerChar(g, S, p, cam, C) {
  const ar = arena(S.G), x = Math.round(p.x - cam * ar.f);
  drawShadow(g, x, ar.feet, -p.y, ar.u);
  drawFighter(g, p, x, Math.round(ar.feet + p.y), C, ar.u);
}

// A small original ship: rows of a pixel map, scaled by k. a: accent, s: suit, d: shade, l: light, i: ink.
const SHIP = [
  '.....i.....',
  '....ili....',
  '....ili....',
  '...isaai...',
  '...issdi...',
  '..issssdi..',
  '.isslsssdi.',
  'isssssssddi',
  'isdiissidsi',
  'id.i.a.i.di',
  'i....a....i',
];
/** The test ship. C: fighter colours (CSS strings); light: CSS colour for shots. */
export function drawShip(g, s, C, light, u, t) {
  const k = Math.max(1, Math.round(u)), w = SHIP[0].length, h = SHIP.length;
  const x0 = Math.round(s.x - w * k / 2), y0 = Math.round(s.y - h * k / 2), lean = Math.round(s.vx);
  const col = { i: C.line, s: C.suit, d: C.shade, a: C.accent, l: light };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = SHIP[y][lean < 0 ? w - 1 - x : x]; if (ch === '.') continue;
    // leaning: squeeze the far wing by one column
    if (lean && (lean > 0 ? x === 0 : x === w - 1) && y > 6) continue;
    g.fillStyle = col[ch]; g.fillRect(x0 + x * k, y0 + y * k, k, k);
  }
  // exhaust flicker
  g.fillStyle = Math.sin(t * 40) > 0 ? C.accent : light;
  const fl = 1 + (Math.sin(t * 31) > 0 ? 1 : 0);
  g.fillRect(x0 + 5 * k, y0 + h * k, k, fl * k);
  g.fillStyle = light;
  for (const b of s.shots) g.fillRect(Math.round(b.x) - Math.max(0, k - 1), Math.round(b.y), k, 3 * k);
}

export { wrap };
