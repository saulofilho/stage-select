// UI: picking images, camera, layer toggles, report.

import { buildStage, LAYERS, W, CAM } from './stage.js';
import { draw } from './render.js';
import { hex } from './core/color.js';

const $ = id => document.getElementById(id);
const cv = $('stage'), g = cv.getContext('2d');
const status = $('status');

const SAMPLES = [
  ['moss-tower', 'Moss tower'],
  ['catalina-coast', 'Coast'],
  ['catalina-sunset', 'Sunset'],
  ['big-sur-road', 'Road'],
  ['big-sur-mountains', 'Mountains'],
  ['big-sur-night-grasses', 'Night grass'],
];

let S = null, cam = CAM / 2, t = 0, autoT = 0, last = 0, hold = 0, drag = null;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let auto = !reduce, anim = !reduce;
const on = Object.fromEntries(LAYERS.map(l => [l.id, true]));

/* ---------- layers + report ---------- */
$('layers').innerHTML = LAYERS.map(l => `<label class="layer"><input type="checkbox" checked data-id="${l.id}"><span class="box"></span><span>${l.name}</span><span class="track"><i style="width:${l.f / 1.3 * 100}%"></i></span><span class="num">${l.id === 'floor' ? '0.6–1' : l.f}×</span></label>`).join('');
$('layers').addEventListener('change', e => { const id = e.target.dataset.id; if (id) on[id] = e.target.checked; });

function report(name) {
  $('swatches').innerHTML = S.pal.map(c => `<i style="background:${hex(c)}" title="${hex(c)}"></i>`).join('');
  const rows = [
    ['Image', name],
    ['Sky', S.sky.hasSky ? `found, ${Math.round(S.sky.frac * 100)}% of the frame` : 'none found, so the image fills the stage'],
    ['Colours', `${S.pal.length}`],
    ['Built in', `${S.ms} ms`],
  ];
  const dl = $('report'); dl.textContent = '';
  for (const [k, v] of rows) {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v; dl.append(dt, dd);
  }
}

/* ---------- loading ---------- */
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

async function use(img, name, tile) {
  status.hidden = false; status.textContent = 'Building…';
  await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
  try {
    S = buildStage(img);
    report(name);
    document.querySelectorAll('.tile').forEach(b => b.setAttribute('aria-current', b === tile));
    status.hidden = true;
  } catch (e) {
    console.error(e);
    status.textContent = 'Could not build this one';
  }
}

async function useFile(f) {
  if (!f || !f.type.startsWith('image/')) return;
  const url = URL.createObjectURL(f);
  try {
    const img = await loadImg(url);
    thumb($('upload'), img, f.name);
    await use(img, f.name, $('upload'));
  } catch { status.hidden = false; status.textContent = 'Could not read that file'; }
  finally { URL.revokeObjectURL(url); }
}

function thumb(tile, img, label) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 40;
  const x = c.getContext('2d'), sw = img.naturalWidth, sh = img.naturalHeight;
  let cw = sw, ch = sw * 40 / 64; if (ch > sh) { ch = sh; cw = sh * 64 / 40; }
  x.drawImage(img, (sw - cw) / 2, (sh - ch) * .4, cw, ch, 0, 0, 64, 40);
  const old = tile.querySelector('canvas,.up'); old.replaceWith(c);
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
// open on the first sample in list order that loads
Promise.all(loaded).then(r => { const f = r.find(Boolean); if (f && !S) use(...f); });
setTimeout(() => { if (!S) status.textContent = 'Drop or paste an image'; }, 2500);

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
cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, c: cam }; setAuto(false); cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (drag) cam = Math.max(0, Math.min(CAM, drag.c - (e.clientX - drag.x) * W / cv.clientWidth)); });
cv.addEventListener('pointerup', () => drag = null);
cv.addEventListener('pointercancel', () => drag = null);

/* ---------- loop ---------- */
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (anim) t += dt;
  if (auto && anim) { autoT += dt; cam = CAM / 2 - Math.sin(autoT * .32) * CAM / 2 * .98; }
  if (hold) cam = Math.max(0, Math.min(CAM, cam + hold * 90 * dt));
  if (S) draw(g, S, cam, t, on);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
