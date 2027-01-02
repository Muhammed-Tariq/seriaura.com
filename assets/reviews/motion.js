import { W, H, canvas, ease, glow, pulse } from './drawing.js';
import { signature, reveal, flyHearts, morph, drawLogo } from './logo.js';
import { raster } from './sources.js';

export async function load(url, bitmap = false, signal) {
  const src = raster(url);
  // A decoded <img> can still need a full software decode on its first
  // canvas read. Prepare the larger moving textures ahead of their cues.
  if (bitmap && typeof createImageBitmap === 'function') {
    try {
      const response = await fetch(src, { signal });
      if (response.ok) return await createImageBitmap(await response.blob());
    } catch (error) {
      if (signal?.aborted) throw error;
      // Older browsers can display WebP without supporting it in ImageBitmap.
    }
  }
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

// Foreground colours always come from the finished print, with the private
// parts of each layer still covered. Each pixel of cuts.webp holds a
// 16-bit piece number in R + 256 * G.
// Pack once on load so even the small overlapping items can move separately.
// This avoids requesting hundreds of individual files or embedding a video.
async function cutPrint(print, cuts, pieces, fills, cancelled) {
  const sheet = canvas();
  const read = sheet.getContext('2d', { willReadFrequently: true });
  function pixels(image) {
    read.drawImage(image, 0, 0, W, H);
    return read.getImageData(0, 0, W, H).data;
  }
  const labels = pixels(cuts);
  // A cleaned-up opening plate is already at the working resolution.
  const source = print instanceof HTMLCanvasElement
    ? print.getContext('2d').getImageData(0, 0, W, H).data : pixels(print);
  const offsets = new Int32Array(pieces.length + 1);
  let x = 0, y = 0, bottom = 0;
  for (const item of [...pieces].sort((a, b) => b.h - a.h)) {
    if (x + item.w > W) { x = 0; y = bottom + 2; }
    item.sx = x;
    item.sy = y;
    offsets[item.id] = (y - item.y) * W + x - item.x;
    bottom = Math.max(bottom, y + item.h);
    x += item.w + 2;
  }
  const atlas = canvas(W, bottom);
  const ctx = atlas.getContext('2d');
  const packed = ctx.createImageData(W, bottom);
  const dest = new Uint32Array(packed.data.buffer);
  const colors = new Uint32Array(source.buffer);
  // Let the opening flashes paint between batches on slower phones. A year
  // switch can also discard this work immediately instead of queuing behind it.
  let slice = performance.now();
  for (let i = 0; i < colors.length; i++) {
    if ((i & 65535) === 0 && performance.now() - slice > 7) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (cancelled()) return;
      slice = performance.now();
    }
    const id = labels[4 * i] + 256 * labels[4 * i + 1];
    if (id) dest[i + offsets[id]] = colors[i];
    // B references a paper colour sampled from the visible edge of a card.
    // It closes the gap before a later sticker or line of text arrives.
    const back = labels[4 * i + 2];
    if (back) {
      const [card, r, g, b] = fills[back - 1];
      const j = 4 * (i + offsets[card]);
      packed.data[j] = r;
      packed.data[j + 1] = g;
      packed.data[j + 2] = b;
      packed.data[j + 3] = 255;
    }
  }
  ctx.putImageData(packed, 0, 0);
  sheet.width = 0;
  return atlas;
}

function paintPiece(ctx, atlas, p, t) {
  const { x, y, w, h, sx, sy, kind, id } = p;
  const q = (1 - t) ** 3;
  const direction = Math.sin(id * 47.1);
  let dx = 0, dy = 0, angle = 0, size = 1, across = 1, width = w, height = h;
  let opacity = ease(t * 2.35);
  const spring = Math.exp(-6 * t) * Math.cos(9.3 * t) * (1 - t);
  switch (kind) {
    case 'frameTop':
    case 'frameSide':
    case 'frameBase': {
      // Write the border as one continuous line from the middle of the top.
      // The cutouts where the record sleeves overlap remain transparent.
      const side = kind === 'frameSide';
      const top = kind === 'frameTop';
      const f = top ? t * t * (2 - t) : side ? t : 1 - (1 - t) ** 2;
      const lead = (side ? h : w / 2) * f;
      const draw = (u, v, a, b, reverse) => {
        if (a <= 0 || b <= 0) return;
        ctx.drawImage(atlas, sx + u, sy + v, a, b, x + u, y + v, a, b);
        const tip = x + u + (reverse ? 0 : a);
        const sheen = side ? ctx.createLinearGradient(0, y + b - 116, 0, y + b)
          : ctx.createLinearGradient(tip + (reverse ? 142 : -142), 0, tip, 0);
        sheen.addColorStop(0, 'rgba(255,246,233,0)');
        sheen.addColorStop(.94, 'rgba(255,246,233,.17)');
        sheen.addColorStop(1, 'rgba(255,246,233,.54)');
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 10, (1 - t) * 14);
        ctx.fillStyle = sheen;
        ctx.fillRect(x + u, y + v, a, b);
        ctx.restore();
      };
      if (side) draw(0, 0, w, lead);
      else {
        draw(top ? w / 2 - lead : 0, 0, lead, h, top);
        draw(top ? w / 2 : w - lead, 0, lead, h, !top);
      }
      return;
    }
    case 'sheet':
      dy = 36 * q;
      angle = -.078 * q;
      size = 1 - .73 * q;
      break;
    case 'mini':
      size = 1 - .72 * spring;
      dx = (765 - x - w / 2) * .32 * q;
      dy = (910 - y - h / 2) * .32 * q;
      break;
    case 'lens':
      // Each enlarged message grows out of its actual thumbnail while its
      // original red leader lines extend from the small box to the large one.
      dx = (p.anchorX - x - w / 2) * q;
      dy = (p.anchorY - y - h / 2) * q - 8 * pulse(t) * (1 - t);
      size = 1 - .67 * spring;
      angle = direction * .085 * q;
      break;
    case 'trail':
      glow(ctx, x + w / 2, y + h / 2, 38, '#ff9b32', .32 * pulse(t));
      glow(ctx, x + w / 2, y + h / 2, 9, '#fffbcf', .83 * pulse(t));
      opacity = ease(t);
      break;
    case 'ink':
    case 'light':
      opacity = ease(t);
      break;
    case 'write':
      width *= ease(t);
      break;
    case 'type':
      height *= ease(t);
      break;
    case 'beat':
      size = 1 - .84 * spring;
      dy = 10 * q;
      break;
    case 'clock':
      height *= 1 - q;
      dy = -h * q;
      break;
    case 'spin':
      size = 1 - .86 * spring;
      angle = -1.5 * q;
      break;
    case 'bowl':
      dx = -145 * q;
      angle = -3.7 * q;
      dy = -Math.abs(spring) * 55;
      break;
    case 'peek':
      dy = -h * .7 * q;
      angle = -.24 * spring;
      break;
    case 'chat':
      dx = (x < W / 2 ? -1 : 1) * 74 * q;
      dy = 13 * q;
      size = 1 - .15 * spring;
      break;
    case 'stamp':
      size = 1 + .6 * spring;
      angle = .14 * spring;
      break;
    case 'train':
      // Follow the tilt of the tracks and ease the cab to a stop.
      dx = 136 * q - 2 * pulse(t);
      dy = -39 * q + .7 * pulse(t * 1.45);
      angle = -.055 * q;
      break;
    case 'flight':
      // Bank the little plane into the space below the train.
      dx = -44 * q + 6 * pulse(t);
      dy = 98 * q - 4 * pulse(t);
      angle = .48 * q - .14 * pulse(t);
      size = 1 - .34 * spring;
      break;
    case 'meteor':
      dx = -144 * q;
      dy = -86 * q;
      angle = direction * .14 * q;
      break;
    case 'drift':
      dx = (W / 2 - x - w / 2) * .16 * q;
      dy = 135 * q;
      angle = direction * .34 * q;
      size = 1 - .25 * q;
      break;
    case 'fall':
      dy = -122 * q;
      dx = 71 * q;
      angle = .2 * direction * q;
      size = 1 - .2 * spring;
      break;
    case 'bloom':
      dx = (W * .51 - x - w / 2) * .32 * q;
      dy = (H * .58 - y - h / 2) * .35 * q;
      size = 1 - .65 * q;
      angle = direction * .28 * q;
      break;
    case 'paper':
      dy = h * .68 * q;
      angle = .32 * direction * q;
      size = 1 - .18 * q;
      break;
    case 'flip':
      across = 1 - .94 * spring;
      dy = -32 * q;
      angle = .1 * q;
      break;
    case 'rise':
      dy = 45 * q;
      size = 1 - .2 * q;
      break;
    default:
      angle = direction * .26 * q;
      dx = direction * 27 * q;
      dy = (y < H / 2 ? -39 : 39) * q;
      size = 1 + .22 * spring;
  }
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x + w / 2 + dx, y + h / 2 + dy);
  ctx.rotate(angle);
  ctx.scale(size * across, size);
  ctx.drawImage(atlas, sx, sy, width, height, -w / 2, -h / 2, width, height);
  ctx.restore();
}

function atmosphere(ctx, t, year) {
  const color = year === 2024 ? '#62caff' : year === 2025 ? '#ff99b2' : '#ff813e';
  const light = pulse((t - 1190) / 1770);
  glow(ctx, 960, 562, 770, color, light * .19);
  if (year === 2026) glow(ctx, 1614, 272, 232, '#ffcb70', pulse((t - 4440) / 1670) * .74);
  if (year === 2025) glow(ctx, 996, 652, 592, '#ffd7b6', pulse((t - 1550) / 2360) * .61);
  if (t > 5400) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  for (let i = 1; i <= 64; i++) {
    const p = (t - 1350 - (i * 433 % 2800)) / 1220;
    if (p <= 0 || p >= 1) continue;
    const theta = i * 2.4;
    const radius = 305 + i * 49 % 770;
    let dx = Math.cos(theta), dy = Math.sin(theta);
    let x = 960 + dx * radius * (.63 + p * .54);
    let y = 580 + dy * radius * (.47 + p * .46);
    if (year === 2024) {
      dx = -.49;
      dy = .87;
      x = i * 701 % W + (p - .5) * dx * 610;
      y = i * 217 % H + (p - .5) * dy * 610;
    }
    ctx.globalAlpha = pulse(p) ** 2 * .72;
    const length = 3 + i % 9 * (year === 2026 ? 2 : 5);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - dx * length, y - dy * length);
    ctx.stroke();
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
}

// Freeze the previous composition before changing any image URLs. Keep
// painting it until the next score is ready, including on slow connections.
export function capture(surface, logo, year) {
  const frame = canvas();
  const ctx = frame.getContext('2d');
  const opening = surface.querySelector('.opening');
  const view = opening || surface.querySelector('#print');
  if (!(view instanceof HTMLImageElement) || view.naturalWidth) ctx.drawImage(view, 0, 0, W, H);
  const ambient = surface.querySelector('.ambient');
  if (ambient) ctx.drawImage(ambient, 0, 0, W, H);
  return { frame, logo, year, settled: !opening };
}

const handoff = 1250;
const resumeAt = 1640;
export function playIntro({ surface, print, year, folder, score, from, effects, onLogo, onProgress, onFinish }) {
  const frame = canvas();
  frame.className = 'opening';
  frame.setAttribute('aria-hidden', 'true');
  surface.append(frame);
  const ctx = frame.getContext('2d', { alpha: false });
  if (from) ctx.drawImage(from.frame, 0, 0);
  const settled = canvas();
  const still = settled.getContext('2d');
  let raf, stopped = false, atlas, sky, paper, ready = false;
  let timeout = setTimeout(stop, 14500);
  function stop(silent = false) {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(raf);
    clearTimeout(timeout);
    frame.remove();
    frame.width = settled.width = 0;
    if (atlas) atlas.width = 0;
    if (paper && paper !== print) paper.width = 0;
    if (from) from.frame.width = 0;
    if (!silent) onFinish();
  }

  // Prepare the lettering and the separate heart sprites independently
  // of the larger print and cutout map.
  const brand = Promise.all([
    score, effects?.word ?? load(folder + 'wordmark.webp'), load(folder + 'hearts.webp'),
  ]).then(([data, image, row]) => {
    const items = data.pieces.map(([x,y,w,h,start,duration,kind,anchorX,anchorY], i) =>
      ({ id: i + 1, x, y, w, h, start, duration, kind, anchorX, anchorY }));
    const logo = signature(data, image, items, row);
    if (!stopped) onLogo(logo);
    return { ...data, items, logo };
  });
  Promise.all([brand, load(folder + 'cuts.webp'), load(folder + 'sky.webp'), effects?.first ?? print.decode()])
    .then(async ([{ items, fills }, cuts, background]) => {
      if (stopped) return;
      sky = background;
      paper = effects?.paper() || print;
      atlas = await cutPrint(paper, cuts, items, fills, () => stopped);
      if (stopped) return;
      ready = true;
      clearTimeout(timeout);
      timeout = 0;
      effects?.ready.then(ok => { if (!ok) stop(); });
    }).catch(() => stop());

  brand.then(({ duration, items, logo }) => {
    if (stopped) return;
    const queue = items.filter(p => p !== logo.word && !logo.hearts.includes(p))
      .sort((a, b) => a.start - b.start);
    let elapsed = 0, last = 0, index = 0, previous = -1;
    const active = new Set();
    const offset = from ? resumeAt - handoff : 0;
    function draw(now) {
      if (stopped) return;
      if (last && !document.hidden) elapsed += Math.max(0, Math.min(now - last, elapsed < resumeAt ? 45 : 75));
      last = now;
      if (!ready) elapsed = Math.min(elapsed, from ? 0 : resumeAt);
      else if (effects) elapsed = Math.min(elapsed, effects.through - offset);
      const t = elapsed + offset;
      // A slow connection can hold the playhead at the next artwork cue.
      // Keep that frame intact instead of repainting it every refresh.
      if (t === previous) {
        // Time out an individual stalled batch, never the combined time
        // spent playing the opening and downloading on a slow connection.
        if (!timeout && ready && t === effects?.through) timeout = setTimeout(stop, 14500);
        raf = requestAnimationFrame(draw);
        return;
      }
      if (ready && timeout) {
        clearTimeout(timeout);
        timeout = 0;
      }
      previous = t;
      if (t >= duration) return stop();
      onProgress(elapsed / (duration - offset));
      if (from && elapsed < handoff) {
        if (ready) morph(ctx, from, logo, elapsed / handoff, year, atmosphere);
        raf = requestAnimationFrame(draw);
        return;
      }
      ctx.fillStyle = '#0b0b0e';
      ctx.fillRect(0, 0, W, H);
      if (ready && t > 1620) {
        const firstLight = ease((t - 1620) / 1370);
        ctx.globalAlpha = firstLight * (.57 + .43 * ease((t - 2950) / (duration - 3400)));
        ctx.drawImage(sky, 0, 0, W, H);
        ctx.globalAlpha = 1;
      }
      atmosphere(ctx, t, year);
      if (from) drawLogo(ctx, logo, t);
      else reveal(ctx, logo, year, t);
      if (ready) {
        while (index < queue.length && queue[index].start <= t) active.add(queue[index++]);
        // Bake each finished piece once, including hundreds of little pen strokes.
        for (const p of active) {
          if (p.start + p.duration > t) continue;
          still.drawImage(atlas, p.sx, p.sy, p.w, p.h, p.x, p.y, p.w, p.h);
          active.delete(p);
        }
        ctx.drawImage(settled, 0, 0);
        for (const p of active) paintPiece(ctx, atlas, p, (t - p.start) / p.duration);
        // The flying hearts pass in front of the border and incoming photos.
        if (!from) flyHearts(ctx, logo, t);
        // Bring the remaining subpixel edges and shadows up in place.
        if (t > duration - 520) {
          ctx.globalAlpha = ease((t - duration + 520) / 460);
          ctx.drawImage(paper, 0, 0, W, H);
          ctx.globalAlpha = 1;
        }
        effects?.draw(ctx, t, true);
      }
      raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
  }).catch(() => stop());
  return stop;
}

