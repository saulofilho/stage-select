// Sky detection by region growing from the top edge. Pure: no DOM.
//
// A pixel joins the sky when it is close to the neighbour it was reached from
// (smooth gradients pass, edges stop it) and not too far from the top-edge
// colour, or when the step is so small that it can only be a long gradient. Small non-sky islands (text overlays, birds, cloud specks) are
// absorbed. When the top edge is busy texture, the image has no sky.

const median = a => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };

export function skyMask(img, { maxY = .72, local = 24, global = 150, near = 30, island = .015, smooth = .2 } = {}) {
  const { w, h, d } = img, N = w * h, m = new Uint8Array(N);
  const df = (i, j) => Math.abs(d[i * 4] - d[j * 4]) + Math.abs(d[i * 4 + 1] - d[j * 4 + 1]) + Math.abs(d[i * 4 + 2] - d[j * 4 + 2]);

  const top = [0, 1, 2].map(c => median(Array.from({ length: w * 2 }, (_, i) => d[i * 4 + c])));
  const dTop = i => Math.abs(d[i * 4] - top[0]) + Math.abs(d[i * 4 + 1] - top[1]) + Math.abs(d[i * 4 + 2] - top[2]);

  let tex = 0;
  for (let x = 1; x < w; x++) tex += df(x, x - 1);
  tex /= w - 1;
  const none = { mask: m, hasSky: false, frac: 0, top, bottom: top, texture: tex };
  if (tex > local * .9) return none;

  const q = new Int32Array(N); let qh = 0, qt = 0;
  for (let x = 0; x < w; x++) if (dTop(x) < 60) { m[x] = 1; q[qt++] = x; }
  const yMax = Math.floor(h * maxY);
  while (qh < qt) {
    const i = q[qh++], x = i % w, y = (i / w) | 0;
    const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < yMax ? i + w : -1];
    for (const j of nb) {
      if (j < 0 || m[j]) continue;
      const e = df(i, j);
      // close to its neighbour and to the top colour; or a very smooth step (long
      // gradients such as sunsets); or near the top colour without crossing an edge
      if ((e < local && dTop(j) < global) || e < local * smooth || (dTop(j) < near && e < local * 2)) { m[j] = 1; q[qt++] = j; }
    }
  }

  // absorb small non-sky islands that do not touch the bottom edge
  const seen = new Uint8Array(N), comp = new Int32Array(N);
  for (let s = 0; s < N; s++) {
    if (m[s] || seen[s]) continue;
    let n = 0, bottom = false; qh = 0; qt = 0; q[qt++] = s; seen[s] = 1;
    while (qh < qt) {
      const i = q[qh++], x = i % w, y = (i / w) | 0;
      comp[n++] = i; if (y === h - 1) bottom = true;
      if (x > 0 && !m[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; q[qt++] = i - 1; }
      if (x < w - 1 && !m[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; q[qt++] = i + 1; }
      if (y > 0 && !m[i - w] && !seen[i - w]) { seen[i - w] = 1; q[qt++] = i - w; }
      if (y < h - 1 && !m[i + w] && !seen[i + w]) { seen[i + w] = 1; q[qt++] = i + w; }
    }
    if (!bottom && n < N * island) for (let k = 0; k < n; k++) m[comp[k]] = 1;
  }

  let count = 0, lowest = 0;
  for (let i = 0; i < N; i++) if (m[i]) { count++; lowest = Math.max(lowest, (i / w) | 0); }
  const frac = count / N;
  if (frac < .02) { m.fill(0); return { ...none, mask: m }; }

  const avg = (y0, y1) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!m[i]) continue;
      r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; n++;
    }
    return n ? [r / n, g / n, b / n] : top;
  };
  const lo = Math.max(1, Math.floor(lowest * .7));
  return { mask: m, hasSky: true, frac, top: avg(0, Math.max(2, Math.floor(lowest * .15))), bottom: avg(lo, lowest + 1), texture: tex };
}
