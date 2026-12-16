// Phase 2: depth, bands, islands, overrides, hole filling. Run: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { NO, heuristicDepth, smoothDepth, sliceBands, cleanIslands, applyOverride, bandFactor } from '../src/core/depth.js';
import { pushPull, fillTarget } from '../src/core/fill.js';
import { hash } from '../src/core/noise.js';

const W = 96, H = 64;
const image = fn => {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [r, g, b] = fn(x, y), i = (y * W + x) * 4;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  return { w: W, h: H, d };
};
// sky (rows < 16), hazy far mountains (16–31), sharp green ground (32+)
const scene = () => image((x, y) => y < 16 ? [170, 190, 220]
  : y < 32 ? [140 + (hash(x, y) - .5) * 6, 155, 185]
  : [60 + (hash(x, y) - .5) * 90, 120 + (hash(y, x) - .5) * 90, 40]);
const keepOf = () => new Uint8Array(W * H).map((_, i) => (i / W | 0) < 16 ? 0 : 1);
const mean = (D, y0, y1) => { let s = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) { s += D[y * W + x]; n++; } return s / n; };

test('heuristic depth: lower, sharper, less hazy is nearer; sky is 0', () => {
  const img = scene(), keep = keepOf();
  const D = smoothDepth(heuristicDepth(img, keep, [170, 190, 220]), img, keep);
  assert.equal(D[5 * W + 5], 0);
  assert.ok(mean(D, 40, 64) > mean(D, 16, 30) + .15, `${mean(D, 40, 64)} vs ${mean(D, 16, 30)}`);
});

test('smoothing stops at colour edges', () => {
  const img = scene(), keep = keepOf();
  const D = new Float32Array(W * H).map((_, i) => (i / W | 0) >= 32 ? 1 : (i / W | 0) >= 16 ? 0 : 0);
  const S = smoothDepth(D, img, keep);
  assert.ok(S[24 * W + 40] < .3, `far stays far: ${S[24 * W + 40]}`);
  assert.ok(S[50 * W + 40] > .7, `near stays near: ${S[50 * W + 40]}`);
});

test('slicing: n ordered bands, every kept pixel in one, sky in none', () => {
  const img = scene(), keep = keepOf();
  const D = smoothDepth(heuristicDepth(img, keep, [170, 190, 220]), img, keep);
  for (const n of [2, 3, 5]) {
    const { bands, cuts } = sliceBands(D, keep, n);
    assert.equal(cuts.length, n - 1);
    for (let k = 1; k < cuts.length; k++) assert.ok(cuts[k] > cuts[k - 1]);
    for (let i = 0; i < W * H; i++) {
      if (keep[i]) assert.ok(bands[i] < n);
      else assert.equal(bands[i], NO);
    }
  }
  const { bands } = sliceBands(D, keep, 2);
  assert.equal(bands[20 * W + 10], 0, 'mountains are the far band');
  assert.equal(bands[60 * W + 10], 1, 'ground is the near band');
});

test('islands: small pieces join the band around them', () => {
  const b = new Uint8Array(W * H).fill(1);
  b[30 * W + 30] = 0; b[30 * W + 31] = 0;
  for (let x = 0; x < W; x++) b[x] = NO;
  cleanIslands(b, W, H, 10);
  assert.equal(b[30 * W + 30], 1);
  assert.equal(b[0], NO, 'sky untouched');
});

test('override: painted at another size, maps onto bands and keep', () => {
  const bands = new Uint8Array(W * H).fill(0), keep = new Uint8Array(W * H).fill(1);
  const ov = { w: 32, h: 16, data: new Int8Array(32 * 16).fill(-1) };
  ov.data[0] = 0;            // top-left → sky
  ov.data[8 * 32 + 8] = 9;    // middle → band 9, clamped to n=3 → band 2
  const k2 = applyOverride(bands, keep, W, H, 3, ov);
  assert.equal(bands[0], NO); assert.equal(k2[0], 0);
  const y = Math.floor(8 * H / 16) + 1, x = Math.floor(8 * W / 32) + 1;
  assert.equal(bands[y * W + x], 2);
  assert.equal(bandFactor(0, 3), .4); assert.ok(Math.abs(bandFactor(2, 3) - .62) < 1e-9);
});

test('fill: the far band fills under nearer bands, below its own skyline only', () => {
  const bands = new Uint8Array(W * H).fill(NO);
  for (let y = 10; y < H; y++) for (let x = 0; x < W; x++) bands[y * W + x] = y < 30 ? 0 : 1;
  for (let y = 20; y < 30; y++) for (let x = 40; x < 50; x++) bands[y * W + x] = 1; // near object inside far band
  const t = fillTarget(bands, W, H, 0);
  assert.equal(t[5 * W + 45], 0, 'above the skyline stays empty');
  assert.equal(t[25 * W + 45], 1, 'behind the near object gets filled');
  assert.equal(t[50 * W + 10], 1, 'under the near band gets filled');
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) if (bands[i] === 0) { rgba[i * 4] = 200; rgba[i * 4 + 1] = 100; rgba[i * 4 + 2] = 50; rgba[i * 4 + 3] = 255; }
  const n = pushPull(rgba, W, H, t);
  assert.equal(n, t.reduce((a, b) => a + b, 0));
  for (let i = 0; i < W * H; i++) if (t[i]) {
    assert.equal(rgba[i * 4 + 3], 255);
    assert.ok(Math.abs(rgba[i * 4] - 200) < 25 && Math.abs(rgba[i * 4 + 2] - 50) < 10, 'filled with the band\'s colour');
  }
});
