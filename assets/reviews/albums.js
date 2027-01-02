import { canvas, ease } from './drawing.js';

// The first four rows of the print include tiny sleeves that only work at
// the far end. Keep that arrangement until it leaves the frame. Feed these
// three rows of detailed artwork back under the emblem after the last row.
const returns = [1, 2, 3, 8, 5, 6, 7, 10, 13, 11, 14, 16];
const lead = 4, printed = 9, total = printed + returns.length / 4;
const period = total - lead;

// Downsample once per depth so small lettering stays steady at the horizon.
function texture(image, size) {
  const width = 4 * size, height = total * size;
  const c = canvas(width, height + 1).getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  c.drawImage(image, 0, 0, width, printed * size);
  returns.forEach((id, i) => {
    const n = id - 1;
    c.drawImage(c.canvas, n % 4 * size, Math.floor(n / 4) * size, size, size,
      i % 4 * size, (printed + Math.floor(i / 4)) * size, size, size);
  });
  // Bilinear sampling needs the first scanline of the next lap.
  c.drawImage(c.canvas, 0, lead * size, width, 1, 0, height, width, 1);
  return new Uint32Array(c.getImageData(0, 0, width, height + 1).data.buffer);
}

// Interpolate two colours with an 8-bit fraction. Combining alternate byte
// pairs leaves room for the weights in each lane, including on mobile.
function mix(a, b, f) {
  const pair = 0x00ff00ff;
  const lo = (a & pair) * (256 - f) + (b & pair) * f;
  const hi = (a >>> 8 & pair) * (256 - f) + (b >>> 8 & pair) * f;
  return ((lo + 0x800080) >>> 8 & pair) | ((hi + 0x800080) & ~pair);
}

// Inverse perspective fitted to the four corners of each Photoshop sleeve.
// A point on the page maps to (u, v) measured in covers, from (0, 0) to (4, 9).
const inverse = [
  .018875963, .0014003803, -1.45805548,
  .000292129, .0323990382, -.01964468,
  -.0000788838, .0023367657,
];
// Let the viewer's high resolution emblem show through the moving covers.
// Keep the translucent contact shadow on the covers, including the narrow
// gaps between the rays. Otherwise the end of the projection cuts a line
// straight through the sharper emblem when zoomed in.
function foreground(emblem) {
  const c = canvas(612, 285).getContext('2d', { willReadFrequently: true });
  c.drawImage(emblem, 0, 0);
  const shape = c.getImageData(0, 0, 612, 285);
  const alpha = new Uint8Array(612 * 285);
  for (let i = 0; i < alpha.length; i++) alpha[i] = shape.data[i * 4 + 3];
  for (let i = 0; i < alpha.length; i++) {
    // Keep the antialiased exterior on the moving strip. An old album
    // must never peek through at the curved edge of a gold ray.
    const opacity = Math.min(alpha[i], alpha[i-1] ?? 0, alpha[i+1] ?? 0,
      alpha[i-612] ?? 0, alpha[i+612] ?? 0);
    shape.data[i * 4 + 3] = 255 * ease((opacity - 163) / 84);
  }
  c.putImageData(shape, 0, 0);
  return c.canvas;
}

const levels = [14, 18, 24, 32, 44, 60, 80, 108, 144, 192, 256];
function projection(image, emblem, step, textures, reveal) {
  const width = 612 / step, height = 800 / step;
  const c = canvas(width, height).getContext('2d', { alpha: Boolean(reveal) });
  const buffer = c.createImageData(width, height);
  const pixels = new Uint32Array(buffer.data.buffer);
  const [a,b,cx,d,e,cy,g,h] = inverse;
  const rows = [];
  for (let row = 0; row < height; row++) {
    const y = (row + .5) * step;
    const start = -(b * y + cx) / a;
    const end = ((4 * h - b) * y + 4 - cx) / (a - 4 * g);
    const left = Math.max(0, Math.floor(start / step) - 2);
    const right = Math.min(width, Math.ceil(end / step) + 2);
    const depth = 1 + g * (start + end) / 2 + h * y;
    const footprint = 46 * depth ** 1.5 / step;
    const size = levels.find(n => n >= footprint) ?? levels.at(-1);
    if (!textures.has(size)) textures.set(size, texture(image, size));
    // Store coordinates in 1/256 pixel units. Only v changes with time.
    const uv = new Uint32Array((right - left) * 2);
    for (let col = left; col < right; col++) {
      const x = (col + .5) * step;
      const z = 1 + g * x + h * y;
      const u = (a * x + b * y + cx) / z;
      const v = (d * x + e * y + cy) / z;
      const i = 2 * (col - left);
      uv[i] = 256 * Math.max(0, Math.min(4 * size - 1.001, u * size - .5));
      uv[i+1] = 256 * Math.max(0, Math.min(printed, v) * size - .5);
    }
    rows.push({ uv, size, source: textures.get(size), offset: row * width + left });
  }

  let previous, first = 0, last = 0;
  return (distance, top, bottom) => {
    // Project just the visible rows, with a small overhang for panning.
    // Several pinch events can share one frame of the animation.
    const start = Math.max(0, Math.floor(top / step) - 2);
    const endRow = Math.min(height, Math.ceil(bottom / step) + 2);
    if (previous === distance && start >= first && endRow <= last) return c.canvas;
    first = Math.max(0, start - 16);
    last = Math.min(height, endRow + 16);
    previous = distance;
    for (let row = first; row < last; row++) {
      const { uv, size, source, offset } = rows[row];
      const shift = Math.round(distance * size * 256);
      const end = total * size * 256, loop = period * size * 256, stride = 4 * size;
      let dest = offset;
      for (let i = 0; i < uv.length; i += 2) {
        const u = uv[i];
        let v = uv[i + 1] + shift;
        if (v >= end) v -= v >= end + loop ? 2 * loop : loop;
        const top = (v >>> 8) * stride + (u >>> 8);
        const bottom = top + stride;
        const above = mix(source[top], source[top + 1], u & 255);
        const below = mix(source[bottom], source[bottom + 1], u & 255);
        pixels[dest++] = mix(above, below, v & 255);
      }
    }
    c.putImageData(buffer, 0, 0, 0, first, width, last - first);
    if (last * step > 520) {
      c.save();
      c.beginPath();
      c.rect(0, first, width, last - first);
      c.clip();
      c.drawImage(emblem, 0, 520 / step, width, 285 / step);
      if (reveal) {
        c.globalCompositeOperation = 'destination-out';
        c.drawImage(reveal, 0, 520 / step, width, 285 / step);
      }
      c.restore();
    }
    return c.canvas;
  };
}

export function albumFlow(albums, emblem) {
  const textures = new Map(), projections = new Map();
  let reveal;
  return (ctx, t, moving) => {
    const age = t - 4260;
    if (age < 0) return;
    const { a: scale, f: y } = ctx.getTransform();
    let step = scale > 7 ? .5 : scale > 4.5 ? 2 / 3 : scale > 2 ? 1 : scale > 1 ? 2 : 4;
    // A pinch may cross four resolutions in a fraction of a second.
    // Reuse the closest available projection until the camera settles.
    if (moving && !projections.has(step)) {
      step = [step, 2 / 3, 1, 2, 4].find(n => n >= step && projections.has(n)) ?? 4;
    }
    if (!projections.has(step)) {
      if (step < 1 && !reveal) reveal = foreground(emblem);
      projections.set(step, projection(albums, emblem, step, textures, step < 1 && reveal));
    }
    const travel = age < 1200 ? age * age / 2400 : age - 600;
    const rows = travel / 3100;
    const distance = rows < lead ? rows : lead + (rows - lead) % period;
    const strip = projections.get(step)(distance, -4 * y / scale, 4 * (ctx.canvas.height - y) / scale);
    ctx.save();
    ctx.globalAlpha = ease(age / 380);
    ctx.scale(.25, .25);
    ctx.translate(720, 0);
    ctx.beginPath();
    ctx.moveTo(76.9, 0);
    ctx.lineTo(284.8, 0);
    ctx.lineTo(591.9, 741.3);
    ctx.lineTo(18.1, 791.8);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(strip, 0, 0, 612, 800);
    ctx.restore();
  };
}
