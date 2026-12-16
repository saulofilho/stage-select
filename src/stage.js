// Builds a fighting-game stage from any image. Browser only (uses canvas).
//
// 1. cover-crop the image to the preset's resolution, find the sky, grade it
// 2. build every layer in true colour (sky, hills, mirrored image, floor, crowd, frame)
// 3. render two reference frames and take ONE master palette from them,
//    snapped to the preset's colour depth (or its fixed palette)
// 4. quantize each layer to that palette with the chosen dither, world-locked
// 5. each frame is drawn from the quantized layers and remapped, so every pixel
//    on screen is a palette colour (render.js)

import { fbm, hash, bay, rng } from './core/noise.js';
import { lum, chroma, mix, scale, hex } from './core/color.js';
import { kmeans, nearest } from './core/palette.js';
import { skyMask } from './core/sky.js';
import { grade, mapToPalette, rampFrom, snapPalette, quantizeRGBA, remapper } from './core/quantize.js';
import { presetById, geometry, need } from './core/presets.js';
import { NO, heuristicDepth, smoothDepth, sliceBands, cleanIslands, applyOverride, bandFactor } from './core/depth.js';
import { pushPull, fillTarget } from './core/fill.js';
import { classify, lifeFrames, chooseWeather, isNight, isWarmSky, FRAMES } from './core/life.js';
import { draw } from './render.js';

const BAND_NAMES = { 1: ['Image'], 2: ['Image far', 'Image near'], 3: ['Image far', 'Image middle', 'Image near'] };
const bandName = (b, n) => BAND_NAMES[n]?.[b] ?? `Image ${b + 1} of ${n}`;

/** Every layer, back to front, for a stage with n image bands. */
export function layerList(n) {
  return [
    { id: 'sky', name: 'Sky', f: .05 },
    { id: 'far2', name: 'Far hills', f: .18 },
    { id: 'far', name: 'Near hills', f: .32 },
    ...Array.from({ length: n }, (_, b) => ({ id: `img${b}`, name: bandName(b, n), f: +bandFactor(b, n).toFixed(2), band: b })),
    { id: 'crowd', name: 'Crowd', f: .66 },
    { id: 'floor', name: 'Floor (per line)', f: 1 },
    { id: 'fg', name: 'Front frame', f: 1.3 },
  ];
}

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ctx = c => c.getContext('2d', { willReadFrequently: true });
const ramp = (arr, v) => arr[Math.max(0, Math.min(arr.length - 1, Math.floor(v * arr.length)))];

/** Cover-crop the source to SW×SH, keeping a bit more of the top than the bottom. */
export function sample(src, { SW, SH }) {
  const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
  let cw = sw, ch = sw * SH / SW;
  if (ch > sh) { ch = sh; cw = sh * SW / SH; }
  const cx = (sw - cw) / 2, cy = (sh - ch) * .4;
  const m = mk(SW * 2, SH * 2), mx = m.getContext('2d');
  mx.imageSmoothingQuality = 'high';
  mx.drawImage(src, cx, cy, cw, ch, 0, 0, SW * 2, SH * 2);
  const c = mk(SW, SH), x = ctx(c);
  x.imageSmoothingQuality = 'high';
  x.drawImage(m, 0, 0, SW, SH);
  return { w: SW, h: SH, d: x.getImageData(0, 0, SW, SH).data };
}

/**
 * One image band, widened to cover the camera course: the band's own edges are
 * mirrored outward, sink a little and darken with distance.
 */
function buildBand(rgba, G, f) {
  const { SW, SH } = G, MW = need(G, f), MH = G.FLOOR + 22 - G.MID_Y, TX = Math.round((MW - SW) / 2);
  const o = new Uint8ClampedArray(MW * MH * 4), k0 = G.W / 384, map = new Int32Array(MW * MH).fill(-1);
  const reflect = v => { const p = 2 * SW; v = ((v % p) + p) % p; return v < SW ? v : p - 1 - v; };
  for (let x = 0; x < MW; x++) {
    const rel = x - TX, dist = rel < 0 ? -rel : rel >= SW ? rel - SW + 1 : 0;
    const sx = reflect(rel), drop = Math.round(dist * .14), k = 1 - Math.min(.35, dist / (380 * k0));
    for (let y = 0; y < MH; y++) {
      const sy = y - drop; if (sy < 0 || sy >= SH) continue;
      const si = (sy * SW + sx) * 4; if (!rgba[si + 3]) continue;
      const j = (y * MW + x) * 4;
      o[j] = rgba[si] * k; o[j + 1] = rgba[si + 1] * k; o[j + 2] = rgba[si + 2] * k; o[j + 3] = 255;
      map[y * MW + x] = si / 4;
    }
  }
  const c = mk(MW, MH); ctx(c).putImageData(new ImageData(o, MW, MH), 0, 0);
  c.map = map;   // which image pixel each layer pixel came from (-1: none)
  return c;
}

/** Depth 0 (far) → 1 (near) per pixel: from an AI depth image if given, else the heuristic. */
function depthOf(img, keep, sky, G, depthSrc) {
  if (depthSrc) {
    const dm = sample(depthSrc, G), D = new Float32Array(G.SW * G.SH);
    for (let i = 0; i < D.length; i++) D[i] = dm.d[i * 4] / 255;
    return smoothDepth(D, img, keep, { iters: 1, sigma: 6 });
  }
  return smoothDepth(heuristicDepth(img, keep, sky.hasSky ? sky.bottom : null), img, keep);
}

function buildSky(G, top, bottom) {
  const c = mk(G.W, G.H), x = ctx(c), gr = x.createLinearGradient(0, 0, 0, G.H * .67);
  gr.addColorStop(0, hex(top)); gr.addColorStop(1, hex(bottom));
  x.fillStyle = gr; x.fillRect(0, 0, G.W, G.H);
  return c;
}

function buildHills(G, w, col, top, amp, seed) {
  const c = mk(w, G.H), x = ctx(c), k = G.W / 384;
  x.fillStyle = hex(col);
  for (let xx = 0; xx < w; xx++) {
    const y = Math.round(top + (fbm(xx / (40 * k) + seed, seed) - .5) * amp + (fbm(xx / (9 * k) + seed, 2) - .5) * 6 * k);
    x.fillRect(xx, y, 1, G.H);
  }
  return c;
}

function buildFloor(G, ground, patch, puddle) {
  const FW = G.W + G.CAM, FH = G.H - G.FLOOR, k = G.W / 384, c = mk(FW, FH), x = ctx(c);
  const o = x.createImageData(FW, FH), q = o.data, T = 22 * k, D = 9 * k;
  for (let r = 0; r < FH; r++) {
    const sc = .6 + .4 * r / Math.max(1, FH - 1), Z = 56 * k / sc;
    for (let xx = 0; xx < FW; xx++) {
      const X = (xx - FW / 2) / sc, row = Math.floor(Z / D), sh = (row % 2) * T / 2;
      const fx = ((X + sh) % T + T) % T, fz = ((Z % D) + D) % D;
      const h = hash(Math.floor((X + sh) / T), row), edge = fx < 1.1 / sc * .9 || fz < .9;
      const v = .35 + h * .35 + fbm(X / (6 * k), Z / (3 * k)) * .3;
      let cc;
      if (edge) cc = ground[0];
      else if (fbm(X / (14 * k) + 3, Z / (5 * k)) > .6) cc = ramp(patch, .3 + v * .5);
      else cc = mix(ramp(ground, .15 + v * .75), ramp(ground, .2 + v * .75), h);
      if (fbm(X / (18 * k) + 9, Z / (4 * k) + 2) > .8) cc = mix(puddle, ground[0], .35);
      const s = 1 - .4 * Math.max(0, 1 - r / (12 * k)), i = (r * FW + xx) * 4;
      q[i] = cc[0] * s; q[i + 1] = cc[1] * s; q[i + 2] = cc[2] * s; q[i + 3] = 255;
    }
  }
  x.putImageData(o, 0, 0);
  return c;
}

function buildCrowd(G, pal, R) {
  const vivid = pal.filter(c => lum(c) > 50 && lum(c) < 190).sort((a, b) => chroma(b) - chroma(a)).slice(0, 6);
  const tunics = vivid.length ? vivid : pal;
  const hats = [[196, 170, 96], [150, 120, 70], [110, 60, 40], pal[Math.floor(pal.length / 2)]];
  const skins = [[205, 150, 110], [170, 110, 75], [120, 80, 55]];
  const pick = a => a[Math.floor(R() * a.length)], out = [], k = G.W / 384;
  for (const [cx, n] of [[60, 6], [120, 5], [300, 4], [385, 7], [480, 5]])
    for (let i = 0; i < Math.max(2, Math.round(n * k)); i++) out.push({
      x: Math.round(cx * k) + i * 10 + Math.round(R() * 4), y: G.FLOOR + 1 + Math.round(R() * 2),
      body: hex(pick(tunics)), hat: hex(pick(hats)), skin: hex(pick(skins)),
      kind: Math.floor(R() * 3), ph: R() * 6.28, sp: 2 + R() * 3, cheer: R() > .55, tall: Math.round(R() * 2),
    });
  return out;
}

function buildFrame(G, left, right) {
  const fgw = need(G, 1.3), strands = [], k = G.W / 384;
  const dark = r => r.slice(0, Math.max(3, Math.ceil(r.length * .6))).map(c => scale(c, .6));
  const L = dark(left), Rr = dark(right);
  for (let xx = 0; xx < fgw; xx++) {
    const edge = Math.min(xx, fgw - xx), R = xx < fgw / 2 ? L : Rr;
    if (edge > 95 * k && hash(xx, 1) > .03) continue;
    if (hash(xx, 2) > .55) strands.push({
      x: xx, len: Math.round((8 + hash(xx, 3) * (edge < 70 * k ? 130 - edge / k : 22)) * G.H / 224), ph: hash(xx, 4) * 6.28,
      c: hex(ramp(R, .2 + hash(xx, 5) * .5)), l: hex(ramp(R, .75 + hash(xx, 6) * .25)),
    });
  }
  return { w: fgw, strands, pillarL: L, pillarR: Rr, pw: Math.max(10, Math.round(24 * k)) };
}

const lumRange = d => {
  const ls = [];
  for (let i = 0; i < d.length; i += 16) ls.push(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11);
  ls.sort((a, b) => a - b);
  return [ls[Math.floor(ls.length * .02)], ls[Math.floor(ls.length * .98)]];
};

/**
 * Build a stage. opt: { preset = 'free', colors, dither = 'bayer', seed = 7,
 *   bands = 3, depth (AI depth image, optional), override ({ w, h, data }) }.
 * Returns everything render.js needs, plus a report for the UI.
 */
export function buildStage(src, opt = {}) {
  const t0 = performance.now();
  const P = presetById(opt.preset), G = geometry(P.w, P.h), { SW, SH } = G;
  const colors = P.fixed ? P.fixed.length : Math.max(2, Math.min(64, opt.colors ?? P.colors));
  const dither = opt.dither ?? 'bayer';

  // 1. image
  const img = sample(src, G);
  const sky = skyMask(img);
  const nb = Math.max(1, Math.min(5, opt.bands ?? 3));
  const keep = applyOverride(new Uint8Array(SW * SH), sky.mask.map(v => v ? 0 : 1), SW, SH, nb, opt.override);
  grade(img, keep, { sat: opt.sat ?? 1.3 });
  const view = img.d.slice();

  // depth → bands → cleanup → hand edits
  // what lives in the picture: water, plants, lights
  let horizon = 0;
  for (let i = 0; i < SW * SH; i++) if (sky.mask[i]) horizon = Math.max(horizon, (i / SW) | 0);
  const life = classify(img, keep, sky.hasSky ? horizon : Math.round(SH * .3));
  const D = depthOf(img, keep, sky, G, opt.depth);
  const { bands, cuts } = sliceBands(D, keep, nb);
  cleanIslands(bands, SW, SH, Math.round(SW * SH * .004));
  applyOverride(bands, keep, SW, SH, nb, opt.override);

  // working palette, only to pick colours for the painted parts
  const pal0 = kmeans(img, keep, 24);
  const idx0 = mapToPalette(img, keep, pal0, { dither: 0 });
  const edge = Math.max(4, Math.round(SW / 32));
  const ramps = {
    left: rampFrom(idx0, SW, SH, pal0, x => x < edge),
    right: rampFrom(idx0, SW, SH, pal0, x => x >= SW - edge),
    ground: rampFrom(idx0, SW, SH, pal0, (x, y) => y >= SH - Math.round(SH * .2)),
  };
  const skyTop = sky.hasSky ? sky.top : pal0[Math.min(2, pal0.length - 1)];
  const skyBot = sky.hasSky ? sky.bottom : pal0[Math.min(5, pal0.length - 1)];
  const midC = ramp(pal0, .35), R = rng(opt.seed ?? 7), hk = G.H / 224;

  // 2. true-colour layers
  const raw = {
    sky: buildSky(G, skyTop, skyBot),
    far2: buildHills(G, need(G, .18), mix(skyBot, midC, .3), 150 * hk, 46 * hk, 4),
    far: buildHills(G, need(G, .32), mix(skyBot, midC, .6), 164 * hk, 34 * hk, 9),
    floor: buildFloor(G, ramps.ground, ramps.left, skyBot),
  };
  const list = layerList(nb);
  for (const l of list) if (l.band !== undefined) {
    const rgba = new Uint8ClampedArray(SW * SH * 4);
    for (let i = 0; i < SW * SH; i++) if (bands[i] === l.band) {
      rgba[i * 4] = img.d[i * 4]; rgba[i * 4 + 1] = img.d[i * 4 + 1]; rgba[i * 4 + 2] = img.d[i * 4 + 2]; rgba[i * 4 + 3] = 255;
    }
    if (l.band < nb - 1) pushPull(rgba, SW, SH, fillTarget(bands, SW, SH, l.band, NO));
    raw[l.id] = buildBand(rgba, G, l.f);
  }
  let ml = 0; for (let i = 0; i < SW * SH; i++) ml += img.d[i * 4] * .3 + img.d[i * 4 + 1] * .59 + img.d[i * 4 + 2] * .11;
  life.night = isNight(skyTop, ml / (SW * SH), sky.hasSky);
  life.warmSky = sky.hasSky && isWarmSky(skyTop, skyBot);
  life.weather = chooseWeather(life);
  const S = {
    stars: life.night && sky.hasSky ? Array.from({ length: Math.round(50 * G.W / 384) }, () => ({ x: Math.floor(R() * G.W), y: Math.floor(R() * G.H * .45), ph: R() * 6.28 })) : [],
    G, P, dither, sky, ramps, skyTop, skyBot, raw, layers: raw,
    list, bands, cuts, depthMap: D, view, nb, depthSource: opt.depth ? 'ai' : 'fast',
    crowd: buildCrowd(G, pal0, R),
    frame: buildFrame(G, ramps.left, ramps.right),
    life, cheer: 0,
    birds: sky.hasSky ? Array.from({ length: 5 }, () => ({ x: R() * 600, y: (20 + R() * 50) * hk, sp: 8 + R() * 10, ph: R() * 6 })) : [],
    clouds: sky.hasSky ? 7 : 0,
    light: pal0[pal0.length - 1], dark: pal0[0],
  };

  // 3. one master palette from two reference frames
  const ALL = Object.fromEntries(list.map(l => [l.id, true]));
  const ref = mk(G.W, G.H * 2), rx = ctx(ref), tmp = mk(G.W, G.H), tx = ctx(tmp);
  draw(tx, S, 0, 3, ALL); rx.drawImage(tmp, 0, 0);
  draw(tx, S, G.CAM, 3, ALL); rx.drawImage(tmp, 0, G.H);
  const rd = rx.getImageData(0, 0, G.W, G.H * 2).data;
  const pal = P.fixed ? P.fixed.map(c => c.slice())
    : snapPalette(kmeans({ w: G.W, h: G.H * 2, d: rd }, new Uint8Array(G.W * G.H * 2).fill(1), colors), P.bits);
  const range = lumRange(rd), mono = !!P.mono;

  // 4. quantize the layers (dither grid locked to each layer)
  const layers = {};
  for (const [id, c] of Object.entries(raw)) {
    const q = mk(c.width, c.height), x = ctx(q);
    x.drawImage(c, 0, 0);
    const im = x.getImageData(0, 0, c.width, c.height);
    quantizeRGBA(im.data, c.width, c.height, pal, { mode: dither, mono, lumRange: range });
    if (id.startsWith('img')) rim(im.data, c.width, c.height, pal);
    x.putImageData(im, 0, 0);
    layers[id] = q;
    // animated frames for image layers that hold water, plants or lights
    if (id.startsWith('img') && c.map) {
      const cl = new Uint8Array(c.width * c.height);
      let any = 0;
      for (let i = 0; i < cl.length; i++) { const m = c.map[i]; if (m >= 0 && (cl[i] = life.cls[m])) any++; }
      if (any > 20) layers[id] = lifeFrames(im.data, c.width, c.height, cl, pal, FRAMES).map(f => {
        const fc = mk(c.width, c.height); ctx(fc).putImageData(new ImageData(f, c.width, c.height), 0, 0); return fc;
      });
    }
  }
  S.layers = layers;
  S.pal = pal;
  S.remap = remapper(pal, { mono, lumRange: range });
  S.ms = Math.round(performance.now() - t0);
  return S;
}

/** One-pixel highlight on every edge lit from above, in the pixel's own hue. */
function rim(d, w, h, pal) {
  for (let y = h - 1; y > 0; y--) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (!d[i + 3] || d[i + 3 - w * 4]) continue;
    const k = nearest(d[i] * 1.3 + 24, d[i + 1] * 1.3 + 24, d[i + 2] * 1.3 + 24, pal);
    d[i] = pal[k][0]; d[i + 1] = pal[k][1]; d[i + 2] = pal[k][2];
  }
}
