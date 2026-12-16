// Depth: a fast heuristic depth map, edge-aware smoothing, slicing into bands,
// island cleanup and hand-painted overrides. Pure: no DOM.
// Depth values run 0 (far) → 1 (near). Band 0 is the farthest; 255 = no band (sky).

export const NO = 255;

/**
 * Heuristic depth from three cues, each 0 (far) → 1 (near):
 * height in the frame (lower is nearer), haze (close to the sky colour is
 * farther) and texture (sharper detail is nearer). keep[i] = 0 marks sky.
 */
export function heuristicDepth(img, keep, skyColor = null) {
  const { w, h, d } = img, N = w * h, out = new Float32Array(N);
  const L = new Float32Array(N);
  for (let i = 0; i < N; i++) L[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
  // local gradient, then box-averaged over 5×5 via an integral image
  const gr = new Float32Array(N);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    gr[i] = Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + w] - L[i - w]);
  }
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += gr[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
  const box = (x, y, r) => {
    const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(w, x + r + 1), y1 = Math.min(h, y + r + 1);
    return (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  };
  let tmax = 1e-6;
  const tex = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = box(x, y, 2); tex[y * w + x] = v; if (v > tmax) tmax = v; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!keep[i]) { out[i] = 0; continue; }
    let v = y / (h - 1) * .55 + Math.min(1, tex[i] / (tmax * .6)) * .2;
    if (skyColor) {
      const dc = Math.abs(d[i * 4] - skyColor[0]) + Math.abs(d[i * 4 + 1] - skyColor[1]) + Math.abs(d[i * 4 + 2] - skyColor[2]);
      v += Math.min(1, dc / 160) * .25;
    } else v += .125;
    out[i] = v;
  }
  return out;
}

/**
 * Edge-aware smoothing (recursive filter, after Gastal & Oliveira's domain
 * transform): depth spreads along regions of similar colour and stops at edges.
 */
export function smoothDepth(D, img, keep, { iters = 3, sigma = 24, stop = 3 } = {}) {
  const { w, h, d } = img, out = Float32Array.from(D);
  const diff = (i, j) => (Math.abs(d[i * 4] - d[j * 4]) + Math.abs(d[i * 4 + 1] - d[j * 4 + 1]) + Math.abs(d[i * 4 + 2] - d[j * 4 + 2])) / 255;
  for (let it = 0; it < iters; it++) {
    const s = sigma * Math.sqrt(3) * 2 ** (iters - it - 1) / Math.sqrt(4 ** iters - 1), a = Math.exp(-Math.SQRT2 / s);
    const pass = (start, step, count, lines, lineStep) => {
      for (let l = 0; l < lines; l++) {
        const base = start + l * lineStep;
        for (let k = 1; k < count; k++) {
          const i = base + k * step, j = i - step;
          if (!keep[i] || !keep[j]) continue;
          const wgt = a ** (1 + stop * sigma * diff(i, j) / 8);
          out[i] += wgt * (out[j] - out[i]);
        }
        for (let k = count - 2; k >= 0; k--) {
          const i = base + k * step, j = i + step;
          if (!keep[i] || !keep[j]) continue;
          const wgt = a ** (1 + stop * sigma * diff(i, j) / 8);
          out[i] += wgt * (out[j] - out[i]);
        }
      }
    };
    pass(0, 1, w, h, w);   // rows
    pass(0, w, h, w, 1);   // columns
  }
  return out;
}

/**
 * Cut depth into n bands. Cuts start at quantiles and slide to the emptiest
 * histogram bin nearby, so bands split where the scene has gaps.
 */
export function sliceBands(D, keep, n) {
  const N = D.length, bands = new Uint8Array(N).fill(NO), vals = [];
  for (let i = 0; i < N; i++) if (keep[i]) vals.push(D[i]);
  if (!vals.length) return { bands, cuts: [] };
  vals.sort((a, b) => a - b);
  const lo = vals[0], hi = vals[vals.length - 1], span = Math.max(1e-6, hi - lo), B = 64;
  const hist = new Float32Array(B);
  for (const v of vals) hist[Math.min(B - 1, Math.floor((v - lo) / span * B))]++;
  const sm = hist.map((_, i) => (hist[i - 1] ?? hist[i]) * .25 + hist[i] * .5 + (hist[i + 1] ?? hist[i]) * .25);
  const cuts = [];
  for (let k = 1; k < n; k++) {
    const q = vals[Math.floor(vals.length * k / n)], qb = Math.floor((q - lo) / span * B);
    let best = qb, bv = Infinity;
    for (let b = Math.max(1, qb - 6); b <= Math.min(B - 2, qb + 6); b++) if (sm[b] < bv) { bv = sm[b]; best = b; }
    let c = lo + (best + .5) / B * span;
    if (cuts.length && c <= cuts[cuts.length - 1]) c = q;
    cuts.push(c);
  }
  for (let i = 0; i < N; i++) {
    if (!keep[i]) continue;
    let b = 0; while (b < cuts.length && D[i] >= cuts[b]) b++;
    bands[i] = b;
  }
  return { bands, cuts };
}

/** Merge connected pieces smaller than minArea into the band that surrounds them most. */
export function cleanIslands(bands, w, h, minArea) {
  const N = w * h, seen = new Uint8Array(N), q = new Int32Array(N), comp = new Int32Array(N);
  for (let s = 0; s < N; s++) {
    if (seen[s] || bands[s] === NO) continue;
    const b = bands[s]; let qh = 0, qt = 0, n = 0; q[qt++] = s; seen[s] = 1;
    const around = new Map();
    while (qh < qt) {
      const i = q[qh++], x = i % w; comp[n++] = i;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= N) continue;
        if (bands[j] === b) { if (!seen[j]) { seen[j] = 1; q[qt++] = j; } }
        else if (bands[j] !== NO) around.set(bands[j], (around.get(bands[j]) || 0) + 1);
      }
    }
    if (n >= minArea || !around.size) continue;
    let to = b, best = -1;
    for (const [k, v] of around) if (v > best) { best = v; to = k; }
    for (let k = 0; k < n; k++) bands[comp[k]] = to;
  }
  return bands;
}

/**
 * Apply a hand-painted override stored at ow×oh (any size) onto bands at w×h.
 * Override values: -1 none, 0 sky (no band), k ≥ 1 → band k-1 (clamped to n).
 * Returns the new keep mask too.
 */
export function applyOverride(bands, keep, w, h, n, ov) {
  if (!ov) return keep;
  const k2 = keep.slice();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = ov.data[Math.floor(y * ov.h / h) * ov.w + Math.floor(x * ov.w / w)];
    if (v < 0) continue;
    const i = y * w + x;
    if (v === 0) { bands[i] = NO; k2[i] = 0; }
    else { bands[i] = Math.min(n, v) - 1; k2[i] = 1; }
  }
  return k2;
}

/** Parallax factor of image band b of n: far .4 → near .62. */
export const bandFactor = (b, n) => n < 2 ? .6 : .4 + .22 * b / (n - 1);
