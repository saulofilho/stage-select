// Phase 4: what lives in the picture, its animated frames, weather. Run: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, lifeFrames, chooseWeather, isNight, particle, NONE, WATER, PLANT, LIGHT, WEATHERS, COUNT } from '../src/core/life.js';

const W = 120, H = 80;
function scene(fn) {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = fn(x, y); d.set([...c, 255], (y * W + x) * 4); }
  return { w: W, h: H, d };
}
const all = new Uint8Array(W * H).fill(1);
const share = (cls, k, y0 = 0, y1 = H) => { let n = 0, t = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) { t++; if (cls[y * W + x] === k) n++; } return n / t; };

test('rippled water below the horizon is water; flat haze is not', () => {
  const img = scene((x, y) => y < 40 ? [150, 160, 175] : y % 3 === 0 ? [90, 120, 150] : [60, 90, 125]);
  const { cls } = classify(img, all, 30);
  assert.ok(share(cls, WATER, 44, 76) > .8, 'sea');
  assert.ok(share(cls, WATER, 0, 36) < .05, 'haze');
});

test('a single ridge line is not water', () => {
  const img = scene((x, y) => y < 50 ? [120, 130, 150] : [50, 60, 80]);
  assert.equal(share(classify(img, all, 0).cls, WATER), 0);
});

test('grass blades sway as plants, any colour; flat rock does not', () => {
  const img = scene((x, y) => y > 40 ? (x % 3 === 0 ? [140, 220, 240] : [30, 70, 90]) : [90, 85, 80]);
  const { cls } = classify(img, all, 0);
  assert.ok(share(cls, PLANT, 46, 76) > .8);
  assert.ok(share(cls, PLANT, 4, 36) < .02);
});

test('small bright spots are lights, a bright wall is not', () => {
  const img = scene((x, y) => (Math.abs(x - 30) < 2 && Math.abs(y - 20) < 2) ? [255, 240, 200] : x > 80 ? [250, 245, 235] : [40, 40, 50]);
  const { cls } = classify(img, all, 0);
  assert.equal(cls[20 * W + 30], LIGHT);
  assert.equal(share(cls, LIGHT, 0, H) < .01, true);
  assert.notEqual(cls[40 * W + 100], LIGHT);
});

test('animated frames keep every pixel in the palette and only move living pixels', () => {
  const pal = [[10, 20, 40], [30, 60, 110], [60, 110, 170], [120, 170, 220], [40, 120, 40], [90, 180, 80], [250, 240, 200]];
  const w = 40, h = 20, rgba = new Uint8ClampedArray(w * h * 4), cls = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, c = x < 14 ? pal[1 + (y % 3)] : x < 28 ? pal[4 + (x % 2)] : pal[0];
    rgba.set([...c, 255], i * 4);
    cls[i] = x < 14 ? WATER : x < 28 ? PLANT : NONE;
  }
  cls[5 * w + 35] = LIGHT; rgba.set([...pal[6], 255], (5 * w + 35) * 4);
  const F = lifeFrames(rgba, w, h, cls, pal, 8);
  assert.equal(F.length, 8);
  const inPal = new Set(pal.map(c => c.join()));
  let moved = [0, 0, 0, 0];
  for (const f of F) for (let i = 0; i < w * h; i++) {
    assert.ok(inPal.has([f[i * 4], f[i * 4 + 1], f[i * 4 + 2]].join()));
    if (f[i * 4] !== rgba[i * 4] || f[i * 4 + 1] !== rgba[i * 4 + 1] || f[i * 4 + 2] !== rgba[i * 4 + 2]) moved[cls[i]]++;
  }
  assert.equal(moved[NONE], 0);
  assert.ok(moved[WATER] > 0 && moved[PLANT] > 0 && moved[LIGHT] > 0, moved.join());
});

test('weather: night → fireflies, green → leaves, warm sky → embers, else dust', () => {
  const s = (p = 0) => ({ water: 0, plant: p, light: 0 });
  assert.equal(chooseWeather({ share: s(), night: true }), 'fireflies');
  assert.equal(chooseWeather({ share: s(.3), night: false }), 'leaves');
  assert.equal(chooseWeather({ share: s(), night: false, warmSky: true }), 'embers');
  assert.equal(chooseWeather({ share: s(), night: false }), 'dust');
  assert.equal(isNight([20, 25, 40], 0, true), true);
  assert.equal(isNight([150, 180, 220], 0, true), false);
});

test('weather particles stay on screen and move with time', () => {
  for (const k of WEATHERS.filter(k => COUNT[k])) {
    let moved = 0;
    for (let i = 0; i < 20; i++) {
      const a = particle(k, i, 1, 384, 224, 50), b = particle(k, i, 1.5, 384, 224, 50);
      for (const p of [a, b]) if (p) { assert.ok(p.x >= -20 && p.x <= 384 * 1.5 && p.y >= -10 && p.y <= 224 + 20, `${k} ${p.x},${p.y}`); }
      if (a && b && (a.x !== b.x || a.y !== b.y)) moved++;
    }
    assert.ok(moved > 0, k);
  }
});
