# STAGE SELECT

Drop, paste or pick any image and it becomes a scrolling pixel-art arcade stage:
cropped to 384×224, reduced to a palette taken from the picture, split into
layers that scroll at different speeds, with a crowd, clouds and a front frame.
Everything runs in the browser; the image never leaves the machine.

```bash
python3 -m http.server 9074
```

```bash
npm test
```

- `src/core/` — pure functions (noise, palette, sky mask, quantize), tested in Node.
- `src/stage.js` — builds the layers from an image.
- `src/render.js` — draws a frame.
- `src/main.js` — page UI.

Plan (Portuguese): [PLAN.md](PLAN.md).
