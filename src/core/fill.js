// Hole filling for depth bands. Pure: no DOM.
//
// When a nearer band is cut out, the band behind it has a hole that parallax
// will uncover. Push-pull fill: build a pyramid of averages of the known
// pixels, then fill each unknown pixel from the finest level that has data,
// and break up the smooth result with a little value noise.

import { fbm } from './noise.js';

/**
 * rgba: Uint8ClampedArray w×h×4 (alpha 255 = known). target: Uint8Array, 1 =
 * pixel to fill. Fills target pixels in place and sets their alpha to 255.
 */
export function pushPull(rgba, w, h, target, { grain = .08 } = {}) {
  // level 0
  let lw = w, lh = h;
  let col = new Float32Array(w * h * 3), wt = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) if (rgba[i * 4 + 3] && !target[i]) {
    col[i * 3] = rgba[i * 4]; col[i * 3 + 1] = rgba[i * 4 + 1]; col[i * 3 + 2] = rgba[i * 4 + 2]; wt[i] = 1;
  }
  const levels = [{ lw, lh, col, wt }];
  while (lw > 1 || lh > 1) {
    const nw = Math.max(1, Math.ceil(lw / 2)), nh = Math.max(1, Math.ceil(lh / 2));
    const nc = new Float32Array(nw * nh * 3), nwt = new Float32Array(nw * nh);
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const i = y * lw + x, j = (y >> 1) * nw + (x >> 1), a = wt[i];
      if (!a) continue;
      nc[j * 3] += col[i * 3] * a; nc[j * 3 + 1] += col[i * 3 + 1] * a; nc[j * 3 + 2] += col[i * 3 + 2] * a; nwt[j] += a;
    }
    for (let j = 0; j < nw * nh; j++) if (nwt[j]) { nc[j * 3] /= nwt[j]; nc[j * 3 + 1] /= nwt[j]; nc[j * 3 + 2] /= nwt[j]; nwt[j] = Math.min(1, nwt[j]); }
    lw = nw; lh = nh; col = nc; wt = nwt;
    levels.push({ lw, lh, col, wt });
  }
  // pull: fill unknown cells from the coarser level, coarse → fine
  for (let l = levels.length - 2; l >= 0; l--) {
    const F = levels[l], C = levels[l + 1];
    const cl = (v, m) => v < 0 ? 0 : v > m - 1 ? m - 1 : v;
    for (let y = 0; y < F.lh; y++) for (let x = 0; x < F.lw; x++) {
      const i = y * F.lw + x; if (F.wt[i] >= 1) continue;
      // bilinear sample of the coarser level, so fills have no blocks
      const fx = (x + .5) / 2 - .5, fy = (y + .5) / 2 - .5, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const xa = cl(x0, C.lw), xb = cl(x0 + 1, C.lw), ya = cl(y0, C.lh), yb = cl(y0 + 1, C.lh), a = F.wt[i];
      for (let c = 0; c < 3; c++) {
        const v = (C.col[(ya * C.lw + xa) * 3 + c] * (1 - tx) + C.col[(ya * C.lw + xb) * 3 + c] * tx) * (1 - ty)
          + (C.col[(yb * C.lw + xa) * 3 + c] * (1 - tx) + C.col[(yb * C.lw + xb) * 3 + c] * tx) * ty;
        F.col[i * 3 + c] = F.col[i * 3 + c] * a + v * (1 - a);
      }
      F.wt[i] = 1;
    }
  }
  const top = levels[0];
  let filled = 0;
  for (let i = 0; i < w * h; i++) {
    if (!target[i]) continue;
    const x = i % w, y = (i / w) | 0, n = 1 + (fbm(x / 3, y / 3) - .5) * 2 * grain;
    rgba[i * 4] = top.col[i * 3] * n; rgba[i * 4 + 1] = top.col[i * 3 + 1] * n; rgba[i * 4 + 2] = top.col[i * 3 + 2] * n; rgba[i * 4 + 3] = 255;
    filled++;
  }
  return filled;
}

/**
 * Which pixels band b must fill: pixels owned by nearer bands, below the
 * band's own top edge in that column (the band's skyline stays as it is).
 */
export function fillTarget(bands, w, h, b, NO = 255) {
  const t = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let top = -1;
    for (let y = 0; y < h; y++) if (bands[y * w + x] === b) { top = y; break; }
    if (top < 0) continue;
    for (let y = top; y < h; y++) { const i = y * w + x, v = bands[i]; if (v !== NO && v > b) t[i] = 1; }
  }
  return t;
}
