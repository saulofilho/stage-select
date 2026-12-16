// UI: picking images, the pixel lab (preset, dither, colours, compare),
// camera, layer toggles and the report.

import { buildStage, LAYERS } from './stage.js';
import { present } from './render.js';
import { hex } from './core/color.js';
import { PRESETS, DITHERS, presetById } from './core/presets.js';

const $ = id => document.getElementById(id);
const cv = $('stage'), g = cv.getContext('2d', { willReadFrequently: true });
const scratch = document.createElement('canvas');
const status = $('status');

const SAMPLES = [
  ['moss-tower', 'Moss tower'],
  ['catalina-coast', 'Coast'],
  ['catalina-sunset', 'Sunset'],
  ['big-sur-road', 'Road'],
  ['big-sur-mountains', 'Mountains'],
  ['big-sur-night-grasses', 'Night grass'],
];

/* ---------- lab settings, remembered in this browser ---------- */
const KEY = 'stage-select:lab';
let lab = { preset: 'cps', dither: 'bayer', colors: null };
try { lab = { ...lab, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(lab)); } catch { } };

let S = null, src = null, camN = .5, t = 0, autoT = 0, last = 0, hold = 0, drag = null, split = 0;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let auto = !reduce, anim = !reduce;
const on = Object.fromEntries(LAYERS.map(l => [l.id, true]));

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

/* ---------- layers + report ---------- */
$('layers').innerHTML = LAYERS.map(l => `<label class="layer"><input type="checkbox" checked data-id="${l.id}"><span class="box"></span><span>${l.name}</span><span class="track"><i style="width:${l.f / 1.3 * 100}%"></i></span><span class="num">${l.id === 'floor' ? '0.6–1' : l.f}×</span></label>`).join('');
$('layers').addEventListener('change', e => { const id = e.target.dataset.id; if (id) on[id] = e.target.checked; });

const depth = b => b >= 8 ? '24-bit' : `${b * 3}-bit (${(2 ** (b * 3)).toLocaleString('en')} colours)`;
function report() {
  $('swatches').innerHTML = S.pal.map(c => `<i style="background:${hex(c)}" title="${hex(c)}"></i>`).join('');
  const rows = [
    ['Image', src.name],
    ['Screen', `${S.G.W} × ${S.G.H}`],
    ['Colour depth', S.P.fixed ? 'fixed palette' : depth(S.P.bits)],
    ['On screen', `${S.pal.length} colours`],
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
  await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
  if (mine !== busy) return;
  try {
    S = buildStage(src.img, { preset: lab.preset, dither: lab.dither, colors: lab.colors ?? undefined });
    cv.width = scratch.width = S.G.W; cv.height = scratch.height = S.G.H;
    cv.style.aspectRatio = `${S.G.W} / ${S.G.H}`;
    report();
    status.hidden = true;
  } catch (e) {
    console.error(e);
    status.textContent = 'Could not build this one';
  }
}

async function use(img, name, tile) {
  src = { img, name };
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
const loaded = SAMPLES.map(([id, label]) => {
  const b = document.createElement('button');
  b.className = 'tile'; b.innerHTML = '<div class="up"></div><span></span>';
  b.querySelector('span').textContent = label;
  tiles.append(b);
  return loadImg(`samples/${id}.jpg`).then(img => {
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

/* ---------- camera + input ---------- */
const press = (id, v) => $(id).setAttribute('aria-pressed', v);
press('auto', auto); press('anim', anim);
const setAuto = v => { auto = v; press('auto', v); };
$('auto').onclick = () => setAuto(!auto);
$('anim').onclick = () => { anim = !anim; press('anim', anim); };
for (const [id, d] of [['left', -1], ['right', 1]]) {
  const b = $(id);
  b.addEventListener('pointerdown', () => { hold = d; setAuto(false); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => hold = 0);
  b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { hold = d; setAuto(false); } });
  b.addEventListener('keyup', () => hold = 0);
}
addEventListener('keydown', e => {
  if (e.target.closest?.('input,textarea')) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { hold = e.key === 'ArrowLeft' ? -1 : 1; setAuto(false); e.preventDefault(); }
});
addEventListener('keyup', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') hold = 0; });
cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, c: camN }; setAuto(false); cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => {
  if (!drag || !S) return;
  camN = Math.max(0, Math.min(1, drag.c - (e.clientX - drag.x) * S.G.W / cv.clientWidth / S.G.CAM));
});
cv.addEventListener('pointerup', () => drag = null);
cv.addEventListener('pointercancel', () => drag = null);

/* ---------- loop ---------- */
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (anim) t += dt;
  if (auto && anim) { autoT += dt; camN = .5 - Math.sin(autoT * .32) * .49; }
  if (hold) camN = Math.max(0, Math.min(1, camN + hold * .35 * dt));
  if (S) present(g, S, Math.round(camN * S.G.CAM), t, on, split, scratch);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
