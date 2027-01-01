import { canvas, ease } from './drawing.js';

const width = 416, height = 320;

// Each tail has its own transparent print and cast shadow. A column of
// fabric is projected about its centre line, foreshortened at the folds.
// Interpolate in premultiplied colour so the dark outline stays continuous.
function cloth(sheet, right, step) {
  const w = width / step, h = height / step;
  const c = canvas(w, h).getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  c.drawImage(sheet, right ? width : 0, height, width, height, 0, 0, w, h);
  const src = c.getImageData(0, 0, w, h).data;
  const frame = c.createImageData(w, h);
  const dst = frame.data, stride = 4 * w;
  const strips = [];
  for (let x = 0; x < w; x++) {
    let first = h, last = 0;
    for (let y = 0; y < h; y++) {
      if (!src[stride * y + 4 * x + 3]) continue;
      first = Math.min(first, y);
      last = y;
    }
    if (last < first) continue;
    const d = right ? x / w : 1 - (x + 1) / w;
    const pad = Math.ceil(23 / step);
    strips.push({ x, d, weight: d ** 1.36, pivot: (first + last) / 2,
      top: Math.max(0, first - pad), bottom: Math.min(h, last + pad + 1) });
  }
  let previous;
  return ms => {
    if (ms === previous) return c.canvas;
    previous = ms;
    const wind = (.77 + .23 * Math.cos(ms * .00094)) * ease(ms / 1260);
    const phase = right ? ms * .00224 + 1.45 : ms * .00206;
    for (const { x, d, weight, pivot, top, bottom } of strips) {
      const a = phase - 6.9 * d, b = phase * 1.64 - 10.3 * d;
      const q = wind * weight;
      const wave = 12.2 * Math.sin(a) + 3.4 * Math.sin(b);
      const slope = Math.cos(a) + .28 * Math.cos(b);
      const rise = wave * q / step;
      const scale = 1 + q * (.016 * slope * slope + .022 * Math.sin(b + .7));
      const light = 1 + q * (.117 * slope + .061 * Math.sin(b + .63));
      let row = pivot + (top - pivot - rise) * scale;
      for (let y = top, k = 4 * x + top * stride; y < bottom; y++, k += stride, row += scale) {
        if (row < 0 || row >= h - 1) { dst[k+3] = 0; continue; }
        const r = Math.floor(row), f = row - r;
        const p = r * stride + 4 * x;
        const a0 = src[p+3] * (1 - f), a1 = src[p+stride+3] * f;
        const alpha = a0 + a1;
        dst[k+3] = alpha;
        if (alpha < .5) continue;
        const factor = light / alpha;
        dst[k]   = (src[p]   * a0 + src[p+stride]   * a1) * factor;
        dst[k+1] = (src[p+1] * a0 + src[p+stride+1] * a1) * factor;
        dst[k+2] = (src[p+2] * a0 + src[p+stride+2] * a1) * factor;
      }
    }
    c.putImageData(frame, 0, 0);
    return c.canvas;
  };
}

export function ribbons(sheet) {
  const ends = [[316, 656], [1320, 540]];
  const cache = new Map();
  return (ctx, t, inView) => {
    const age = t - 4260;
    if (age < 0) return;
    const k = ctx.getTransform().a;
    const step = k > 1.65 ? 1 : k > .72 ? 2 : 4;
    ctx.save();
    ctx.scale(.25, .25);
    for (let i = 0; i < ends.length; i++) {
      const [x, y] = ends[i];
      if (!inView(x / 4, y / 4, width / 4, height / 4)) continue;
      const key = step * 2 + i;
      if (!cache.has(key)) cache.set(key, cloth(sheet, i === 1, step));
      ctx.drawImage(sheet, i * width, 0, width, height, x, y, width, height);
      ctx.drawImage(cache.get(key)(age), x, y, width, height);
    }
    ctx.restore();
  };
}
