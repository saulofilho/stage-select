// A small GIF89a encoder: one global palette (the stage's master palette fits:
// at most 64 colours), LZW per frame, looping. Pure: no DOM.

class Bytes {
  constructor() { this.a = new Uint8Array(1 << 16); this.n = 0; }
  byte(b) { if (this.n === this.a.length) { const t = new Uint8Array(this.a.length * 2); t.set(this.a); this.a = t; } this.a[this.n++] = b; }
  word(w) { this.byte(w & 255); this.byte((w >> 8) & 255); }
  bytes(arr) { for (const b of arr) this.byte(b); }
  out() { return this.a.slice(0, this.n); }
}

/** LZW-compress palette indices with the given minimum code size; emits data sub-blocks. */
function lzw(out, idx, minSize) {
  const clear = 1 << minSize, eoi = clear + 1;
  let size = minSize + 1, next = eoi + 1, dict = new Map();
  let acc = 0, bits = 0, block = [];
  const emit = code => {
    acc |= code << bits; bits += size;
    while (bits >= 8) { block.push(acc & 255); acc >>>= 8; bits -= 8; if (block.length === 255) { out.byte(255); out.bytes(block); block = []; } }
  };
  emit(clear);
  let cur = idx[0];
  for (let i = 1; i < idx.length; i++) {
    const k = idx[i], key = cur * 4096 + k, hit = dict.get(key);
    if (hit !== undefined) { cur = hit; continue; }
    emit(cur);
    if (next < 4096) { dict.set(key, next++); if (next > (1 << size) && size < 12) size++; }
    else { emit(clear); dict = new Map(); size = minSize + 1; next = eoi + 1; }
    cur = k;
  }
  emit(cur); emit(eoi);
  if (bits > 0) block.push(acc & 255);
  if (block.length) { out.byte(block.length); out.bytes(block); }
  out.byte(0);
}

/**
 * Encode a looping GIF. pal: [[r,g,b], …] (≤ 256); frames: Uint8Array of
 * palette indices, w×h each; delays: centiseconds per frame (number or array).
 */
export function encodeGIF({ w, h, pal, frames, delays = 6 }) {
  if (!pal.length || pal.length > 256) throw new Error('palette must have 1–256 colours');
  let depth = 1; while ((1 << depth) < pal.length) depth++;
  const minSize = Math.max(2, depth), o = new Bytes();
  o.bytes([71, 73, 70, 56, 57, 97]);                    // GIF89a
  o.word(w); o.word(h);
  o.byte(0x80 | ((depth - 1) << 4) | (depth - 1)); o.byte(0); o.byte(0);
  for (let i = 0; i < 1 << depth; i++) { const c = pal[i] || [0, 0, 0]; o.byte(c[0]); o.byte(c[1]); o.byte(c[2]); }
  o.bytes([0x21, 0xff, 11, ...'NETSCAPE2.0'].map(c => typeof c === 'string' ? c.charCodeAt(0) : c));
  o.bytes([3, 1, 0, 0, 0]);                             // loop forever
  frames.forEach((f, n) => {
    const d = Array.isArray(delays) ? delays[n] : delays;
    o.bytes([0x21, 0xf9, 4, 0x04]); o.word(Math.max(2, Math.round(d))); o.byte(0); o.byte(0);
    o.byte(0x2c); o.word(0); o.word(0); o.word(w); o.word(h); o.byte(0);
    o.byte(minSize);
    lzw(o, f, minSize);
  });
  o.byte(0x3b);
  return o.out();
}

/** RGBA pixels → palette indices (exact colours first, else the nearest). */
export function indexFrame(rgba, pal, cache = new Map()) {
  const n = rgba.length / 4, out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2], key = (r << 16) | (g << 8) | b;
    let k = cache.get(key);
    if (k === undefined) {
      let best = 1e9; k = 0;
      pal.forEach((c, j) => { const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2; if (d < best) { best = d; k = j; } });
      cache.set(key, k);
    }
    out[i] = k;
  }
  return out;
}

/** Scale an index frame up by an integer factor (nearest neighbour). */
export function upscale(idx, w, h, k) {
  if (k === 1) return idx;
  const W = w * k, out = new Uint8Array(W * h * k);
  for (let y = 0; y < h * k; y++) { const sy = (y / k) | 0; for (let x = 0; x < W; x++) out[y * W + x] = idx[sy * w + ((x / k) | 0)]; }
  return out;
}

/** Decode a GIF we made (for tests): returns { w, h, pal, frames }. Handles our subset only. */
export function decodeGIF(bytes) {
  let p = 6;
  const w = bytes[p] | (bytes[p + 1] << 8), h = bytes[p + 2] | (bytes[p + 3] << 8), f = bytes[p + 4]; p += 7;
  const n = 1 << ((f & 7) + 1), pal = [];
  for (let i = 0; i < n; i++, p += 3) pal.push([bytes[p], bytes[p + 1], bytes[p + 2]]);
  const frames = [];
  while (bytes[p] !== 0x3b) {
    if (bytes[p] === 0x21) { p += 2; while (bytes[p]) p += bytes[p] + 1; p++; continue; }
    p += 10; const minSize = bytes[p++], data = [];
    while (bytes[p]) { for (let i = 1; i <= bytes[p]; i++) data.push(bytes[p + i]); p += bytes[p] + 1; }
    p++;
    const clear = 1 << minSize, eoi = clear + 1, out = [];
    let size = minSize + 1, dict = [], prev = null, bit = 0;
    const reset = () => { dict = []; for (let i = 0; i < clear; i++) dict[i] = [i]; dict[clear] = []; dict[eoi] = []; size = minSize + 1; prev = null; };
    reset();
    for (;;) {
      let code = 0; for (let i = 0; i < size; i++, bit++) code |= ((data[bit >> 3] >> (bit & 7)) & 1) << i;
      if (code === clear) { reset(); continue; }
      if (code === eoi) break;
      let entry = dict[code] ?? (prev ? [...prev, prev[0]] : null);
      out.push(...entry);
      if (prev) dict.push([...prev, entry[0]]);
      prev = entry;
      if (dict.length === (1 << size) && size < 12) size++;
    }
    frames.push(Uint8Array.from(out));
  }
  return { w, h, pal, frames };
}
