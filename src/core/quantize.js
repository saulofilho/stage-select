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
