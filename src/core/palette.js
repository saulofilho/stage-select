// Palette extraction (k-means) and nearest-colour lookup. Pure: no DOM.
// An image is { w, h, d } where d is RGBA bytes (Uint8ClampedArray or Array).

import { lum } from './color.js';

/** Index of the palette colour nearest to (r, g, b), weighted for the eye. */
export function nearest(r, g, b, pal) {
  let bi = 0, bd = Infinity;
  for (let j = 0; j < pal.length; j++) {
    const c = pal[j], dr = r - c[0], dg = g - c[1], db = b - c[2];
    const dd = dr * dr * .9 + dg * dg * 1.2 + db * db * .7;
    if (dd < bd) { bd = dd; bi = j; }
  }
  return bi;
}

/**
 * K-means over the pixels where keep[i] is 1. Deterministic: centres start at
 * luminance quantiles. Returns up to K colours, rounded, sorted dark → light.
 */
export function kmeans(img, keep, K = 24, iters = 8) {
  const { d } = img, px = [];
  for (let i = 0; i < keep.length; i++) if (keep[i]) px.push(i);
  if (!px.length) return [[0, 0, 0]];
  const L = i => d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
  const sorted = px.slice().sort((a, b) => L(a) - L(b));
  let cen = [];
  for (let j = 0; j < K; j++) {
    const i = sorted[Math.floor((j + .5) / K * sorted.length)];
    cen.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
  }
  const step = px.length > 20000 ? 2 : 1;
  for (let it = 0; it < iters; it++) {
    const acc = cen.map(() => [0, 0, 0, 0]);
    for (let q = 0; q < px.length; q += step) {
      const i = px[q], a = acc[nearest(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], cen)];
      a[0] += d[i * 4]; a[1] += d[i * 4 + 1]; a[2] += d[i * 4 + 2]; a[3]++;
    }
    cen = cen.map((c, j) => acc[j][3] ? [acc[j][0] / acc[j][3], acc[j][1] / acc[j][3], acc[j][2] / acc[j][3]] : c);
  }
  const seen = new Set(), out = [];
  for (const c of cen.map(c => c.map(Math.round)).sort((a, b) => lum(a) - lum(b))) {
    const k = c.join(',');
    if (!seen.has(k)) { seen.add(k); out.push(c); }
  }
  return out;
}
