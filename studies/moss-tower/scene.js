// Moss tower: the first study. A fighting stage from a photo of rusted tanks
// swallowed by moss. The tower is the photo; sky, flanks, far towers, floor,
// crowd and front frame are painted in its colours; vines, drips, steam,
// spores and birds move.
import { W, H, hash, fbm, bay, rng, lum, hex, mix, mk, ctx, ramp, need, off, sample, palette, near, stage, loadImage, person } from '../kit.js';

const CAM = 256, FLOOR = 178, SW = 320, SH = 192;
const rnd = rng(12345);

const img = await loadImage('source.jpg');
const src = sample(img, SW, SH);
const p = src.d, N = SW * SH;

/* 1. the sky: flood from the top and sides through light, grey pixels */
const sky = new Uint8Array(N);
const isSky = i => { const r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2], a = Math.max(r, g, b), z = Math.min(r, g, b); return a > 118 && a - z < 52; };
const st = []; for (let i = 0; i < SW; i++) st.push(i);
for (let y = 0; y < SH * .55; y++) st.push(y * SW, y * SW + SW - 1);
while (st.length) { const i = st.pop(); if (sky[i] || !isSky(i)) continue; const y = (i / SW) | 0; if (y > SH * .7) continue; sky[i] = 1; const x = i % SW; if (x > 0) st.push(i - 1); if (x < SW - 1) st.push(i + 1); if (y > 0) st.push(i - SW); if (y < SH - 1) st.push(i + SW); }
for (let y = 1; y < SH - 1; y++) for (let x = 1; x < SW - 1; x++) { const i = y * SW + x; if (!sky[i] && sky[i - 1] + sky[i + 1] + sky[i - SW] + sky[i + SW] >= 3) sky[i] = 2; }
const avg = (y0, y1) => { let r = 0, g = 0, b = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = 0; x < SW; x++) { const i = y * SW + x; if (sky[i] === 1) { r += p[i * 4]; g += p[i * 4 + 1]; b += p[i * 4 + 2]; n++; } } return n ? [r / n, g / n, b / n] : [180, 180, 170]; };
const SKYT = avg(0, 14), SKYB = avg(40, 90);

/* 2. grade: moss greener, rust warmer, more contrast; then 24 colours */
for (let i = 0; i < N; i++) {
  if (sky[i]) continue;
  let r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2]; const l = lum([r, g, b]);
  if (r > g + 6) { r += 14; g -= 6; b += 2; } else { r -= 10; g += 6; b -= 8; }
  r = l + (r - l) * 1.45; g = l + (g - l) * 1.45; b = l + (b - l) * 1.3;
  p[i * 4] = (r - 128) * 1.12 + 124; p[i * 4 + 1] = (g - 128) * 1.12 + 128; p[i * 4 + 2] = (b - 128) * 1.12 + 118;
}
const PAL = palette(p, 24, i => !sky[i], 8);
let MOSS = PAL.filter(c => c[1] >= c[0]), RUST = PAL.filter(c => c[0] > c[1] + 4);
if (MOSS.length < 4) MOSS = PAL.slice(0, 8); if (RUST.length < 3) RUST = PAL.slice(-6);

/* 3. the tower layer, with a light rim where it meets the sky */
const TOWER = mk(SW, SH); {
  const x = ctx(TOWER), o = x.createImageData(SW, SH), q = o.data, top = MOSS[MOSS.length - 1];
  for (let y = 0; y < SH; y++) for (let xx = 0; xx < SW; xx++) {
    const i = y * SW + xx; if (sky[i]) continue;
    const t = bay(xx, y) * 18, c = y > 0 && sky[i - SW] ? top : PAL[near(p[i * 4] + t, p[i * 4 + 1] + t, p[i * 4 + 2] + t, PAL)];
    q[i * 4] = c[0]; q[i * 4 + 1] = c[1]; q[i * 4 + 2] = c[2]; q[i * 4 + 3] = 255;
  }
  x.putImageData(o, 0, 0);
}
const mask = i => !sky[i];

/* 4. mid layer: tower + painted moss flanks with half-buried rusty tanks */
const MW = need(.6, CAM), MH = 200, TX = Math.round((MW - SW) / 2);
const MID = mk(MW, MH); {
  const x = ctx(MID); x.drawImage(TOWER, TX, 0);
  const o = x.getImageData(0, 0, MW, MH), q = o.data;
  const colTop = xx => { for (let y = 0; y < SH; y++) if (mask(y * SW + xx)) return y; return SH; };
  const yl = Math.min(colTop(2), 120), yr = Math.min(colTop(SW - 3), 120);
  const put = (xx, y, c) => { const i = (y * MW + xx) * 4; q[i] = c[0]; q[i + 1] = c[1]; q[i + 2] = c[2]; q[i + 3] = 255; };
  const cyl = [{ cx: TX - 62, w: 34, top: yl + 14 }, { cx: TX + SW + 52, w: 40, top: yr + 8 }], B = 16;
  for (let xx = 0; xx < MW; xx++) {
    const left = xx < MW / 2, dist = left ? TX + B - xx : xx - (TX + SW - B);
    if (dist <= 0) continue;
    const blend = Math.min(1, dist / B), base = left ? yl : yr, surf = base - 4 + Math.max(0, dist - B) * .42 + (fbm(xx / 22, 3) - .5) * 18;
    for (let y = 0; y < MH; y++) {
      if (blend < 1 && bay(xx, y) + .5 > blend * 1.1) continue;
      let c = null;
      for (const k of cyl) {
        const u = (xx - k.cx) / (k.w / 2);
        if (Math.abs(u) <= 1 && y >= k.top) {
          const l = .2 + .7 * Math.sqrt(1 - u * u) * (u < .3 ? 1 : .6) + bay(xx, y) * .2 - (((y - k.top) % 16) < 1 ? .3 : 0);
          c = ramp(RUST, l);
          if (y < k.top + 3) c = MOSS[Math.min(MOSS.length - 1, MOSS.length - 3 + ((y - k.top) | 0))];
          const f = fbm(xx / 7, y / 7); if (f > .62) c = ramp(MOSS, .3 + (f - .6) * 2);
        }
      }
      if (!c && y >= surf) {
        const dep = y - surf, f = fbm(xx / 9, y / 9) + bay(xx, y) * .22;
        let v = .6 + (f - .5) * 1.2 - dep / 170 + (dep < 2 ? .35 : dep < 5 ? .12 : 0);
        if (hash(xx, 7) > .8 && fbm(xx / 3, y / 30) > .45) v -= .15;
        c = ramp(MOSS, v);
      }
      if (c) put(xx, y, c);
    }
  }
  x.putImageData(o, 0, 0);
}

/* 5. sky gradient and far towers in haze */
const SKY = mk(W, H); {
  const x = ctx(SKY);
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const t = Math.min(1, y / 150) + bay(xx, y) * .14, band = Math.round(t * 7) / 7; x.fillStyle = hex(mix(SKYT, SKYB, band)); x.fillRect(xx, y, 1, 1); }
}
function far(w, col, top, amp, seed, towers) {
  const c = mk(w, H), x = ctx(c); x.fillStyle = hex(col);
  for (let xx = 0; xx < w; xx++) x.fillRect(xx, Math.round(top + (fbm(xx / 40 + seed, seed) - .5) * amp), 1, H);
  for (let i = 0; i < towers; i++) {
    const cx = (i + .5) / towers * w + (hash(i, seed) - .5) * 40, tw = 14 + hash(seed, i) * 22, ty = top - 20 - hash(i, i + seed) * 36;
    x.fillRect(Math.round(cx - tw / 2), Math.round(ty), Math.round(tw), H);
    for (let a = 0; a < tw / 2; a++) { const dy = Math.round(Math.sqrt((tw / 2) ** 2 - a * a) * .45); x.fillRect(Math.round(cx - a), Math.round(ty - dy), 1, dy); x.fillRect(Math.round(cx + a), Math.round(ty - dy), 1, dy); }
    for (let a = 0; a < tw; a += 2) if (hash(a, i + seed) > .5) x.fillRect(Math.round(cx - tw / 2 + a), Math.round(ty), 1, 2 + Math.round(hash(i, a) * 6));
  }
  const d = x.getImageData(0, 0, w, H);
  for (let y = 1; y < H - 1; y++) for (let xx = 0; xx < w; xx++) { const i = (y * w + xx) * 4; if (d.data[i + 3] && !d.data[i + 3 - w * 4] && bay(xx, y) > 0) d.data[i + 3] = 0; }
  x.putImageData(d, 0, 0); return c;
}
const FAR2 = far(need(.18, CAM), mix(SKYB, MOSS[2], .3), 150, 40, 4, 5);
const FAR = far(need(.32, CAM), mix(SKYB, MOSS[1], .6), 165, 30, 9, 4);

/* 6. stone floor, drawn line by line at its own speed */
const FW = W + CAM, FH = H - FLOOR, FLR = mk(FW, FH); {
  const x = ctx(FLR), o = x.createImageData(FW, FH), q = o.data, dirt = [MOSS[0], MOSS[1], RUST[0], RUST[1] || RUST[0]];
  for (let r = 0; r < FH; r++) {
    const sc = .6 + .4 * r / (FH - 1), Z = 40 / sc * 1.4;
    for (let xx = 0; xx < FW; xx++) {
      const X = (xx - FW / 2) / sc, sh = (Math.floor(Z / 9) % 2) * 11;
      const gx = Math.floor((X + sh) / 22), gz = Math.floor(Z / 9), fx = ((X + sh) % 22 + 22) % 22, fz = ((Z % 9) + 9) % 9;
      const h = hash(gx, gz), edge = fx < 1.2 / sc * .9 || fz < .9, v = .35 + h * .35 + fbm(X / 6, Z / 3) * .3 + bay(xx, r) * .15;
      const moss = fbm(X / 14 + 3, Z / 5) > .58;
      let c = edge ? (moss ? MOSS[2] : PAL[2]) : moss ? MOSS[Math.min(MOSS.length - 1, 1 + Math.floor(v * 5))] : mix(dirt[2], PAL[Math.min(PAL.length - 1, 7 + Math.floor(v * 9))], .7);
      if (fbm(X / 18 + 9, Z / 4 + 2) > .72) c = mix(SKYB, PAL[0], .35 + (bay(xx, r) > .2 ? .1 : 0));
      const s = 1 - .4 * Math.max(0, 1 - r / 12), i = (r * FW + xx) * 4;
      q[i] = c[0] * s; q[i + 1] = c[1] * s; q[i + 2] = c[2] * s; q[i + 3] = 255;
    }
  }
  x.putImageData(o, 0, 0);
}

/* 7. crowd and animated bits */
const CROWD = [];
const tunics = [RUST[1] || RUST[0], RUST[Math.floor(RUST.length / 2)], MOSS[3] || MOSS[1], [120, 110, 140], [150, 140, 96], [70, 80, 110]];
const hats = [[196, 170, 96], [150, 120, 70], [110, 60, 40], MOSS[2]], skins = [[205, 150, 110], [170, 110, 75], [120, 80, 55]];
for (const [cx, n] of [[60, 6], [110, 5], [300, 4], [385, 7], [470, 5]]) for (let i = 0; i < n; i++) CROWD.push({
  x: cx + i * 10 + Math.round(rnd() * 4), y: FLOOR + 1 + Math.round(rnd() * 2), body: hex(tunics[Math.floor(rnd() * tunics.length)]),
  hat: hex(hats[Math.floor(rnd() * hats.length)]), skin: hex(skins[Math.floor(rnd() * skins.length)]), kind: Math.floor(rnd() * 3), ph: rnd() * 6.28, sp: 2 + rnd() * 3, cheer: rnd() > .55, tall: Math.round(rnd() * 2),
});
const VINES = [], FG_VINES = [], STEAM = [], SPORES = [], BIRDS = [], DRIPS = [];
for (let i = 0; i < 28; i++) { const xx = 4 + Math.floor(rnd() * (SW - 8)), y0 = 24 + Math.floor(rnd() * 120); if (mask(y0 * SW + xx)) VINES.push({ x: TX + xx, y: y0, len: 6 + Math.floor(rnd() * 20), ph: rnd() * 6.28, c: hex(MOSS[Math.floor(MOSS.length * (.5 + rnd() * .45))]) }); }
const fgw = W + Math.ceil(CAM * 1.3);
for (let xx = 0; xx < fgw; xx++) { const edge = Math.min(xx, fgw - xx); if (edge > 95 && hash(xx, 1) > .03) continue; if (hash(xx, 2) > .55) FG_VINES.push({ x: xx, len: Math.round(8 + hash(xx, 3) * (edge < 70 ? 130 - edge : 22)), ph: hash(xx, 4) * 6.28, c: hex(MOSS[Math.floor(MOSS.length * (.25 + hash(xx, 5) * .5))]), l: hex(MOSS[MOSS.length - 1 - Math.floor(hash(xx, 6) * 3)]) }); }
for (let i = 0; i < 40; i++) SPORES.push({ x: rnd() * (W + CAM), y: 40 + rnd() * 140, ph: rnd() * 6.28, sp: .2 + rnd() * .5 });
for (let i = 0; i < 5; i++) BIRDS.push({ x: rnd() * 600, y: 30 + rnd() * 50, sp: 8 + rnd() * 10, ph: rnd() * 6 });
const PIPES = [[242, 62], [226, 72]];

/* 8. the frame */
function draw(g, cam, t, dt, on) {
  const o = f => off(cam, f, CAM);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  if (on.sky) {
    g.drawImage(SKY, 0, 0);
    g.fillStyle = hex(mix(SKYT, [255, 255, 255], .35));
    for (let i = 0; i < 7; i++) { const cx = ((i * 97 + t * (2 + i % 3)) - cam * .05) % (W + 80) - 40, cy = 10 + (i * 23) % 60, w = 24 + (i * 13) % 30; for (let a = 0; a < w; a += 2) { const hh = Math.round(Math.sin(a / w * Math.PI) * (3 + (i % 3))); g.fillRect(Math.round(cx + a), cy - hh, 2, hh + 1); } }
    g.fillStyle = '#1a2214';
    for (const b of BIRDS) { const bx = Math.round(((b.x + t * b.sp) % (W + 120)) - 60 - cam * .12), by = Math.round(b.y + Math.sin(t + b.ph) * 3), f = Math.sin(t * 9 + b.ph) > 0; g.fillRect(bx, by, 1, 1); g.fillRect(bx - 1, by - (f ? 1 : 0), 1, 1); g.fillRect(bx + 1, by - (f ? 1 : 0), 1, 1); g.fillRect(bx - 2, by - (f ? 2 : -1), 1, 1); g.fillRect(bx + 2, by - (f ? 2 : -1), 1, 1); }
  }
  if (on.far2) g.drawImage(FAR2, -o(.18), 0);
  if (on.far) g.drawImage(FAR, -o(.32), 0);
  if (on.mid) {
    const mx = -o(.6), my = 8; g.drawImage(MID, mx, my);
    for (const v of VINES) { g.fillStyle = v.c; for (let k = 0; k < v.len; k++) g.fillRect(mx + v.x + Math.round(Math.sin(t * 1.6 + v.ph + k * .12) * (k / v.len) * 2), my + v.y + k, 1, 1); }
    if (dt && Math.random() < .08) { const v = VINES[Math.floor(Math.random() * VINES.length)]; if (v) DRIPS.push({ x: v.x, y: v.y + v.len, vy: 0 }); }
    g.fillStyle = '#cfe3e8';
    for (let i = DRIPS.length - 1; i >= 0; i--) { const d = DRIPS[i]; d.vy += 200 * dt; d.y += d.vy * dt; g.fillRect(mx + d.x, Math.round(my + d.y), 1, 2); if (d.y > FLOOR) DRIPS.splice(i, 1); }
    if (dt && Math.random() < .5) { const pp = PIPES[Math.floor(Math.random() * 2)]; STEAM.push({ x: TX + pp[0] + Math.random() * 3, y: pp[1], life: 0, dx: (Math.random() - .3) * 4 }); }
    for (let i = STEAM.length - 1; i >= 0; i--) { const s = STEAM[i]; s.life += dt; s.y -= 14 * dt; s.x += s.dx * dt + Math.sin(s.life * 3) * .05; const a = 1 - s.life / 3.2; if (a <= 0) { STEAM.splice(i, 1); continue; } const sz = 1 + Math.floor(s.life * 1.6); g.fillStyle = `rgba(230,232,220,${(a * .55).toFixed(2)})`; g.fillRect(Math.round(mx + s.x - sz / 2), Math.round(my + s.y), sz, sz); }
  }
  if (on.floor) for (let r = 0; r < FH; r++) g.drawImage(FLR, o(.6 + .4 * r / (FH - 1)), r, W, 1, 0, FLOOR + r, W, 1);
  if (on.crowd) { const cx = -o(.66); for (const pp of CROWD) person(g, cx + pp.x, pp.y, pp, t); }
  for (const s of SPORES) { const sx = Math.round((((s.x + t * 6 * s.sp - cam * .9) % (W + CAM)) + W + CAM) % (W + CAM)), sy = Math.round(s.y + Math.sin(t * s.sp * 3 + s.ph) * 6); if (sx < W) { g.fillStyle = Math.sin(t * 2 + s.ph) > .3 ? '#e9f08a' : '#9fb04a'; g.fillRect(sx, sy, 1, 1); } }
  if (on.fg) {
    const fx = -o(1.3);
    g.fillStyle = hex(PAL[0]); g.fillRect(0, 0, W, 4);
    for (let xx = 0; xx < W; xx++) g.fillRect(xx, 0, 1, 4 + Math.round(fbm((xx - fx) / 10, 1) * 6));
    for (const v of FG_VINES) {
      const vx = fx + v.x; if (vx < -8 || vx > W + 8) continue;
      for (let k = 0; k < v.len; k++) { const sw = Math.round(Math.sin(t * 1.2 + v.ph + k * .05) * (k / v.len) * 4); g.fillStyle = v.c; g.fillRect(vx + sw, k, 1, 1); if ((k + v.x) % 6 === 0) { g.fillStyle = v.l; g.fillRect(vx + sw + ((k / 6) & 1 ? 1 : -1), k, 1, 1); } }
      if (v.len > 60) { g.fillStyle = hex(MOSS[2] || MOSS[1]); g.fillRect(vx + Math.round(Math.sin(t * 1.2 + v.ph + v.len * .05) * 4) - 1, v.len - 2, 3, 2); }
    }
    for (const px of [6, fgw - 30]) {
      const x0 = fx + px; if (x0 < -30 || x0 > W) continue;
      for (let a = 0; a < 24; a++) { const u = (a - 12) / 12, l = .2 + .8 * Math.sqrt(1 - u * u) * (u < .2 ? 1 : .5); g.fillStyle = hex(RUST[Math.min(RUST.length - 1, Math.floor(l * RUST.length * .7))].map(v => v * .7)); g.fillRect(x0 + a, 0, 1, H); }
      for (let y = 0; y < H; y++) { const f = fbm((px + y) / 6, y / 6); if (f > .5) { g.fillStyle = hex(MOSS[Math.min(MOSS.length - 1, Math.floor((f - .5) * 10))].map(v => v * .8)); const w = Math.round((f - .5) * 30); g.fillRect(x0 + 12 - w / 2, y, w, 1); } }
      g.fillStyle = hex(PAL[0]); for (let y = 20; y < H; y += 38) g.fillRect(x0 - 1, y, 26, 3);
    }
  }
}

window.study = stage({
  CAM, draw, pal: PAL,
  layers: [
    { id: 'sky', name: 'Sky', f: .05 }, { id: 'far2', name: 'Far towers', f: .18 }, { id: 'far', name: 'Hills', f: .32 },
    { id: 'mid', name: 'Moss tower', f: .6 }, { id: 'crowd', name: 'Crowd', f: .66 }, { id: 'floor', name: 'Floor (lines)', f: 1, label: '0.6–1×' }, { id: 'fg', name: 'Front vines', f: 1.3 },
  ],
});
