// Phase 1: presets, colour depth, dithering, frame remap. Run: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { snap, snapPalette, quantizeRGBA, remapper, spread } from '../src/core/quantize.js';
import { PRESETS, GB_GREENS, geometry, need, off } from '../src/core/presets.js';
import { lum } from '../src/core/color.js';

const gradient = (w, h, alphaHole = false) => {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    d[i] = x / (w - 1) * 255; d[i + 1] = y / (h - 1) * 255; d[i + 2] = 128;
    d[i + 3] = alphaHole && x < 4 ? 0 : 255;
  }
  return d;
};
const colours = d => { const s = new Set(); for (let i = 0; i < d.length; i += 4) if (d[i + 3]) s.add(`${d[i]},${d[i + 1]},${d[i + 2]}`); return s; };

test('snap: channels land on the bit-depth grid', () => {
  for (const bits of [3, 4, 5]) {
    const L = (1 << bits) - 1;
    for (let v = 0; v <= 255; v += 7) {
      const [r] = snap([v, 0, 0], bits);
      assert.ok(Math.abs(Math.round(r / 255 * L) * 255 / L - r) < 1);
    }
  }
  assert.deepEqual(snap([300, -4, 127.6], 8), [255, 0, 128]);
});

test('snapPalette: dedupes and sorts dark to light', () => {
  const p = snapPalette([[200, 200, 200], [10, 10, 10], [12, 11, 9], [100, 50, 20]], 3);
  assert.equal(p.length, 3);
  for (let i = 1; i < p.length; i++) assert.ok(lum(p[i]) >= lum(p[i - 1]));
});

for (const mode of ['none', 'bayer', 'fs']) {
  test(`quantize (${mode}): output only uses palette colours, keeps holes`, () => {
    const w = 40, h = 30, d = gradient(w, h, true);
    const pal = [[0, 0, 0], [255, 0, 0], [0, 255, 0], [255, 255, 128], [40, 40, 200]];
    quantizeRGBA(d, w, h, pal, { mode });
    const allowed = new Set(pal.map(c => c.join(',')));
    for (const c of colours(d)) assert.ok(allowed.has(c), c);
    for (let y = 0; y < h; y++) assert.equal(d[(y * w) * 4 + 3], 0, 'transparent stays transparent');
  });
}

test('quantize: dithering spreads more colours over a gradient than none', () => {
  const w = 64, h = 16, pal = [[0, 0, 0], [255, 255, 255]];
  const mixRow = d => { let n = 0; for (let x = 1; x < w; x++) if (d[(8 * w + x) * 4] !== d[(8 * w + x - 1) * 4]) n++; return n; };
  const grey = () => { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const v = (i % w) / (w - 1) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } return d; };
  const n0 = mixRow(quantizeRGBA(grey(), w, h, pal, { mode: 'none' }));
  const n1 = mixRow(quantizeRGBA(grey(), w, h, pal, { mode: 'bayer' }));
  const n2 = mixRow(quantizeRGBA(grey(), w, h, pal, { mode: 'fs' }));
  assert.equal(n0, 1, 'no dither: one hard edge');
  assert.ok(n1 > 6 && n2 > 6, `dithered transitions ${n1}, ${n2}`);
});

test('quantize mono: maps by brightness onto 4 greens, in order', () => {
  const w = 64, h = 4, d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { const v = (i % w) * 4; d[i * 4] = v; d[i * 4 + 1] = 0; d[i * 4 + 2] = v / 2; d[i * 4 + 3] = 255; }
  quantizeRGBA(d, w, h, GB_GREENS, { mode: 'none', mono: true, lumRange: [0, 85] });
  const row = Array.from({ length: w }, (_, x) => GB_GREENS.findIndex(c => c[0] === d[x * 4] && c[1] === d[x * 4 + 1]));
  assert.ok(row.every(k => k >= 0));
  for (let x = 1; x < w; x++) assert.ok(row[x] >= row[x - 1], 'monotonic');
  assert.equal(row[0], 0); assert.equal(row[w - 1], 3);
});

test('remapper: palette colours stay, others snap to nearest', () => {
  const pal = [[0, 0, 0], [255, 255, 255], [200, 30, 30]];
  const d = new Uint8ClampedArray([255, 255, 255, 255, 190, 40, 20, 255, 20, 10, 10, 255]);
  remapper(pal)(d);
  assert.deepEqual([...d], [255, 255, 255, 255, 200, 30, 30, 255, 0, 0, 0, 255]);
  const g = new Uint8ClampedArray([...GB_GREENS[2], 255, 250, 250, 250, 255]);
  remapper(GB_GREENS, { mono: true, lumRange: [0, 255] })(g);
  assert.deepEqual([...g.slice(0, 3)], GB_GREENS[2], 'a green stays itself');
  assert.deepEqual([...g.slice(4, 7)], GB_GREENS[3], 'white becomes the lightest green');
});

test('presets: geometry is whole pixels and every layer covers the camera course', () => {
  for (const P of PRESETS) {
    const G = geometry(P.w, P.h);
    for (const v of Object.values(G)) assert.ok(Number.isInteger(v), `${P.id}`);
    assert.ok(G.FLOOR < G.H && G.SH <= G.H && G.SW <= G.W);
    for (const f of [.05, .18, .32, .6, .66, 1]) {
      const w = need(G, f);
      assert.ok(off(G, 0, f) >= 0, `${P.id} f=${f} left`);
      assert.ok(off(G, G.CAM, f) + G.W <= w, `${P.id} f=${f} right`);
    }
    assert.ok(P.fixed || (P.colors >= 2 && P.colors <= 64));
  }
  assert.ok(spread(GB_GREENS) > 10);
});
