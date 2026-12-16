// Paints the three example pictures in examples/ from code, so the site has
// images it may publish. Each one exercises a part of the pipeline: water
// ripples (lake), small lights at night (harbour), grass blades and a warm sky
// (ruins). Run: node tools/make-examples.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { fbm, hash } from '../src/core/noise.js';

const W = 960, H = 600;
const out = new URL('../examples/', import.meta.url);
mkdirSync(out, { recursive: true });

function png(d) {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 3; raw.set([d[i], d[i + 1], d[i + 2]], y * (W * 3 + 1) + 1 + x * 3); }
  const chunk = (t, b) => { const o = Buffer.alloc(12 + b.length); o.writeUInt32BE(b.length, 0); o.write(t, 4); b.copy(o, 8); o.writeUInt32BE(crc32(Buffer.concat([Buffer.from(t), b])), 8 + b.length); return o; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
function paint(fn) {
  const d = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = fn(x, y); d[(y * W + x) * 3] = clamp(c[0]); d[(y * W + x) * 3 + 1] = clamp(c[1]); d[(y * W + x) * 3 + 2] = clamp(c[2]); }
  return d;
}
const ridge = (x, base, amp, sc, seed) => base + (fbm(x / sc + seed, seed) - .5) * amp + (fbm(x / (sc / 5) + seed, seed + 1) - .5) * amp * .18;

// 1. Lake: morning sky, three hazy ranges, a pine shore, rippled water with reflections
const lake = paint((x, y) => {
  const hz = 360;
  const sky = y2 => mix([118, 160, 214], [236, 214, 190], y2 / hz);
  const land = yy => {
    const r1 = ridge(x, 210, 160, 260, 3), r2 = ridge(x, 262, 110, 180, 7), r3 = ridge(x, 300, 60, 90, 11);
    const pine = hz - 18 - Math.abs(Math.sin(x * .21 + Math.sin(x * .05) * 3)) * (14 + hash(x >> 3, 2) * 22);
    if (yy > pine) { const g = fbm(x / 6, yy / 6); return mix([26, 58, 34], [62, 104, 52], g + (hash(x, yy) - .5) * .3); }
    if (yy > r3) return mix([70, 92, 98], [96, 120, 118], fbm(x / 20, yy / 20));
    if (yy > r2) return mix([118, 140, 168], [138, 156, 180], (yy - r2) / 120);
    if (yy > r1) return mix([156, 172, 200], [180, 188, 206], (yy - r1) / 160);
    return null;
  };
  if (y < hz) return land(y) ?? mix(sky(y), [255, 255, 255], Math.max(0, fbm(x / 120, y / 40) - .55) * 1.6);
  const depth = (y - hz) / (H - hz), ry = hz - (y - hz) * 1.1 - 2;
  const wave = Math.sin(y * 1.9 + Math.sin(x * .03) * 2) * (1.5 + depth * 6);
  const refl = land(Math.max(0, ry)) ?? sky(Math.max(0, ry));
  const ripple = Math.sin(y * 2.6 + fbm(x / 40, y / 3) * 6) > .55 ? 26 : Math.sin(y * 2.6 + 1.7) > .8 ? -18 : 0;
  return mix(refl, [40, 70, 96], .35 + depth * .3).map((v, i) => v + ripple * (i === 2 ? 1 : .8) + wave);
});
writeFileSync(new URL('lake.png', out), png(lake));

// 2. Harbour at night: deep sky with stars, a skyline with small lit windows, a lamp line, dark water
const bld = Array.from({ length: 40 }, (_, i) => ({ x: i * 26 + hash(i, 1) * 10 - 20, w: 20 + hash(i, 2) * 26, top: 170 + hash(i, 3) * 190 }));
const harbour = paint((x, y) => {
  const quay = 420;
  if (y < quay) {
    const b = bld.find(b => x >= b.x && x < b.x + b.w && y > b.top);
    if (b) {
      const wx = (x - b.x) % 7, wy = (y - b.top) % 11, id = hash(Math.floor((x - b.x) / 7) + b.x, Math.floor((y - b.top) / 11));
      if (wx > 1 && wx < 5 && wy > 3 && wy < 8 && id > .72) return [255, 214, 140];
      return mix([8, 8, 14], [20, 18, 30], hash(b.x, 9) * .7 + (x - b.x) / b.w * .3);
    }
    const st = hash(x, y) > .9985 ? 180 : 0;
    return mix([26, 34, 92], [128, 80, 116], (y / quay) ** 2).map(v => v + st);
  }
  if (y < quay + 14) { const lamp = (x % 64 > 28 && x % 64 < 34) && y < quay + 5; return lamp ? [255, 232, 170] : [30, 28, 36]; }
  const ry = quay - (y - quay - 14) * 1.3;
  const glow = bld.some(b => x >= b.x && x < b.x + b.w && ry > b.top) ? 1 : 0;
  const ripple = Math.sin(y * 2.2 + fbm(x / 30, y / 3) * 7);
  const lit = (x % 64 > 26 && x % 64 < 36 && ripple > .3) ? [200, 170, 110] : null;
  return lit ?? mix([10, 14, 32], [34, 38, 66], glow * .5 + (ripple > .6 ? .5 : 0));
});
writeFileSync(new URL('harbour.png', out), png(harbour));

// 3. Ruins at sunset: warm sky, mesa cliffs, broken stone columns, tall dry grass in front
const cols = [140, 250, 520, 610, 800];
const ruins = paint((x, y) => {
  const sun = Math.hypot(x - 700, y - 250);
  if (y < ridge(x, 330, 120, 300, 5)) {
    const s = mix([82, 58, 120], [255, 150, 80], y / 330);
    return sun < 46 ? [255, 236, 170] : mix(s, [255, 200, 120], Math.max(0, 1 - sun / 300) * .6);
  }
  const grass = 600 - (40 + fbm(x / 30, 1) * 90) * (1 + Math.abs(Math.sin(x * .9 + hash(x, 4) * 3)) * .4);
  if (y > grass) { const blade = Math.abs(Math.sin(x * 1.7 + Math.sin(y * .05) * 2)); return mix([92, 70, 34], [214, 178, 96], blade * .8 + (y - grass) / 200 * -.3); }
  for (const c of cols) {
    const top = 300 + hash(c, 7) * 120, w = 30;
    if (x > c && x < c + w && y > top) {
      const band = ((y - top) % 46) < 4 ? -30 : 0, lit = (x - c) / w;
      return mix([150, 96, 70], [238, 170, 116], 1 - lit).map(v => v + band + fbm(x / 4, y / 4) * 20);
    }
  }
  return mix([120, 70, 52], [196, 120, 78], fbm(x / 40, y / 18) + (y - 330) / 600).map(v => v + (fbm(x / 3, y / 9) - .5) * 30);
});
writeFileSync(new URL('ruins.png', out), png(ruins));
console.log('wrote examples/lake.png, harbour.png, ruins.png');
