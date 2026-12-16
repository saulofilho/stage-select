// Export: record the live stage to GIF or WebM, and pack its layers as PNGs
// with a JSON description, a Godot 4 scene, a Phaser 3 scene and a single
// self-contained HTML player. Browser only.

import { encodeGIF, indexFrame, upscale } from './core/gif.js';
import { zip } from './core/zip.js';
import { runnerTiles, shmupTiles } from './genres.js';

export const download = (bytes, name, type) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};

/**
 * Record the live canvas for `seconds` and encode a GIF at `fps`, scaled by k.
 * Every pixel on the stage is a palette colour, so the GIF needs no dithering.
 * onTick(fraction) reports progress. Returns the GIF bytes.
 */
export async function recordGIF(cv, pal, { seconds = 3, fps = 15, k = 2, onTick } = {}) {
  const w = cv.width, h = cv.height, x = cv.getContext('2d', { willReadFrequently: true });
  const frames = [], delays = [], cache = new Map(), t0 = performance.now();
  let last = t0;
  await new Promise(done => {
    const grab = now => {
      if (frames.length === 0 || now - last >= 1000 / fps - 2) {
        if (frames.length) delays.push((now - last) / 10);
        frames.push(indexFrame(x.getImageData(0, 0, w, h).data, pal, cache)); last = now;
        onTick?.(Math.min(1, (now - t0) / (seconds * 1000)));
      }
      if (now - t0 < seconds * 1000) requestAnimationFrame(grab); else { delays.push(100 / fps); done(); }
    };
    requestAnimationFrame(grab);
  });
  return encodeGIF({ w: w * k, h: h * k, pal, frames: frames.map(f => upscale(f, w, h, k)), delays });
}

/** Record the live canvas to WebM (MediaRecorder), scaled by k with sharp pixels. */
export async function recordWebM(cv, { seconds = 4, k = 3, onTick } = {}) {
  if (!window.MediaRecorder) throw new Error('This browser cannot record video.');
  const big = document.createElement('canvas'); big.width = cv.width * k; big.height = cv.height * k;
  const g = big.getContext('2d'); g.imageSmoothingEnabled = false;
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
  if (!type) throw new Error('This browser cannot record WebM.');
  const rec = new MediaRecorder(big.captureStream(30), { mimeType: type, videoBitsPerSecond: 6e6 }), parts = [];
  rec.ondataavailable = e => e.data.size && parts.push(e.data);
  const stopped = new Promise(r => rec.onstop = r), t0 = performance.now();
  rec.start();
  await new Promise(done => {
    const copy = now => {
      g.drawImage(cv, 0, 0, big.width, big.height);
      onTick?.(Math.min(1, (now - t0) / (seconds * 1000)));
      if (now - t0 < seconds * 1000) requestAnimationFrame(copy); else done();
    };
    requestAnimationFrame(copy);
  });
  rec.stop(); await stopped;
  return new Uint8Array(await new Blob(parts, { type: 'video/webm' }).arrayBuffer());
}

/* ---------- the layer pack ---------- */

const png = c => new Promise(r => c.toBlob(b => b.arrayBuffer().then(a => r(new Uint8Array(a))), 'image/png'));
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** Frames side by side in one sheet (or the canvas itself). */
function sheet(L) {
  if (!Array.isArray(L)) return { c: L, frames: 1 };
  const c = mk(L[0].width * L.length, L[0].height), g = c.getContext('2d');
  L.forEach((f, i) => g.drawImage(f, i * f.width, 0));
  return { c, frames: L.length };
}

/**
 * The stage as engine-ready layers. Horizontal (fighting, side-scroller): the
 * seamless side-scroller tiles; the line-scroll floor becomes strips of a few
 * rows, each at its own factor. Vertical (shooter): its tiles, repeating down.
 */
export function layerSet(S, genre) {
  const G = S.G, out = [];
  if (genre === 'shmup') {
    const T = shmupTiles(S), sky = mk(T.VW, T.VH);
    sky.getContext('2d').drawImage(S.layers.sky, 0, 0, T.VW, T.VH);
    out.push({ id: 'sky', ...sheet(sky), x: 0, y: 0, factor: 0 });
    for (const l of S.list) if (l.band !== undefined) out.push({ id: l.id, name: l.name, ...sheet(T[l.id]), x: 0, y: 0, factor: l.f });
    out.push({ id: 'clouds', ...sheet(T.clouds), x: 0, y: 0, factor: 1.25 });
    return { axis: 'y', width: T.VW, height: T.VH, fps: 8, layers: out };
  }
  const T = runnerTiles(S);
  out.push({ id: 'sky', ...sheet(S.layers.sky), x: 0, y: 0, factor: 0 });
  out.push({ id: 'far2', ...sheet(T.far2), x: 0, y: 0, factor: .18 });
  out.push({ id: 'far', ...sheet(T.far), x: 0, y: 0, factor: .32 });
  for (const l of S.list) if (l.band !== undefined) out.push({ id: l.id, name: l.name, ...sheet(T[l.id]), x: 0, y: G.MID_Y, factor: l.f });
  const FH = G.H - G.FLOOR, step = Math.max(2, Math.round(4 * G.H / 224));
  for (let r = 0; r < FH; r += step) {
    const h = Math.min(step, FH - r), c = mk(T.floor.width, h);
    c.getContext('2d').drawImage(T.floor, 0, r, T.floor.width, h, 0, 0, T.floor.width, h);
    out.push({ id: `floor${String(r).padStart(2, '0')}`, c, frames: 1, x: 0, y: G.FLOOR + r, factor: +(.6 + .4 * (r + h / 2) / Math.max(1, FH - 1)).toFixed(4) });
  }
  return { axis: 'x', width: G.W, height: G.H, fps: 8, layers: out };
}

const describe = (S, set, files) => ({
  generator: 'STAGE SELECT',
  preset: S.P.id, width: set.width, height: set.height, axis: set.axis,
  note: 'Layers repeat along the axis. Draw back to front; offset each by camera × factor. Animated layers are sheets of equal frames side by side, played at fps.',
  fps: set.fps,
  palette: S.pal.map(c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('')),
  layers: set.layers.map((l, i) => ({ id: l.id, name: l.name ?? l.id, file: files[i], x: l.x, y: l.y, factor: l.factor, frames: l.frames, frameWidth: l.c.width / l.frames, height: l.c.height })),
});

export function godotScene(d) {
  const res = d.layers.map((l, i) => `[ext_resource type="Texture2D" path="res://stage/${l.file}" id="${i + 1}"]`).join('\n');
  const anim = `[sub_resource type="GDScript" id="anim"]\nscript/source = "extends Sprite2D\n\nfunc _process(_delta):\n\\tframe = int(Time.get_ticks_msec() * ${d.fps} / 1000) % hframes\n"`;
  const X = d.axis === 'x';
  const nodes = d.layers.map((l, i) => {
    const scale = X ? `Vector2(${l.factor}, 1)` : `Vector2(1, ${l.factor})`;
    const rep = X ? `Vector2(${l.frameWidth}, 0)` : `Vector2(0, ${l.height})`;
    return `[node name="${l.id}" type="Parallax2D" parent="."]\nscroll_scale = ${scale}\nrepeat_size = ${rep}\nrepeat_times = 3\n\n` +
      `[node name="Sprite" type="Sprite2D" parent="${l.id}"]\ntexture_filter = 1\ntexture = ExtResource("${i + 1}")\ncentered = false\nposition = Vector2(${l.x}, ${l.y})` +
      (l.frames > 1 ? `\nhframes = ${l.frames}\nscript = SubResource("anim")` : '') + '\n';
  }).join('\n');
  return `[gd_scene load_steps=${d.layers.length + 2} format=3]\n\n${res}\n\n${anim}\n\n[node name="Stage" type="Node2D"]\n\n${nodes}`;
}

export function phaserScene(d) {
  return `// Phaser 3 scene made by STAGE SELECT. Put stage.js next to the layers/ folder.
// The camera scrolls by itself; set this.cam from your game instead.
export const STAGE = ${JSON.stringify(d, null, 2)};

export class StageScene extends Phaser.Scene {
  constructor() { super('stage'); this.cam = 0; }
  preload() {
    for (const l of STAGE.layers) this.load.spritesheet(l.id, l.file, { frameWidth: l.frameWidth, frameHeight: l.height });
  }
  create() {
    const X = STAGE.axis === 'x';
    this.layers = STAGE.layers.map(l => {
      const ts = X ? this.add.tileSprite(l.x, l.y, STAGE.width, l.height, l.id) : this.add.tileSprite(l.x, l.y, l.frameWidth, STAGE.height, l.id);
      ts.setOrigin(0, 0);
      return { l, ts };
    });
  }
  update(time, delta) {
    this.cam += delta * 0.04;
    const f = Math.floor(time * STAGE.fps / 1000);
    for (const { l, ts } of this.layers) {
      if (STAGE.axis === 'x') ts.tilePositionX = this.cam * l.factor; else ts.tilePositionY = -this.cam * l.factor;
      if (l.frames > 1) ts.setFrame(f % l.frames);
    }
  }
}

// new Phaser.Game({ width: STAGE.width, height: STAGE.height, pixelArt: true, scene: StageScene });
`;
}

/** A single HTML file that plays the stage on its own: layers inlined as data URLs. */
export async function standaloneHTML(S, genre, title = 'STAGE SELECT stage') {
  const set = layerSet(S, genre);
  const urls = set.layers.map(l => l.c.toDataURL('image/png'));
  const d = describe(S, set, urls);
  const esc = s => s.replace(/[<&"]/g, c => ({ '<': '&lt;', '&': '&amp;', '"': '&quot;' })[c]);
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>html,body{margin:0;height:100%;background:#000;display:grid;place-items:center}canvas{image-rendering:pixelated;max-width:100vw;max-height:100vh;${set.axis === 'x' ? 'width:100vw' : 'height:100vh'}}</style>
</head><body><canvas id="c" width="${set.width}" height="${set.height}"></canvas>
<script>
const D = ${JSON.stringify(d)};
const c = document.getElementById('c'), g = c.getContext('2d');
const imgs = D.layers.map(l => Object.assign(new Image(), { src: l.file }));
const wrap = (a, m) => ((a % m) + m) % m;
let t0 = performance.now(), held = 0, extra = 0, last = t0;
addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') held = -1; if (e.key === 'ArrowRight' || e.key === 'ArrowDown') held = 1; });
addEventListener('keyup', () => held = 0);
function frame(now) {
  extra += held * (now - last) * .12; last = now;
  const t = (now - t0) / 1000, cam = t * 40 + extra, f = Math.floor(t * D.fps);
  g.fillStyle = D.palette[0]; g.fillRect(0, 0, c.width, c.height);
  D.layers.forEach((l, i) => {
    const im = imgs[i]; if (!im.complete) return;
    const sx = (f % l.frames) * l.frameWidth;
    if (D.axis === 'x') for (let x = -wrap(cam * l.factor, l.frameWidth); x < c.width; x += l.frameWidth) g.drawImage(im, sx, 0, l.frameWidth, l.height, Math.round(x), l.y, l.frameWidth, l.height);
    else for (let y = -wrap(-cam * l.factor, l.height); y < c.height; y += l.height) g.drawImage(im, sx, 0, l.frameWidth, l.height, l.x, Math.round(y), l.frameWidth, l.height);
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
</script>
<!-- Made with STAGE SELECT. Arrow keys push the camera. -->
</body></html>
`;
}

/** Zip: layers/*.png, stage.json, godot/stage.tscn, phaser/stage.js, README.txt, stage.html. */
export async function exportPack(S, genre) {
  const set = layerSet(S, genre);
  const files = set.layers.map(l => `layers/${l.id}.png`);
  const d = describe(S, set, files);
  const pngs = await Promise.all(set.layers.map(l => png(l.c)));
  const html = await standaloneHTML(S, genre);
  const readme = `STAGE SELECT export (${S.P.name}, ${set.width}x${set.height}, ${set.axis === 'x' ? 'horizontal' : 'vertical'} scrolling)

layers/        one PNG per layer, back to front as in stage.json; animated layers
               are sheets of ${set.fps}-fps frames side by side
stage.json     size, palette, and per layer: file, position, scroll factor, frames
stage.html     opens on its own in a browser and plays the stage
godot/         stage.tscn for Godot 4.3+ (Parallax2D). Copy layers/ to res://stage/layers/
phaser/        stage.js, a Phaser 3 scene. Serve it next to layers/

Every pixel uses the palette in stage.json. Scale by whole numbers with
nearest-neighbour filtering to keep the pixels sharp. The weather, crowd and
test characters are drawn live by STAGE SELECT and are not in this pack.
`;
  return zip([
    ...set.layers.map((l, i) => ({ name: files[i], data: pngs[i] })),
    { name: 'stage.json', data: JSON.stringify(d, null, 2) },
    { name: 'stage.html', data: html },
    { name: 'godot/stage.tscn', data: godotScene({ ...d, layers: d.layers.map(l => ({ ...l, file: l.file })) }) },
    { name: 'phaser/stage.js', data: phaserScene({ ...d, layers: d.layers.map(l => ({ ...l, file: '../' + l.file })) }) },
    { name: 'README.txt', data: readme },
  ]);
}
