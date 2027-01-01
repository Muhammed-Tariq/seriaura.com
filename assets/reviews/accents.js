import { canvas, clamp, ease, glow } from './drawing.js';

// Derive the halo from this year's actual letter contours once. A broad band
// of light travels over the rim without shifting or blurring the type itself.
export function wordLight(image, pieces, colors) {
  const [x, y, w, h] = pieces.find(p => p[6] === 'word');
  const pad = 56;
  // This is only soft spill light. Keep the sharp original at full size.
  const edge = canvas(Math.ceil(w / 2) + pad, Math.ceil(h / 2) + pad);
  const c = edge.getContext('2d');
  c.shadowColor = 'white';
  c.scale(.5, .5);
  for (const blur of [29, 14, 4.5]) {
    c.shadowBlur = blur;
    c.drawImage(image, pad, pad);
  }
  c.shadowBlur = 0;
  c.globalCompositeOperation = 'destination-out';
  // Keep a faint reflection on the print inside the brighter outer rim.
  c.globalAlpha = .73;
  c.drawImage(image, pad, pad);

  const band = canvas(edge.width, edge.height);
  const b = band.getContext('2d');
  const [r,g,blue] = colors[2];
  const hot = blue > r ? '#a6caff' : '#ffe696';
  const bright = blue > r ? '#6870ff' : '#ff7618';
  return function illuminate(ctx, t) {
    if (t < 1530) return;
    const phase = (t - 1530) * .00053;
    const focus = edge.width * (.5 - .53 * Math.cos(phase));
    const slant = Math.sin(phase * .74) * 62;
    const sweep = b.createLinearGradient(focus - 195, 0, focus + 195, slant);
    const dim = 'rgba(' + [r,g,blue,.13].join(',') + ')';
    sweep.addColorStop(0, dim);
    sweep.addColorStop(.32, bright);
    sweep.addColorStop(.5, hot);
    sweep.addColorStop(.68, bright);
    sweep.addColorStop(1, dim);
    b.globalCompositeOperation = 'copy';
    b.drawImage(edge, 0, 0);
    b.globalCompositeOperation = 'source-in';
    b.fillStyle = sweep;
    b.fillRect(0, 0, band.width, band.height);
    ctx.globalAlpha = ease((t - 1530) / 680) * (.42 + .05 * Math.sin(phase * 3.1));
    ctx.drawImage(band, x - pad, y - pad, 2 * band.width, 2 * band.height);
    ctx.globalAlpha = 1;
  };
}

const ice = ['#40a5ff00', '#62caffde', '#efffff', '#52baff'];
const amber = ['#ff840000', '#ffb22ade', '#fff6ba', '#ffa52b'];
const mint = ['#28faba00', '#5dffbbde', '#effff6', '#30fbb4'];
const figures = [
  // Print bounds, mask origin, entrance, time per pass, direction and ink.
  [1040, 38, 205, 76, 80, 16, 4260, 3140, 1, ice],
  [1000, 153, 269, 77, 0, 246, 4660, 3660, -1, amber],
  [1040, 268, 212, 77, 80, 476, 5020, 3370, 1, ice],
  [1498, 363, 143, 42, 0, 640, 5590, 3020, -1, amber],
  [1373, 741, 56, 42, 286, 640, 8040, 2380, 1, mint],
  [1776, 392, 44, 21, 420, 640, 6770, 2430, 1, ice],
  [1754, 479, 65, 22, 516, 640, 6976, 2810, -1, ice],
  [1815, 485, 47, 20, 656, 640, 7022, 2610, 1, ice],
];

export function figureLight(ctx, band, lights, t, inView) {
  const c = band.getContext('2d');
  for (const [x,y,w,h,sx,sy,start,travel,direction,colors] of figures) {
    if (t <= start || !inView(x, y, w, h)) continue;
    const [edge, middle, core, halo] = colors;
    const center = .5 - direction * .47 * Math.cos(Math.PI * (t - start) / travel);
    const width = 2 * w, height = 2 * h;
    const u = center * width;
    const intensity = ease((t - start) / 460);
    const size = Math.min(1, w / 184, h / 67);
    c.globalCompositeOperation = 'copy';
    c.drawImage(lights, sx, sy, width, height, 0, 0, width, height);
    c.globalCompositeOperation = 'source-in';
    const wash = c.createLinearGradient(u - 122 * size, 0, u + 148 * size, 46 * size);
    wash.addColorStop(0, edge);
    wash.addColorStop(.32, middle);
    wash.addColorStop(.5, core);
    wash.addColorStop(.68, middle);
    wash.addColorStop(1, edge);
    c.fillStyle = wash;
    c.fillRect(0, 0, width, height);
    // Small figures sit next to fine type. Only light their printed contours.
    if (w > 100) glow(ctx, x + u / 2, y + h / 2, 51 * size, halo, intensity * .26, 'source-over');
    ctx.globalAlpha = intensity * .79;
    ctx.drawImage(band, 0, 0, width, height, x, y, w, h);
    ctx.globalAlpha = 1;
  }
}

// Zephyrus Flow. The 70 narrow slots are parallel to the lid edge, not the
// diagonal recess. Two pulses move inwards, breathe, then split apart.
export function slash(ctx, t) {
  if (t < 4820) return;
  const elapsed = t - 4820;
  const on = ease(elapsed / 220);
  const ms = elapsed % 1370;
  const enter = ease((ms - 112) / 260);
  const exit = ease((ms - 640) / 372);
  const center = .94 * (1 - enter) + 1.22 * exit;
  const width = .31 + .56 * enter * (1 - exit);
  const level = ease(ms / 88) * (1 - ease((ms - 920) / 187));
  ctx.save();
  ctx.scale(.25, .25);
  // Basis vectors follow the lid and the strip, in original print pixels.
  ctx.transform(1, -.136, 2.674, 1.07, 3782.5, 718.1);
  const metal = ctx.createLinearGradient(0, 0, 0, 70);
  metal.addColorStop(0, '#292b30');
  metal.addColorStop(.31, '#54565a');
  metal.addColorStop(.49, '#282b32');
  metal.addColorStop(1, '#101015');
  ctx.globalAlpha = on * .94;
  ctx.fillStyle = metal;
  ctx.fillRect(-3.32, 0, 6.64, 70);
  if (level > 0) {
    const light = ctx.createLinearGradient(0, 0, 0, 70);
    const slots = [];
    for (let i = 0; i < 70; i++) {
      const s = (i + .5) / 70;
      const distance = Math.abs(Math.abs(s * 2 - 1) - center);
      const value = level * ease(1.32 - distance / width * 1.23);
      slots.push(value);
      if (i % 3 === 0) light.addColorStop(s, 'rgba(214,235,255,' + value + ')');
    }
    ctx.fillStyle = light;
    for (const [span, opacity] of [[17, .08], [10.2, .18], [5.4, .5]]) {
      ctx.globalAlpha = on * opacity;
      ctx.fillRect(-span / 2, .27, span, 69.46);
    }
    ctx.fillStyle = '#fff';
    for (let i = 0; i < slots.length; i++) {
      ctx.globalAlpha = on * slots[i];
      ctx.fillRect(-2.45, i + .31, 4.9, .38);
    }
  }
  ctx.restore();
}

// The 52 cut-outs share the printed heading, ticks and spiral. Larger notes
// drift in front of the dimmer handwriting, with no two pieces in lockstep.
const planes = [
  // Rate, rise, sideways travel, tilt (radians)
  [.46, 8, 4, .014],
  [.72, 10.5, 5.2, .019],
  [1, 13, 6.6, .024],
];

export function floatCards(ctx, sheet, cards, t, inView) {
  if (t <= 5610) return;
  const age = t - 5610;
  ctx.save();
  ctx.scale(.25, .25);
  ctx.translate(2240, 1072);
  ctx.drawImage(sheet, 0, 0, 960, 888, 0, 0, 960, 888);
  for (let i = 0; i < cards.length; i++) {
    const [x, y, w, h, u, v, depth] = cards[i];
    // Allow an extra 20 print pixels on each side for lift and rotation.
    if (!inView(x / 4 - 5, y / 4 - 5, w / 4 + 10, h / 4 + 10)) continue;
    const [rate, rise, drift, tilt] = planes[depth];
    const p = age * (.00087 + (i % 5) * .000077) * rate + i * 2.31;
    const lift = ease((age - (i % 13) * 41) / 1540);
    const dx = drift * Math.sin(.77 * p + i) * lift;
    const dy = rise * (.92 + .13 * Math.cos(i * 1.3)) * Math.cos(p) * lift;
    ctx.save();
    ctx.translate(x - 2240 + w / 2 + dx, y - 1072 + h / 2 + dy);
    ctx.rotate(tilt * Math.sin(p + .39) * lift);
    ctx.drawImage(sheet, u, v, w, h, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  ctx.drawImage(sheet, 0, 888, 960, 888, 0, 0, 960, 888);
  ctx.restore();
}
