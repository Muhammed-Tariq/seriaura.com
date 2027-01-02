// Regenerate after updating an 8K print. These optional zoom tiles are
// prepared offline from the final, already censored artwork. Source layers
// and better photos are always painted above them. No new text is generated.
const sharp = require('sharp');
const path = require('node:path');
const fs = require('node:fs');
const { abs, max, min, round } = Math;
const clamp = (v, lo, hi) => max(lo, min(hi, v));
const weights = [
  [-.0703125, .8671875, .2265625, -.0234375],
  [-.0234375, .2265625, .8671875, -.0703125],
];
const kernels = [];
for (const y of weights) for (const x of weights) {
  kernels.push(y.flatMap(t => x.map(u => t * u)));
}

// A bounded cubic filter preserves very thin strokes. Across a diagonal,
// give extra weight to samples on the same side of the edge. Use one
// luminance-derived direction for all three colour channels.
function magnify(rgb, width, height) {
  const w = width + 6, h = height + 6;
  const luma = new Float32Array(w * h);
  const source = new Float32Array(w * h * 3);
  const pixels = Buffer.alloc(width * height * 12);
  for (let y = 0; y < h; y++) {
    const row = clamp(y - 3, 0, height - 1) * width;
    for (let x = 0; x < w; x++) {
      const i = (row + clamp(x - 3, 0, width - 1)) * 3;
      const p = y * w + x;
      luma[p] = rgb[i] * .28 + rgb[i + 1] * .6 + rgb[i + 2] * .12;
      source[p*3] = rgb[i];
      source[p*3+1] = rgb[i+1];
      source[p*3+2] = rgb[i+2];
    }
  }
  for (let p = w + 1; p < w * (h - 1) - 1; p++) {
    const m = luma[p];
    const v = luma[p-w], u = luma[p+w], a = luma[p-1], b = luma[p+1];
    const soft = (2 * (v+u+a+b) + luma[p-w-1] + luma[p-w+1] + luma[p+w-1] + luma[p+w+1]) / 12;
    const grad = max(v,u,a,b,m) - min(v,u,a,b,m);
    const lift = clamp((m - soft) * .33, -8, 8) * min(1, grad / 15);
    for (let j = 0; j < 3; j++) source[p*3+j] = clamp(source[p*3+j] + lift, 0, 255);
  }
  const row = w * 3;
  const block = new Float32Array(16);
  for (let y = -1; y < height; y++) for (let x = -1; x < width; x++) {
    const p = (y + 3) * w + x + 3;
    const s = abs(luma[p] - luma[p+w+1]) * 2 +
      abs(luma[p-w] - luma[p+1]) + abs(luma[p-1] - luma[p+w]) +
      abs(luma[p+1] - luma[p+w+2]) + abs(luma[p+w] - luma[p+2*w+1]);
    const t = abs(luma[p+1] - luma[p+w]) * 2 +
      abs(luma[p-w+1] - luma[p]) + abs(luma[p+2] - luma[p+1+w]) +
      abs(luma[p] - luma[p+w-1]) + abs(luma[p+w+1] - luma[p+2*w]);
    const direction = (t - s) / (s + t + 16);
    for (let j = 0; j < 3; j++) {
      const o = p * 3 + j;
      for (let m = 0; m < 4; m++) {
        const q = o + (m-1)*row;
        block[m*4] = source[q-3]; block[m*4+1] = source[q];
        block[m*4+2] = source[q+3]; block[m*4+3] = source[q+6];
      }
      const a = block[5], b = block[6], c = block[9], d = block[10];
      const lo = max(0, min(a,b,c,d) - 1.5);
      const hi = min(255, max(a,b,c,d) + 1.5);
      const bend = .72 * direction * (a + d - b - c) / 16;
      for (let sample = 0; sample < 4; sample++) {
        const u = 2*x + 1 + (sample & 1), v = 2*y + 1 + (sample >> 1);
        if (u < 0 || u >= width * 2 || v < 0 || v >= height * 2) continue;
        const k = kernels[sample];
        let result = 0;
        for (let i = 0; i < 16; i++) result += block[i] * k[i];
        const along = (sample === 0 || sample === 3) === (direction > 0);
        const dst = (v * width * 2 + u) * 3 + j;
        pixels[dst] = round(clamp(result + bend * (along ? 3 : 1), lo, hi));
      }
    }
  }
  return pixels;
}

const step = 480;
const overlap = 4;

// Leave the print's existing redactions alone, even when the zoomed
// overlay spans the protected area. Fade the overlay just outside it.
const protectedAreas = {
  2024: [[5553, 3112, 5623, 3149]],
  2025: [[3942, 4026, 4305, 4170], [4397, 4087, 4749, 4193]],
  2026: [
    [2124, 2988, 2355, 3174], [4090, 3562, 4158, 3636],
    // Keep the avatar mosaics and the text redactions inside Collage-ception.
    // Every delivery tier must fall back to the censored print in these areas.
    [2577, 3039, 2608, 3072],
    [2635, 3039, 2671, 3052], [3007, 3033, 3038, 3065],
    [3040, 3019, 3058, 3037], [3063, 3023, 3109, 3050],
    [3753, 3143, 3789, 3157], [3778, 3172, 3834, 3187],
    [3658, 4118, 3696, 4132], [3453, 4126, 3485, 4159],
    [2891, 3221, 2905, 3235], [2915, 3223, 2933, 3230],
    [3071, 3219, 3116, 3241], [3367, 3261, 3386, 3270],
    [3379, 3275, 3406, 3283], [3543, 3997, 3558, 4005],
    [3469, 4001, 3482, 4016],
  ],
};

function image(data, year, x, y, w, h) {
  const rects = protectedAreas[year].filter(([x0, y0, x1, y1]) =>
    x < x1 + 6 && x+w > x0 - 6 && y < y1 + 6 && y+h > y0 - 6);
  // The 2026 desk photo stays at print resolution. Match its 7.5° tilt
  // so the neighbouring photos can still sharpen right up to its edges.
  const desk = year === 2026 && x < 5670 && x+w > 5464 && y < 3471 && y+h > 3333;
  const raw = {width:w*2, height:h*2, channels:3};
  if (!rects.length && !desk) return sharp(data, {raw});
  const rgba = Buffer.alloc(16*w*h);
  for (let v = 0; v < h*2; v++) for (let u = 0; u < w*2; u++) {
    const X = x + (u+.5)/2, Y = y + (v+.5)/2;
    let fade = 1;
    if (desk) {
      const dx = X - 5566.97, dy = Y - 3402.11;
      const distance = max(abs(dx*.991445 + dy*.130526) - 90.30,
                           abs(dy*.991445 - dx*.130526) - 50.88);
      fade = clamp((distance-1)/5, 0, 1);
    }
    for (const [l,t,r,b] of rects) {
      const distance = max(l-X, X-r, t-Y, Y-b);
      fade = min(fade, clamp((distance-1)/5, 0, 1));
    }
    if (!fade) continue;
    const n = u+v*w*2;
    rgba[n*4] = data[n*3];
    rgba[n*4+1] = data[n*3+1];
    rgba[n*4+2] = data[n*3+2];
    rgba[n*4+3] = round(fade*255);
  }
  return sharp(rgba, {raw:{...raw,channels:4}});
}

async function writeLens(folder) {
  const year = Number(path.basename(folder));
  const { data, info: {width, height, channels} } = await sharp(path.join(folder, 'review.png'))
    .removeAlpha().raw().toBuffer({resolveWithObject:true});
  if (channels !== 3 || !protectedAreas[year]) throw Error('Unknown print ' + folder);
  const dest = path.join(folder, 'lens');
  fs.mkdirSync(dest, {recursive:true});
  for (let top = 0; top < height; top += step) {
    const parts = [];
    for (let left = 0; left < width; left += step) {
      const x = max(0, left - overlap), y = max(0, top - overlap);
      const w = min(width, left + step + overlap) - x, h = min(height, top + step + overlap) - y;
      const src = Buffer.alloc(w * h * 3);
      for (let j = 0; j < h; j++) {
        const i = ((y+j)*width+x)*3;
        data.copy(src, j*w*3, i, i+w*3);
      }
      const name = left/step + '-' + top/step + '.webp';
      parts.push(image(magnify(src, w, h), year, x, y, w, h)
        .webp({quality:94, alphaQuality:100, smartSubsample:true, effort:4}).toFile(path.join(dest,name)));
    }
    await Promise.all(parts);
  }
}

module.exports = { writeLens, magnify, protectedAreas, step, overlap };
