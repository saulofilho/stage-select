// UI: picking images, the pixel lab (preset, dither, colours, compare), depth
// (source, number of image layers, the layer editor brush), camera, layer
// toggles and the report.

import { buildStage } from './stage.js';
import { aiDepth } from './ai-depth.js';
import { NO } from './core/depth.js';
import { makeMatch, tick, drawMatch, drawOverlay } from './match.js';
import { fighterColors } from './fight-draw.js';
import { WEATHERS } from './core/life.js';
import { present } from './render.js';
import { hex } from './core/color.js';
import { PRESETS, DITHERS, presetById } from './core/presets.js';
import { GENRES, makeShip, stepShip, runnerCam, runnerAuto } from './core/scroll.js';
import { makeFighter, step, arena } from './core/fight.js';
import { drawRunner, drawShmup, drawRunnerChar, drawShip } from './genres.js';
import { recordGIF, recordWebM, exportPack, standaloneHTML, download } from './export.js';

const $ = id => document.getElementById(id);
const cv = $('stage'), g = cv.getContext('2d', { willReadFrequently: true });
const scratch = document.createElement('canvas');
const status = $('status');

// examples/ ships with the site (painted by tools/make-examples.mjs); samples/
// is local only and its tiles vanish when the files are not there.
const SAMPLES = [
  ['examples/lake.png', 'Lake'],
  ['examples/harbour.png', 'Harbour'],
  ['examples/ruins.png', 'Ruins'],
  ['studies/moss-tower/source.jpg', 'Moss tower'],
  ['samples/catalina-coast.jpg', 'Coast'],
  ['samples/catalina-sunset.jpg', 'Sunset'],
  ['samples/big-sur-road.jpg', 'Road'],
  ['samples/big-sur-mountains.jpg', 'Mountains'],
  ['samples/big-sur-night-grasses.jpg', 'Night grass'],
];

/* ---------- lab settings, remembered in this browser ---------- */
const KEY = 'stage-select:lab';
let lab = { preset: 'cps', dither: 'bayer', colors: null, depth: 'fast', bands: 3, weather: 'auto', life: true, genre: 'fight' };
try { lab = { ...lab, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(lab)); } catch { } };

let S = null, src = null, camN = .5, t = 0, autoT = 0, last = 0, hold = 0, drag = null, split = 0;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let auto = !reduce, anim = !reduce;
const on = {};

/* ---------- lab controls ---------- */
const seg = (el, items, cur, pick) => {
  el.innerHTML = items.map(i => `<button data-id="${i.id}" aria-pressed="${i.id === cur}">${i.name}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('button'); if (b) pick(b.dataset.id); };
};
const pressAll = (el, id) => el.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id));

seg($('presets'), PRESETS, lab.preset, id => { lab.preset = id; lab.colors = null; pressAll($('presets'), id); syncColors(); save(); rebuild(); });
seg($('dithers'), DITHERS, lab.dither, id => { lab.dither = id; pressAll($('dithers'), id); save(); rebuild(); });

function syncColors() {
  const P = presetById(lab.preset), r = $('colors');
  r.disabled = !!P.fixed;
  r.value = P.fixed ? P.fixed.length : lab.colors ?? P.colors;
  $('colorsOut').textContent = r.value;
  $('presetNote').textContent = P.note;
}
$('colors').oninput = e => { $('colorsOut').textContent = e.target.value; };
$('colors').onchange = e => { lab.colors = +e.target.value; save(); rebuild(); };
syncColors();

$('compare').onclick = () => {
  split = split ? 0 : .5;
  $('compare').setAttribute('aria-pressed', !!split);
  $('splitRow').hidden = !split;
  $('split').value = 50;
};
$('split').oninput = e => { split = Math.max(.01, e.target.value / 100); };

/* ---------- depth + layer editor ---------- */
const TINT = ['#4d7cff', '#3ddc84', '#ff8a3d', '#ff4fa3', '#ffd23f'];
const OW = 320, OH = 192;   // overrides are stored at this size, for every preset
seg($('depthSrc'), [{ id: 'fast', name: 'Fast' }, { id: 'ai', name: 'AI model' }], lab.depth, id => {
  lab.depth = id; pressAll($('depthSrc'), id); save();
  $('depthNote').textContent = id === 'ai' ? 'Downloads a 27 MB model once from Hugging Face; your image stays on this machine.' : 'Guesses depth from height, haze and detail.';
  rebuild();
});
$('depthNote').textContent = lab.depth === 'ai' ? 'Downloads a 27 MB model once from Hugging Face; your image stays on this machine.' : 'Guesses depth from height, haze and detail.';
seg($('bandCount'), [2, 3, 4, 5].map(n => ({ id: String(n), name: String(n) })), String(lab.bands), id => {
  lab.bands = +id; pressAll($('bandCount'), id); save(); rebuild();
});

let brush = 1, size = 10, painting = null;
function brushUI() {
  const items = [{ id: '0', name: 'Sky' }, ...Array.from({ length: S.nb }, (_, b) => ({ id: String(b + 1), name: S.list.find(l => l.band === b).name.replace('Image ', '') || String(b + 1) }))];
  if (brush > S.nb) brush = S.nb;
  seg($('brush'), items, String(brush), id => { brush = +id; pressAll($('brush'), id); });
  $('brush').querySelectorAll('button').forEach(b => { const k = +b.dataset.id; if (k) b.style.boxShadow = `inset 0 -4px 0 ${TINT[k - 1]}`; });
  $('undo').disabled = !src.undo.length;
  $('clearEdits').disabled = !src.override;
}
$('size').oninput = e => { size = +e.target.value; };

const ed = $('editor'), ex = ed.getContext('2d');
function drawEditor() {
  const { SW, SH } = S.G;
  ed.width = SW; ed.height = SH;
  const im = ex.createImageData(SW, SH), v = S.view, show = $('tint').checked;
  const rgb = TINT.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  for (let i = 0; i < SW * SH; i++) {
    const b = S.bands[i];
    let r = v[i * 4], g2 = v[i * 4 + 1], bl = v[i * 4 + 2];
    if (b === NO) { const c = ((i % SW) >> 2 ^ (i / SW >> 2)) & 1 ? 40 : 28; r = g2 = bl = c; }
    else if (show) { const t = rgb[b]; r = r * .5 + t[0] * .5; g2 = g2 * .5 + t[1] * .5; bl = bl * .5 + t[2] * .5; }
    im.data[i * 4] = r; im.data[i * 4 + 1] = g2; im.data[i * 4 + 2] = bl; im.data[i * 4 + 3] = 255;
  }
  ex.putImageData(im, 0, 0);
}
$('tint').onchange = () => S && drawEditor();

let lastPt = null;
function stroke(e) {
  const r = ed.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  // fill the gap since the last event, so fast strokes stay continuous
  if (lastPt) {
    const dx = (x - lastPt[0]) * S.G.SW, dy = (y - lastPt[1]) * S.G.SH, n = Math.floor(Math.hypot(dx, dy) / Math.max(1, size / 3));
    for (let k = 1; k < n; k++) dab(lastPt[0] + (x - lastPt[0]) * k / n, lastPt[1] + (y - lastPt[1]) * k / n);
  }
  dab(x, y); lastPt = [x, y];
}
function dab(x, y) {
  const ov = src.override, rad = size / 2;
  const cx = x * OW, cy = y * OH, rx = rad * OW / S.G.SW;
  for (let yy = Math.floor(cy - rx); yy <= cy + rx; yy++) for (let xx = Math.floor(cx - rx); xx <= cx + rx; xx++) {
    if (xx < 0 || yy < 0 || xx >= OW || yy >= OH || (xx - cx) ** 2 + (yy - cy) ** 2 > rx * rx) continue;
    ov.data[yy * OW + xx] = brush;
  }
  ex.fillStyle = brush ? TINT[brush - 1] : '#222';
  ex.beginPath(); ex.arc(x * S.G.SW, y * S.G.SH, rad, 0, 7); ex.fill();
}
ed.addEventListener('pointerdown', e => {
  if (!S) return;
  if (!src.override) src.override = { w: OW, h: OH, data: new Int8Array(OW * OH).fill(-1) };
  src.undo.push(src.override.data.slice()); if (src.undo.length > 30) src.undo.shift();
  painting = true; lastPt = null; ed.setPointerCapture(e.pointerId); stroke(e);
});
ed.addEventListener('pointermove', e => { if (painting) stroke(e); });
const endStroke = () => { if (!painting) return; painting = false; rebuild(); };
ed.addEventListener('pointerup', endStroke); ed.addEventListener('pointercancel', endStroke);
$('undo').onclick = () => { const d = src.undo.pop(); if (d) { src.override.data = d; rebuild(); } };
$('clearEdits').onclick = () => { if (src.override) src.undo.push(src.override.data.slice()); src.override = null; rebuild(); };

/* ---------- life ---------- */
const WNAME = { auto: 'Auto', none: 'None', dust: 'Dust', rain: 'Rain', snow: 'Snow', leaves: 'Leaves', embers: 'Embers', fireflies: 'Fireflies' };
seg($('weather'), WEATHERS.map(id => ({ id, name: WNAME[id] })), lab.weather, id => { lab.weather = id; pressAll($('weather'), id); save(); lifeNote(); });
$('lifeOn').checked = lab.life;
$('lifeOn').onchange = e => { lab.life = e.target.checked; save(); };
function lifeNote() {
  if (!S) return;
  const L = S.life, pc = v => `${Math.round(v * 100)}%`;
  const found = [L.share.water > .01 && `water ${pc(L.share.water)}`, L.share.plant > .01 && `plants ${pc(L.share.plant)}`, L.share.light > .0005 && `lights ${(L.share.light * 100).toFixed(1)}%`].filter(Boolean);
  $('lifeNote').textContent = `Found ${found.length ? found.join(', ') : 'nothing to animate in the picture'}${L.night ? ', a night sky' : ''}. Auto weather here: ${WNAME[L.weather].toLowerCase()}.`;
}

/* ---------- layers + report ---------- */
function layersUI() {
  for (const l of S.list) if (!(l.id in on)) on[l.id] = true;
  $('layers').innerHTML = S.list.map(l => `<label class="layer"><input type="checkbox" ${on[l.id] ? 'checked' : ''} data-id="${l.id}"><span class="box"></span><span>${l.band !== undefined ? `<b class="dot" style="background:${TINT[l.band]}"></b>` : ''}${l.name}</span><span class="track"><i style="width:${l.f / 1.3 * 100}%"></i></span><span class="num">${l.id === 'floor' ? '0.6–1' : l.f}×</span></label>`).join('');
}
$('layers').addEventListener('change', e => { const id = e.target.dataset.id; if (id) on[id] = e.target.checked; });

const depth = b => b >= 8 ? '24-bit' : `${b * 3}-bit (${(2 ** (b * 3)).toLocaleString('en')} colours)`;
function report() {
  $('swatches').innerHTML = S.pal.map(c => `<i style="background:${hex(c)}" title="${hex(c)}"></i>`).join('');
  const rows = [
    ['Image', src.name],
    ['Screen', `${S.G.W} × ${S.G.H}`],
    ['Colour depth', S.P.fixed ? 'fixed palette' : depth(S.P.bits)],
    ['On screen', `${S.pal.length} colours`],
    ['Depth', `${S.depthSource === 'ai' ? 'AI model' : 'fast estimate'}, ${S.nb} image layers`],
    ['Sky', S.sky.hasSky ? `found, ${Math.round(S.sky.frac * 100)}% of the frame` : 'none, the image fills the stage'],
    ['Built in', `${S.ms} ms`],
  ];
  const dl = $('report'); dl.textContent = '';
  for (const [k, v] of rows) {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v; dl.append(dt, dd);
  }
}

/* ---------- building ---------- */
let busy = 0;
async function rebuild() {
  if (!src) return;
  const mine = ++busy;
  status.hidden = false; status.textContent = 'Building…';
  await new Promise(r => setTimeout(r, 20));   // let "Building…" paint; no rAF, so a hidden tab still builds
  if (mine !== busy) return;
  try {
    let depth = null;
    if (lab.depth === 'ai') {
      try { depth = await aiDepth(src.img, m => { status.textContent = m; }); }
      catch (e) { console.error(e); $('depthNote').textContent = 'The AI model could not load here, so the fast estimate is in use.'; }
      if (mine !== busy) return;
    }
    S = buildStage(src.img, { preset: lab.preset, dither: lab.dither, colors: lab.colors ?? undefined, bands: lab.bands, depth, override: src.override });
    sizeStage(); resetGenre();
    report(); layersUI(); drawEditor(); brushUI(); lifeNote();
    if (M && M.G.W === S.G.W && M.G.H === S.G.H) M.colors = fighterColors(S.pal); else M = makeMatch(S);
    status.hidden = true;
  } catch (e) {
    console.error(e);
    status.textContent = 'Could not build this one';
  }
}

async function use(img, name, tile) {
  src = img.__src || (img.__src = { img, name, override: null, undo: [] });
  document.querySelectorAll('.tile').forEach(b => b.setAttribute('aria-current', b === tile));
  await rebuild();
}

const loadImg = s => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = s; });

async function useFile(f) {
  if (!f || !f.type.startsWith('image/')) return;
  const url = URL.createObjectURL(f);
  try {
    const img = await loadImg(url);
    thumb($('upload'), img, f.name);
    $('upload').onclick = () => $('file').click();
    await use(img, f.name, $('upload'));
  } catch { status.hidden = false; status.textContent = 'Could not read that file'; }
}

function thumb(tile, img, label) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 40;
  const x = c.getContext('2d'), sw = img.naturalWidth, sh = img.naturalHeight;
  let cw = sw, ch = sw * 40 / 64; if (ch > sh) { ch = sh; cw = sh * 64 / 40; }
  x.drawImage(img, (sw - cw) / 2, (sh - ch) * .4, cw, ch, 0, 0, 64, 40);
  tile.querySelector('canvas,.up').replaceWith(c);
  tile.querySelector('span').textContent = label;
}

$('upload').onclick = () => $('file').click();
$('file').onchange = e => useFile(e.target.files[0]);
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])][0]; if (f) useFile(f); });
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drag'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drag'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drag'); useFile(e.dataTransfer.files[0]); });

const tiles = $('tiles');
const loaded = SAMPLES.map(([path, label]) => {
  const b = document.createElement('button');
  b.className = 'tile'; b.innerHTML = '<div class="up"></div><span></span>';
  b.querySelector('span').textContent = label;
  tiles.append(b);
  return loadImg(path).then(img => {
    thumb(b, img, label);
    b.onclick = () => use(img, label, b);
    return [img, label, b];
  }).catch(() => { b.remove(); return null; });
});
Promise.all(loaded).then(r => {
  const f = r.find(Boolean);
  if (f && !src) use(...f);
  else if (!src) status.textContent = 'Drop or paste an image';
});

/* ---------- export ---------- */
let exSecs = 3, exScale = 2;
seg($('exSecs'), [2, 3, 5, 8].map(v => ({ id: String(v), name: `${v} s` })), String(exSecs), id => { exSecs = +id; pressAll($('exSecs'), id); });
seg($('exScale'), [1, 2, 3, 4].map(v => ({ id: String(v), name: `${v}×` })), String(exScale), id => { exScale = +id; pressAll($('exScale'), id); });
const exBtns = ['exGif', 'exWebm', 'exPack', 'exHtml'];
const fileBase = () => `stage-${(src?.name || 'image').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${lab.preset}-${lab.genre}`;
async function exporting(label, job) {
  if (!S) return;
  exBtns.forEach(id => $(id).disabled = true);
  const note = $('exNote'), keep = note.textContent;
  try { note.textContent = label + '…'; await job(p => note.textContent = `${label}… ${Math.round(p * 100)}%`); note.textContent = keep; }
  catch (e) { console.error(e); note.textContent = `Could not export: ${e.message}`; }
  finally { exBtns.forEach(id => $(id).disabled = false); }
}
$('exGif').onclick = () => exporting('Recording GIF', async tick => {
  if (!anim) $('anim').click();
  const bytes = await recordGIF(cv, S.pal, { seconds: exSecs, fps: 15, k: exScale, onTick: tick });
  download(bytes, fileBase() + '.gif', 'image/gif');
});
$('exWebm').onclick = () => exporting('Recording video', async tick => {
  if (!anim) $('anim').click();
  download(await recordWebM(cv, { seconds: exSecs, k: Math.max(2, exScale), onTick: tick }), fileBase() + '.webm', 'video/webm');
});
$('exPack').onclick = () => exporting('Packing layers', async () => download(await exportPack(S, lab.genre), fileBase() + '.zip', 'application/zip'));
$('exHtml').onclick = () => exporting('Writing HTML', async () => download(await standaloneHTML(S, lab.genre), fileBase() + '.html', 'text/html'));

/* ---------- genre ---------- */
let runP = makeFighter(0, 1), runCam = 0, ship = null, scrollPos = 0;
const upright = () => lab.genre === 'shmup';
function sizeStage() {
  if (!S) return;
  const w = upright() ? S.G.H : S.G.W, h = upright() ? S.G.W : S.G.H;
  cv.width = scratch.width = w; cv.height = scratch.height = h;
  cv.style.aspectRatio = `${w} / ${h}`;
  cv.classList.toggle('upright', upright());
}
function resetGenre() {
  if (!S) return;
  const ar = arena(S.G);
  runP = makeFighter(S.G.W * .35, 1); runCam = runnerCam(runP.x, S.G.W, ar.f);
  ship = makeShip(S.G.H, S.G.W); scrollPos = 0;
}
seg($('genre'), GENRES, lab.genre, id => {
  lab.genre = id; pressAll($('genre'), id); save();
  $('genreNote').textContent = GENRES.find(x => x.id === id).note;
  if (id !== 'fight' && split) $('compare').click();
  sizeStage(); resetGenre(); syncFight();
});
$('genreNote').textContent = GENRES.find(x => x.id === lab.genre).note;

/* ---------- camera, fighters, input ---------- */
let M = null, fight = !reduce, hud = true, humanAt = -1e9, now0 = 0;
const keys = new Set(), edge = { punch: false, kick: false };
const press = (id, v) => $(id).setAttribute('aria-pressed', v);
const setAuto = v => { auto = v; press('auto', v); };
const HINTS = {
  fight: ['Move with ← → (or A D), jump ↑ (W), crouch ↓ (S), punch J, kick K. A gamepad works too. Leave it alone and the CPU plays.', 'Arrow keys or drag the stage to move the camera.'],
  runner: ['Run with ← → (or A D), jump ↑ (W), punch J, kick K. Leave it alone and the runner runs on by itself.', 'The camera runs on its own; arrow keys push it.'],
  shmup: ['Fly with the arrows (or WASD), fire with J or K (hold). Leave it alone and the ship flies itself.', 'The stage scrolls on its own.'],
};
function syncFight() {
  const gn = lab.genre, isFight = gn === 'fight';
  $('fight').textContent = { fight: 'Fighters', runner: 'Runner', shmup: 'Ship' }[gn];
  press('fight', fight); press('hud', hud); $('hud').disabled = !fight || !isFight;
  $('auto').disabled = fight || gn === 'shmup'; $('pad').hidden = !fight;
  $('compare').disabled = !isFight;
  $('jump').hidden = gn === 'shmup'; $('kick').hidden = gn === 'shmup';
  $('punch').textContent = gn === 'shmup' ? 'Fire' : 'Punch';
  $('hint').textContent = HINTS[gn][fight ? 0 : 1];
}
press('auto', auto); press('anim', anim); syncFight();
$('auto').onclick = () => setAuto(!auto);
$('anim').onclick = () => { anim = !anim; press('anim', anim); };
$('fight').onclick = () => { fight = !fight; syncFight(); };
$('hud').onclick = () => { hud = !hud; syncFight(); };

const touch = () => { humanAt = performance.now(); };
const hold2 = (id, key) => {
  const b = $(id);
  b.addEventListener('pointerdown', () => { touch(); if (fight) { if (key === 'punch' || key === 'kick') { edge[key] = true; keys.add('fire'); } else keys.add(key); } else if (key === 'l' || key === 'r') { hold = key === 'l' ? -1 : 1; setAuto(false); } });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { keys.delete(key); if (key === 'punch' || key === 'kick') keys.delete('fire'); hold = 0; });
};
hold2('left', 'l'); hold2('right', 'r'); hold2('jump', 'up'); hold2('punch', 'punch'); hold2('kick', 'kick');

const KEYMAP = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', j: 'punch', J: 'punch', k: 'kick', K: 'kick' };
addEventListener('keydown', e => {
  if (e.target.closest?.('input,textarea') || e.metaKey || e.ctrlKey) return;
  const k = KEYMAP[e.key]; if (!k) return;
  if (fight) {
    touch(); e.preventDefault();
    if (k === 'punch' || k === 'kick') { if (!e.repeat) edge[k] = true; keys.add('fire'); } else keys.add(k);
  } else if (k === 'l' || k === 'r') { hold = k === 'l' ? -1 : 1; setAuto(false); e.preventDefault(); }
});
addEventListener('keyup', e => { const k = KEYMAP[e.key]; if (k) { keys.delete(k); if (k === 'punch' || k === 'kick') keys.delete('fire'); if (k === 'l' || k === 'r') hold = 0; } });
addEventListener('blur', () => { keys.clear(); hold = 0; });

cv.addEventListener('pointerdown', e => { if (fight || lab.genre !== 'fight') return; drag = { x: e.clientX, c: camN }; setAuto(false); cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  if (!drag || !S) return;
  camN = Math.max(0, Math.min(1, drag.c - (e.clientX - drag.x) * S.G.W / cv.clientWidth / S.G.CAM));
});
cv.addEventListener('pointerup', () => drag = null);
cv.addEventListener('pointercancel', () => drag = null);

/** P1 input from keys, on-screen buttons and the first gamepad; null when idle (CPU plays). */
let padPrev = {};
function input(nowMs) {
  const i = { l: keys.has('l'), r: keys.has('r'), up: keys.has('up'), down: keys.has('down'), punch: edge.punch, kick: edge.kick, fire: keys.has('fire') };
  const gp = navigator.getGamepads?.()[0];
  if (gp) {
    const b = n => !!gp.buttons[n]?.pressed, ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const now = { l: ax < -.4 || b(14), r: ax > .4 || b(15), up: ay < -.5 || b(12) || b(0), down: ay > .5 || b(13), punch: b(2), kick: b(3) || b(1) };
    if (Object.values(now).some(Boolean)) touch();
    i.l ||= now.l; i.r ||= now.r; i.up ||= now.up; i.down ||= now.down;
    i.punch ||= now.punch && !padPrev.punch; i.kick ||= now.kick && !padPrev.kick; i.fire ||= now.punch || now.kick;
    padPrev = now;
  }
  edge.punch = edge.kick = false;
  return nowMs - humanAt < 8000 ? i : null;
}

/* ---------- loop ---------- */
const hooks = {
  front: g2 => { if (fight && M) drawMatch(g2, M, curCam); },
  over: g2 => { if (fight && hud && M) drawOverlay(g2, M, S.pal); },
};
const runHooks = { front: g2 => { if (fight && M) drawRunnerChar(g2, S, runP, runCam, M.colors[0]); } };
const shipHooks = { front: g2 => { if (fight && M && ship) drawShip(g2, ship, M.colors[0], hex(S.light), S.G.H / 224, t); } };
let curCam = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (anim) t += dt;
  const opts = { life: lab.life, weather: lab.weather };
  if (S && lab.genre === 'runner') {
    const ar = arena(S.G);
    if (fight) {
      const inp = input(now);
      if (anim) {
        const i2 = inp ?? runnerAuto(runP, t, Math.random);
        step(runP, i2, dt, ar.u);
        if (!runP.atk) { if (i2.r && !i2.l) runP.face = 1; else if (i2.l && !i2.r) runP.face = -1; }
        runCam += (runnerCam(runP.x, S.G.W, ar.f) - runCam) * Math.min(1, dt * 6);
      }
    } else {
      if (auto && anim) runCam += 60 * ar.u * dt;
      if (hold) runCam += hold * 160 * ar.u * dt;
    }
    present(g, S, runCam, t, on, 0, scratch, runHooks, { ...opts, genre: 'runner', drawGenre: drawRunner });
  } else if (S && lab.genre === 'shmup') {
    const u = S.G.H / 224;
    if (anim) {
      scrollPos += 36 * u * dt;
      if (fight && ship) { const inp = input(now); stepShip(ship, inp, dt, S.G.H, S.G.W, u); }
    }
    present(g, S, scrollPos, t, on, 0, scratch, shipHooks, { ...opts, genre: 'shmup', drawGenre: drawShmup });
  } else {
    if (S && fight && M) {
      const inp = input(now);
      if (anim) {
        const hits = M.sparks.length, target = tick(M, inp, dt) / S.G.CAM;
        camN += (target - camN) * Math.min(1, dt * 6);
        if (M.sparks.length > hits) S.cheer = 1.2;
      }
    } else {
      if (auto && anim) { autoT += dt; camN = .5 - Math.sin(autoT * .32) * .49; }
      if (hold) camN = Math.max(0, Math.min(1, camN + hold * .35 * dt));
    }
    if (S) {
      if (S.cheer > 0) S.cheer -= dt;
      curCam = Math.round(camN * S.G.CAM);
      present(g, S, curCam, t, on, split, scratch, hooks, opts);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
