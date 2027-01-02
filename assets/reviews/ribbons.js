import { canvas, ease } from './drawing.js';

const width = 416, height = 320;

// Each tail has its own transparent print and cast shadow. A column of
// fabric is projected about its centre line, foreshortened at the folds.
// Interpolate in premultiplied colour so the dark outline stays continuous.
function cloth(sheet, right, step, detail) {
  const w = width / step, h = height / step;
  const c = canvas(w, h).getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  if (detail) c.drawImage(detail, right ? w : 0, 0, w, h, 0, 0, w, h);
  else c.drawImage(sheet, right ? width : 0, height, width, height, 0, 0, w, h);
  const src = c.getImageData(0, 0, w, h).data;
  const frame = c.createImageData(w, h);
  const dst = frame.data, stride = 4 * w;
  // Blend the moving cloth and its clean background as a single image.
  // Softening just the cloth leaves the rectangle of bare sky at the join.
  const mask = canvas(w, h).getContext('2d');
  const coverage = mask.createImageData(w, h);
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
    // Preserve the higher-resolution caption and photos just outside the
    // cloth. Only its actual vertical travel needs a moving background.
    const root = right ? x : w - 1 - x;
    const reach = 18 * d ** 1.36;
    for (let y = Math.max(0, first - pad); y <= Math.min(h - 1, last + pad); y++) {
      const edge = Math.min(x, w - 1 - x, y, h - 1 - y);
      const distance = Math.max(first - y, y - last) * step;
      const fade = ease(root * step / 43) * ease(edge * step / 14) * ease((reach + 6 - distance) / 6);
      coverage.data[(y * w + x) * 4 + 3] = 255 * fade;
    }
    strips.push({ x, d, weight: d ** 1.36, pivot: (first + last) / 2,
      top: Math.max(0, first - pad), bottom: Math.min(h, last + pad + 1) });
  }
  mask.putImageData(coverage, 0, 0);
  return (ms, left, topEdge, rightEdge, bottomEdge) => {
    const wind = (.77 + .23 * Math.cos(ms * .00094)) * ease(ms / 1260);
    const phase = right ? ms * .00224 + 1.45 : ms * .00206;
    for (const { x, d, weight, pivot, top, bottom } of strips) {
      if (x < left || x >= rightEdge || top >= bottomEdge || bottom <= topEdge) continue;
      const a = phase - 6.9 * d, b = phase * 1.64 - 10.3 * d;
      const q = wind * weight;
      const wave = 12.2 * Math.sin(a) + 3.4 * Math.sin(b);
      const slope = Math.cos(a) + .28 * Math.cos(b);
      const rise = wave * q / step;
      const scale = 1 + q * (.016 * slope * slope + .022 * Math.sin(b + .7));
      const light = 1 + q * (.117 * slope + .061 * Math.sin(b + .63));
      const start = Math.max(top, topEdge), end = Math.min(bottom, bottomEdge);
      let row = pivot + (start - pivot - rise) * scale;
      for (let y = start, k = 4 * x + start * stride; y < end; y++, k += stride, row += scale) {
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
    const cw = rightEdge - left, ch = bottomEdge - topEdge;
    c.putImageData(frame, 0, 0, left, topEdge, cw, ch);
    c.save();
    if (cw < w || ch < h) {
      c.beginPath();
      c.rect(left, topEdge, cw, ch);
      c.clip();
    }
    c.globalCompositeOperation = 'destination-over';
    c.drawImage(sheet, right ? width : 0, 0, width, height, 0, 0, w, h);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(mask.canvas, 0, 0);
    c.restore();
    return c.canvas;
  };
}

export function ribbons(sheet, loadDetail, mark) {
  const ends = [[316, 656], [1320, 540]];
  for (const [x, y] of ends) mark(x / 4, y / 4, width / 4, height / 4);
  const cache = new Map();
  let fabric, loading = false;
  return (ctx, t, inView, moving) => {
    const age = t - 4260;
    if (age < 0) return;
    const { a: k, d, e, f } = ctx.getTransform();
    ctx.save();
    ctx.scale(.25, .25);
    for (let i = 0; i < ends.length; i++) {
      const [x, y] = ends[i];
      if (!inView(x / 4, y / 4, width / 4, height / 4)) continue;
      if (!moving && k > 4 && loadDetail && !loading && !navigator.connection?.saveData &&
          !/2g/.test(navigator.connection?.effectiveType)) {
        loading = true;
        loadDetail().then(image => { fabric = image; }).catch(() => {});
      }
      let step = fabric && k > 5 ? .5 : k > 1.65 ? 1 : k > .72 ? 2 : 4;
      while (moving && step < 4 && !cache.has(step + '-' + i)) step *= 2;
      const side = step + '-' + i;
      if (!cache.has(side)) cache.set(side, cloth(sheet, i === 1, step, step < 1 && fabric));
      // The cloth can be much larger than the screen. Keep its projection
      // in print coordinates and only resample visible columns and rows.
      const l = Math.max(0, Math.floor((-4 * e / k - x) / step) - 3);
      const t = Math.max(0, Math.floor((-4 * f / d - y) / step) - 3);
      const r = Math.min(width / step, Math.ceil((4 * (ctx.canvas.width - e) / k - x) / step) + 3);
      const b = Math.min(height / step, Math.ceil((4 * (ctx.canvas.height - f) / d - y) / step) + 3);
      if (r > l && b > t) {
        const image = cache.get(side)(age, l, t, r, b);
        ctx.drawImage(image, l, t, r-l, b-t, x+l*step, y+t*step, (r-l)*step, (b-t)*step);
      }
    }
    ctx.restore();
  };
}
