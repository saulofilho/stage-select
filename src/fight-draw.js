// Drawing the test fighters, their shadows and a small HUD. Browser only.
// Colours come from the stage's master palette, so the fighters belong to it.

import { poseFor, skeleton } from './core/pose.js';
import { lum, chroma, hex, scale } from './core/color.js';
import { nearest } from './core/palette.js';

/** Pick fighter colours from the palette: a warm suit, a cool suit, skin, ink. */
export function fighterColors(pal) {
  const vivid = pal.filter(c => lum(c) > 45 && lum(c) < 200);
  const warm = vivid.filter(c => c[0] > c[2] + 10).sort((a, b) => chroma(b) - chroma(a));
  const cool = vivid.filter(c => c[2] >= c[0] - 10).sort((a, b) => chroma(b) - chroma(a));
  const pick = (arr, alt) => arr[0] || alt;
  const mid = pal[Math.floor(pal.length * .55)], light = pal[pal.length - 1], ink = pal[0];
  const skin = pal[nearest(205, 150, 110, pal)];
  const make = (suit, accent) => ({
    suit: hex(suit), shade: hex(pal[nearest(...scale(suit, .7), pal)]),
    accent: hex(accent), skin: hex(skin), skinShade: hex(pal[nearest(...scale(skin, .75), pal)]), line: hex(ink),
  });
  const a = pick(warm, mid), b = pick(cool.filter(c => c !== a), light);
  return [make(a, light), make(b, pick(warm.slice(1), light))];
}

const seg = (g, p, q, s, ox, oy) => {
  const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])));
  for (let i = 0; i <= n; i++) {
    const x = p[0] + (q[0] - p[0]) * i / n, y = p[1] + (q[1] - p[1]) * i / n;
    g.fillRect(Math.round(ox + x - s / 2), Math.round(oy + y - s / 2), s, s);
  }
};
const disc = (g, c, r, ox, oy) => {
  for (let y = -Math.ceil(r); y <= Math.ceil(r); y++) {
    const w = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)));
    g.fillRect(Math.round(ox + c[0] - w), Math.round(oy + c[1] + y), w * 2 + 1, 1);
  }
};

/** Draw one fighter with feet at (x, y) on screen. */
export function drawFighter(g, p, x, y, C, u) {
  const K = skeleton(poseFor(p.state, p.t, p.atkT), u, p.face);
  const th = { leg: Math.max(3, Math.round(7 * u)), arm: Math.max(2, Math.round(5 * u)), torso: Math.max(4, Math.round(13 * u)) };
  const parts = [
    ['backLeg', th.leg, C.shade], ['backArm', th.arm, C.skinShade],
    ['torso', th.torso, C.suit], ['frontLeg', th.leg, C.suit], ['frontArm', th.arm, C.skin],
  ];
  const draw = (outline) => {
    for (const [k, s, col] of parts) {
      g.fillStyle = outline ? C.line : col;
      const S = s + (outline ? 2 : 0);
      if (k === 'torso') seg(g, K.hip, K.sh, S, x, y);
      else { const L = K[k]; seg(g, L[0], L[1], S, x, y); seg(g, L[1], L[2], S, x, y); }
      if (k === 'torso') { g.fillStyle = outline ? C.line : C.skin; disc(g, K.head, K.r + (outline ? 1 : 0), x, y); }
    }
  };
  draw(true); draw(false);
  // details: headband, belt, gloves, feet
  g.fillStyle = C.accent;
  g.fillRect(Math.round(x + K.head[0] - K.r), Math.round(y + K.head[1] - K.r * .4), Math.round(K.r * 2), Math.max(1, Math.round(2 * u)));
  g.fillRect(Math.round(x + K.hip[0] - th.torso / 2), Math.round(y + K.hip[1] - 2 * u), th.torso, Math.max(1, Math.round(3 * u)));
  for (const k of ['backArm', 'frontArm']) { const h = K[k][2], s = th.arm + 2; g.fillRect(Math.round(x + h[0] - s / 2), Math.round(y + h[1] - s / 2), s, s); }
  g.fillStyle = C.line;
  for (const k of ['backLeg', 'frontLeg']) { const f = K[k][2], w = Math.round(9 * u); g.fillRect(Math.round(x + f[0] - (p.face > 0 ? 2 * u : w - 2 * u)), Math.round(y + f[1] - 2 * u), w, Math.max(2, Math.round(3 * u))); }
}

export function drawShadow(g, x, y, airborne, u) {
  const w = Math.round((26 - Math.min(14, airborne / 6)) * u), h = Math.max(2, Math.round(4 * u));
  g.fillStyle = '#00000066';
  for (let r = 0; r < h; r++) { const k = Math.sqrt(1 - ((r + .5) / h * 2 - 1) ** 2); g.fillRect(Math.round(x - w / 2 * k), y - Math.floor(h / 2) + r, Math.round(w * k), 1); }
}

/* 3×5 digits and the few letters the HUD needs */
const FONT = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
  P: '111101111100100', K: '101110100110101', O: '111101101101111', C: '111100100100111', U: '101101101101111',
};
export function text(g, s, x, y, k, col, shadow) {
  if (shadow) text(g, s, x + k, y + k, k, shadow);
  g.fillStyle = col;
  [...s].forEach((ch, n) => {
    const f = FONT[ch]; if (!f) return;
    for (let i = 0; i < 15; i++) if (f[i] === '1') g.fillRect(x + (n * 4 + i % 3) * k, y + Math.floor(i / 3) * k, k, k);
  });
}

/** Health bars, timer, names. */
export function drawHUD(g, G, fighters, clock, pal, ko) {
  const u = G.H / 224, k = Math.max(1, Math.round(u * 2)), top = Math.round(10 * u), bw = Math.round(G.W * .36), bh = Math.max(3, Math.round(7 * u));
  const ink = hex(pal[0]), lit = hex(pal[pal.length - 1]), warm = hex(pal[nearest(240, 200, 40, pal)]), red = hex(pal[nearest(200, 40, 30, pal)]);
  fighters.forEach((p, i) => {
    const x = i ? G.W - Math.round(12 * u) - bw : Math.round(12 * u);
    g.fillStyle = ink; g.fillRect(x - 1, top - 1, bw + 2, bh + 2);
    g.fillStyle = red; g.fillRect(x, top, bw, bh);
    const w = Math.round(bw * p.hp / 100);
    g.fillStyle = warm; g.fillRect(i ? x + bw - w : x, top, w, bh);
    text(g, i ? 'CPU' : (p.human ? 'P1' : 'CPU'), i ? x + bw - 3 * 4 * k + k : x, top + bh + 3, k, lit, ink);
  });
  const t = String(Math.max(0, Math.ceil(clock))).padStart(2, '0');
  text(g, ko ? 'KO' : t, Math.round(G.W / 2 - 4 * k + k / 2), top - 1, k, ko ? warm : lit, ink);
}
