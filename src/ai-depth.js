// Optional AI depth: Depth Anything V2 Small through transformers.js, loaded
// only when the person picks it. The library comes from jsDelivr and the model
// (~27 MB, quantized) from Hugging Face, once; the browser caches both.
// The image itself never leaves the machine: inference runs here.

const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/+esm';
const MODEL = 'onnx-community/depth-anything-v2-small';

let pipe = null;

/** Load once. onProgress(text) gets human-readable download progress. */
async function load(onProgress) {
  if (pipe) return pipe;
  const { pipeline, env } = await import(LIB);
  env.allowLocalModels = false;
  const files = new Map();
  const progress = p => {
    if (p.status === 'progress' && p.total) {
      files.set(p.file, [p.loaded, p.total]);
      let a = 0, b = 0; for (const [l, t] of files.values()) { a += l; b += t; }
      onProgress?.(`Downloading depth model… ${(a / 1e6).toFixed(1)} of ${(b / 1e6).toFixed(1)} MB`);
    }
  };
  const tryDevice = async device => pipeline('depth-estimation', MODEL, { device, dtype: 'q8', progress_callback: progress });
  try { pipe = await tryDevice('webgpu'); } catch { pipe = await tryDevice('wasm'); }
  return pipe;
}

/**
 * Depth for an image element, as a canvas the same aspect as the image:
 * grey, white = near. Cached on the image object.
 */
export async function aiDepth(img, onProgress) {
  if (img.__depth) return img.__depth;
  const p = await load(onProgress);
  onProgress?.('Measuring depth…');
  // feed a modest copy: the model works at ~518 px anyway
  const k = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const out = await p(c.toDataURL('image/png'));
  const raw = out.depth; // RawImage, 1 channel, 0–255, brighter = nearer
  const o = document.createElement('canvas');
  o.width = raw.width; o.height = raw.height;
  const x = o.getContext('2d'), im = x.createImageData(raw.width, raw.height);
  const ch = raw.channels || 1;
  for (let i = 0; i < raw.width * raw.height; i++) {
    const v = raw.data[i * ch];
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  // stretch to the image's own aspect so sample() crops it the same way
  const s = document.createElement('canvas');
  s.width = img.naturalWidth; s.height = img.naturalHeight;
  s.getContext('2d').drawImage(o, 0, 0, s.width, s.height);
  img.__depth = s;
  return s;
}
