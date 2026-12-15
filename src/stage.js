// Builds a fighting-game stage from any image. Browser only (uses canvas).
// Pipeline: cover-crop → sky mask → grade → k-means palette → dithered map →
// rim light → painted flanks, sky, far hills, line-scroll floor, crowd, frame.

import { fbm, hash, bay, rng } from './core/noise.js';
import { lum, chroma, mix, scale, hex } from './core/color.js';
import { kmeans } from './core/palette.js';
import { skyMask } from './core/sky.js';
import { grade, mapToPalette, rimLight, rampFrom, toRGBA } from './core/quantize.js';

export const W = 384, H = 224, CAM = 256, FLOOR = 178, SW = 320, SH = 192, MID_Y = 8;
/** Width a layer of parallax factor f needs to cover the whole camera course. */
export const need = f => W + Math.ceil(CAM * (1 + f) / 2) + 2;
/** Horizontal offset of a layer of factor f at camera position cam (0…CAM). */
export const off = (cam, f) => Math.round(cam * f + (CAM - CAM * f) / 2);

export const LAYERS = [
  { id: 'sky', name: 'Sky', f: .05 },
  { id: 'far2', name: 'Far hills', f: .18 },
  { id: 'far', name: 'Near hills', f: .32 },
  { id: 'mid', name: 'Your image', f: .6 },
  { id: 'crowd', name: 'Crowd', f: .66 },
  { id: 'floor', name: 'Floor (per line)', f: 1 },
  { id: 'fg', name: 'Front frame', f: 1.3 },
];

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ramp = (arr, v) => arr[Math.max(0, Math.min(arr.length - 1, Math.floor(v * arr.length)))];

/** Cover-crop the source to SW×SH, keeping a bit more of the top than the bottom. */
function sample(src) {
  const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
  let cw = sw, ch = sw * SH / SW;
  if (ch > sh) { ch = sh; cw = sh * SW / SH; }
  const cx = (sw - cw) / 2, cy = (sh - ch) * .4;
  const m = mk(SW * 2, SH * 2), mx = m.getContext('2d');
  mx.imageSmoothingQuality = 'high';
  mx.drawImage(src, cx, cy, cw, ch, 0, 0, SW * 2, SH * 2);
  const c = mk(SW, SH), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(m, 0, 0, SW, SH);
  return { w: SW, h: SH, d: x.getImageData(0, 0, SW, SH).data };
}

function canvasOf(rgba, w, h) {
  const c = mk(w, h);
  c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
  return c;
}

/**
 * The image layer, widened to cover the camera course: the image's own edges
 * are mirrored outward, sink a little and darken with distance, so the flanks
 * keep the picture's texture and silhouette with no seam.
 */
function buildMid(idx, pal) {
  const MW = need(.6), MH = 200, TX = Math.round((MW - SW) / 2);
  const src = toRGBA(idx, pal), o = new Uint8ClampedArray(MW * MH * 4);
  const reflect = v => { const p = 2 * SW; v = ((v % p) + p) % p; return v < SW ? v : p - 1 - v; };
  for (let x = 0; x < MW; x++) {
    const rel = x - TX, dist = rel < 0 ? -rel : rel >= SW ? rel - SW + 1 : 0;
    const sx = reflect(rel), drop = Math.round(dist * .14), k = 1 - Math.min(.35, dist / 380);
    for (let y = 0; y < MH; y++) {
      const sy = y - drop; if (sy < 0 || sy >= SH) continue;
      const i = (sy * SW + sx) * 4; if (!src[i + 3]) continue;
      const j = (y * MW + x) * 4, kk = dist ? k - (bay(x, y) > .3 && dist > 60 ? .04 : 0) : 1;
      o[j] = src[i] * kk; o[j + 1] = src[i + 1] * kk; o[j + 2] = src[i + 2] * kk; o[j + 3] = 255;
    }
  }
  return canvasOf(o, MW, MH);
}

function buildSky(top, bottom) {
  const c = mk(W, H), x = c.getContext('2d');
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
    const t = Math.min(1, y / 150) + bay(xx, y) * .14, band = Math.round(t * 7) / 7;
    x.fillStyle = hex(mix(top, bottom, Math.max(0, Math.min(1, band))));
    x.fillRect(xx, y, 1, 1);
  }
  return c;
}

function buildHills(w, col, top, amp, seed) {
  const c = mk(w, H), x = c.getContext('2d');
  x.fillStyle = hex(col);
  for (let xx = 0; xx < w; xx++) {
    const y = Math.round(top + (fbm(xx / 40 + seed, seed) - .5) * amp + (fbm(xx / 9 + seed, 2) - .5) * 6);
    x.fillRect(xx, y, 1, H);
    if (bay(xx, y - 1) > 0) x.fillRect(xx, y - 1, 1, 1);
  }
  return c;
}

function buildFloor(ground, patch, puddle) {
  const FW = W + CAM, FH = H - FLOOR, c = mk(FW, FH), x = c.getContext('2d');
  const o = x.createImageData(FW, FH), q = o.data;
  for (let r = 0; r < FH; r++) {
    const sc = .6 + .4 * r / (FH - 1), Z = 56 / sc;
    for (let xx = 0; xx < FW; xx++) {
      const X = (xx - FW / 2) / sc, row = Math.floor(Z / 9), sh = (row % 2) * 11;
      const fx = ((X + sh) % 22 + 22) % 22, fz = ((Z % 9) + 9) % 9;
      const h = hash(Math.floor((X + sh) / 22), row), edge = fx < 1.1 / sc * .9 || fz < .9;
      const v = .35 + h * .35 + fbm(X / 6, Z / 3) * .3 + bay(xx, r) * .15;
      let cc;
      if (edge) cc = ground[0];
      else if (fbm(X / 14 + 3, Z / 5) > .6) cc = ramp(patch, .3 + v * .5);
      else cc = ramp(ground, .15 + v * .75);
      if (fbm(X / 18 + 9, Z / 4 + 2) > .8) cc = mix(puddle, ground[0], bay(xx, r) > .2 ? .45 : .3);
      const s = 1 - .4 * Math.max(0, 1 - r / 12), i = (r * FW + xx) * 4;
      q[i] = cc[0] * s; q[i + 1] = cc[1] * s; q[i + 2] = cc[2] * s; q[i + 3] = 255;
    }
  }
  x.putImageData(o, 0, 0);
  return c;
}

function buildCrowd(pal, R) {
  const vivid = pal.filter(c => lum(c) > 50 && lum(c) < 190).sort((a, b) => chroma(b) - chroma(a)).slice(0, 6);
  const tunics = vivid.length ? vivid : pal;
  const hats = [[196, 170, 96], [150, 120, 70], [110, 60, 40], pal[Math.floor(pal.length / 2)]];
  const skins = [[205, 150, 110], [170, 110, 75], [120, 80, 55]];
  const pick = a => a[Math.floor(R() * a.length)], out = [];
  for (const [cx, n] of [[60, 6], [120, 5], [300, 4], [385, 7], [480, 5]])
    for (let i = 0; i < n; i++) out.push({
      x: cx + i * 10 + Math.round(R() * 4), y: FLOOR + 1 + Math.round(R() * 2),
      body: hex(pick(tunics)), hat: hex(pick(hats)), skin: hex(pick(skins)),
      kind: Math.floor(R() * 3), ph: R() * 6.28, sp: 2 + R() * 3, cheer: R() > .55, tall: Math.round(R() * 2),
    });
  return out;
}

function buildFrame(left, right) {
  const fgw = need(1.3), strands = [];
  const dark = r => r.slice(0, Math.max(3, Math.ceil(r.length * .6))).map(c => scale(c, .6));
  const L = dark(left), Rr = dark(right);
  for (let xx = 0; xx < fgw; xx++) {
    const edge = Math.min(xx, fgw - xx), R = xx < fgw / 2 ? L : Rr;
    if (edge > 95 && hash(xx, 1) > .03) continue;
    if (hash(xx, 2) > .55) strands.push({
      x: xx, len: Math.round(8 + hash(xx, 3) * (edge < 70 ? 130 - edge : 22)), ph: hash(xx, 4) * 6.28,
      c: hex(ramp(R, .2 + hash(xx, 5) * .5)), l: hex(ramp(R, .75 + hash(xx, 6) * .25)),
    });
  }
  return { w: fgw, strands, pillarL: L, pillarR: Rr };
}

/**
 * Build a stage. opt: { colors = 24, sat = 1.3, dither = 18, seed = 7 }.
 * Returns everything render.js needs, plus a report for the UI.
 */
export function buildStage(src, opt = {}) {
  const t0 = performance.now();
  const img = sample(src);
  const sky = skyMask(img);
  const keep = sky.mask.map(v => v ? 0 : 1);
  grade(img, keep, { sat: opt.sat ?? 1.3 });
  const pal = kmeans(img, keep, opt.colors ?? 24);
  const idx = rimLight(mapToPalette(img, keep, pal, { dither: opt.dither ?? 18 }), SW, SH, pal);

  const ramps = {
    left: rampFrom(idx, SW, SH, pal, x => x < 10),
    right: rampFrom(idx, SW, SH, pal, x => x >= SW - 10),
    ground: rampFrom(idx, SW, SH, pal, (x, y) => y >= SH - 40),
  };
  const skyTop = sky.hasSky ? sky.top : scale(pal[Math.min(2, pal.length - 1)], 1);
  const skyBot = sky.hasSky ? sky.bottom : pal[Math.min(5, pal.length - 1)];
  const mid = ramp(pal, .35);
  const R = rng(opt.seed ?? 7);

  const stage = {
    pal, sky, ramps,
    skyTop, skyBot,
    layers: {
      sky: buildSky(skyTop, skyBot),
      far2: buildHills(need(.18), mix(skyBot, mid, .3), 150, 46, 4),
      far: buildHills(need(.32), mix(skyBot, mid, .6), 164, 34, 9),
      mid: buildMid(idx, pal),
      floor: buildFloor(ramps.ground, ramps.left, skyBot),
    },
    crowd: buildCrowd(pal, R),
    frame: buildFrame(ramps.left, ramps.right),
    motes: Array.from({ length: 40 }, () => ({ x: R() * (W + CAM), y: 40 + R() * 140, ph: R() * 6.28, sp: .2 + R() * .5 })),
    birds: sky.hasSky ? Array.from({ length: 5 }, () => ({ x: R() * 600, y: 20 + R() * 50, sp: 8 + R() * 10, ph: R() * 6 })) : [],
    clouds: sky.hasSky ? 7 : 0,
    light: pal[pal.length - 1],
    dark: pal[0],
  };
  stage.ms = Math.round(performance.now() - t0);
  return stage;
}
