import { canvas, clamp, ease, glow, pulse, W, H } from './drawing.js';

// The artwork has seven disconnected pen strokes. The points in each pair
// of contours run clockwise from the same point at equal arc-length steps.
export function signature(score, image, pieces, row) {
  const word = pieces.find(p => p.kind === 'word');
  const hearts = pieces.slice(word.id, word.id + 7);
  const white = canvas(word.w, word.h);
  const ink = white.getContext('2d');
  ink.drawImage(image, 0, 0);
  ink.globalCompositeOperation = 'source-in';
  ink.fillStyle = '#fff';
  ink.fillRect(0, 0, word.w, word.h);
  const firstHeart = Math.min(...hearts.map(p => p.start));
  return { ...score.logo, word, image, white, hearts, row, firstHeart };
}

const revealEnd = 2020;

// Angled shutters cut the white silhouette itself. Until the final sweep
// the rest of the lettering contributes no light, even on an OLED screen.
export function reveal(ctx, logo, year, t) {
  const { word: { x, y, w, h }, white, image } = logo;
  if (t >= revealEnd) {
    ctx.drawImage(image, x, y);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  const slope = { 2024: .78, 2025: -.47, 2026: -.69 }[year];
  function blade(cx, span, opacity, tilt, offset = 0) {
    if (span < .3 || opacity <= 0) return;
    ctx.save();
    const l = cx - span / 2, d = tilt * h / 2;
    ctx.beginPath();
    ctx.moveTo(l - d, 0);
    ctx.lineTo(l + span - d, 0);
    ctx.lineTo(l + span + d, h);
    ctx.lineTo(l + d, h);
    ctx.closePath();
    ctx.clip();
    ctx.globalAlpha = opacity;
    ctx.drawImage(white, offset, 0);
    ctx.restore();
  }
  if (t < 1130) {
    for (const [start, duration, at, width, travel, lean] of [
      [105, 248, .087, .103, 152, 1], [419, 253, .91, .124, -174, 1],
      [754, 261, .434, .091, 105, -1], [801, 237, .69, .073, -105, -1],
    ]) {
      const p = (t - start) / duration;
      if (p <= 0 || p >= 1) continue;
      const peak = ease(p / .12) * (1 - ease((p - .32) / .68));
      const tilt = slope * lean;
      const center = at * w + (p - .5) * travel;
      const span = width * w * (.16 + .84 * peak);
      const sign = Math.sign(travel);
      glow(ctx, center, h * .48, 212, '#b4d6ff', .105 * peak);
      blade(center, span, peak, tilt);
      blade(center - sign * (span / 2 + 14), 4 + 7 * peak, peak * .82, tilt, -sign * 9);
      blade(center + sign * (span / 2 + 17), 2.8, peak, tilt);
      blade(center - sign * (span / 2 + 48), 2.1, peak * .54, tilt);
    }
  } else {
    // One widening cut becomes the whole mark. Colour arrives after white.
    const open = ease((t - 1130) / 495);
    const color = ease((t - 1610) / 410);
    const span = (w + h * Math.abs(slope) + 28) * open;
    if (color) ctx.drawImage(image, 0, 0);
    for (const sign of [-1, 1]) {
      const frontier = (w + span * sign) / 2;
      glow(ctx, frontier, h / 2, 224, '#d5e3ff', pulse(open) * .15);
      blade(frontier + sign * 21, 7, pulse(open), slope);
      blade(frontier + sign * 42, 2.5, .7 * pulse(open), slope);
    }
    blade(w / 2, span, 1 - color, slope);
  }
  ctx.restore();
}

const mix = (a, b, f) => a + (b - a) * f;
const direction = [0, 1, 1, 2, 3, 4, 4];
function morphInk(ctx, a, b, t, sign) {
  // A small travelling lift makes the handoff legible even when two years
  // share a similar orange gradient. The stroke never splits into two images.
  for (let k = 0; k < a.strokes.length; k++) {
    const rank = sign > 0 ? direction[k] : 4 - direction[k];
    const p = clamp((t - .2 - rank * .047) / .505);
    const f = ease(p), crest = pulse(f);
    const x = mix(a.word.x, b.word.x, f);
    const y = mix(a.word.y, b.word.y, f);
    const h = mix(a.word.h, b.word.h, f);
    const shade = ctx.createLinearGradient(0, y, 0, y + h);
    for (let j = 0; j < a.colors.length; j++) {
      const rgb = a.colors[j].map((v, i) => Math.round(mix(mix(v, b.colors[j][i], f), 255, crest * .29)));
      shade.addColorStop(j / (a.colors.length - 1), 'rgb(' + rgb.join(',') + ')');
    }
    const start = a.strokes[k], end = b.strokes[k];
    ctx.beginPath();
    for (let j = 0; j < start.length; j += 2) {
      const v = mix(start[j + 1], end[j + 1], f);
      const dx = sign * (v / h - .35) * 18 * crest;
      const dy = -crest * (22 - v * .061);
      ctx.lineTo(x + mix(start[j], end[j], f) + dx, y + v + dy);
    }
    ctx.closePath();
    ctx.fillStyle = shade;
    ctx.fill();
  }
}

function heart(ctx, logo, i, x, y, w, h, alpha) {
  if (!logo.row || alpha <= 0) return;
  const p = logo.hearts[i];
  ctx.globalAlpha = alpha;
  ctx.drawImage(logo.row, i * 64, 0, p.w, p.h, x - w / 2, y - h / 2, w, h);
}

// The original cues set each year's order. Start the first heart as the
// lettering finishes changing colour, and leave the row intact on morphs.
export function flyHearts(ctx, logo, t) {
  if (t < revealEnd) return;
  const elapsed = t - revealEnd + logo.firstHeart;
  logo.hearts.forEach((p, i) => {
    const age = elapsed - p.start;
    if (age <= 0) return;
    const x = p.x + p.w / 2, y = p.y + p.h / 2;
    if (age >= p.duration + 170) {
      heart(ctx, logo, i, x, y, p.w, p.h, 1);
      return;
    }

    // Fan in from beyond the top edge. Brake smoothly on approach, then
    // compress on contact and spring back to the exact printed silhouette.
    const u = clamp(age / p.duration);
    const travel = u * (.8 + u * (1.4 - 1.2 * u));
    const fan = (i - 3) / 3;
    const air = pulse(u) ** 2;
    const land = pulse((age - p.duration + 150) / 320) ** 2;
    const dx = fan * (110 * (1 - ease(u)) - 10 * air);
    const cy = mix(-p.h * .8, y, travel) + p.h * .1 * land;
    const scale = .78 + .22 * travel;
    ctx.save();
    ctx.translate(x + dx, cy);
    ctx.rotate(-fan * (.3 * (1 - travel) + .12 * air));
    glow(ctx, 0, 0, p.w, '#ffae51', .28 * air + .14 * land);
    heart(ctx, logo, i, 0, 0, p.w * scale * (1 + .07 * land),
      p.h * scale * (1 + .07 * air - .075 * land), 1);
    ctx.restore();
  });
}

export function morph(ctx, from, next, t, year, atmosphere) {
  const a = from.logo || next;
  const sign = Math.sign(year - from.year);
  const fade = ease(t / .36);
  ctx.save();
  ctx.fillStyle = '#0b0b0e';
  ctx.fillRect(0, 0, W, H);
  if (fade < 1) {
    ctx.globalAlpha = 1 - fade;
    ctx.drawImage(from.frame, 0, 0, W, H);
  }
  const held = from.settled && from.logo ? 1 : fade;
  if (t > .72) {
    ctx.globalAlpha = 1;
    atmosphere(ctx, 1190 + 450 * ease((t - .72) / .28), year);
  }
  const into = ease((t - .135) / .1), out = ease((t - .90) / .10);
  if (into < 1) {
    ctx.globalAlpha = held;
    ctx.drawImage(a.image, a.word.x, a.word.y);
  }
  if (into && out < 1) {
    ctx.globalAlpha = held * into;
    morphInk(ctx, a, next, t, sign);
  }
  if (out > 0) {
    ctx.globalAlpha = out;
    ctx.drawImage(next.image, next.word.x, next.word.y);
  }
  for (let i = 0; i < 7; i++) {
    const u = a.hearts[i], v = next.hearts[i];
    const f = ease((t - .19 - (sign > 0 ? i : 6 - i) * .04) / .49);
    const arc = pulse(f);
    const x = mix(u.x + u.w / 2, v.x + v.w / 2, f) + (i - 3) * arc * 4;
    const y = mix(u.y + u.h / 2, v.y + v.h / 2, f) - arc * 27;
    const w = mix(u.w, v.w, f) * (1 + arc * .1);
    const h = mix(u.h, v.h, f) * (1 - arc * .06);
    heart(ctx, a, i, x, y, w, h, held * (1 - ease((f - .82) / .18)));
    heart(ctx, next, i, x, y, w, h, held * f);
    glow(ctx, x, y, w * .95, '#fff2db', .26 * arc * arc);
  }
  ctx.restore();
}

export function drawLogo(ctx, logo, t) {
  ctx.drawImage(logo.image, logo.word.x, logo.word.y);
  logo.hearts.forEach((p, i) => {
    // The small ripple begins only once the whole mark is in colour.
    const beat = 1 + .12 * pulse((t - p.start - 340) / 340);
    heart(ctx, logo, i, p.x + p.w / 2, p.y + p.h / 2, p.w * beat, p.h * beat, 1);
  });
}
