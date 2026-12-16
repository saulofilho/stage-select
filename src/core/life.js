// Life: find water, plants and lights in the image, animate them by palette
// cycling and pixel sway in a few precomputed frames, pick a weather for the
// scene, and place weather particles. Pure: no DOM.

import { hash } from './noise.js';
import { lum } from './color.js';

export const NONE = 0, WATER = 1, PLANT = 2, LIGHT = 3;
export const FRAMES = 8, FPS = 8;

/** Local texture: gradient magnitude averaged over a (2r+1)² box. */
function texture(img, r = 2) {
  const { w, h, d } = img, N = w * h, L = new Float32Array(N), gx = new Float32Array(N), gy = new Float32Array(N);
  for (let i = 0; i < N; i++) L[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; gx[i] = Math.abs(L[i + 1] - L[i - 1]); gy[i] = Math.abs(L[i + w] - L[i - w]); }
  const integ = A => {
    const I = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let a = 0; for (let x = 0; x < w; x++) { a += A[y * w + x]; const k = (y + 1) * (w + 1) + x + 1; I[k] = I[k - w - 1] + a; } }
    return I;
  };
  // ripples: rows that are a local light or dark peak against both neighbours
  const E = new Float32Array(N);
  for (let y = 1; y < h - 1; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = L[i] - L[i - w], b = L[i] - L[i + w];
    if ((a > 1.5 && b > 1.5) || (a < -1.5 && b < -1.5)) E[i] = 1;
  }
  const IX = integ(gx), IY = integ(gy), IL = integ(L), IE = integ(E);
  const box = (A, x, y, rr) => {
    const x0 = Math.max(0, x - rr), y0 = Math.max(0, y - rr), x1 = Math.min(w, x + rr + 1), y1 = Math.min(h, y + rr + 1);
    return (A[y1 * (w + 1) + x1] - A[y0 * (w + 1) + x1] - A[y1 * (w + 1) + x0] + A[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  };
  const T = new Float32Array(N), M = new Float32Array(N), AN = new Float32Array(N), GY = new Float32Array(N), RP = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, bx = box(IX, x, y, r), by = box(IY, x, y, r);
    T[i] = bx + by; GY[i] = by; RP[i] = box(IE, x, y, 3); AN[i] = (by + 1) / (bx + 1); M[i] = box(IL, x, y, 4);
  }
  return { L, T, M, AN, GY, RP };
}

/**
 * Classify each kept pixel as water, plant, light or nothing.
 * Water: not warm, below the horizon, with sideways ripples (texture far
 * stronger down than across: haze is flat, grass and rock are not sideways)
 * and many light/dark rows on top of each other (a ridge is one edge).
 * Plant: green and textured, or (any colour, not dark) grass-like: blades
 * make the texture far stronger across than down. Light: small spots much brighter
 * than their surroundings.
 */
export function classify(img, keep, horizon = 0) {
  const { w, h, d } = img, N = w * h, cls = new Uint8Array(N);
  const { L, T, M, AN, GY, RP } = texture(img);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!keep[i]) continue;
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (L[i] > 185 && L[i] - M[i] > 80 && r >= b) cls[i] = LIGHT;
    // water: ripples run sideways, so brightness changes far more down than across
    else if (y >= horizon && L[i] > 30 && b >= r - 4 && AN[i] > 1.6 && GY[i] > 3 && RP[i] > .14) cls[i] = WATER;
    else if ((g >= r - 2 && g > b + 10 && sat > 14 && T[i] > 14) || (y > h * .4 && AN[i] < .6 && T[i] > 18 && M[i] > 45)) cls[i] = PLANT;
  }
  // majority filter for water and plants (lights stay small on purpose)
  const out = cls.slice();
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (cls[i] === LIGHT) continue;
    const n = [0, 0, 0, 0];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) n[cls[i + dy * w + dx]]++;
    if (!keep[i]) continue;
    out[i] = n[WATER] >= 5 ? WATER : n[PLANT] >= 5 ? PLANT : n[cls[i]] >= 3 ? cls[i] : NONE;
  }
  // lights are small spots (drop bright blobs bigger than a lamp);
  // water is a wide sheet (drop specks and thin ridge lines)
  const maxLamp = Math.max(12, Math.round(N / 3000)), seen = new Uint8Array(N), stack = [];
  for (let s0 = 0; s0 < N; s0++) {
    const k = out[s0]; if ((k !== LIGHT && k !== WATER) || seen[s0]) continue;
    const comp = []; stack.push(s0); seen[s0] = 1;
    let x0 = w, x1 = 0;
    while (stack.length) {
      const i = stack.pop(); comp.push(i);
      const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx; if (out[j] === k && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    const drop = k === LIGHT ? comp.length > maxLamp : comp.length < N * .003 || x1 - x0 < w * .15 || comp.length < (x1 - x0) * 3;
    if (drop) for (const i of comp) out[i] = NONE;
  }
  let kept = 0; const c = [0, 0, 0, 0];
  for (let i = 0; i < N; i++) if (keep[i]) { kept++; c[out[i]]++; }
  const share = { water: c[WATER] / Math.max(1, kept), plant: c[PLANT] / Math.max(1, kept), light: c[LIGHT] / Math.max(1, kept) };
  return { cls: out, share };
}

/**
 * K frames of one quantized layer. rgba: the layer (palette colours, alpha);
 * cls: class per layer pixel; pal: the master palette. Water cycles along its
 * own ramp of palette colours in moving ripples, plants sway a pixel in the
 * wind, lights flicker. Every output pixel is still a palette colour.
 */
export function lifeFrames(rgba, w, h, cls, pal, K = FRAMES) {
  const key = (r, g, b) => (r << 16) | (g << 8) | b;
  const pidx = new Map(pal.map((c, i) => [key(...c), i]));
  // water ramp: palette colours used by water, dark → light
  const used = new Set();
  for (let i = 0; i < w * h; i++) if (cls[i] === WATER && rgba[i * 4 + 3]) used.add(pidx.get(key(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2])));
  used.delete(undefined);
  const ramp = [...used].sort((a, b) => lum(pal[a]) - lum(pal[b]));
  const rpos = new Map(ramp.map((p, i) => [p, i]));
  const lightest = pal.length - 1;
  const frames = [];
  for (let k = 0; k < K; k++) {
    const o = rgba.slice(), ph = 2 * Math.PI * k / K;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, c = cls[i]; if (!c || !rgba[i * 4 + 3]) continue;
      let src = -1;
      if (c === WATER && ramp.length > 1) {
        const p = pidx.get(key(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]));
        const s = Math.sin(ph + y * .9 + Math.sin(x * .07 + y * .3) * 2.2);
        const step = s > .8 ? 1 : s < -.88 ? -1 : 0;
        if (step && rpos.has(p)) { const q = ramp[Math.max(0, Math.min(ramp.length - 1, rpos.get(p) + step))]; o[i * 4] = pal[q][0]; o[i * 4 + 1] = pal[q][1]; o[i * 4 + 2] = pal[q][2]; }
        continue;
      }
      if (c === PLANT) {
        const dx = Math.round(Math.sin(ph + y * .18 + x * .03) * 1.2);
        if (dx) { const j = i - dx; if (x - dx >= 0 && x - dx < w && cls[j] === PLANT && rgba[j * 4 + 3]) src = j; }
      }
      if (c === LIGHT) {
        const on = hash(x * 7 + k, y * 13 + (k >> 1)) > .35;
        if (!on) { const q = Math.max(0, (pidx.get(key(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2])) ?? lightest) - 2); o[i * 4] = pal[q][0]; o[i * 4 + 1] = pal[q][1]; o[i * 4 + 2] = pal[q][2]; }
        continue;
      }
      if (src >= 0) { o[i * 4] = rgba[src * 4]; o[i * 4 + 1] = rgba[src * 4 + 1]; o[i * 4 + 2] = rgba[src * 4 + 2]; }
    }
    frames.push(o);
  }
  return frames;
}

export const WEATHERS = ['auto', 'none', 'dust', 'rain', 'snow', 'leaves', 'embers', 'fireflies'];

/** Weather that suits the scene. */
export function chooseWeather({ share, night, warmSky }) {
  if (night) return 'fireflies';
  if (share.plant > .2) return 'leaves';
  if (warmSky) return 'embers';
  return 'dust';
}

/** Is the scene a night scene? (sky or, without sky, the whole image is dark) */
export const isNight = (skyTop, meanLum, hasSky) => hasSky ? lum(skyTop) < 70 : meanLum < 55;
export const isWarmSky = (skyTop, skyBot) => skyBot[0] > skyBot[2] + 25 || skyTop[0] > skyTop[2] + 30;

/**
 * Particle i of a weather at time t, on a W×H screen with camera shift cx (px).
 * Stateless: positions come from the index and the clock, wrapped to the screen.
 * Returns { x, y, len, tone } (tone 0 dark … 1 light) or null when hidden.
 */
export function particle(kind, i, t, W, H, cx) {
  const r1 = hash(i, 1), r2 = hash(i, 2), r3 = hash(i, 3), k = H / 224;
  const wrap = (v, m) => ((v % m) + m) % m;
  switch (kind) {
    case 'rain': { const sp = (220 + r2 * 120) * k; return { x: wrap(r1 * (W + 40) - t * sp * .25 - cx * 1.1, W + 40) - 20, y: wrap(r3 * H + t * sp, H + 10) - 10, len: Math.round((4 + r2 * 3) * k), slant: 1, tone: .8 }; }
    case 'snow': { const sp = (14 + r2 * 16) * k; return { x: wrap(r1 * W + Math.sin(t * (.6 + r3) + i) * 6 * k - cx * (.8 + r2 * .4), W), y: wrap(r3 * H + t * sp, H), len: r2 > .8 ? 2 : 1, tone: 1 }; }
    case 'leaves': { const sp = (16 + r2 * 14) * k; return { x: wrap(r1 * W + Math.sin(t * (1 + r3) + i) * 14 * k - t * 8 * k - cx, W), y: wrap(r3 * H + t * sp, H), len: 2, tone: r2, flip: Math.sin(t * 6 + i) > 0 }; }
    case 'embers': { const sp = (10 + r2 * 18) * k; const y = wrap(r3 * H - t * sp, H); return { x: wrap(r1 * W + Math.sin(t * 2 + i) * 5 * k - cx * .9, W), y, len: 1, tone: .5 + .5 * Math.sin(t * 9 + i * 3), fade: y / H }; }
    case 'fireflies': { const on = Math.sin(t * (1.5 + r2) + i * 2.1); if (on < .2) return null; return { x: wrap(r1 * W + Math.sin(t * .4 + i) * 20 * k - cx * .9, W), y: H * .35 + r3 * H * .5 + Math.sin(t * .7 + i * 1.3) * 10 * k, len: 1, tone: on }; }
    case 'dust': { return { x: wrap(r1 * (W * 1.5) + t * 6 * (.2 + r2 * .5) - cx * .9, W * 1.5), y: (40 + r3 * 140) * k + Math.sin(t * (.2 + r2 * .5) * 3 + r1 * 6) * 6 * k, len: 1, tone: Math.sin(t * 2 + r1 * 6) > .3 ? 1 : .55 }; }
    default: return null;
  }
}
export const COUNT = { rain: 140, snow: 110, leaves: 34, embers: 46, fireflies: 30, dust: 40, none: 0 };
