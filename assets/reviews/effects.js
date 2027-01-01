import { W, H, canvas, ease, glow } from './drawing.js';
import { wordLight, figureLight, slash, floatCards } from './accents.js';
import { oxford, mockfish } from './insets.js';
import { albumFlow } from './albums.js';
import { flexOutlines } from './contours.js';
import { ribbons } from './ribbons.js';

// Pixel-registered windows into the artwork at 7680 × 4320. The quiet
// plate has 8 px between patches to prevent colour bleeding at deep zoom.
const marks = [
  // Left, top, width, height, sheet X/Y, cue and whether to use the cross rhythm.
  [3616, 984, 240, 240, 0, 0, 5480, true],
  [6188, 3752, 152, 132, 248, 0, 8150],
  [6552, 3752, 152, 132, 248, 140, 8150],
  [3052, 576, 348, 128, 0, 280, 4735],
];

function unmarked(print, quiet, card, marked) {
  const paper = canvas();
  const ctx = paper.getContext('2d', { willReadFrequently: true });
  const ink = marked.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(print, 0, 0, W, H);
  // Save the cross, stars and label in the same layout as the clean patches.
  // Blinking during the intro then needs only these few pixels of the print.
  for (const [x, y, w, h, u, v] of marks) {
    ink.drawImage(paper, x / 4, y / 4, w / 4, h / 4, u / 4, v / 4, w / 4, h / 4);
    ctx.drawImage(quiet, u, v, w, h, x / 4, y / 4, w / 4, h / 4);
  }
  // Land the card on the real first frame, even before its document loads.
  ctx.drawImage(card, 0, 263, 430, 263, 3650/4, 1222/4, 430/4, 263/4);
  return paper;
}

function blink(ctx, marked, quiet, t, opening) {
  // The label starts earlier. Both stars join it on the same one-second beat.
  const beat = (t - 150) % 2000;
  const pulse = ease(beat / 94) * (1 - ease((beat - 1000) / 94));
  for (const [x, y, w, h, u, v, cue, cross] of marks) {
    const phase = Math.max(0, t - cue) % 1980;
    const on = cross ? ease(phase / 146) * (1 - ease((phase - 950) / 146))
      : t >= cue ? pulse : 0;
    // During assembly the cutouts already have the clean plate. Once the
    // viewer takes over the high-resolution print has all four marks on it.
    if (opening && on) {
      ctx.globalAlpha = on;
      ctx.drawImage(marked, u / 4, v / 4, w / 4, h / 4, x / 4, y / 4, w / 4, h / 4);
    } else if (!opening && on < 1) {
      ctx.globalAlpha = 1 - on;
      ctx.drawImage(quiet, u, v, w, h, x / 4, y / 4, w / 4, h / 4);
    }
  }
  ctx.globalAlpha = 1;
}

// The curves are sampled from the original ink. Negative X means the
// line goes behind another object or through a gap in a dashed trail.
const routes = [
  // Layer, first light, travel time, interval, tail length.
  [5, 4480, 960, 2490, 41],
  [16, 4570, 1050, 2490, 43],
  [384, 5280, 770, 2630, 36],
  [356, 5380, 1070, 2630, 57],
  [440, 6420, 4650, 3410, 138],
  [536, 7120, 6260, 3920, 168],
  ['oxford', 7180, 540, 3920, 17],
  [133, 7270, 630, 2760, 22],
  [290, 7500, 690, 2830, 19],
  [485, 7410, 3450, 3180, 88],
  [491, 7270, 2050, 2850, 87],
  [544, 7710, 2180, 3030, 92],
];

// The travelling light is wider than the ribbon before masking. Thus even
// where the centre curve is approximate, the lit pixels can only be actual
// dashes from the print. Work on a small region around the moving tip.
function illuminateInk(ctx, chip, ink, inView, points, i, x, y, tail, power) {
  // The trail can never be wider than its own arc length. Measure the
  // active span to keep the mask passes small on phones and in WebKit.
  let left = x, top = y, right = x, bottom = y;
  let length = 0, first = i;
  for (let j = i, u = x, v = y; j >= 0 && length < tail; j--) {
    const a = Math.abs(points[j * 2]) / 4, b = points[j * 2 + 1] / 4;
    left = Math.min(left, a);
    top = Math.min(top, b);
    right = Math.max(right, a);
    bottom = Math.max(bottom, b);
    length += Math.hypot(u - a, v - b);
    u = a;
    v = b;
    first = j;
  }
  left = Math.floor(left) - 11;
  top = Math.floor(top) - 11;
  const w = Math.ceil(right) + 11 - left, h = Math.ceil(bottom) + 11 - top;
  // At deep zoom the end of a long path can be on the other side of the
  // viewport even if the travel radius overlaps it.
  if (!inView(left, top, w, h)) return;
  const c = chip.getContext('2d');
  c.save();
  c.setTransform(2, 0, 0, 2, -left * 2, -top * 2);
  c.beginPath();
  c.rect(left, top, w, h);
  c.clip();
  c.clearRect(left, top, w, h);
  c.lineCap = 'round';
  c.strokeStyle = '#fffbe6';
  c.lineWidth = 11;
  let distance = 0, px = x, py = y;
  for (let j = i; j >= first; j--) {
    const u = Math.abs(points[j * 2]) / 4, v = points[j * 2 + 1] / 4;
    c.globalAlpha = .75 * (1 - ease(distance / tail));
    c.beginPath();
    c.moveTo(px, py);
    c.lineTo(u, v);
    c.stroke();
    distance += Math.hypot(u - px, v - py);
    px = u;
    py = v;
  }
  c.globalAlpha = 1;
  glow(c, x, y, 11, '#ffffff', .82, 'source-over');
  glow(c, x, y, 6, '#ffffff', 1, 'source-over');
  c.globalCompositeOperation = 'source-in';
  c.drawImage(ink, left * 2, top * 2, w * 2, h * 2, left, top, w, h);
  c.restore();
  ctx.globalAlpha = power * .96;
  ctx.drawImage(chip, 0, 0, w * 2, h * 2, left, top, w, h);
  ctx.globalAlpha = 1;
}

// Long routes can carry more than one charge. Let each one reach the
// arrowhead before it cools, even if the next has already left the start.
function charge(ctx, chip, ink, inView, points, t, start, duration, period, tail) {
  const elapsed = t - start;
  if (elapsed < 0) return;
  const end = points.length / 2 - 1;
  const reach = tail + 12;
  const decay = Math.min(280, duration * .22);
  for (let age = elapsed % period; age <= elapsed && age < duration + decay; age += period) {
    const pos = end * Math.min(age / duration, 1);
    const i = Math.min(end - 1, Math.floor(pos));
    const k = 2 * i, f = pos - i;
    const x = (Math.abs(points[k]) * (1 - f) + Math.abs(points[k + 2]) * f) / 4;
    const y = (points[k + 1] * (1 - f) + points[k + 3] * f) / 4;
    if (!inView(x - reach, y - reach, reach * 2, reach * 2)) continue;
    const power = ease(age / 115) * (1 - ease((age - duration) / decay));
    illuminateInk(ctx, chip, ink, inView, points, i, x, y, tail, power);
  }
}

// Fan each wave out through the actual Photoshop beams above the torn
// race bib. The GPS traces remain readable between the shafts of light.
function rays(ctx, fan, lights, t) {
  if (t < 5070) return;
  const energy = ease((t - 5070) / 1100);
  const x = 1616, y = 277;
  const c = fan.getContext('2d');
  c.clearRect(0, 0, 600, 320);
  c.drawImage(lights, 560, 0, 1200, 640, 0, 0, 600, 320);
  c.globalCompositeOperation = 'source-in';
  const wash = c.createRadialGradient(x - 1280, y - 30, 0, x - 1280, y - 30, 370);
  for (let i = 0; i <= 32; i++) {
    const light = .5 + .5 * Math.cos(i * .34 - (t - 5070) * .0022);
    wash.addColorStop(i / 32, 'rgba(255,220,162,' + (.055 + .32 * light * light) + ')');
  }
  c.fillStyle = wash;
  c.fillRect(0, 0, 600, 320);
  c.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = energy;
  ctx.drawImage(fan, 1280, 30);
  ctx.globalAlpha = 1;
  glow(ctx, x, y, 54, '#ffcc82', energy * (.09 + .16 * (.5 + .5 * Math.cos((t - 5070) * .0022))), 'source-over');
}

export function illumination({ year, surface, print, folder, score, load }) {
  const current = year === 2026;
  const fan = current && canvas(600, 320);
  const band = current && canvas(538, 154);
  const chip = current && canvas(400, 400);
  const clock = current && oxford(surface, folder);
  const chess = current && mockfish(surface, folder);
  let layers, overlay, frame, last, elapsed, camera;
  const assets = current ? ['quiet', 'lights', 'ink', 'objectives', 'window', 'albums', 'emblem', 'outlines', 'ribbons'] : [];
  const word = load(folder + 'wordmark.webp');
  const ready = Promise.all([score, word,
    ...assets.map(name => load(folder + name + '.webp', name !== 'window'))])
    .then(([data, word, quiet, lights, ink, objectives, card, albums, emblem, outlines, cloth]) => {
      const radiance = wordLight(word, data.pieces, data.logo.colors);
      const flow = current && albumFlow(albums, emblem);
      const marked = current && canvas(quiet.width / 4, quiet.height / 4);
      layers = { quiet, marked, lights, ink, objectives, card, flow, outlines, flags: current && ribbons(cloth),
        paths: data.paths, cards: data.cards, lines: data.outlines, radiance, duration: data.duration };
      elapsed = data.duration;
      return true;
    }).catch(() => false);

  // Reject offscreen groups before drawing their intermediate canvases.
  function inView(x, y, w, h) {
    if (!camera) return true;
    const k = camera.w / W;
    return camera.x + (x + w) * k > 0 && camera.y + (y + h) * k > 0 &&
      camera.x + x * k < camera.width && camera.y + y * k < camera.height;
  }
  function draw(ctx, t, opening = false) {
    if (!layers) return;
    const showGlow = inView(240, 350, 1440, 422);
    if (!current || t < 4260) {
      if (showGlow) layers.radiance(ctx, t);
      return;
    }
    const { paths, quiet, lights, ink, objectives, cards } = layers;
    if (inView(180, 0, 153, 202)) layers.flow(ctx, t);
    layers.flags(ctx, t, inView);
    if (t >= 5330) clock.show(camera);
    if (t >= 7210) chess.show(camera);
    ctx.save();
    blink(ctx, layers.marked, quiet, t, opening);
    figureLight(ctx, band, lights, t, inView);
    if (inView(1280, 30, 600, 320)) rays(ctx, fan, lights, t);
    if (inView(930, 169, 72, 47)) slash(ctx, t);
    if (inView(560, 268, 240, 222)) floatCards(ctx, objectives, cards, t, inView);
    if (t >= 5390) flexOutlines(ctx, layers.outlines, layers.lines, t, inView);
    for (const [id, ...timing] of routes) {
      charge(ctx, chip, ink, inView, paths[id], t, ...timing);
    }
    // The light reaches the papers and their background in one pass.
    if (showGlow) layers.radiance(ctx, t);
    ctx.restore();
  }

  function paint() {
    if (!overlay) return;
    const c = overlay.getContext('2d');
    c.resetTransform();
    c.clearRect(0, 0, overlay.width, overlay.height);
    c.imageSmoothingQuality = 'medium';
    if (camera) {
      const { x, y, w, width, height } = camera;
      const rx = overlay.width / width, ry = overlay.height / height;
      c.setTransform(w * rx / W, 0, 0, w * ry / W, x * rx, y * ry);
    } else c.scale(overlay.width / W, overlay.height / H);
    draw(c, elapsed);
  }

  function place(view, rect) {
    camera = view && { ...view, width: rect.width, height: rect.height };
    if (clock) clock.place(camera);
    if (chess) chess.place(camera);
    if (!overlay) return;
    const density = camera && Math.min(devicePixelRatio, 4096 / Math.max(rect.width, rect.height));
    const fitted = !camera && Math.min(surface.clientWidth, surface.clientHeight * W / H);
    const w = camera ? Math.round(camera.width * density)
      : 16 * Math.round(Math.min(3840, Math.max(960, fitted * devicePixelRatio)) / 16);
    const h = camera ? Math.round(camera.height * density) : w * H / W;
    if (w !== overlay.width || h !== overlay.height) {
      overlay.width = w;
      overlay.height = h;
    }
    paint();
  }

  function run(now) {
    frame = requestAnimationFrame(run);
    if (document.hidden || now - last < 1000 / 30 - 1) return;
    elapsed += now - last;
    last = now;
    paint();
  }

  function play() {
    if (overlay || !layers) return;
    overlay = canvas();
    overlay.className = 'ambient';
    overlay.setAttribute('aria-hidden', 'true');
    surface.append(overlay);
    place(camera, camera);
    last = performance.now();
    frame = requestAnimationFrame(run);
  }
  function pause() {
    cancelAnimationFrame(frame);
    if (clock) clock.hide();
    if (chess) chess.hide();
    overlay?.remove();
    overlay = null;
  }
  function paper() {
    if (!layers) return print;
    elapsed = layers.duration;
    return layers.quiet ? unmarked(print, layers.quiet, layers.card, layers.marked) : print;
  }
  return { ready, word, draw, place, play, pause, paper };
}
