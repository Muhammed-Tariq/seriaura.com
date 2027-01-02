import { W, H, canvas, ease, glow } from './drawing.js';
import { wordLight, slash, floatCards, cardSheets } from './accents.js';
import { oxford, mockfish } from './insets.js';
import { albumFlow } from './albums.js';
import { flexOutlines } from './contours.js';
import { ribbons } from './ribbons.js';
import { spiral } from './spiral.js';
import { impact } from './impact.js';
import { textRibbon } from './inlays.js';
import { illuminationSheet } from './sheen.js';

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
  if (card) ctx.drawImage(card, 0, 263, 430, 263, 3650/4, 1222/4, 430/4, 263/4);
  return paper;
}

function blink(ctx, marked, quiet, t, opening, inView) {
  // The label starts earlier. Both stars join it on the same one-second beat.
  const beat = (t - 150) % 2000;
  const pulse = ease(beat / 94) * (1 - ease((beat - 1000) / 94));
  for (const [x, y, w, h, u, v, cue, cross] of marks) {
    if (!inView(x/4, y/4, w/4, h/4)) continue;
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
  // One measured path runs from FINISH, across the dashes and through
  // the fork to the Gap Year arrowhead. Allow the tail to clear first.
  [440, 6420, 5460, 5980, 138],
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
function illuminateInk(ctx, chip, ink, inView, points, i, x, y, tail, power, crossings, stencil) {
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
  // Near a junction the halo also reaches the neighbouring line. The top
  // margin of the ink atlas holds isolated patches from each source layer.
  // Replace only the part of the mask which overlaps this moving light.
  let mask;
  if (crossings) for (const [u, v, width, height, sx, sy] of crossings) {
    if (u >= left + w || v >= top + h || u + width <= left || v + height <= top) continue;
    if (!mask) {
      mask = stencil.getContext('2d');
      mask.clearRect(0, 0, w * 2, h * 2);
      mask.drawImage(ink, left * 2, top * 2, w * 2, h * 2, 0, 0, w * 2, h * 2);
    }
    const dx = (u - left) * 2, dy = (v - top) * 2;
    mask.clearRect(dx, dy, width * 2, height * 2);
    mask.drawImage(ink, sx, sy, width * 2, height * 2, dx, dy, width * 2, height * 2);
  }
  c.globalCompositeOperation = 'source-in';
  c.drawImage(mask ? stencil : ink, mask ? 0 : left * 2, mask ? 0 : top * 2, w * 2, h * 2, left, top, w, h);
  c.restore();
  ctx.globalAlpha = power * .96;
  ctx.drawImage(chip, 0, 0, w * 2, h * 2, left, top, w, h);
  ctx.globalAlpha = 1;
}

// Long routes can carry more than one charge. Let each one reach the
// arrowhead before it cools, even if the next has already left the start.
function charge(ctx, chip, ink, inView, points, t, start, duration, period, tail, crossings, stencil) {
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
    illuminateInk(ctx, chip, ink, inView, points, i, x, y, tail, power, crossings, stencil);
  }
}

// Include sparks and the last falling fragments as well as the logo.
const impactBounds = [178, 712, 104, 116];

// Hold the overlay completely still while reading a photo or document.
// Index whole paths, including portions that will light up later, so a
// travelling pulse always wakes up before it reaches the viewport.
function motionMap(data, current) {
  const cell = 16, cols = W / cell, rows = Math.ceil(H / cell);
  const field = new Uint8Array(cols * rows);
  const index = value => Math.max(0, Math.floor(value / cell));
  function mark(x, y, w, h) {
    const left = index(x), right = Math.min(cols, index(x+w)+1);
    for (let j = index(y); j <= index(y+h) && j < rows; j++)
      field.fill(1, j * cols + left, j * cols + right);
  }
  function trace(points, stride, margin, closed = false) {
    // Use the convex hull of each segment's anchors and control handles.
    // Quarter scale matches the stage, and signed X denotes a pen lift.
    for (let i = 0; i < points.length; i += stride) {
      const next = (i + stride) % points.length;
      if (!next && !closed) break;
      let x = Math.abs(points[i]), y = points[i+1], r = x, b = y;
      for (const k of stride === 6 ? [i+4, next+2, next] : [next]) {
        x = Math.min(x, Math.abs(points[k]));
        r = Math.max(r, Math.abs(points[k]));
        y = Math.min(y, points[k+1]);
        b = Math.max(b, points[k+1]);
      }
      mark(x/4-margin,y/4-margin,(r-x)/4+2*margin,(b-y)/4+2*margin);
    }
  }
  mark(240,350,1440,422);
  if (current) {
    for (const [x,y,w,h] of marks) mark(x/4,y/4,w/4,h/4);
    for (const {coords,stroke} of data.outlines) trace(coords,stroke ? 6 : 2,9,true);
    for (const points of Object.values(data.paths)) trace(points,2,13);
    mark(180,0,153,202);
    mark(1250,28,185,246);
    mark(930,169,72,47);
    mark(560,268,240,222);
    mark(...impactBounds);
  }
  function visible({x,y,w,width,height}) {
    const k = W / w;
    const left = index(-x*k), right = Math.min(cols,index((width-x)*k)+1);
    const bottom = Math.min(rows-1,index((height-y)*k));
    for (let j = index(-y*k); j <= bottom; j++) {
      for (let i = j * cols + left; i < j * cols + right; i++) if (field[i]) return true;
    }
    return false;
  }
  return { mark, visible };
}

export function illumination({ year, surface, print, folder, score, load, cameraPending = () => false }) {
  const current = year === 2026;
  const chip = current && canvas(400, 400);
  const stencil = current && canvas(400, 400);
  const papers = current && cardSheets(folder);
  const clock = current && oxford(surface, folder);
  const chess = current && mockfish(surface, folder);
  let layers, overlay, frame, last, elapsed, camera;
  const downloads = new AbortController();
  // Leave the connection free for the first frame. The album covers, paper
  // cut-outs and asteroid are only needed at 4.26, 5.61 and 8.38 seconds.
  // Each batch can be transferred while the previous one animates.
  // Each effect has an exact still underneath. A missing texture should
  // leave just that still visible and let the rest of the sequence play.
  function texture(name) {
    return load(folder + name + '.webp', name !== 'window', downloads.signal).catch(error => {
      if (downloads.signal.aborted) throw error;
      return null;
    });
  }
  const batch = (...names) => Promise.all(names.map(texture));
  let through = current ? 4259 : Infinity;
  const word = load(folder + 'wordmark.webp');
  const first = Promise.all([score, word, print.decode(),
    current && texture('quiet'), current && texture('window')]).then(([data, image, , quiet, card]) => {
    const radiance = wordLight(image, data.pieces, data.logo.colors);
    const marked = quiet && canvas(quiet.width / 4, quiet.height / 4);
    layers = { quiet, marked, card, radiance, motion: motionMap(data, current), duration: data.duration,
      paths: data.paths, crossings: data.crossings, cards: data.cards, lines: data.outlines };
    elapsed = data.duration;
    return data;
  });
  const ready = first.then(async data => {
    if (!current) return true;
    const { mark } = layers.motion;
    const [lights, ink, albums, emblem, cloth, accents] =
      await batch('lights', 'ink', 'albums', 'emblem', 'ribbons', 'inlays');
    layers.ink = ink;
    if (albums && emblem) layers.flow = albumFlow(albums, emblem);
    if (cloth) layers.flags = ribbons(cloth, () => texture('ribbons-hd'), mark);
    if (lights && accents) layers.shine = illuminationSheet(lights, accents, folder, mark);
    if (accents) layers.text = textRibbon(accents, data.ribbon);
    through = 5389;
    const [outlines, objectives, orbit] = await batch('outlines', 'objectives', 'orbit');
    layers.outlines = outlines;
    layers.objectives = objectives;
    if (orbit) layers.wind = spiral(orbit, data.spiral);
    through = 8383;
    const [badge, rock] = await batch('impact', 'meteor');
    if (badge && rock) layers.explode = impact(badge, rock, data.impact);
    through = Infinity;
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
    const { paths, quiet, ink, objectives, cards } = layers;
    if (inView(180, 0, 153, 202)) layers.flow?.(ctx, t, camera?.moving);
    layers.flags?.(ctx, t, inView, camera?.moving);
    if (layers.card && t >= 5330) clock.show(camera);
    if (t >= 7210) chess.show(camera);
    ctx.save();
    if (quiet) blink(ctx, layers.marked, quiet, t, opening, inView);
    if (inView(1250, 28, 185, 246)) layers.text?.(ctx, t);
    layers.shine?.(ctx, t, inView, camera ? ctx.getTransform().a : 0, camera?.moving);
    if (inView(930, 169, 72, 47)) slash(ctx, t);
    const detail = camera && ctx.getTransform().a > 4.5 && !navigator.connection?.saveData && papers.begin();
    if (objectives && inView(560, 268, 240, 222)) floatCards(ctx, objectives, cards, t, inView, detail);
    if (inView(620, 265, 99, 116)) layers.wind?.(ctx, t);
    if (inView(...impactBounds)) layers.explode?.(ctx, t);
    if (layers.outlines && t >= 5390) flexOutlines(ctx, layers.outlines, layers.lines, t, inView);
    if (ink) for (const [id, ...timing] of routes) {
      charge(ctx, chip, ink, inView, paths[id], t, ...timing, layers.crossings[id], stencil);
    }
    // The light reaches the papers and their background in one pass.
    if (showGlow) layers.radiance(ctx, t);
    ctx.restore();
  }

  function paint(now) {
    if (!overlay) return;
    if (now > last) {
      elapsed += now - last;
      last = now;
    }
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

  function place(view, rect, now, moving = false) {
    // New photo tiles repaint the print independently. They do not move
    // the camera or require another frame of every animation and inset.
    if (overlay && view && camera && view !== camera &&
        camera.x === view.x && camera.y === view.y && camera.w === view.w &&
        camera.width === rect.width && camera.height === rect.height && camera.moving === moving) return;
    camera = view && { ...view, width: rect.width, height: rect.height, moving, changed: now };
    if (!camera && papers) papers.clear();
    if (clock) clock.place(camera);
    if (chess) chess.place(camera);
    if (!overlay) return;
    if (camera && !layers.motion.visible(camera)) {
      if (!overlay.hidden) {
        overlay.hidden = true;
        cancelAnimationFrame(frame);
        frame = 0;
        if (papers) papers.clear();
      }
      return;
    }
    if (overlay.hidden) overlay.hidden = false;
    // The moving overlay has a separate budget. Keep photos at the full
    // device density even while panning on a high-density phone.
    const density = camera && Math.min(devicePixelRatio, 2, 4096 / Math.max(rect.width, rect.height));
    const fitted = !camera && Math.min(surface.clientWidth, surface.clientHeight * W / H);
    const w = camera ? Math.round(camera.width * density)
      : 16 * Math.round(Math.min(3840, Math.max(960, fitted * devicePixelRatio)) / 16);
    const h = camera ? Math.round(camera.height * density) : w * H / W;
    if (w !== overlay.width || h !== overlay.height) {
      overlay.width = w;
      overlay.height = h;
    }
    paint(now);
    if (!frame) frame = requestAnimationFrame(run);
  }

  function run(now) {
    frame = requestAnimationFrame(run);
    // The viewer already draws a synchronised frame when it moves.
    if (document.hidden || cameraPending() || now - last < 1000 / 30 - 1) return;
    // A held finger can be completely still. Bring the moving art up to
    // full detail without waiting for the user to lift it.
    if (camera?.moving && now - camera.changed > 110) camera.moving = false;
    paint(now);
  }

  function play() {
    if (overlay || !layers) return;
    overlay = canvas();
    overlay.className = 'ambient';
    overlay.setAttribute('aria-hidden', 'true');
    surface.append(overlay);
    if (clock && layers.card) clock.show(camera);
    if (chess) chess.show(camera);
    last = performance.now();
    place(camera, camera);
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (papers) papers.clear();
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
  function destroy() {
    downloads.abort();
    pause();
  }
  return { first, ready, word, draw, place, play, pause, destroy, paper, get through() { return through; } };
}
