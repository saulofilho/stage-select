// Beach base: an aerial picture. Sea, beach, cliff and base all lie on one
// tilted ground, so the picture scrolls row by row (raster parallax), slow at
// the top and faster down the screen, like the floor does. The ship that was
// in the photo is painted out; an original craft flies over instead.
import { W, H, hash, fbm, bay, rng, lum, hex, mix, mk, ctx, need, off, sample, palette, near, stage, loadImage, person } from '../kit.js';

const CAM = 128, FLOOR = 178, PW = 490, PH = 294, R0 = 26;
const FTOP = .34, FBOT = .52;                         // row factors at the top of the screen and at the floor line
const rowF = y => FTOP + (FBOT - FTOP) * y / FLOOR;
const rnd = rng(77);

const img = await loadImage('source.jpg');
// the photo's own ship (upper left) and a mouse pointer, covered by nearby sea and sand
const S = PW / 1200, sc = a => a.map(v => Math.round(v * S));
const src = sample(img, PW, PH, undefined, [sc([995, 418, 26, 30, -30, 0])], 1.2);
const p = src.d, N = PW * PH;
// the ship's box: sea on the left, sand on the right. The shore line through it is
// interpolated between the rows just above and below; the sea side takes the
// sea's own texture mirrored in from the left, the sand side is painted: the
// sand's colour from just below, a darker wet band, a line of foam.
{
  const [x0, y0, bw, bh] = sc([140, 96, 345, 162]), x1 = x0 + bw, y1 = y0 + bh;
  const at = (x, y) => { const i = (y * PW + x) * 4; return [p[i], p[i + 1], p[i + 2]]; };
  const warm = (x, y) => { const c = at(x, y); return c[0] - c[2] > 14 && lum(c) > 110; };
  const shore = y => { for (let x = x0; x < x1; x++) if (warm(x, y) && warm(x + 1, y) && warm(x + 2, y) && warm(x + 3, y)) return x; return x1; };
  const sa = shore(y0 - 2), sb = shore(y1 + 2);
  let sand = [0, 0, 0], n = 0;
  for (let y = y1 + 1; y < y1 + 5; y++) for (let x = sb + 6; x < x1; x++) { const c = at(x, y); sand[0] += c[0]; sand[1] += c[1]; sand[2] += c[2]; n++; }
  sand = sand.map(v => v / Math.max(1, n));
  const out = new Uint8ClampedArray(p);
  for (let y = y0; y < y1; y++) {
    const u = (y - y0) / (y1 - y0), sx = sa + (sb - sa) * u + (fbm(y / 7, 4) - .5) * 8;
    for (let x = x0; x < x1; x++) {
      const e = Math.min((y - y0) / 5, (y1 - y) / 5, (x1 - x) / 14);
      if (e < 1 && bay(x, y) + .5 > e) continue;      // dithered edge into the real picture
      const i = (y * PW + x) * 4; let c;
      if (x < sx) { const fx = Math.max(0, 2 * x0 - x - 1); c = at(fx, y); }
      else {
        const d = x - sx, v = (fbm(x / 5, y / 3) - .5) * 14;
        c = d < 2 ? [226, 228, 220] : d < 7 ? sand.map(k => k * .82 + v) : sand.map(k => k + v + Math.min(10, d / 6));
      }
      out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2];
    }
  }
  p.set(out);
}
/* 1. where things are: land right of the cliff line; sea and sand left of it */
const EDGE = [[830, 0], [790, 20], [750, 40], [640, 70], [575, 90], [565, 130], [540, 170], [470, 210], [450, 250], [470, 330], [440, 400], [400, 460], [380, 520], [330, 560], [250, 590], [120, 640], [60, 700], [30, 720]].map(([x, y]) => [x * S, y * S]);
const edgeX = y => { for (let i = 1; i < EDGE.length; i++) { const [x0, y0] = EDGE[i - 1], [x1, y1] = EDGE[i]; if (y <= y1) return x0 + (x1 - x0) * (y - y0) / Math.max(1, y1 - y0); } return 0; };
const ex = Float32Array.from({ length: PH }, (_, y) => edgeX(y));
const kind = new Uint8Array(N);                       // 0 land, 1 sand, 2 sea, 3 foam
for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
  const i = y * PW + x, r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2], l = lum([r, g, b]);
  if (x >= ex[y] + (fbm(x / 6, y / 6) - .5) * 6) continue;
  kind[i] = l > 196 && r - b < 26 ? 3 : r - b > 16 && l > 120 ? 1 : 2;
}

// the screen's moiré draws rings on the flat sand: smooth the sand with its own
// neighbours (9 × 9, sand only) and give it back a fine grain
{
  const out = new Float32Array(N * 3);
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const i = y * PW + x; if (kind[i] !== 1) continue;
    let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= PW || yy >= PH) continue;
      const j = yy * PW + xx; if (kind[j] !== 1) continue; r += p[j * 4]; g += p[j * 4 + 1]; b += p[j * 4 + 2]; n++;
    }
    const v = (fbm(x / 3, y / 2) - .5) * 10;
    out[i * 3] = r / n + v; out[i * 3 + 1] = g / n + v; out[i * 3 + 2] = b / n + v;
  }
  for (let i = 0; i < N; i++) if (kind[i] === 1) { p[i * 4] = out[i * 3]; p[i * 4 + 1] = out[i * 3 + 1]; p[i * 4 + 2] = out[i * 3 + 2]; }
}

/* 2. grade: warmer sand, deeper teal sea, greener jungle, then 28 colours + 5 accents */
for (let i = 0; i < N; i++) {
  let r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2]; const l = lum([r, g, b]), k = kind[i];
  if (k === 2) { r -= 18; g += 4; b += 14; }
  else if (k === 1) { r += 4; b -= 4; }
  else if (g >= r - 6) { r -= 12; g += 8; b -= 10; }
  else { r += 8; b -= 6; }
  const s = k === 3 ? 1 : k === 2 ? 1.3 : 1.12;
  r = l + (r - l) * s; g = l + (g - l) * s; b = l + (b - l) * s;
  p[i * 4] = (r - 128) * 1.1 + 128; p[i * 4 + 1] = (g - 128) * 1.1 + 128; p[i * 4 + 2] = (b - 128) * 1.1 + 128;
}
const BASE = palette(p, 28);
const ACC = { glow: [120, 220, 255], glow2: [40, 120, 230], red: [236, 52, 40], hazard: [240, 196, 52], white: [246, 244, 232], suit: [222, 104, 36] };
const PAL = [...BASE, ...Object.values(ACC)].sort((a, b) => lum(a) - lum(b));
const col = (r, g, b) => BASE[near(r, g, b, BASE)];
const brighter = (c, k) => col(c[0] + k, c[1] + k, c[2] + k);

/* 3. eight frames of the ground: waves roll in, foam laps the sand, leaves stir */
const F = 8, FR = [];
const idx = new Uint8Array(N);
for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { const i = y * PW + x, t = bay(x, y) * 16; idx[i] = near(p[i * 4] + t, p[i * 4 + 1] + t, p[i * 4 + 2] + t, BASE); }
const shoreD = new Float32Array(N).fill(99);              // distance (px) from a sand pixel to the sea, along the row
for (let y = 0; y < PH; y++) { let d = 99; for (let x = 0; x < PW; x++) { const i = y * PW + x; d = kind[i] >= 2 ? 0 : d + 1; shoreD[i] = d; } }
const veg = i => kind[i] === 0 && p[i * 4 + 1] > p[i * 4] - 2 && lum([p[i * 4], p[i * 4 + 1], p[i * 4 + 2]]) < 150;
for (let f = 0; f < F; f++) {
  const ph = f / F * Math.PI * 2, c = mk(PW, PH), x = ctx(c), im = x.createImageData(PW, PH), q = im.data;
  for (let y = 0; y < PH; y++) for (let xx = 0; xx < PW; xx++) {
    const i = y * PW + xx; let cc = BASE[idx[i]];
    const k = kind[i];
    if (k === 2 || k === 3) {
      // wave crests: long diagonal lines drifting toward the shore
      const w = Math.sin(xx * .16 + y * .55 - ph + fbm(xx / 20, y / 10) * 4);
      if (w > .86 + bay(xx, y) * .1) cc = brighter(cc, 34);
      else if (w < -.92) cc = brighter(cc, -16);
      if (k === 3 && Math.sin(ph + xx * .3 + y * .2) > .2) cc = brighter(cc, 20);
    } else if (k === 1) {
      // swash: foam runs up the sand and back
      const reach = 1.5 + 2.5 * (.5 + .5 * Math.sin(ph + y * .09));
      if (shoreD[i] <= reach && bay(xx, y) + .5 < (reach - shoreD[i] + 1) / 2) cc = col(236, 236, 226);
      else if (shoreD[i] <= reach + 2) cc = brighter(cc, -18);
    } else if (veg(i) && y > 4) {
      // leaves stir by one pixel, in waves across the jungle
      const s = Math.round(Math.sin(ph + xx * .045 + y * .07) * .9);
      const j = i - s; if (s && veg(j)) cc = BASE[idx[j]];
    }
    q[i * 4] = cc[0]; q[i * 4 + 1] = cc[1]; q[i * 4 + 2] = cc[2]; q[i * 4 + 3] = 255;
  }
  x.putImageData(im, 0, 0); FR.push(c);
}

/* 4. the landing pad: steel plates in perspective, a hazard edge, painted marks */
const FW = W + CAM, FH = H - FLOOR, PAD = mk(FW, FH); {
  const x = ctx(PAD), o = x.createImageData(FW, FH), q = o.data;
  const steel = [44, 60, 76, 92, 108, 124].map(v => col(v, v + 4, v + 6));
  for (let r = 0; r < FH; r++) {
    const sc = .6 + .4 * r / (FH - 1), Z = 40 / sc * 1.4;
    for (let xx = 0; xx < FW; xx++) {
      const X = (xx - FW / 2) / sc, fx = ((X % 26) + 26) % 26, fz = ((Z % 10) + 10) % 10;
      let c;
      if (r < 3) c = ((Math.floor((X + r * 2) / 6) & 1) ? ACC.hazard : BASE[1]);
      else {
        const v = .45 + hash(Math.floor(X / 26), Math.floor(Z / 10)) * .25 + fbm(X / 8, Z / 3) * .25 + bay(xx, r) * .12;
        c = steel[Math.max(0, Math.min(steel.length - 1, Math.floor(v * steel.length)))];
        if (fx < 1 / sc || fz < .8) c = BASE[1];
        else if ((fx > 24 - 1 / sc) && (fz > 1 && fz < 2.2)) c = steel[steel.length - 1];      // rivet
        const ring = Math.abs(Math.hypot(X / 1.6, (Z - 52) * 2.2) - 60);
        if (ring < 2.4 / sc) c = mix(ACC.white, c, .25);
        if (Math.abs(X) < 2 / sc && Z > 44 && Z < 60) c = mix(ACC.white, c, .25);
      }
      const s = 1 - .35 * Math.max(0, 1 - r / 10), i = (r * FW + xx) * 4;
      q[i] = c[0] * s; q[i + 1] = c[1] * s; q[i + 2] = c[2] * s; q[i + 3] = 255;
    }
  }
  x.putImageData(o, 0, 0);
}

/* 5. crew at the pad's edge, in flight suits */
const suits = [ACC.suit, ACC.suit, ACC.white, col(90, 104, 96), ACC.suit];
const skins = [[205, 150, 110], [170, 110, 75], [120, 80, 55]];
const CREW = [];
for (const [cx, n] of [[44, 4], [140, 3], [330, 5], [430, 3]]) for (let i = 0; i < n; i++) CREW.push({
  x: cx + i * 11 + Math.round(rnd() * 3), y: FLOOR + 1 + Math.round(rnd() * 2), body: hex(suits[Math.floor(rnd() * suits.length)]),
  hat: hex(rnd() > .5 ? ACC.white : col(70, 80, 70)), skin: hex(skins[Math.floor(rnd() * 3)]), kind: 1, ph: rnd() * 6.28, sp: 2 + rnd() * 2, cheer: rnd() > .6, tall: Math.round(rnd() * 2),
});

/* 6. an original craft: blunt nose, swept wings, two blue engines */
const SHIP = [
  '..........oooo..................',
  '.......oohhHHHoo................',
  '....oohhHHHHHHHHoooo............',
  '..ohhHHHccHHHHHHHHHHooooo.......',
  '.ohHHHHcccHHHsssHHHHHHHHHooEEe..',
  'ohHHHHHHHHHHHHHHHHHHHHHHHHoEEEe.',
  '.oddddhhhhhhhhhhhhhhhhhhhhoEEe..',
  '..ooddddddddddddddddddddoo......',
  '.......oodddddddddddddoo........',
  '..........ooHHHHHHHHHooEEe......',
  '...........oddddddddoEEEe.......',
  '............oooooooo............',
];
const SC = { o: hex(BASE[0]), d: hex(col(70, 78, 82)), h: hex(col(150, 156, 150)), H: hex(col(214, 212, 200)), c: hex(col(30, 60, 90)), s: hex(ACC.red), E: hex(ACC.glow), e: hex(ACC.glow2) };
const TRAIL = [], GULLS = [], MIST = [];
for (let i = 0; i < 6; i++) GULLS.push({ x: rnd() * 600, y: 20 + rnd() * 70, sp: 6 + rnd() * 8, ph: rnd() * 6 });
for (let i = 0; i < 5; i++) MIST.push({ x: rnd() * 700, y: 4 + rnd() * 70, w: 60 + rnd() * 90, h: 4 + rnd() * 6, sp: 2 + rnd() * 3 });
// beacons on the hangar roofs and light masts (in picture pixels)
const BEACONS = [[780, 287, 'red'], [490, 283, 'white'], [658, 408, 'white'], [727, 452, 'red'], [1120, 496, 'red'], [1058, 254, 'white']].map(([x, y, c]) => [Math.round(x * S), Math.round(y * S), c]);

/* 7. palm fronds hanging into the frame from both ends of the world */
const FRONDS = [];
const fgw = W + Math.ceil(CAM * 1.3);
for (const [x0, dir] of [[-6, 1], [fgw + 6, -1]]) for (let k = 0; k < 7; k++)
  FRONDS.push({ x: x0, y: -8 + k * 3, a: dir > 0 ? .05 + k * .2 : Math.PI - .05 - k * .2, len: 52 + hash(k, x0) * 30, ph: k * .9, dir });
const leafC = [col(20, 46, 26), col(40, 80, 34), col(80, 120, 46), col(140, 160, 70)];
function frond(g, x0, y0, a, len, t, ph) {
  // a solid fan of leaflets, dark underneath and lit along the top; they stay
  // long to the tip so no frond thins into a bare line
  const sway = Math.sin(t * 1.1 + ph) * .06;
  for (let s = 0; s < len; s++) {
    const u = s / len, ang = a + sway * u * 2, x = x0 + Math.cos(ang) * s, y = y0 + Math.sin(ang) * s + u * u * len * .45;
    const lf = Math.round((1 - u * .6) * 10 + 3), nx = -Math.sin(ang), ny = Math.cos(ang);
    for (let side = -1; side <= 1; side += 2) for (let j = 1; j <= lf; j++) {
      const lx = x + nx * side * j * .75 + Math.cos(ang) * j * .45, ly = y + ny * side * j * .45 + j * .75;
      const lit = side < 0 && j < lf * .6 ? 3 : (s + j) % 5 === 0 ? 0 : side < 0 ? 2 : 1;
      g.fillStyle = hex(leafC[lit]); g.fillRect(Math.round(lx), Math.round(ly), 1, 1);
    }
    g.fillStyle = hex(leafC[2]); g.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
}

/* 8. the frame */
const flyX = (t, period = 15) => { const u = (t % period) / period; return { u, x: W + 60 - u * (W + 240), y: 30 + u * 34 + Math.sin(u * 6) * 4 }; };
function draw(g, cam, t, dt, on) {
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const fr = FR[Math.floor(t * 6) % F];
  if (on.ground) for (let y = 0; y < FLOOR; y++) {
    const f = rowF(y), x = -off(cam, f, CAM) - Math.round((PW - need(f, CAM)) / 2);
    g.drawImage(fr, 0, R0 + y, PW, 1, x, y, PW, 1);
  }
  const gx = (y, px) => px - off(cam, rowF(y - R0), CAM) - Math.round((PW - need(rowF(y - R0), CAM)) / 2);
  if (on.ground) for (const [bx, by, c] of BEACONS) {
    const sy = by - R0; if (sy < 0 || sy >= FLOOR) continue;
    const blink = c === 'red' ? Math.sin(t * 3 + bx) > .3 : (t * 1.3 + bx * .01) % 1 < .08;
    if (blink) { g.fillStyle = hex(ACC[c]); g.fillRect(gx(by, bx), sy, 1, 1); g.fillStyle = hex(ACC[c]) + '66'; g.fillRect(gx(by, bx) - 1, sy, 3, 1); g.fillRect(gx(by, bx), sy - 1, 1, 3); }
  }
  if (on.air) {
    if (0) for (const m of MIST) { const mx = Math.round(((m.x + t * m.sp - cam * .36) % (W + 300) + W + 300) % (W + 300)) - 150; for (let yy = 0; yy < m.h; yy++) for (let xx = 0; xx < m.w; xx++) { const e = Math.sin(xx / m.w * Math.PI) * Math.sin((yy + .5) / m.h * Math.PI); if (bay(xx + mx, yy) + .5 < e * .55) { g.fillStyle = '#f6f4ea'; g.fillRect(mx + xx, Math.round(m.y + yy), 1, 1); } } }
    g.fillStyle = '#f6f4ea';
    for (const b of GULLS) { const bx = Math.round(((b.x + t * b.sp) % (W + 120)) - 60 - cam * .4), by = Math.round(b.y + Math.sin(t * .8 + b.ph) * 4), f = Math.sin(t * 7 + b.ph) > 0; g.fillRect(bx, by, 1, 1); g.fillRect(bx - 1, by - (f ? 1 : 0), 1, 1); g.fillRect(bx + 1, by - (f ? 1 : 0), 1, 1); g.fillRect(bx - 2, by - (f ? 1 : -1), 1, 1); g.fillRect(bx + 2, by - (f ? 1 : -1), 1, 1); }
  }
  if (on.ship) {
    const { x: sx0, y: sy } = flyX(t), sx = Math.round(sx0 - (cam - CAM / 2) * .4);
    // shadow on the water far below, then the trail, then the craft
    g.fillStyle = '#0a141a55'; g.fillRect(sx + 4, Math.round(sy + 58), 22, 2); g.fillRect(sx + 8, Math.round(sy + 57), 12, 1);
    // the trail is read back from the flight path, so it always starts at the engines
    for (let k = 1; k < 60; k++) {
      const age = k / 42, p0 = flyX(t - age); if (p0.u > flyX(t).u) break;
      for (const [ox, oy] of [[30, 5], [26, 10]]) {
        const px = Math.round(p0.x + ox - (cam - CAM / 2) * .4), py = Math.round(p0.y + oy);
        if (bay(px, py) + .5 > age / 1.4) { g.fillStyle = age < .12 ? hex(ACC.glow) : '#e8f4f6'; g.fillRect(px, py, 1, 1); }
      }
    }
    const flick = Math.sin(t * 40) > 0;
    SHIP.forEach((row, yy) => { for (let xx = 0; xx < row.length; xx++) { let ch = row[xx]; if (ch === '.') continue; if (flick && ch === 'e') ch = 'E'; g.fillStyle = SC[ch]; g.fillRect(sx + xx, Math.round(sy) + yy, 1, 1); } });
  }
  if (on.floor) for (let r = 0; r < FH; r++) g.drawImage(PAD, off(cam, .6 + .4 * r / (FH - 1), CAM), r, W, 1, 0, FLOOR + r, W, 1);
  if (on.crowd) { const cx = -off(cam, .66, CAM); for (const c of CREW) person(g, cx + c.x, c.y, c, t); }
  if (on.fg) {
    const fx = -off(cam, 1.3, CAM);
    for (const f of FRONDS) { const x = fx + f.x; if (x < -160 || x > W + 160) continue; frond(g, x, f.y, f.a, f.len, t, f.ph); }
    // a trunk leaning in at each end
    for (const [px, dir] of [[-14, 1], [fgw - 10, -1]]) { const x0 = fx + px; if (x0 < -60 || x0 > W + 60) continue; for (let y = 0; y < H; y++) { const cx = x0 + dir * Math.round(Math.pow(1 - y / H, 2) * 18); for (let a = 0; a < 12; a++) { const u = (a - 6) / 6, l = .25 + .6 * Math.sqrt(1 - u * u) * (u * dir < .2 ? 1 : .55) + bay(a, y) * .15 - ((y % 7) < 1 ? .25 : 0); g.fillStyle = hex(col(70 + l * 110, 52 + l * 80, 34 + l * 50)); g.fillRect(cx + a, y, 1, 1); } } }
  }
}

window.study = stage({
  CAM, draw, pal: PAL,
  layers: [
    { id: 'ground', name: 'Sea, beach and base (row by row)', f: FBOT, label: `${FTOP}–${FBOT}×` },
    { id: 'air', name: 'Gulls', f: .4 },
    { id: 'ship', name: 'Flying craft', f: .4 },
    { id: 'crowd', name: 'Crew', f: .66 },
    { id: 'floor', name: 'Landing pad (lines)', f: 1, label: '0.6–1×' },
    { id: 'fg', name: 'Palms in front', f: 1.3 },
  ],
});
window.debug = { kind, PW, PH, FR, src };
