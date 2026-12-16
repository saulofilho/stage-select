// Landing: a saucer set down under a rock hung with roots. A frontal picture,
// so it is cut the classic way: sky, a far ridge, the picture (ship and rock)
// with painted rock flanks, the floor. The engines turn and glow, roots sway,
// lamps on the ground flicker and spit sparks, fog rolls across.
import { W, H, hash, fbm, bay, rng, lum, hex, mix, mk, ctx, ramp, need, off, sample, palette, near, stage, loadImage, haze } from '../kit.js';

const CAM = 160, FLOOR = 178, PW = 320, PH = 192, TOPY = -6;     // the photo is drawn at y = TOPY
const S = PW / 1200, sc = a => a.map(v => Math.round(v * S));
const rnd = rng(31);

const img = await loadImage('source.jpg');
const src = sample(img, PW, PH, undefined, [sc([478, 622, 26, 34, -32, 0])], 1);
const p = src.d, N = PW * PH;

/* 1. sky: flood from the top through light, grey pixels */
const sky = new Uint8Array(N);
{
  const isSky = i => { const r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2], a = Math.max(r, g, b), z = Math.min(r, g, b); return a > 100 && a - z < 46; };
  const st = []; for (let x = 0; x < PW * .55; x++) st.push(x);
  while (st.length) { const i = st.pop(); if (sky[i] || !isSky(i)) continue; const y = (i / PW) | 0, x = i % PW; if (y > PH * .45) continue; sky[i] = 1; if (x > 0) st.push(i - 1); if (x < PW - 1) st.push(i + 1); if (y > 0) st.push(i - PW); if (y < PH - 1) st.push(i + PW); }
  for (let k = 0; k < 2; k++) for (let y = 1; y < PH - 1; y++) for (let x = 1; x < PW - 1; x++) { const i = y * PW + x; if (!sky[i] && sky[i - 1] + sky[i + 1] + sky[i - PW] + sky[i + PW] >= 3) sky[i] = 2; }
}
const avgSky = (y0, y1) => { let r = 0, g = 0, b = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < PW; x++) { const i = y * PW + x; if (sky[i] === 1) { r += p[i * 4]; g += p[i * 4 + 1]; b += p[i * 4 + 2]; n++; } } return n ? [r / n, g / n, b / n] : [150, 150, 140]; };
const SKYT = avgSky(0, 14).map(v => v * .86), SKYB = avgSky(40, 70);

/* 2. engines and lamps: where the glow is */
const ENG = [[428, 462], [832, 462]].map(([x, y]) => [x * S, y * S - 0]), ER = 64 * S;
const glow = new Uint8Array(N);
for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
  const i = y * PW + x, r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2];
  const inEng = ENG.some(([ex, ey]) => Math.hypot(x - ex, y - ey) < ER);
  if (inEng && r > 120 && r > g + 30 && r > b + 40) glow[i] = 1;
}

/* 3. grade: moss and metal greener, rust and glow warmer; 30 colours + accents */
for (let i = 0; i < N; i++) {
  if (sky[i]) continue;
  let r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2]; const l = lum([r, g, b]);
  if (glow[i]) { r += 20; g += 4; b -= 10; }
  else if (r > g + 8) { r += 4; b -= 2; } else { r -= 6; g += 6; b -= 8; }
  const s = glow[i] ? 1.2 : r > g + 8 ? 1.05 : 1.25;
  r = l + (r - l) * s; g = l + (g - l) * s; b = l + (b - l) * s;
  p[i * 4] = (r - 128) * 1.14 + 124; p[i * 4 + 1] = (g - 128) * 1.14 + 126; p[i * 4 + 2] = (b - 128) * 1.14 + 122;
}
const BASE = palette(p, 30, i => !sky[i] && !glow[i]);
const HOT = [[255, 244, 214], [255, 186, 120], [246, 106, 58], [196, 52, 30], [120, 28, 22]];
const SKYP = [SKYT, mix(SKYT, SKYB, .33), mix(SKYT, SKYB, .66), SKYB, mix(SKYB, [255, 255, 255], .3)].map(c => c.map(Math.round));
const PAL = [...BASE, ...HOT, ...SKYP].sort((a, b) => lum(a) - lum(b));
const col = (r, g, b) => BASE[near(r, g, b, BASE)];
const ALL = [...BASE, ...HOT];
let MOSS = BASE.filter(c => c[1] >= c[0] - 2), ROCK = BASE.filter(c => c[0] > c[1]);
if (MOSS.length < 4) MOSS = BASE.slice(0, 10); if (ROCK.length < 4) ROCK = BASE.slice(0, 10);

/* 4. eight frames of the picture: the engines turn and breathe, the roots sway */
const F = 8, FR = [];
const idx = new Uint16Array(N);
for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { const i = y * PW + x; if (sky[i]) continue; const t = bay(x, y) * 16; idx[i] = near(p[i * 4] + t, p[i * 4 + 1] + t, p[i * 4 + 2] + t, glow[i] ? ALL : BASE) + (glow[i] ? 0 : 0); }
const pick = i => (glow[i] ? ALL : BASE)[idx[i]];
const ROOTS = sc([690, 150, 510, 230]);                // hanging roots under the big rock
for (let f = 0; f < F; f++) {
  const ph = f / F * Math.PI * 2, c = mk(PW, PH), x = ctx(c), im = x.createImageData(PW, PH), q = im.data;
  for (let y = 0; y < PH; y++) for (let xx = 0; xx < PW; xx++) {
    let i = y * PW + xx;
    if (xx >= ROOTS[0] && xx < ROOTS[0] + ROOTS[2] && y >= ROOTS[1] && y < ROOTS[1] + ROOTS[3]) {
      const u = (y - ROOTS[1]) / ROOTS[3], s = Math.round(Math.sin(ph + xx * .05) * 1.4 * u);
      const j = i - s; if (s && xx - s >= 0 && xx - s < PW && !glow[j]) i = j;
    }
    if (sky[i]) continue;
    let cc = pick(i);
    if (glow[i]) {
      const e = ENG.find(([ex, ey]) => Math.hypot(xx - ex, y - ey) < ER) || ENG[0];
      const d = Math.hypot(xx - e[0], y - e[1]) / ER, a = Math.atan2(y - e[1], xx - e[0]);
      const spin = Math.sin(a * 6 - ph * 2) * .5 + .5, breathe = .5 + .5 * Math.sin(ph);
      const heat = (1 - d) * 1.6 + spin * .35 * d + breathe * .3 + bay(xx, y) * .3;
      cc = HOT[Math.max(0, Math.min(4, 4 - Math.floor(heat * 2.6)))];
    }
    q[(y * PW + xx) * 4] = cc[0]; q[(y * PW + xx) * 4 + 1] = cc[1]; q[(y * PW + xx) * 4 + 2] = cc[2]; q[(y * PW + xx) * 4 + 3] = 255;
  }
  x.putImageData(im, 0, 0); FR.push(c);
}

/* 5. the picture's layer, widened with painted rock: pillars on the left, the massif on the right */
const MW = need(.6, CAM), TX = Math.round((MW - PW) / 2);
const colTop = x => { for (let y = 0; y < PH; y++) if (!sky[y * PW + x]) return y; return PH; };
const yl = colTop(1), yr = colTop(PW - 2);
const FLANK = mk(MW, PH); {
  // pillars of rock, rounded and capped with moss, lit from the left; roots hang off them
  const x = ctx(FLANK), o = x.createImageData(MW, PH), q = o.data;
  const put = (xx, y, c, k) => { const i = (y * MW + xx) * 4; q[i] = c[0] * k; q[i + 1] = c[1] * k; q[i + 2] = c[2] * k; q[i + 3] = 255; };
  const P = [];
  for (let xx = TX - 8, k = 0; xx > -40; k++) { const w = 26 + hash(k, 1) * 26; P.push({ cx: xx - w / 2, w, top: yl + 6 + k * 10 + hash(k, 2) * 30 }); xx -= w + 4 + hash(k, 3) * 14; }
  for (const pl of P) {
    for (let xx = Math.floor(pl.cx - pl.w / 2 - 4); xx <= pl.cx + pl.w / 2 + 4; xx++) {
      if (xx < 0 || xx >= MW || (xx >= TX && xx < TX + PW)) continue;
      const wob = (fbm(xx / 9, pl.top) - .5) * 8;
      for (let y = Math.max(0, Math.floor(pl.top)); y < PH; y++) {
        const half = pl.w / 2 + (fbm(y / 12, pl.cx) - .5) * 8 + Math.min(4, (y - pl.top) / 3) - 4, u = (xx - pl.cx) / half;
        if (Math.abs(u) > 1) continue;
        const capY = pl.top + (1 - Math.sqrt(1 - u * u)) * 6 + wob;
        if (y < capY) continue;
        const lit = .2 + .6 * Math.sqrt(1 - u * u) * (u < .25 ? 1 : .45) + bay(xx, y) * .18 + (fbm(xx / 6, y / 6) - .5) * .4;
        let c = y - capY < 4 + fbm(xx / 4, 3) * 5 ? ramp(MOSS, lit + .25) : fbm(xx / 10 + 7, y / 12) > .6 ? ramp(MOSS, lit) : ramp(ROCK, lit - .1);
        const dist = xx < TX ? TX - xx : xx - TX - PW;
        put(xx, y, c, 1 - Math.min(.3, dist / 320));
      }
      // roots: thin strands hanging from the cap down the face
      if (hash(xx, 12) > .8) { const len = 10 + hash(xx, 13) * 50, y0 = Math.max(0, Math.floor(pl.top + 3)); for (let y = y0; y < Math.min(PH, y0 + len); y++) if (bay(xx, y) > -.4) put(xx, y, MOSS[Math.min(MOSS.length - 1, 1 + (hash(xx, 14) * 3 | 0))], 1); }
    }
  }
  // right: the massif goes on as stacked mossy boulders, like the rock in the picture,
  // drawn top row first so lower boulders sit in front; light from the upper left
  const B = [];
  for (let n = 0, y = -10; y < PH + 20; n++) {
    // rows of uneven height; in each, boulders of very different sizes
    const rh = 26 + hash(n, 1) * 22;
    for (let xx = TX + PW - 30 + hash(n, 2) * 30, k = 0; xx < MW + 30; k++) {
      const rx = 16 + hash(n, k + 3) * 30;
      B.push({ cx: xx + rx * .6, cy: y + (hash(k, n + 7) - .5) * 14, rx, ry: rx * (.55 + hash(k, n + 9) * .3) + rh * .25 });
      xx += rx * (1.1 + hash(k, n + 11) * .5);
    }
    y += rh * .8;
  }
  const L = [-.5, -.62, .6];
  for (const b of B) for (let y = Math.floor(b.cy - b.ry); y <= b.cy + b.ry; y++) for (let xx = Math.floor(b.cx - b.rx); xx <= b.cx + b.rx; xx++) {
    if (y < 0 || y >= PH || xx < TX + PW || xx >= MW) continue;
    const nx = (xx - b.cx) / b.rx, ny = (y - b.cy) / b.ry, d = nx * nx + ny * ny + (fbm(xx / 5, y / 5) - .5) * .25;
    if (d > 1) continue;
    const nz = Math.sqrt(Math.max(0, 1 - d)), lit = .15 + Math.max(0, -(nx * L[0] + ny * L[1]) * .7 + nz * L[2]) * .95 + bay(xx, y) * .15 + (fbm(xx / 4, y / 4) - .5) * .3 - (d > .85 ? .3 : 0);
    const mossy = ny < .1 && fbm(xx / 7, y / 7) > .38 || fbm(xx / 12 + 5, y / 9) > .58;
    const c = mossy ? ramp(MOSS, lit + .15) : ramp(ROCK, lit);
    put(xx, y, c, 1 - Math.min(.3, (xx - TX - PW) / 320));
  }
  // roots hang from the undersides
  for (const b of B) for (let k = 0; k < 4; k++) {
    const rx = Math.round(b.cx + (hash(b.cx | 0, k) - .5) * b.rx * 1.4), len = 6 + hash(k, b.cy | 0) * 26;
    if (rx < TX + PW || rx >= MW) continue;
    for (let y = Math.round(b.cy + b.ry * .7); y < Math.min(PH, b.cy + b.ry * .7 + len); y++) if (y >= 0) put(rx + (y % 9 < 4 ? 0 : 1) * (k & 1), y, MOSS[Math.min(MOSS.length - 1, 1 + k % 3)], 1);
  }
  x.putImageData(o, 0, 0);
}

/* 6. sky, far ridge, clouds */
const SKY = mk(W, H); {
  const x = ctx(SKY);
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const t = Math.min(1, y / 110) + bay(xx, y) * .14, k = Math.round(t * 4); x.fillStyle = hex(SKYP[Math.min(3, k)]); x.fillRect(xx, y, 1, 1); }
}
function ridge(w, colr, top, amp, seed) {
  const c = mk(w, H), x = ctx(c);
  for (let xx = 0; xx < w; xx++) {
    const n = fbm(xx / 30 + seed, seed), spike = Math.pow(Math.max(0, fbm(xx / 11, seed + 3) - .45), 1.4) * 80;
    const y0 = Math.round(top + (n - .5) * amp - spike);
    for (let y = y0; y < H; y++) { if (y === y0 && bay(xx, y) > .2) continue; x.fillStyle = hex(colr); x.fillRect(xx, y, 1, 1); }
  }
  return c;
}
const FAR2 = ridge(need(.15, CAM), mix(SKYB, SKYT, .4).map(Math.round), 70, 40, 2);
const FAR = ridge(need(.3, CAM), mix(SKYT, BASE[3], .5).map(Math.round), 92, 30, 6);
const CLOUDS = []; for (let i = 0; i < 6; i++) CLOUDS.push({ x: rnd() * 500, y: 4 + rnd() * 40, w: 50 + rnd() * 70, h: 6 + rnd() * 6, sp: 1.5 + rnd() * 2 });

/* 7. floor: a worn landing plaza; the engines' red lies in its puddles */
const FW = W + CAM, FH = H - FLOOR, FLR = mk(FW, FH); {
  const x = ctx(FLR), o = x.createImageData(FW, FH), q = o.data;
  const stone = [.05, .15, .25, .35, .45, .55].map(v => { const c = ramp(ROCK, v), l = lum(c); return col(...mix(c, [l, l, l], .7)); });
  for (let r = 0; r < FH; r++) {
    const s = .6 + .4 * r / (FH - 1), Z = 40 / s * 1.4;
    for (let xx = 0; xx < FW; xx++) {
      const X = (xx - FW / 2) / s, sh = (Math.floor(Z / 12) % 2) * 15;
      const fx = (((X + sh) % 30) + 30) % 30, fz = ((Z % 12) + 12) % 12;
      const v = .3 + hash(Math.floor((X + sh) / 30), Math.floor(Z / 12)) * .35 + fbm(X / 7, Z / 3) * .3 + bay(xx, r) * .14;
      let c = stone[Math.max(0, Math.min(5, Math.floor(v * 6)))];
      if (fx < 1.1 / s || fz < .9) c = stone[0];
      if (fbm(X / 22 + 4, Z / 5) > .7) {                         // puddle: the ship's glow from above
        const ex = Math.min(Math.abs(X - 90), Math.abs(X + 90));
        c = ex < 10 && fz > 4 && fz < 6 ? HOT[3] : (xx + r) & 1 ? SKYP[0] : stone[1];
      }
      const k = 1 - .4 * Math.max(0, 1 - r / 10), i = (r * FW + xx) * 4;
      q[i] = c[0] * k; q[i + 1] = c[1] * k; q[i + 2] = c[2] * k; q[i + 3] = 255;
    }
  }
  x.putImageData(o, 0, 0);
}

/* 8. live bits: lamps, sparks, fog, ship lights, front roots */
const LAMPS = [[236, 688], [620, 690], [1003, 686], [1108, 690], [268, 684]].map(([x, y]) => [x * S, y * S + TOPY]);
const LIGHTS = [[553, 400], [710, 400], [1138, 352], [107, 332]].map(([x, y]) => [x * S, y * S + TOPY]);
const SPARKS = [], FOG = [];
for (let i = 0; i < 5; i++) FOG.push({ x: i * 150 + rnd() * 60, y: 142 + rnd() * 22, w: 110 + rnd() * 120, h: 16 + rnd() * 12, sp: 3 + rnd() * 4, f: .62 + rnd() * .1 });
const fgw = W + Math.ceil(CAM * 1.3);
const ROOTS_FG = [];
for (let xx = 0; xx < fgw; xx++) { const edge = Math.min(xx, fgw - xx); if (edge > 80) continue; if (hash(xx, 9) > .5) ROOTS_FG.push({ x: xx, len: Math.round(10 + hash(xx, 3) * (110 - edge)), ph: hash(xx, 4) * 6.28, c: hex(MOSS[Math.floor(MOSS.length * (.15 + hash(xx, 5) * .4))]) }); }

function draw(g, cam, t, dt, on) {
  const o = f => off(cam, f, CAM);
  g.fillStyle = hex(SKYT); g.fillRect(0, 0, W, H);
  if (on.sky) {
    g.drawImage(SKY, 0, 0);
    for (const c of CLOUDS) haze(g, ((c.x + t * c.sp - cam * .05) % (W + 160) + W + 160) % (W + 160) - 80, c.y, c.w, c.h, hex(SKYP[4]), 1.1);
  }
  if (on.far2) g.drawImage(FAR2, -o(.15), 0);
  if (on.far) g.drawImage(FAR, -o(.3), 0);
  if (on.mid) {
    const mx = -o(.6);
    g.drawImage(FLANK, mx, TOPY); g.drawImage(FR[Math.floor(t * 8) % F], mx + TX, TOPY);
    for (const [lx, ly] of LIGHTS) if (Math.sin(t * 2.4 + lx) > .2) { g.fillStyle = hex(HOT[2]); g.fillRect(Math.round(mx + TX + lx), Math.round(ly), 1, 1); }
    for (const [lx, ly] of LAMPS) {
      const fl = .6 + .4 * Math.sin(t * 17 + lx) * Math.sin(t * 5.3 + lx * 3), X = Math.round(mx + TX + lx), Y = Math.round(ly);
      g.fillStyle = hex(HOT[fl > .5 ? 0 : 1]); g.fillRect(X, Y, 1, 1); g.fillStyle = hex(HOT[2]) + '88'; g.fillRect(X - 1, Y, 3, 1);
      if (dt && Math.random() < .05) for (let k = 0; k < 3; k++) SPARKS.push({ x: lx, y: ly, vx: (Math.random() - .5) * 40, vy: -20 - Math.random() * 40, life: 0 });
    }
    for (let i = SPARKS.length - 1; i >= 0; i--) { const s = SPARKS[i]; s.life += dt; s.vy += 90 * dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.life > .9) { SPARKS.splice(i, 1); continue; } g.fillStyle = hex(HOT[s.life < .3 ? 0 : s.life < .6 ? 1 : 2]); g.fillRect(Math.round(mx + TX + s.x), Math.round(s.y), 1, 1); }
  }
  if (on.floor) for (let r = 0; r < FH; r++) g.drawImage(FLR, o(.6 + .4 * r / (FH - 1)), r, W, 1, 0, FLOOR + r, W, 1);
  if (on.fog) for (const f of FOG) haze(g, ((f.x + t * f.sp - cam * f.f) % (W + 300) + W + 300) % (W + 300) - 150, f.y, f.w, f.h, hex(SKYP[3]), .75);
  if (on.fg) {
    const fx = -o(1.3);
    g.fillStyle = hex(BASE[0]);
    for (let xx = 0; xx < W; xx++) g.fillRect(xx, 0, 1, 3 + Math.round(fbm((xx - fx) / 12, 4) * 7));
    for (const r of ROOTS_FG) { const vx = fx + r.x; if (vx < -8 || vx > W + 8) continue; g.fillStyle = r.c; for (let k = 0; k < r.len; k++) g.fillRect(vx + Math.round(Math.sin(t * 1.1 + r.ph + k * .05) * (k / r.len) * 3), k, 1, 1); }
    // a rock pillar at each end of the world, dark against the scene
    for (const [px, w] of [[-12, 34], [fgw - 24, 34]]) { const x0 = fx + px; if (x0 < -w || x0 > W) continue; for (let y = 0; y < H; y++) { const bulge = Math.round((fbm(y / 14, px) - .5) * 14); for (let a = 0; a < w + bulge; a++) { const u = a / (w + bulge), l = .05 + .3 * Math.sin(u * Math.PI) * (fbm((px + a) / 6, y / 6) + .3) + bay(a, y) * .08; g.fillStyle = hex(u > .8 ? ramp(MOSS, l + .25) : ramp(BASE.slice(0, 10), l + (fbm((px + a) / 4, y / 9) > .62 ? .3 : 0))); g.fillRect(x0 + a - (px < 0 ? bulge : 0), y, 1, 1); } } }
  }
}

window.study = stage({
  CAM, draw, pal: PAL,
  layers: [
    { id: 'sky', name: 'Sky and clouds', f: .05 }, { id: 'far2', name: 'Far ridge', f: .15 }, { id: 'far', name: 'Near ridge', f: .3 },
    { id: 'mid', name: 'Ship and rock', f: .6 }, { id: 'floor', name: 'Plaza (lines)', f: 1, label: '0.6–1×' },
    { id: 'fog', name: 'Fog', f: .68 }, { id: 'fg', name: 'Pillars and roots', f: 1.3 },
  ],
});
window.debug = { sky, glow, FR, FLANK };
