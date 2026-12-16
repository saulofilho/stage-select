// Colour grading, palette mapping with ordered dither, rim light, ramps. Pure: no DOM.

import { bay } from './noise.js';
import { nearest } from './palette.js';
import { lum } from './color.js';

/** Boost saturation and contrast in place, only where keep[i] is 1. */
export function grade(img, keep, { sat = 1.3, contrast = 1.1 } = {}) {
  const { d } = img;
  for (let i = 0; i < keep.length; i++) {
    if (!keep[i]) continue;
    let r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    const l = r * .3 + g * .59 + b * .11;
    r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
    d[i * 4] = (r - 128) * contrast + 128;
    d[i * 4 + 1] = (g - 128) * contrast + 128;
    d[i * 4 + 2] = (b - 128) * contrast + 128;
  }
}

/** Palette index per pixel (255 where keep is 0). */
export function mapToPalette(img, keep, pal, { dither = 18 } = {}) {
  const { w, h, d } = img, idx = new Uint8Array(w * h).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!keep[i]) continue;
    const t = bay(x, y) * dither;
    idx[i] = nearest(d[i * 4] + t, d[i * 4 + 1] + t, d[i * 4 + 2] + t, pal);
  }
  return idx;
}

/** One-pixel highlight on every edge lit from above, in the pixel's own hue. */
export function rimLight(idx, w, h, pal) {
  const out = idx.slice();
  for (let y = 1; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (idx[i] === 255 || idx[i - w] !== 255) continue;
    const c = pal[idx[i]];
    out[i] = nearest(c[0] * 1.3 + 24, c[1] * 1.3 + 24, c[2] * 1.3 + 24, pal);
  }
  return out;
}

/** Colours used where sel(x, y) is true, at least `min` times, sorted dark → light. */
export function rampFrom(idx, w, h, pal, sel, min = 3) {
  const n = new Array(pal.length).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = idx[y * w + x];
    if (v !== 255 && sel(x, y)) n[v]++;
  }
  const r = pal.filter((_, j) => n[j] >= min).sort((a, b) => lum(a) - lum(b));
  return r.length >= 3 ? r : pal.slice();
}

export function toRGBA(idx, pal) {
  const o = new Uint8ClampedArray(idx.length * 4);
  for (let i = 0; i < idx.length; i++) {
    if (idx[i] === 255) continue;
    const c = pal[idx[i]];
    o[i * 4] = c[0]; o[i * 4 + 1] = c[1]; o[i * 4 + 2] = c[2]; o[i * 4 + 3] = 255;
  }
  return o;
}

/* ---------- Phase 1: colour depth, master palette, dithering ---------- */

/** Snap a colour to `bits` per channel (8 = unchanged, rounded). */
export function snap(c, bits = 8) {
  if (bits >= 8) return c.map(v => Math.max(0, Math.min(255, Math.round(v))));
  const L = (1 << bits) - 1;
  return c.map(v => Math.round(Math.round(Math.max(0, Math.min(255, v)) / 255 * L) * 255 / L));
}

/** Snap every colour, drop duplicates, sort dark → light. */
export function snapPalette(pal, bits) {
  const seen = new Set(), out = [];
  for (const c of pal.map(c => snap(c, bits))) {
    const k = c.join(','); if (!seen.has(k)) { seen.add(k); out.push(c); }
  }
  return out.sort((a, b) => lum(a) - lum(b));
}

/** Typical distance between neighbouring palette colours: sets the ordered-dither strength. */
export function spread(pal) {
  if (pal.length < 2) return 32;
  let s = 0;
  for (const a of pal) {
    let best = Infinity;
    for (const b of pal) if (a !== b) best = Math.min(best, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    s += best;
  }
  return s / pal.length;
}

/**
 * Quantize RGBA pixels in place to `pal`. Alpha below 128 becomes 0, the rest 255.
 * mode: 'none' | 'bayer' | 'fs'. mono: match by luminance (stretched to the
 * palette's range) instead of RGB, for fixed tinted palettes like 4 greens.
 * ox, oy: world offset of the ordered-dither grid, so layers stay locked to it.
 */
export function quantizeRGBA(d, w, h, pal, { mode = 'bayer', strength, mono = false, lumRange, ox = 0, oy = 0 } = {}) {
  const P = mono ? pal.map(c => { const l = lum(c); return [l, l, l]; }) : pal;
  const str = strength ?? spread(P) * .9;
  let lo = 0, hi = 255;
  if (mono) {
    [lo, hi] = lumRange || [0, 255];
    if (hi - lo < 1) hi = lo + 1;
  }
  const pl = mono ? [lum(P[0]), lum(P[P.length - 1])] : null;
  const N = w * h, buf = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    let r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    if (mono) { const t = (lum([r, g, b]) - lo) / (hi - lo); r = g = b = pl[0] + Math.max(0, Math.min(1, t)) * (pl[1] - pl[0]); }
    buf[i * 3] = r; buf[i * 3 + 1] = g; buf[i * 3 + 2] = b;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (d[i * 4 + 3] < 128) { d[i * 4 + 3] = 0; continue; }
    let r = buf[i * 3], g = buf[i * 3 + 1], b = buf[i * 3 + 2];
    if (mode === 'bayer') { const t = bay(x + ox, y + oy) * str; r += t; g += t; b += t; }
    const k = nearest(r, g, b, P), c = P[k], o = pal[k];
    if (mode === 'fs') {
      const er = r - c[0], eg = g - c[1], eb = b - c[2];
      const push = (xx, yy, f) => {
        if (xx < 0 || xx >= w || yy >= h) return;
        const j = yy * w + xx; if (d[j * 4 + 3] < 128) return;
        buf[j * 3] += er * f; buf[j * 3 + 1] += eg * f; buf[j * 3 + 2] += eb * f;
      };
      push(x + 1, y, 7 / 16); push(x - 1, y + 1, 3 / 16); push(x, y + 1, 5 / 16); push(x + 1, y + 1, 1 / 16);
    }
    d[i * 4] = o[0]; d[i * 4 + 1] = o[1]; d[i * 4 + 2] = o[2]; d[i * 4 + 3] = 255;
  }
  return d;
}

/**
 * Nearest-colour remap with a cache, for whole frames (no dither). Pixels that
 * already hold a palette colour stay. mono: others match by stretched luminance.
 */
export function remapper(pal, { mono = false, lumRange = [0, 255] } = {}) {
  const cache = new Map();
  for (let k = 0; k < pal.length; k++) cache.set((pal[k][0] << 16) | (pal[k][1] << 8) | pal[k][2], k);
  const P = mono ? pal.map(c => { const l = lum(c); return [l, l, l]; }) : pal;
  const [lo, hi] = lumRange, pl = [lum(P[0]), lum(P[P.length - 1])];
  return d => {
    for (let i = 0; i < d.length; i += 4) {
      const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      let k = cache.get(key);
      if (k === undefined) {
        if (mono) { const t = Math.max(0, Math.min(1, (lum([d[i], d[i + 1], d[i + 2]]) - lo) / Math.max(1, hi - lo))), v = pl[0] + t * (pl[1] - pl[0]); k = nearest(v, v, v, P); }
        else k = nearest(d[i], d[i + 1], d[i + 2], pal);
        cache.set(key, k);
      }
      const c = pal[k]; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2];
    }
    return d;
  };
}
