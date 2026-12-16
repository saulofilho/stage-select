// Hardware-style presets and the stage geometry derived from a resolution. Pure.
// The limits are approximations of each machine's look, not exact emulation:
// resolution, colour depth per channel and how many colours one screen gets.

export const GB_GREENS = [[15, 56, 15], [48, 98, 48], [139, 172, 15], [155, 188, 15]];

export const PRESETS = [
  { id: 'free', name: 'Free', w: 384, h: 224, colors: 24, bits: 8, note: '384×224, any 24 colours' },
  { id: 'cps', name: 'CPS-1', w: 384, h: 224, colors: 32, bits: 4, note: '384×224, 12-bit colour' },
  { id: 'neogeo', name: 'Neo Geo', w: 320, h: 224, colors: 48, bits: 5, note: '320×224, 15-bit colour' },
  { id: 'snes', name: 'SNES', w: 256, h: 224, colors: 32, bits: 5, note: '256×224, 15-bit colour' },
  { id: 'md', name: 'Mega Drive', w: 320, h: 224, colors: 24, bits: 3, note: '320×224, 9-bit colour' },
  { id: 'gb', name: 'Game Boy', w: 160, h: 144, colors: 4, bits: 8, fixed: GB_GREENS, mono: true, note: '160×144, 4 greens' },
];

export const DITHERS = [
  { id: 'none', name: 'None' },
  { id: 'bayer', name: 'Ordered' },
  { id: 'fs', name: 'Diffusion' },
];

export const presetById = id => PRESETS.find(p => p.id === id) || PRESETS[0];

/** Stage geometry for a screen of w×h, scaled from the 384×224 original. */
export function geometry(w, h) {
  return {
    W: w, H: h,
    CAM: Math.round(w * 2 / 3),
    FLOOR: h - Math.round(h * 46 / 224),
    SW: Math.round(w * 320 / 384),
    SH: Math.round(h * 192 / 224),
    MID_Y: Math.round(h * 8 / 224),
  };
}

/** Width a layer of parallax factor f needs to cover the whole camera course. */
export const need = (G, f) => G.W + Math.ceil(G.CAM * (1 + f) / 2) + 2;
/** Horizontal offset of a layer of factor f at camera position cam (0…G.CAM). */
export const off = (G, cam, f) => Math.round(cam * f + (G.CAM - G.CAM * f) / 2);
