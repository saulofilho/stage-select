# STAGE SELECT

Drop, paste or pick any image and it becomes a scrolling pixel-art arcade stage,
split into layers that scroll at different speeds, with a crowd, clouds and a
front frame.

The pixel lab picks the look of a hardware style: Free, CPS-1, Neo Geo, SNES,
Mega Drive or Game Boy (resolution, colour depth per channel, colours on screen;
approximations, not emulation), the dither (none, ordered, diffusion) and the
number of colours. Every pixel on screen comes from one palette taken from the
picture. Compare splits the stage into true colour and console.

Depth layers cut the picture into 2–5 layers by depth, each scrolling at its own
speed, with the holes behind them filled. Depth comes from a fast estimate
(height, haze, detail) or, if you choose it, the Depth Anything V2 Small model
through transformers.js: 27 MB downloaded once from Hugging Face, run in the
browser, so the image stays on your machine. A brush fixes what went to the
wrong layer.

Two original test fighters show the stage's scale: walk, jump, crouch, punch and
kick with arrows or WASD, J and K, the on-screen buttons or a gamepad. The camera
follows them and a HUD shows health and the clock. Leave the controls alone and
the CPU plays both sides.

Three templates: a **fighting** arena, an endless **side-scroller** (every
layer repeats without a seam: the picture's end is dithered into its start, no
mirroring) with a test runner, and an upright **vertical shooter** (the depth
layers stacked and scrolling down at their own speeds, clouds over them) with a
test ship.

The stage lives on its own: water in the picture shimmers by palette cycling,
plants and grass sway, small lights flicker, and a weather suited to the scene
falls (fireflies and stars at night, leaves, embers, dust, or rain and snow if you
pick them). The crowd jumps when a hit lands.
Everything runs in the browser; the image never leaves the machine.

```bash
python3 -m http.server 9074
```

```bash
npm test
```

- `src/core/` — pure functions (noise, palette, sky mask, quantize, presets, depth, fill), tested in Node.
- `src/ai-depth.js` — optional AI depth model, loaded on demand.
- `src/core/life.js` — finds water, plants and lights, builds the animated frames, weather particles.
- `src/core/scroll.js`, `src/genres.js` — endless tiling, the runner camera and the test ship; the side-scroller and shooter drawing.
- `src/match.js`, `src/fight-draw.js` — the test match and its drawing (logic in `src/core/fight.js`, poses in `src/core/pose.js`).
- `src/stage.js` — builds the layers from an image.
- `src/render.js` — draws a frame.
- `src/main.js` — page UI.

Plan (Portuguese): [PLAN.md](PLAN.md).
