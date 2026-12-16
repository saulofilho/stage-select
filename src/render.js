// Draws one frame of a built stage. Browser only.

import { fbm } from './core/noise.js';
import { mix, hex } from './core/color.js';
import { off } from './core/presets.js';
import { particle, COUNT, FPS } from './core/life.js';
import { wrap } from './core/scroll.js';

/** A layer may be one canvas or a list of animation frames. */
export const frameOf = (c, t, anim) => Array.isArray(c) ? c[anim ? Math.floor(t * FPS) % c.length : 0] : c;

function person(g, x, y, o, t, cheer) {
  const P = (c, a, b, w, h) => { g.fillStyle = c; g.fillRect(x + a, y + b, w, h); };
  const fr = cheer ? (Math.sin(t * 14 + o.ph) > 0 ? 1 : 0) : Math.sin(t * o.sp + o.ph) > 0 ? 1 : 0, b = fr, T = o.tall;
  P('#0a0f0799', -4, -1, 9, 2);
  P('#2a2018', -2, -4, 2, 4); P('#2a2018', 1, -4, 2, 4);
  P(o.body, -3, -11 - T + b, 7, 8 + T - b); P('#0006', 2, -11 - T + b, 2, 8 + T - b);
  if ((o.cheer || cheer) && fr) { P(o.body, -5, -15 - T, 2, 5); P(o.body, 4, -15 - T, 2, 5); P(o.skin, -5, -16 - T, 2, 1); P(o.skin, 4, -16 - T, 2, 1); }
  else { P(o.body, -4, -10 - T + b, 1, 5); P(o.body, 4, -10 - T + b, 1, 5); }
  P(o.skin, -2, -15 - T + b, 4, 4); P('#0005', 1, -15 - T + b, 1, 4);
  const hy = -15 - T + b;
  if (o.kind === 0) { P(o.hat, -5, hy - 1, 11, 1); P(o.hat, -3, hy - 2, 7, 1); P(o.hat, -1, hy - 3, 3, 1); P(o.hat, 0, hy - 4, 1, 1); }
  else if (o.kind === 1) { P(o.hat, -3, hy - 2, 7, 3); P('#0004', -3, hy, 7, 1); }
  else { P(o.body, -3, hy - 1, 7, 2); P(o.body, -3, hy, 1, 4); P(o.body, 3, hy, 1, 4); }
}

/**
 * Sky gradient, clouds, stars and birds on a W×H screen (defaults: the stage).
 * cam may be any size: everything wraps, so endless scrolling works too.
 */
export function drawSky(g, S, cam, t, L, W = S.G.W, H = S.G.H) {
  const hk = S.G.H / 224, ys = H / S.G.H;
  g.drawImage(L.sky, 0, 0, W, H);
  g.fillStyle = hex(mix(S.skyTop, [255, 255, 255], .35));
  for (let i = 0; i < S.clouds; i++) {
    const cx = wrap(i * 97 + t * (2 + i % 3) - cam * .05, W + 80) - 40, cy = Math.round((10 + (i * 23) % 60) * hk * ys), w = Math.round((24 + (i * 13) % 30) * S.G.W / 384);
    for (let a = 0; a < w; a += 2) { const hh = Math.round(Math.sin(a / w * Math.PI) * (3 + (i % 3)) * hk); g.fillRect(Math.round(cx + a), cy - hh, 2, hh + 1); }
  }
  for (const s of S.stars) if (Math.sin(t * 2 + s.ph) > -.3) { g.fillStyle = Math.sin(t * 3 + s.ph) > .6 ? hex(S.light) : hex(mix(S.light, S.skyTop, .5)); g.fillRect(Math.round(wrap(s.x - cam * .05, W)), Math.round(s.y * ys), 1, 1); }
  g.fillStyle = hex(mix(S.skyBot, S.dark, .8));
  for (const b of S.birds) {
    const bx = Math.round(wrap(b.x + t * b.sp - cam * .12, W + 120) - 60), by = Math.round(b.y * ys + Math.sin(t + b.ph) * 3), f = Math.sin(t * 9 + b.ph) > 0;
    g.fillRect(bx, by, 1, 1); g.fillRect(bx - 1, by - (f ? 1 : 0), 1, 1); g.fillRect(bx + 1, by - (f ? 1 : 0), 1, 1);
    g.fillRect(bx - 2, by - (f ? 2 : -1), 1, 1); g.fillRect(bx + 2, by - (f ? 2 : -1), 1, 1);
  }
}

/**
 * Draw the stage. on: { [layerId]: boolean }. L: which layer set (quantized or raw).
 * hooks: { front(g), over(g) } draw fighters before the front frame and a HUD on top.
 */
export function draw(g, S, cam, t, on, L = S.layers, hooks = null, opts = {}) {
  const lifeOn = opts.life !== false, weather = opts.weather && opts.weather !== 'auto' ? opts.weather : S.life.weather;
  const G = S.G, { W, H, FLOOR, MID_Y } = G, hk = H / 224;
  g.fillStyle = hex(S.dark); g.fillRect(0, 0, W, H);

  if (on.sky) drawSky(g, S, cam, t, L);
  if (on.far2) g.drawImage(L.far2, -off(G, cam, .18), 0);
  if (on.far) g.drawImage(L.far, -off(G, cam, .32), 0);
  for (const l of S.list) if (l.band !== undefined && on[l.id] !== false) g.drawImage(frameOf(L[l.id], t, lifeOn), -off(G, cam, l.f), MID_Y);
  if (on.floor) {
    const FH = H - FLOOR;
    for (let r = 0; r < FH; r++) g.drawImage(L.floor, off(G, cam, .6 + .4 * r / Math.max(1, FH - 1)), r, W, 1, 0, FLOOR + r, W, 1);
  }
  if (on.crowd) { const cx = -off(G, cam, .66); for (const p of S.crowd) person(g, cx + p.x, p.y - (S.cheer > 0 && Math.sin(t * 14 + p.ph) > .3 ? 1 : 0), p, t, S.cheer > 0); }

  hooks?.front?.(g);
  weatherDraw(g, S, weather, t, cam);
  if (on.fg) {
    const F = S.frame, fx = -off(G, cam, 1.3);
    g.fillStyle = hex(S.dark);
    for (let xx = 0; xx < W; xx++) g.fillRect(xx, 0, 1, Math.round((4 + fbm((xx - fx) / 10, 1) * 6) * hk));
    for (const v of F.strands) {
      const vx = fx + v.x; if (vx < -8 || vx > W + 8) continue;
      for (let k = 0; k < v.len; k++) {
        const sw = Math.round(Math.sin(t * 1.2 + v.ph + k * .05) * (k / v.len) * 4 * hk);
        g.fillStyle = v.c; g.fillRect(vx + sw, k, 1, 1);
        if ((k + v.x) % 6 === 0) { g.fillStyle = v.l; g.fillRect(vx + sw + ((k / 6) & 1 ? 1 : -1), k, 1, 1); }
      }
    }
    const pw = F.pw;
    for (const [px, R] of [[6, F.pillarL], [F.w - pw - 6, F.pillarR]]) {
      const x0 = fx + px; if (x0 < -pw - 6 || x0 > W) continue;
      for (let a = 0; a < pw; a++) {
        const u = (a - pw / 2) / (pw / 2), l = .15 + .85 * Math.sqrt(Math.max(0, 1 - u * u)) * (u < .2 ? 1 : .55);
        g.fillStyle = hex(R[Math.min(R.length - 1, Math.floor(l * R.length))]); g.fillRect(x0 + a, 0, 1, H);
      }
      g.fillStyle = hex(S.dark); for (let y = Math.round(20 * hk); y < H; y += Math.round(38 * hk)) g.fillRect(x0 - 1, y, pw + 2, Math.max(2, Math.round(3 * hk)));
    }
  }
}

/** Weather particles over the scene, under the front frame. */
export function weatherDraw(g, S, kind, t, cam, W = S.G.W, H = S.G.H) {
  const n = Math.round((COUNT[kind] || 0) * W / 384), k = H / 224;
  if (!n) return;
  const light = hex(S.light), dim = hex(mix(S.light, S.dark, .45));
  const leaf = S.ramps.left.map(hex), warm = hex(mix([255, 170, 60], S.light, .2)), fly = hex(mix([220, 255, 110], S.light, .2));
  for (let i = 0; i < n; i++) {
    const p = particle(kind, i, t, W, H, cam); if (!p) continue;
    const x = Math.round(p.x), y = Math.round(p.y);
    if (kind === 'rain') { g.fillStyle = dim; for (let j = 0; j < p.len; j++) g.fillRect(x - Math.floor(j / 2), y + j, 1, 1); }
    else if (kind === 'leaves') { g.fillStyle = leaf[Math.floor(p.tone * leaf.length)] || light; g.fillRect(x, y, p.flip ? 2 : 1, p.flip ? 1 : 2); }
    else if (kind === 'embers') { if (p.fade < .25) continue; g.fillStyle = p.tone > .7 ? light : warm; g.fillRect(x, y, 1, 1); }
    else if (kind === 'fireflies') { g.fillStyle = p.tone > .7 ? fly : dim; g.fillRect(x, y, 1, 1); if (p.tone > .9 && k > .8) { g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); } }
    else { g.fillStyle = p.tone > .7 ? light : dim; g.fillRect(x, y, p.len, p.len); }
  }
}

/**
 * Draw a finished frame onto g: quantized layers, then every pixel remapped to
 * the master palette. split (0…1, optional): left of it shows true colour.
 */
export function present(g, S, cam, t, on, split, scratch, hooks = null, opts = {}) {
  const W = g.canvas.width, H = g.canvas.height;
  const genre = opts.genre && opts.genre !== 'fight' ? opts.genre : null;
  if (genre) { opts.drawGenre(g, S, cam, t, on, hooks, opts); split = 0; }
  else draw(g, S, cam, t, on, S.layers, hooks, opts);
  hooks?.over?.(g);
  const im = g.getImageData(0, 0, W, H);
  S.remap(im.data);
  g.putImageData(im, 0, 0);
  if (split > 0) {
    const sx = scratch.getContext('2d');
    draw(sx, S, cam, t, on, S.raw, hooks, opts);
    hooks?.over?.(sx);
    const cut = Math.round(W * split);
    g.drawImage(scratch, 0, 0, cut, H, 0, 0, cut, H);
    g.fillStyle = '#fff'; g.fillRect(cut, 0, 1, H);
  }
}
