import { canvas, ease } from './drawing.js';

// Upper sweep from the homepage's ribbonArtX. The same 522 px turn,
// tangent and second derivative keep all eight rows parallel at the bend.
const left = 5000, top = 112, width = 740, height = 984;
const rows = 8, spacing = 15, advance = 9.5 * .6;
const scale = .949, step = .5;
function sweep(y) {
  if (y <= 522) {
    const u = (y - 522) / 650;
    return u * u * (285 + 75 * u * u);
  }
  const t = (y - 522) / 1678;
  const start = 570 / 650 ** 2, end = -1.36 * 590 * (Math.PI / 1700) ** 2;
  return 1202 * t ** 3 * (10 - 15 * t + 6 * t * t)
    + .5 * (1678 * t * (1 - t)) ** 2 * ((1 - t) * start + t * end);
}

// Tabulate the homepage frame by running distance. Each moving glyph only
// interpolates two transforms. No path measurements during playback.
function spine() {
  const frames = [];
  let length = 0;
  for (let y = 1098; y >= -198; y -= 6) {
    const x = sweep(y);
    const slope = (sweep(y + .1) - sweep(y - .1)) * 5;
    const nx = 1 / Math.hypot(slope, 1), ny = -slope * nx;
    const u = Math.min(1, Math.max(0, y / 1080));
    const opening = u * u * (3 - 2 * u);
    if (frames.length) length += Math.hypot(frames.at(-1).x - x, 6) / (.82 + .52 * opening) / advance;
    frames.push({ x, y, nx, ny, swell: .55 + .67 * opening, size: .76 + .57 * opening, length });
  }
  return frames;
}

function track(frames, row, text, alphabet) {
  const start = Math.floor(text.length * row / rows);
  const rotated = text.slice(start) + ' ' + text.slice(0, start) + ' ';
  const glyphs = new Int16Array(rotated.length);
  for (let i = 0; i < glyphs.length; i++) glyphs[i] = rotated[i] === ' ' ? -1 : alphabet.indexOf(rotated[i]);
  const lane = spacing * (row - 3.5), size = 9.5 / (64 / .6);
  const points = [];
  let k = 0;
  for (let length = 0; length < frames.at(-1).length; length += step) {
    while (frames[k + 1].length < length) k++;
    const a = frames[k], b = frames[k + 1];
    const p = (length - a.length) / (b.length - a.length);
    const mix = key => a[key] + (b[key] - a[key]) * p;
    const nx = mix('nx'), ny = mix('ny'), w = lane * mix('swell');
    const dy = mix('size') * size * scale;
    points.push({
      x: 155 + scale * (mix('x') + nx * w),
      y: scale * (mix('y') + 74 + ny * w),
      ux: nx * dy, uy: ny * dy,
    });
  }
  const arc = new Float32Array((points.length - 2) * 6);
  for (let i = 1; i < points.length - 1; i++) {
    const before = points[i - 1], after = points[i + 1], a = points[i];
    arc.set([a.x, a.y, (after.x - before.x) / 64, (after.y - before.y) / 64, a.ux, a.uy], (i - 1) * 6);
  }
  return { arc, glyphs, speed: (5 + row % 3 * .6) / advance,
    strength: .234 - .037 * Math.abs(row - 3.5) / 3.5 };
}

// At overview scale a letter is only a few device pixels wide. Set six
// adjacent letters on one tangent, preserving the projected spacing and
// the two overhangs. Keep the groups attached to the text as it travels.
// Zoom uses the full atlas with independent transforms for every glyph.
const run = 6, across = 20, glyphWidth = 16, stripe = 32;
const runWidth = glyphWidth * run + 4;
function typeset(atlas, tracks) {
  const count = Math.ceil(tracks[0].arc.length / (12 * run)) + 2;
  const target = canvas(across * runWidth, stripe * Math.ceil(count * rows / across));
  // A CPU-backed source retains the filtered mip levels for tiny type.
  const c = target.getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  const stamps = new Int32Array(count * rows).fill(-1);
  const bands = { target, count };
  const starts = new Int32Array(rows).fill(-1);
  return function prepare() {
    for (let i = 0; i < rows; i++) {
      const { glyphs, offset } = tracks[i];
      const first = Math.floor(offset / run);
      if (first === starts[i]) continue;
      starts[i] = first;
      for (let block = first; block < first + count; block++) {
        const key = i * count + block % count;
        if (stamps[key] === block) continue;
        const dx = key % across * runWidth, dy = Math.floor(key / across) * stripe;
        if (stamps[key] !== -1) c.clearRect(dx, dy, runWidth, stripe);
        stamps[key] = block;
        for (let n = 0; n < run; n++) {
          const g = glyphs[(block * run + n) % glyphs.length];
          if (g >= 0) c.drawImage(atlas, g % 17 * 80, Math.floor(g / 17) * 124, 80, 124,
            dx + n * glyphWidth, dy, 20, 31);
        }
      }
    }
    return bands;
  };
}

export function textRibbon(atlas, { text, alphabet }) {
  const frames = spine();
  const tracks = Array.from({ length: rows }, (_, i) => track(frames, i, text, alphabet));
  let prepare;
  // Render just the visible part of the ribbon. The mask holds back the
  // orange routes, their shadows, the frame and the first two race cards.
  const sheet = canvas(1, 1), c = sheet.getContext('2d');
  return function flow(ctx, t) {
    if (t <= 4220) return;
    const { a, d, e, f } = ctx.getTransform();
    const x0 = Math.max(0, Math.floor(-4 * e / a - left) - 2);
    const y0 = Math.max(0, Math.floor(-4 * f / d - top) - 2);
    const x1 = Math.min(width, Math.ceil(4 * (ctx.canvas.width - e) / a - left) + 2);
    const y1 = Math.min(height, Math.ceil(4 * (ctx.canvas.height - f) / d - top) + 2);
    if (x1 <= x0 || y1 <= y0) return;
    const w = x1 - x0, h = y1 - y0;
    const factor = Math.min(5, Math.max(.5, a / 4), 1600 / Math.max(w, h));
    const sw = Math.ceil(w * factor), sh = Math.ceil(h * factor);
    // Round up the buffer size so camera movement rarely reallocates it.
    if (sw > sheet.width || sh > sheet.height || sw * sh * 6 < sheet.width * sheet.height) {
      sheet.width = Math.ceil(sw / 96) * 96;
      sheet.height = Math.ceil(sh / 96) * 96;
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, sheet.width, sheet.height);
    c.imageSmoothingQuality = 'medium';
    const seconds = (t - 4220) / 1000;
    const sx = sw / w, sy = sh / h;
    const grouped = factor === .5;
    let bands;
    if (grouped) {
      prepare ??= typeset(atlas, tracks);
      for (const line of tracks) line.offset = Math.floor(seconds * line.speed);
      bands = prepare();
    }
    for (let row = 0; row < rows; row++) {
      const { arc, glyphs, speed, strength } = tracks[row];
      const elapsed = seconds * speed;
      const offset = Math.floor(elapsed);
      c.globalAlpha = strength;
      const phase = 1 - (elapsed - offset);
      const start = Math.floor(phase / step) * 6, p = phase / step - start / 6;
      const group = grouped ? run : 1;
      const margin = grouped ? 40 : 16;
      for (let i = -(offset % group), j = start + i * 12 + (group - 1) * 6;
           j + 11 < arc.length; i += group, j += group * 12) {
        if (j < 0) continue;
        const y = arc[j + 1];
        if (y < y0 - margin) break;
        if (y > y1 + margin || arc[j] < x0 - margin || arc[j] > x1 + margin) continue;
        const glyph = glyphs[(i + offset) % glyphs.length];
        if (!grouped && glyph < 0) continue;
        const x = arc[j] + (arc[j + 6] - arc[j]) * p;
        const ty = y + (arc[j + 7] - y) * p;
        c.setTransform(
          (arc[j + 2] + (arc[j + 8] - arc[j + 2]) * p) * sx,
          (arc[j + 3] + (arc[j + 9] - arc[j + 3]) * p) * sy,
          (arc[j + 4] + (arc[j + 10] - arc[j + 4]) * p) * sx,
          (arc[j + 5] + (arc[j + 11] - arc[j + 5]) * p) * sy,
          (x - x0) * sx, (ty - y0) * sy);
        if (grouped) {
          const key = row * bands.count + ((i + offset) / run) % bands.count;
          c.drawImage(bands.target, key % across * runWidth, Math.floor(key / across) * stripe,
            runWidth, 31, -runWidth * 2, -56, runWidth * 4, 124);
        } else c.drawImage(atlas, glyph % 17 * 80, Math.floor(glyph / 17) * 124, 80, 124, -40, -56, 80, 124);
      }
    }
    c.resetTransform();
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(atlas, 796 + x0, 780 + y0, w, h, 0, 0, sw, sh);
    c.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = ease(seconds / 1.31);
    ctx.drawImage(sheet, 0, 0, sw, sh, (left + x0) / 4, (top + y0) / 4, w / 4, h / 4);
    ctx.globalAlpha = 1;
  };
}
