// Fern hollow: undergrowth at night, with something watching. No sky and no
// ends, so it becomes a side-scroller: every layer loops sideways with a
// dithered seam and the camera never stops. Ferns stir, dew glints,
// fireflies drift, and the eye in the ferns blinks.
import { W, H, hash, fbm, bay, rng, lum, hex, mix, mk, ctx, ramp, sample, palette, near, stage, loadImage, loopTile, drawLoop, wrap } from '../kit.js';

const PH = 200, PW = Math.round(PH * 1200 / 720), TOP = 8, OV = 56;
const S = PW / 1200;
const rnd = rng(5);

const img = await loadImage('source.jpg');
const src = sample(img, PW, PH, undefined, [], 1);
const p = src.d, N = PW * PH;

/* 1. grade: deeper night greens, warmer dead fronds, darker shadows */
for (let i = 0; i < N; i++) {
  let r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2]; const l = lum([r, g, b]);
  if (r > g) { r += 12; g -= 2; b -= 12; } else { r -= 10; g += 4; b += 2; }
  r = l + (r - l) * 1.3; g = l + (g - l) * 1.3; b = l + (b - l) * 1.3;
  const k = Math.pow(l / 255, .12) * 1.02;                 // shadows sink, lights stay
  p[i * 4] = r * k; p[i * 4 + 1] = g * k; p[i * 4 + 2] = b * k * 1.04;
}
const BASE = palette(p, 28);
const ACC = { fly: [236, 255, 150], fly2: [150, 206, 84], glint: [250, 246, 214] };
const PAL = [...BASE, ...Object.values(ACC)].sort((a, b) => lum(a) - lum(b));
const GREEN = BASE.filter(c => c[1] > c[0] + 4), DARK = BASE.slice(0, 6);

/* 2. eight frames: the ferns stir, a wave of one-pixel shifts across the picture */
const idx = new Uint8Array(N);
for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { const i = y * PW + x, t = bay(x, y) * 18; idx[i] = near(p[i * 4] + t, p[i * 4 + 1] + t, p[i * 4 + 2] + t, BASE); }
const leaf = i => { const c = BASE[idx[i]]; return c[1] > c[0] + 6 && lum(c) > 60; };
const EYE = [862 * S, 432 * S], CREATURE = [770, 360, 250, 250].map(v => Math.round(v * S));
const F = 8, FR = [], FRX = [];
for (let f = 0; f < F; f++) {
  const ph = f / F * Math.PI * 2, c = mk(PW, PH), x = ctx(c), im = x.createImageData(PW, PH), q = im.data;
  for (let y = 0; y < PH; y++) for (let xx = 0; xx < PW; xx++) {
    let i = y * PW + xx;
    if (leaf(i)) { const s = Math.round(Math.sin(ph + xx * .06 - y * .03) * .9); const j = i - s; if (s && xx - s >= 0 && xx - s < PW && leaf(j)) i = j; }
    const cc = BASE[idx[i]], o = (y * PW + xx) * 4;
    // the top melts into the dark behind through a dither
    const a = y < 26 && bay(xx, y) + .5 > y / 26 ? 0 : 255;
    q[o] = cc[0]; q[o + 1] = cc[1]; q[o + 2] = cc[2]; q[o + 3] = a;
  }
  x.putImageData(im, 0, 0);
  // a second version with the creature painted out: the dark hollow just left of
  // it is laid over it inside a soft dithered oval. Tiles alternate between the
  // two, so the watcher shows up once every two repeats
  const m = mk(PW, PH), mx = ctx(m); mx.drawImage(c, 0, 0);
  const [cx0, cy0, cw, ch] = CREATURE, md = mx.getImageData(0, 0, PW, PH), sd = x.getImageData(0, 0, PW, PH).data, DX = Math.round(cw * .8);
  for (let y = cy0; y < cy0 + ch; y++) for (let xx = cx0; xx < cx0 + cw; xx++) {
    const u = (xx - cx0) / cw * 2 - 1, v = (y - cy0) / ch * 2 - 1, e = 1 - Math.hypot(u, v);
    if (e <= 0 || bay(xx, y) + .5 > e * 3) continue;
    const i = (y * PW + xx) * 4, j = (y * PW + xx - DX) * 4;
    md.data[i] = sd[j]; md.data[i + 1] = sd[j + 1]; md.data[i + 2] = sd[j + 2];
  }
  mx.putImageData(md, 0, 0);
  FRX.push(loopTile(m, OV));
  FR.push(loopTile(c, OV));
}
const TW = FR[0].width;

/* 3. the dark behind: fern silhouettes in two night tones, a shaft of moonlight */
function fernSil(x, len, a, side, c, g2, put) {
  for (let s = 0; s < len; s++) {
    const u = s / len, ang = a + side * u * .9, px = x + Math.cos(ang) * s * side, py = H - 10 - Math.sin(Math.abs(ang)) * s * .9 + u * u * len * .35;
    put(px, py, c);
    if (s % 3) continue;
    const lf = Math.round((1 - u) * 10 + 2);
    for (let j = 1; j <= lf; j++) { put(px + j * .3 * side, py - j * .9, c); put(px - j * .2 * side, py + j * .7, c); }
  }
}
const BACK = (() => {
  const w = 640 + OV, c = mk(w, H), x = ctx(c), im = x.createImageData(w, H), q = im.data;
  const bg0 = DARK[0], bg1 = DARK[2], bg2 = DARK[3];
  for (let y = 0; y < H; y++) for (let xx = 0; xx < w; xx++) {
    let cc = y < 120 && fbm(xx / 40, y / 30) + bay(xx, y) * .2 > .62 ? bg1 : bg0;
    // a slanted shaft of light
    const sh = (xx - 200 - (H - y) * .5);
    if (Math.abs(sh) < 30 && bay(xx, y) + .5 < (1 - Math.abs(sh) / 30) * .7 * (1 - y / H)) cc = DARK[4];
    const i = (y * w + xx) * 4; q[i] = cc[0]; q[i + 1] = cc[1]; q[i + 2] = cc[2]; q[i + 3] = 255;
  }
  const put = (px, py, cc) => { px = Math.round(px); py = Math.round(py); if (px < 0 || py < 0 || px >= w || py >= H) return; const i = (py * w + px) * 4; q[i] = cc[0]; q[i + 1] = cc[1]; q[i + 2] = cc[2]; };
  for (let k = 0; k < 16; k++) { const fx = hash(k, 1) * w, len = 60 + hash(k, 2) * 90; for (const side of [-1, 1]) fernSil(fx, len, .5 + hash(k, side + 5) * .7, side, k % 3 ? bg1 : bg2, 0, put); }
  x.putImageData(im, 0, 0);
  return loopTile(c, OV);
})();

/* 4. the near ground and front ferns */
const GROUND = (() => {
  const w = 512 + OV, h = 22, c = mk(w, h), x = ctx(c), im = x.createImageData(w, h), q = im.data;
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const top = 3 + Math.round(fbm(xx / 14, 1) * 6); if (y < top) continue;
    const v = fbm(xx / 5, y / 4) + bay(xx, y) * .25 - (y - top) / 40;
    let cc = y - top < 2 ? ramp(GREEN, .5 + v * .4) : ramp(BASE.slice(0, 10), v * .8);
    if (y - top < 1 && hash(xx, 3) > .6) cc = ramp(GREEN, .9);
    const i = (y * w + xx) * 4; q[i] = cc[0]; q[i + 1] = cc[1]; q[i + 2] = cc[2]; q[i + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  // grass blades standing out of the edge
  for (let xx = 0; xx < w; xx += 1) if (hash(xx, 21) > .72) { const top = 3 + Math.round(fbm(xx / 14, 1) * 6), len = 2 + Math.round(hash(xx, 22) * 6), lean = hash(xx, 23) > .5 ? 1 : -1; for (let k = 0; k < len; k++) { x.fillStyle = hex(ramp(GREEN, .45 + k / len * .5)); x.fillRect(xx + (k > len / 2 ? lean : 0), top - k, 1, 1); } }
  return loopTile(c, OV);
})();
const FRONT = [];
for (let k = 0; k < 7; k++) FRONT.push({ x: k * 150 + hash(k, 7) * 90, len: 90 + hash(k, 8) * 70, a: .7 + hash(k, 9) * .5, ph: k * 1.7, side: k % 2 ? 1 : -1 });
const FRONT_W = 1050;
function frontFern(g, x0, f, t) {
  const sway = Math.sin(t * .9 + f.ph) * .07;
  for (let s = 0; s < f.len; s++) {
    const u = s / f.len, ang = f.a + sway * u * 2 + f.side * u * .5, x = x0 + Math.cos(ang) * s * f.side, y = H + 6 - Math.sin(ang) * s + u * u * f.len * .5;
    g.fillStyle = hex(DARK[0]); g.fillRect(Math.round(x), Math.round(y), 2, 1);
    if (s % 2) continue;
    const lf = Math.round((1 - u) * 13 + 3), nx = -Math.sin(ang) * f.side, ny = -Math.cos(ang);
    for (const side of [-1, 1]) for (let j = 1; j <= lf; j++) {
      const lx = x + nx * side * j * .9 + Math.cos(ang) * f.side * j * .45, ly = y + ny * side * j * .9 + j * .55;
      g.fillStyle = hex(j > lf - 2 && side < 0 ? DARK[2] : DARK[j % 3 ? 0 : 1]);
      g.fillRect(Math.round(lx), Math.round(ly), 1, 1);
    }
  }
}

/* 5. things that glow */
const FLIES = []; for (let i = 0; i < 34; i++) FLIES.push({ x: rnd() * 900, y: 40 + rnd() * 150, ph: rnd() * 6.28, sp: .3 + rnd() * .6, f: .5 + rnd() * .5 });
const DEW = [];
for (let tries = 0; DEW.length < 46 && tries < 5000; tries++) { const x = Math.floor(rnd() * (PW - OV)), y = 20 + Math.floor(rnd() * (PH - 40)); const i = y * PW + x; if (leaf(i) && lum(BASE[idx[i]]) > 110) DEW.push({ x, y, ph: rnd() * 40 }); }

function draw(g, cam, t, dt, on) {
  g.fillStyle = hex(DARK[0]); g.fillRect(0, 0, W, H);
  if (on.back) drawLoop(g, BACK, cam, .25);
  if (on.mid) {
    const k = Math.floor(t * 6) % F, f = .6, pos = Math.round(cam * f), first = Math.floor(pos / TW);
    for (let n = 0, x = -wrap(pos, TW); x < W; n++, x += TW) {
      const odd = (first + n) & 1;
      g.drawImage(odd ? FRX[k] : FR[k], x, TOP);
      for (const d of DEW) { const tw = (t * .7 + d.ph) % 6; if (tw < .25) { g.fillStyle = hex(tw < .12 ? ACC.glint : ACC.fly2); g.fillRect(x + d.x, TOP + d.y, 1, 1); } }
      if (odd) continue;
      // the eye: a glint that looks around, and a blink every few seconds
      const ex = Math.round(x + EYE[0]), ey = Math.round(TOP + EYE[1]), bl = (t % 4.6) < .16;
      if (bl) { g.fillStyle = hex(ramp(BASE, .3)); g.fillRect(ex - 2, ey - 1, 5, 3); }
      else { g.fillStyle = hex(ACC.glint); g.fillRect(ex + (Math.sin(t * .7) > .4 ? 1 : 0), ey - 1, 1, 1); }
    }
  }
  if (on.flies) for (const fl of FLIES) {
    const x = Math.round(wrap(fl.x + Math.sin(t * fl.sp + fl.ph) * 14 - cam * fl.f, 900)) - 200, y = Math.round(fl.y + Math.sin(t * fl.sp * 1.7 + fl.ph) * 9);
    if (x < -2 || x > W + 2) continue;
    const b = Math.sin(t * 2.2 + fl.ph * 3);
    if (b > .1) { g.fillStyle = hex(ACC.fly); g.fillRect(x, y, 1, 1); if (b > .7) { g.fillStyle = hex(ACC.fly2); g.fillRect(x - 1, y, 1, 1); g.fillRect(x + 1, y, 1, 1); g.fillRect(x, y - 1, 1, 1); g.fillRect(x, y + 1, 1, 1); } }
  }
  if (on.ground) drawLoop(g, GROUND, cam, 1, H - 22);
  if (on.front) { let x0 = -wrap(Math.round(cam * 1.4), FRONT_W); for (; x0 < W + 200; x0 += FRONT_W) for (const f of FRONT) { const x = x0 + f.x; if (x > -200 && x < W + 200) frontFern(g, x, f, t); } }
}

window.study = stage({
  endless: true, speed: 34, draw, pal: PAL,
  layers: [
    { id: 'back', name: 'Dark behind', f: .25 }, { id: 'mid', name: 'Ferns (the photo)', f: .6 }, { id: 'flies', name: 'Fireflies', f: .75 },
    { id: 'ground', name: 'Ground', f: 1 }, { id: 'front', name: 'Front ferns', f: 1.4 },
  ],
});
window.debug = { FR, BACK };
