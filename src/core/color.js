// Small colour helpers. Colours are [r, g, b] arrays of numbers 0–255.

export const lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
export const chroma = c => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const scale = (c, k) => c.map(v => v * k);
export const clamp8 = v => v < 0 ? 0 : v > 255 ? 255 : v | 0;
export const hex = c => '#' + c.map(v => clamp8(v).toString(16).padStart(2, '0')).join('');
