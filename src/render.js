// Draws one frame of a built stage. Browser only.

import { fbm } from './core/noise.js';
import { mix, hex } from './core/color.js';
import { off } from './core/presets.js';

function person(g, x, y, o, t) {
  const P = (c, a, b, w, h) => { g.fillStyle = c; g.fillRect(x + a, y + b, w, h); };
  const fr = Math.sin(t * o.sp + o.ph) > 0 ? 1 : 0, b = fr, T = o.tall;
  P('#0a0f0799', -4, -1, 9, 2);
  P('#2a2018', -2, -4, 2, 4); P('#2a2018', 1, -4, 2, 4);
  P(o.body, -3, -11 - T + b, 7, 8 + T - b); P('#0006', 2, -11 - T + b, 2, 8 + T - b);
  if (o.cheer && fr) { P(o.body, -5, -15 - T, 2, 5); P(o.body, 4, -15 - T, 2, 5); P(o.skin, -5, -16 - T, 2, 1); P(o.skin, 4, -16 - T, 2, 1); }
  else { P(o.body, -4, -10 - T + b, 1, 5); P(o.body, 4, -10 - T + b, 1, 5); }
  P(o.skin, -2, -15 - T + b, 4, 4); P('#0005', 1, -15 - T + b, 1, 4);
  const hy = -15 - T + b;
  if (o.kind === 0) { P(o.hat, -5, hy - 1, 11, 1); P(o.hat, -3, hy - 2, 7, 1); P(o.hat, -1, hy - 3, 3, 1); P(o.hat, 0, hy - 4, 1, 1); }
  else if (o.kind === 1) { P(o.hat, -3, hy - 2, 7, 3); P('#0004', -3, hy, 7, 1); }
  else { P(o.body, -3, hy - 1, 7, 2); P(o.body, -3, hy, 1, 4); P(o.body, 3, hy, 1, 4); }
}

/**
 * Draw the stage. on: { [layerId]: boolean }. L: which layer set (quantized or raw).
 * hooks: { front(g), over(g) } draw fighters before the front frame and a HUD on top.
 */
export function draw(g, S, cam, t, on, L = S.layers, hooks = null) {
  const G = S.G, { W, H, FLOOR, MID_Y } = G, hk = H / 224;
  g.fillStyle = hex(S.dark); g.fillRect(0, 0, W, H);

  if (on.sky) {
    g.drawImage(L.sky, 0, 0);
    g.fillStyle = hex(mix(S.skyTop, [255, 255, 255], .35));
    for (let i = 0; i < S.clouds; i++) {
      const cx = ((i * 97 + t * (2 + i % 3)) - cam * .05) % (W + 80) - 40, cy = Math.round((10 + (i * 23) % 60) * hk), w = Math.round((24 + (i * 13) % 30) * W / 384);
      for (let a = 0; a < w; a += 2) { const hh = Math.round(Math.sin(a / w * Math.PI) * (3 + (i % 3)) * hk); g.fillRect(Math.round(cx + a), cy - hh, 2, hh + 1); }
    }
    g.fillStyle = hex(mix(S.skyBot, S.dark, .8));
    for (const b of S.birds) {
      const bx = Math.round(((b.x + t * b.sp) % (W + 120)) - 60 - cam * .12), by = Math.round(b.y + Math.sin(t + b.ph) * 3), f = Math.sin(t * 9 + b.ph) > 0;
      g.fillRect(bx, by, 1, 1); g.fillRect(bx - 1, by - (f ? 1 : 0), 1, 1); g.fillRect(bx + 1, by - (f ? 1 : 0), 1, 1);
      g.fillRect(bx - 2, by - (f ? 2 : -1), 1, 1); g.fillRect(bx + 2, by - (f ? 2 : -1), 1, 1);
    }
  }
  if (on.far2) g.drawImage(L.far2, -off(G, cam, .18), 0);
  if (on.far) g.drawImage(L.far, -off(G, cam, .32), 0);
  for (const l of S.list) if (l.band !== undefined && on[l.id] !== false) g.drawImage(L[l.id], -off(G, cam, l.f), MID_Y);
  if (on.floor) {
    const FH = H - FLOOR;
    for (let r = 0; r < FH; r++) g.drawImage(L.floor, off(G, cam, .6 + .4 * r / Math.max(1, FH - 1)), r, W, 1, 0, FLOOR + r, W, 1);
  }
  if (on.crowd) { const cx = -off(G, cam, .66); for (const p of S.crowd) person(g, cx + p.x, p.y, p, t); }

  const lit = hex(S.light), dim = hex(mix(S.light, S.dark, .45)), span = W + G.CAM;
  for (const s of S.motes) {
    const sx = Math.round((((s.x + t * 6 * s.sp - cam * .9) % span) + span) % span), sy = Math.round(s.y + Math.sin(t * s.sp * 3 + s.ph) * 6 * hk);
    if (sx < W) { g.fillStyle = Math.sin(t * 2 + s.ph) > .3 ? lit : dim; g.fillRect(sx, sy, 1, 1); }
  }

  hooks?.front?.(g);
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

/**
 * Draw a finished frame onto g: quantized layers, then every pixel remapped to
 * the master palette. split (0…1, optional): left of it shows true colour.
 */
export function present(g, S, cam, t, on, split, scratch, hooks = null) {
  const { W, H } = S.G;
  draw(g, S, cam, t, on, S.layers, hooks);
  hooks?.over?.(g);
  const im = g.getImageData(0, 0, W, H);
  S.remap(im.data);
  g.putImageData(im, 0, 0);
  if (split > 0) {
    const sx = scratch.getContext('2d');
    draw(sx, S, cam, t, on, S.raw, hooks);
    hooks?.over?.(sx);
    const cut = Math.round(W * split);
    g.drawImage(scratch, 0, 0, cut, H, 0, 0, cut, H);
    g.fillStyle = '#fff'; g.fillRect(cut, 0, 1, H);
  }
}
