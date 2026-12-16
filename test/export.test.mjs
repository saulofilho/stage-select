// Phase 6: GIF and ZIP writers. Run: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodeGIF, decodeGIF, indexFrame, upscale } from '../src/core/gif.js';
import { zip, crc32, text } from '../src/core/zip.js';

const R = (s => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)(7);

test('GIF round-trips frames exactly, for small and large palettes', () => {
  for (const n of [2, 5, 24, 64]) {
    const pal = Array.from({ length: n }, (_, i) => [i * 3, 255 - i * 3, (i * 37) & 255]);
    const w = 61, h = 37;
    const frames = [0, 1, 2].map(k => Uint8Array.from({ length: w * h }, (_, i) => k === 0 ? (i % n) : k === 1 ? Math.floor(R() * n) : ((i >> 4) % n)));
    const g = encodeGIF({ w, h, pal, frames, delays: [5, 7, 9] });
    assert.equal(String.fromCharCode(...g.slice(0, 6)), 'GIF89a');
    assert.equal(g.at(-1), 0x3b);
    const d = decodeGIF(g);
    assert.equal(d.w, w); assert.equal(d.h, h); assert.equal(d.frames.length, 3);
    frames.forEach((f, i) => assert.deepEqual(d.frames[i], f, `palette ${n}, frame ${i}`));
    assert.deepEqual(d.pal.slice(0, n), pal);
  }
});

test('GIF with a long random frame still round-trips (dictionary resets)', () => {
  const pal = Array.from({ length: 64 }, (_, i) => [i, i, i]), w = 300, h = 200;
  const f = Uint8Array.from({ length: w * h }, () => Math.floor(R() * 64));
  assert.deepEqual(decodeGIF(encodeGIF({ w, h, pal, frames: [f] })).frames[0], f);
});

test('indexFrame maps exact palette colours, nearest otherwise; upscale doubles', () => {
  const pal = [[0, 0, 0], [255, 0, 0], [0, 0, 255]];
  const rgba = Uint8ClampedArray.from([255, 0, 0, 255, 0, 0, 250, 255, 10, 5, 5, 255, 0, 0, 0, 255]);
  assert.deepEqual([...indexFrame(rgba, pal)], [1, 2, 0, 0]);
  assert.deepEqual([...upscale(Uint8Array.from([1, 2]), 2, 1, 2)], [1, 1, 2, 2, 1, 1, 2, 2]);
});

test('crc32 matches the known value', () => {
  assert.equal(crc32(text('123456789')), 0xcbf43926);
});

test('zip opens with the system unzip and keeps every byte', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ss-zip-'));
  try {
    const bin = Uint8Array.from({ length: 5000 }, () => Math.floor(R() * 256));
    writeFileSync(join(dir, 'a.zip'), zip([{ name: 'stage.json', data: '{"ok":true}' }, { name: 'layers/sky.png', data: bin }]));
    execFileSync('unzip', ['-q', '-o', 'a.zip', '-d', 'out'], { cwd: dir });
    assert.equal(readFileSync(join(dir, 'out/stage.json'), 'utf8'), '{"ok":true}');
    assert.deepEqual(new Uint8Array(readFileSync(join(dir, 'out/layers/sky.png'))), bin);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('an independent decoder (Pillow) reads the same pixels, when Python has it', t => {
  try { execFileSync('python3', ['-c', 'import PIL'], { stdio: 'ignore' }); } catch { t.skip('no Pillow'); return; }
  const dir = mkdtempSync(join(tmpdir(), 'ss-gif-'));
  try {
    const pal = Array.from({ length: 24 }, (_, i) => [i * 10, 200 - i * 8, (i * 53) & 255]), w = 97, h = 41;
    const frames = [0, 1].map(() => Uint8Array.from({ length: w * h }, () => Math.floor(R() * 24)));
    writeFileSync(join(dir, 'a.gif'), encodeGIF({ w, h, pal, frames, delays: 4 }));
    const py = 'import sys,json\nfrom PIL import Image\nim=Image.open(sys.argv[1]);out=[]\nfor i in range(im.n_frames):\n  im.seek(i);f=im.convert("RGB");out.append([list(f.getpixel((x,y))) for y in range(f.height) for x in range(f.width)])\nprint(json.dumps(out))';
    const got = JSON.parse(execFileSync('python3', ['-c', py, join(dir, 'a.gif')], { maxBuffer: 1 << 26 }).toString());
    assert.equal(got.length, 2);
    frames.forEach((f, k) => { for (let i = 0; i < f.length; i++) assert.deepEqual(got[k][i], pal[f[i]], `frame ${k} px ${i}`); });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
