// Tests for the pure pipeline functions, on synthetic images. Run: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { skyMask } from '../src/core/sky.js';
import { kmeans, nearest } from '../src/core/palette.js';
import { grade, mapToPalette, rimLight, rampFrom } from '../src/core/quantize.js';
import { hash } from '../src/core/noise.js';
import { lum } from '../src/core/color.js';

const W = 120, H = 80;
function image(fn) {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [r, g, b] = fn(x, y), i = (y * W + x) * 4;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  return { w: W, h: H, d };
}
const noise = (x, y, k) => (hash(x, y) - .5) * k;
// blue gradient sky over a textured green hill whose top is a sine curve
const hillTop = x => 40 + Math.round(Math.sin(x / 15) * 8);
const landscape = () => image((x, y) => y < hillTop(x)
  ? [90 + y, 140 + y, 220]
  : [50 + noise(x, y, 60), 110 + noise(x, y, 60), 40 + noise(x, y, 40)]);

test('sky: finds a gradient sky and stops at the hill', () => {
  const s = skyMask(landscape());
  assert.equal(s.hasSky, true);
  let skyHit = 0, skyTotal = 0, hillHit = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sky = y < hillTop(x), m = s.mask[y * W + x];
    if (sky) { skyTotal++; skyHit += m; } else hillHit += m;
  }
  assert.ok(skyHit / skyTotal > .95, `sky coverage ${skyHit / skyTotal}`);
  assert.equal(hillHit, 0);
  assert.ok(s.top[2] > s.top[0], 'sky colour is blue');
});

test('sky: a busy image with no sky gets none', () => {
  const s = skyMask(image((x, y) => [hash(x, y) * 255, hash(y, x) * 255, hash(x + 9, y) * 255]));
  assert.equal(s.hasSky, false);
  assert.equal(s.mask.reduce((a, b) => a + b, 0), 0);
});

test('sky: small overlay text inside the sky is absorbed', () => {
  const s = skyMask(image((x, y) => (x > 4 && x < 20 && y > 4 && y < 8)
    ? [255, 255, 255]
    : y < 50 ? [180, 190, 200] : [60 + noise(x, y, 80), 50, 40]));
  assert.equal(s.mask[6 * W + 10], 1);
});

test('palette: k-means is deterministic, sorted dark to light, within K', () => {
  const img = landscape(), keep = new Uint8Array(W * H).fill(1);
  const a = kmeans(img, keep, 12), b = kmeans(img, keep, 12);
  assert.deepEqual(a, b);
  assert.ok(a.length <= 12 && a.length >= 4);
  for (let i = 1; i < a.length; i++) assert.ok(lum(a[i]) >= lum(a[i - 1]));
});

test('quantize: every kept pixel maps to a palette index, masked ones to 255', () => {
  const img = landscape(), s = skyMask(img), keep = s.mask.map(v => v ? 0 : 1);
  grade(img, keep);
  const pal = kmeans(img, keep, 16);
  const idx = rimLight(mapToPalette(img, keep, pal), W, H, pal);
  for (let i = 0; i < idx.length; i++) {
    if (keep[i]) assert.ok(idx[i] < pal.length);
    else assert.equal(idx[i], 255);
  }
  // rim: the top pixel of the hill is at least as light as the one below it
  const x = 30, y = hillTop(x);
  assert.ok(lum(pal[idx[y * W + x]]) >= lum(pal[idx[(y + 3) * W + x]]) - 1);
});

test('ramps: colours come from the selected region, sorted', () => {
  const pal = [[0, 0, 0], [100, 0, 0], [0, 200, 0], [250, 250, 250]];
  const three = new Uint8Array(W * H).map((_, i) => (i % W) < 10 ? ((i / W) | 0) % 3 : 3);
  assert.deepEqual(rampFrom(three, W, H, pal, x => x < 10), [[0, 0, 0], [100, 0, 0], [0, 200, 0]]);
  const two = new Uint8Array(W * H).map((_, i) => (i % W) < 10 ? 1 + ((i / W) | 0) % 2 : 3);
  assert.deepEqual(rampFrom(two, W, H, pal, x => x < 10), pal, 'fewer than 3 colours falls back to the palette');
  assert.equal(nearest(10, 190, 5, pal), 2);
});
