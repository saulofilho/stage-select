# STAGE SELECT

Drop, paste or pick any image and it becomes a scrolling pixel-art arcade stage,
split into layers that scroll at different speeds, with a crowd, clouds and a
front frame.

The pixel lab picks the look of a hardware style: Free, CPS-1, Neo Geo, SNES,
Mega Drive or Game Boy (resolution, colour depth per channel, colours on screen;
approximations, not emulation), the dither (none, ordered, diffusion) and the
number of colours. Every pixel on screen comes from one palette taken from the
picture. Compare splits the stage into true colour and console.
Everything runs in the browser; the image never leaves the machine.

```bash
python3 -m http.server 9074
```

```bash
npm test
```

- `src/core/` — pure functions (noise, palette, sky mask, quantize, presets), tested in Node.
- `src/stage.js` — builds the layers from an image.
- `src/render.js` — draws a frame.
- `src/main.js` — page UI.

Plan (Portuguese): [PLAN.md](PLAN.md).
