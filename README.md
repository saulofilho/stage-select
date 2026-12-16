# STAGE SELECT

Drop, paste or pick any image and it becomes a pixel-art arcade stage: a
fighting-game arena, an endless side-scroller or an upright vertical shooter,
split into layers that scroll at different speeds and come to life on their own.
Everything runs in the browser; the image never leaves the machine.

![A painted lake turned into a fighting stage: two test fighters on a stone floor, a crowd, the lake and pine shore behind, health bars and clock on top](docs/fighting-lake.png)

| Side-scroller | Vertical shooter |
|---|---|
| ![A night harbour as an endless side-scroller, a test runner jumping in front of a skyline with lit windows](docs/side-scroller-harbour.png) | ![Sunset ruins as an upright shooter, mesas and columns repeating downward under a small test ship](docs/shooter-ruins.png) |

## What it does

**Pixel lab.** The look of a hardware style: Free, CPS-1, Neo Geo, SNES, Mega
Drive or Game Boy (resolution, colour depth per channel, colours on screen;
approximations, not emulation), the dither (none, ordered, diffusion) and the
number of colours. Every pixel on screen comes from one palette taken from the
picture. Compare splits the stage into true colour and console.

**Depth layers.** The picture is cut into 2–5 layers by depth, each scrolling at
its own speed, with the holes behind them filled. Depth comes from a fast
estimate (height, haze, detail) or, if you choose it, the Depth Anything V2 Small
model through transformers.js: 27 MB downloaded once from Hugging Face, run in the
browser. A brush fixes what went to the wrong layer.

**Three templates.** A **fighting** arena (short camera course, line-scroll
floor, crowd, two original test fighters with a HUD), an endless
**side-scroller** (every layer repeats without a seam: the picture's end is
dithered into its start, no mirroring) with a test runner, and an upright
**vertical shooter** (depth layers stacked and scrolling down at their own speeds,
clouds over them) with a test ship. Arrows or WASD move, Up jumps, J and K punch,
kick or fire; on-screen buttons and gamepads work too. Leave the controls alone
and the CPU plays.

**Life.** Water in the picture shimmers by palette cycling, plants and grass
sway, small lights flicker, and a weather suited to the scene falls (fireflies
and stars at night, leaves, embers, dust; rain and snow if you pick them). The
crowd jumps when a hit lands.

**Export.**
- **GIF** or **WebM video** of what the stage shows, at 1–4× with sharp pixels.
  The GIF uses the stage's own palette, so it needs no extra dithering.
- **Layers + engines (.zip)**: every layer as a PNG (animated layers as frame
  sheets), `stage.json` with positions, scroll factors and the palette, a Godot
  4.3+ scene (`Parallax2D`), a Phaser 3 scene and the single HTML player. The
  line-scroll floor becomes thin strips, each with its own factor.
- **Single HTML**: one file with the layers inside that plays the stage on its own.

## Run it

```bash
python3 -m http.server 9074
```

Then open http://localhost:9074. Tests:

```bash
npm test
```

To publish it, turn on GitHub Pages for the `main` branch, root folder: the site
is static and needs no build.

## Guide and studies

- [`guide/`](guide/) — **How it works**: the pipeline step by step, from the
  hardware presets to the parallax maths, the line-scroll floor and export.
- [`studies/`](studies/) — photos redrawn **by hand** as stages, one script
  each on a shared kit (`studies/kit.js`): Moss tower (where it began), Beach
  base (row-by-row parallax over an aerial view), Landing (turning engines,
  fog) and Fern hollow (an endless side-scroller). To add one, copy a study's
  folder, replace `source.jpg`, rewrite `scene.js`, add a card and a `thumb.png`
  (the stage at 3×).

The site has a pixel icon (`icon.svg`, `icon-32.png`, `apple-touch-icon.png`)
and a share image (`og.png`, 1200 × 630) on every page.

## Pictures

`examples/` holds three pictures painted by code (`node tools/make-examples.mjs`)
so the site has something to show: a lake (water), a night harbour (lights) and
sunset ruins (grass, a warm sky). The Moss tower photo is an example too
(`studies/moss-tower/source.jpg`). `samples/` is for local test pictures and is not
committed.

## Code

- `src/core/` — pure functions, tested in Node: noise, palette, sky mask,
  quantize, presets, depth, fill, life (water, plants, lights, weather), fight and
  pose (test fighters), scroll (endless tiling, runner camera, test ship), gif and
  zip writers.
- `src/stage.js` — builds the layers from an image.
- `src/render.js` — draws a fighting-stage frame; `src/genres.js` — the
  side-scroller and shooter.
- `src/match.js`, `src/fight-draw.js` — the test match and its drawing.
- `src/export.js` — GIF and WebM recording, the layer pack, Godot and Phaser
  scenes, the single HTML player.
- `src/ai-depth.js` — optional AI depth model, loaded on demand.
- `src/main.js` — page UI.

Plan (Portuguese): [PLAN.md](PLAN.md).
