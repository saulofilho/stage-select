// Studies kit: what every hand-made study shares. Photo sampling (moiré-safe),
// a palette from the photo, dithered pixel layers, and the stage page itself
// (camera, buttons, keys, drag, layer list, palette swatches, the loop).
// Each study adds its own painted layers and animated bits on top.

export const W = 384, H = 224;

/* ---------- small maths ---------- */
export const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export const vn = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
export const fbm = (x, y) => (vn(x, y) * .5 + vn(x * 2, y * 2) * .25 + vn(x * 4, y * 4) * .125 + vn(x * 8, y * 8) * .0625) / .9375;
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - .47);
export const bay = (x, y) => BAY[(y & 3) * 4 + (x & 3)];
export const rng = (s = 12345) => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
export const lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
export const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const ctx = c => c.getContext('2d', { willReadFrequently: true });
export const ramp = (arr, v) => arr[Math.max(0, Math.min(arr.length - 1, Math.floor(v * arr.length)))];
/** Width a layer at factor f needs to cover a camera course of CAM. */
export const need = (f, CAM) => W + Math.ceil(CAM * (1 + f) / 2) + 2;
/** Layer offset for camera position cam on a course of CAM. */
export const off = (cam, f, CAM) => Math.round(cam * f + (CAM - CAM * f) / 2);
export const wrap = (a, m) => ((a % m) + m) % m;

/* ---------- photo ---------- */

/**
 * Sample a crop of the photo at w×h. The photos here are phone pictures of a
 * screen, so they carry moiré: halving step by step averages it away before
 * the last scale. patches: [x, y, w, h, dx, dy] rectangles in the output to
 * cover with the pixels dx, dy away (a mouse pointer on screen, a logo).
 * blur (px, at the photo's size) melts the screen's moiré before scaling.
 */
export function sample(img, w, h, crop = [0, 0, img.naturalWidth, img.naturalHeight], patches = [], blur = 0) {
  let c = mk(crop[2], crop[3]);
  if (blur) ctx(c).filter = `blur(${blur}px)`;
  ctx(c).drawImage(img, crop[0], crop[1], crop[2], crop[3], 0, 0, crop[2], crop[3]);
  while (c.width / 2 >= w * 1.5) {
    const n = mk(Math.round(c.width / 2), Math.round(c.height / 2)), x = ctx(n);
    x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, n.width, n.height); c = n;
  }
  const o = mk(w, h), x = ctx(o);
  x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h);
  for (const [px, py, pw, ph, dx, dy] of patches) x.drawImage(o, px + dx, py + dy, pw, ph, px, py, pw, ph);
  return { w, h, d: x.getImageData(0, 0, w, h).data };
}

const near = (r, g, b, pal) => {
  let bi = 0, bd = 1e9;
  for (let j = 0; j < pal.length; j++) { const c = pal[j], dr = r - c[0], dg = g - c[1], db = b - c[2], dd = dr * dr * .9 + dg * dg * 1.2 + db * db * .7; if (dd < bd) { bd = dd; bi = j; } }
  return bi;
};
export { near };

/** K colours for the pixels where keep(i) is true; sorted dark → light. */
export function palette(d, K, keep = () => true, iters = 9) {
  const px = [];
  for (let i = 0; i < d.length / 4; i++) if (keep(i)) px.push(i);
  if (!px.length) return [[0, 0, 0], [255, 255, 255]];
  const L = i => d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
  const srt = px.slice().sort((a, b) => L(a) - L(b));
  let cen = Array.from({ length: K }, (_, j) => { const i = srt[Math.floor((j + .5) / K * srt.length)]; return [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]; });
  for (let it = 0; it < iters; it++) {
    const acc = cen.map(() => [0, 0, 0, 0]);
    for (let q = 0; q < px.length; q += 2) { const i = px[q], a = acc[near(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], cen)]; a[0] += d[i * 4]; a[1] += d[i * 4 + 1]; a[2] += d[i * 4 + 2]; a[3]++; }
    cen = cen.map((c, j) => acc[j][3] ? [acc[j][0] / acc[j][3], acc[j][1] / acc[j][3], acc[j][2] / acc[j][3]] : c);
  }
  const out = [];
  for (const c of cen.map(c => c.map(Math.round)).sort((a, b) => lum(a) - lum(b)))
    if (!out.some(o => Math.abs(o[0] - c[0]) + Math.abs(o[1] - c[1]) + Math.abs(o[2] - c[2]) < 6)) out.push(c);
  return out;
}

/**
 * Pixel layer from photo pixels: ordered dither into the palette.
 * keep(i): which pixels belong to the layer (others transparent).
 * strength: dither amplitude in colour units.
 */
export function pixelLayer(src, pal, keep = () => true, strength = 18) {
  const { w, h, d } = src, c = mk(w, h), x = ctx(c), o = x.createImageData(w, h), q = o.data;
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = y * w + xx; if (!keep(i)) continue;
    const t = bay(xx, y) * strength, cc = pal[near(d[i * 4] + t, d[i * 4 + 1] + t, d[i * 4 + 2] + t, pal)];
    q[i * 4] = cc[0]; q[i * 4 + 1] = cc[1]; q[i * 4 + 2] = cc[2]; q[i * 4 + 3] = 255;
  }
  x.putImageData(o, 0, 0);
  return c;
}

/** Dithered vertical gradient through the given stops, in exact palette colours. */
export function gradient(w, h, stops, pal, bands = 8, y0 = 0, y1 = h) {
  const c = mk(w, h), x = ctx(c);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const t = Math.max(0, Math.min(1, (y - y0) / (y1 - y0) + bay(xx, y) * .12)) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(t)), f = Math.round((t - k) * bands) / bands;
    const cc = mix(stops[k], stops[k + 1], f);
    x.fillStyle = hex(pal ? pal[near(cc[0], cc[1], cc[2], pal)] : cc); x.fillRect(xx, y, 1, 1);
  }
  return c;
}

/** Copy of a layer widened to `width`: the picture centred, its edges mirrored, dropped and darkened outward. */
export function widen(c, width, { drop = .1, dark = .3 } = {}) {
  const w = c.width, h = c.height, s = ctx(c).getImageData(0, 0, w, h).data;
  const o = mk(width, h), x = ctx(o), im = x.createImageData(width, h), q = im.data, TX = Math.round((width - w) / 2);
  const refl = v => { const p = 2 * w; v = ((v % p) + p) % p; return v < w ? v : p - 1 - v; };
  for (let xx = 0; xx < width; xx++) {
    const rel = xx - TX, dist = rel < 0 ? -rel : rel >= w ? rel - w + 1 : 0, sx = refl(rel), dy = Math.round(dist * drop), k = 1 - Math.min(dark, dist / 400);
    for (let y = 0; y < h; y++) {
      const sy = y - dy; if (sy < 0 || sy >= h) continue;
      const si = (sy * w + sx) * 4; if (!s[si + 3]) continue;
      const j = (y * width + xx) * 4; q[j] = s[si] * k; q[j + 1] = s[si + 1] * k; q[j + 2] = s[si + 2] * k; q[j + 3] = 255;
    }
  }
  x.putImageData(im, 0, 0);
  o.tx = TX;
  return o;
}

/** Re-snap every pixel of a canvas to the palette (after k-darkening etc.). */
export function snap(c, pal) {
  const x = ctx(c), im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const cc = pal[near(d[i], d[i + 1], d[i + 2], pal)]; d[i] = cc[0]; d[i + 1] = cc[1]; d[i + 2] = cc[2]; }
  x.putImageData(im, 0, 0);
  return c;
}

/* ---------- the stage page ---------- */

/**
 * Wire up a study page. layers: [{ id, name, f, label? }]; draw(g, cam, t, dt, on)
 * paints one frame. CAM: camera course (px). endless: the camera runs forever
 * one way (side-scrollers) instead of swinging between the ends.
 */
export function stage({ layers, draw, CAM = 256, endless = false, speed = 40, pal }) {
  const $ = id => document.getElementById(id);
  const cv = $('stage'), g = cv.getContext('2d');
  const on = Object.fromEntries(layers.map(l => [l.id, true]));
  const max = Math.max(...layers.map(l => l.f));
  $('layers').innerHTML = layers.map((l, i) => `<label class="layer"><input type="checkbox" checked data-i="${i}"><span class="box"></span><span>${l.name}</span><span class="track"><i style="width:${Math.max(3, l.f / max * 100)}%"></i></span><span class="num">${l.label ?? l.f + '×'}</span></label>`).join('');
  $('layers').addEventListener('change', e => { const i = e.target.dataset.i; if (i != null) on[layers[i].id] = e.target.checked; });
  if (pal && $('pal')) $('pal').innerHTML = pal.map(c => `<i style="background:${hex(c)}" title="${hex(c)}"></i>`).join('');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cam = endless ? 0 : CAM / 2, auto = !reduce, anim = !reduce, t = 0, hold = 0, last = 0, autoT = 0, drag = null;
  const press = (id, v) => $(id).setAttribute('aria-pressed', v);
  press('auto', auto); press('anim', anim);
  const setAuto = v => { auto = v; press('auto', v); };
  $('auto').onclick = () => setAuto(!auto);
  $('anim').onclick = () => { anim = !anim; press('anim', anim); };
  const clamp = v => endless ? v : Math.max(0, Math.min(CAM, v));
  for (const [id, d] of [['left', -1], ['right', 1]]) {
    const b = $(id);
    b.addEventListener('pointerdown', () => { hold = d; setAuto(false); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => hold = 0);
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { hold = d; setAuto(false); } });
    b.addEventListener('keyup', () => hold = 0);
  }
  addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { hold = e.key === 'ArrowLeft' ? -1 : 1; setAuto(false); e.preventDefault(); } });
  addEventListener('keyup', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') hold = 0; });
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, c: cam }; setAuto(false); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (drag) cam = clamp(drag.c - (e.clientX - drag.x) * W / cv.clientWidth); });
  cv.addEventListener('pointerup', () => drag = null); cv.addEventListener('pointercancel', () => drag = null);
  $('load')?.remove();
  const frame = now => {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (anim) t += dt;
    if (auto && anim) { autoT += dt; cam = endless ? cam + speed * dt : CAM / 2 - Math.sin(autoT * .32) * CAM / 2 * .98; }
    if (hold) cam = clamp(cam + hold * 90 * dt);
    draw(g, cam, t, anim ? dt : 0, on);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return { get cam() { return cam; }, set cam(v) { cam = v; }, get t() { return t; }, set t(v) { t = v; }, draw: (c, t2) => draw(c, cam, t2 ?? t, 0, on), on };
}

/** A crowd figure, 9 px wide: o = { body, skin, hat, kind 0-2, ph, sp, cheer, tall }. */
export function person(g, x, y, o, t) {
  const P = (c, a, b, w, h) => { g.fillStyle = c; g.fillRect(x + a, y + b, w, h); };
  const fr = Math.sin(t * o.sp + o.ph) > 0 ? 1 : 0, b = fr, T = o.tall;
  P('#0a0f0799', -4, -1, 9, 2); P('#2a2018', -2, -4, 2, 4); P('#2a2018', 1, -4, 2, 4);
  P(o.body, -3, -11 - T + b, 7, 8 + T - b); P('#0006', 2, -11 - T + b, 2, 8 + T - b);
  if (o.cheer && fr) { P(o.body, -5, -15 - T, 2, 5); P(o.body, 4, -15 - T, 2, 5); P(o.skin, -5, -16 - T, 2, 1); P(o.skin, 4, -16 - T, 2, 1); }
  else { P(o.body, -4, -10 - T + b, 1, 5); P(o.body, 4, -10 - T + b, 1, 5); }
  P(o.skin, -2, -15 - T + b, 4, 4); P('#0005', 1, -15 - T + b, 1, 4);
  const hy = -15 - T + b;
  if (o.kind === 0) { P(o.hat, -5, hy - 1, 11, 1); P(o.hat, -3, hy - 2, 7, 1); P(o.hat, -1, hy - 3, 3, 1); P(o.hat, 0, hy - 4, 1, 1); }
  else if (o.kind === 1) { P(o.hat, -3, hy - 2, 7, 3); P('#0004', -3, hy, 7, 1); }
  else { P(o.body, -3, hy - 1, 7, 2); P(o.body, -3, hy, 1, 4); P(o.body, 3, hy, 1, 4); }
}

export const loadImage = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

/**
 * A soft band of fog or cloud drawn the way 16-bit boards did: a 50 % checker
 * mesh in its core and a 25 % grid at its edges, in one colour. k scales density.
 */
export function haze(g, x0, y0, w, h, c, k = 1) {
  g.fillStyle = c; x0 = Math.round(x0); y0 = Math.round(y0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const e = Math.sin(x / w * Math.PI) * Math.sin((y + .5) / h * Math.PI) * k, X = x0 + x, Y = y0 + y;
    if (e > .6 ? ((X + Y) & 1) === 0 : e > .3 ? (X & 1) === 0 && (Y & 1) === 0 : e > .15 && (X & 3) === 0 && (Y & 1) === 0) g.fillRect(X, Y, 1, 1);
  }
}

/**
 * Make a canvas loop sideways: its last ov columns are faded into its first
 * through an ordered dither, so the result (width w - ov) tiles with no seam.
 */
export function loopTile(c, ov) {
  const w = c.width, h = c.height, s = ctx(c).getImageData(0, 0, w, h).data, tw = w - ov;
  const o = mk(tw, h), x = ctx(o), im = x.createImageData(tw, h), q = im.data;
  for (let y = 0; y < h; y++) for (let xx = 0; xx < tw; xx++) {
    let sx = xx;
    if (xx < ov && bay(xx, y) + .5 > xx / ov) sx = tw + xx;     // near the start, take the tail instead
    const i = (y * tw + xx) * 4, j = (y * w + sx) * 4;
    q[i] = s[j]; q[i + 1] = s[j + 1]; q[i + 2] = s[j + 2]; q[i + 3] = s[j + 3];
  }
  x.putImageData(im, 0, 0);
  return o;
}

/** Draw a looping layer for camera cam at factor f, at height y. */
export function drawLoop(g, c, cam, f, y = 0) {
  let x = -wrap(Math.round(cam * f), c.width);
  for (; x < W; x += c.width) g.drawImage(c, x, y);
}

/** Join two canvases of the same height side by side, b's first ov columns dithered over a's last. */
export function joinTiles(a, b, ov) {
  const h = a.height, w = a.width + b.width - ov, o = mk(w, h), x = ctx(o);
  x.drawImage(a, 0, 0);
  const A = ctx(a).getImageData(0, 0, a.width, h).data, Bd = ctx(b).getImageData(0, 0, b.width, h).data;
  const im = x.getImageData(0, 0, w, h), q = im.data;
  for (let y = 0; y < h; y++) for (let xx = a.width - ov; xx < w; xx++) {
    const bx = xx - (a.width - ov), useB = bx >= ov || bay(xx, y) + .5 < bx / ov;
    const i = (y * w + xx) * 4, j = useB ? (y * b.width + bx) * 4 : (y * a.width + xx) * 4, src = useB ? Bd : A;
    q[i] = src[j]; q[i + 1] = src[j + 1]; q[i + 2] = src[j + 2]; q[i + 3] = src[j + 3];
  }
  x.putImageData(im, 0, 0);
  return o;
}
