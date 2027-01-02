import { capture, load, playIntro } from './motion.js';
import { illumination } from './effects.js';
import { pageFor, raster, scoreFor } from './sources.js';
import { detailView } from './detail.js';
import { reviewNote } from './info.js';

const root = document.documentElement;
const download = document.querySelector('.download');
let year = Number(root.dataset.year);
let folder = download.getAttribute('href').replace(/review\.png$/, '');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const touch = matchMedia('(pointer: coarse)');
const print = document.querySelector('#print');
let original = download.href;
const initial = raster(print.getAttribute('src'));
if (initial !== print.getAttribute('src')) print.src = initial;
const surface = document.querySelector('.surface');
const shelf = document.querySelector('.shelf');
const icons = {
  skip: 'M5 5l10 7-10 7zM19 5v14',
  pause: 'M8 5v14M16 5v14',
  resume: 'M6 4l13 8L6 20Z',
  replay: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  zoom: 'M17 10a7 7 0 1 0-14 0 7 7 0 0 0 14 0Zm-2 5 6 6M7 10h6m-3-3v6',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  close: 'M5 5l14 14M5 19 19 5',
};
const svg = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`;
const playback = document.createElement('button');
playback.className = 'playback';
const lighting = document.createElement('button');
lighting.className = 'lighting';
lighting.hidden = true;
const actions = document.querySelector('.actions');
actions.prepend(playback, lighting);
const closeNote = reviewNote(actions);
shelf.insertAdjacentHTML('beforeend', `
  <div class="hint" id="hint">${svg('zoom')}<span></span></div>
  <div class="map" aria-hidden="true"><div></div></div>
  <div class="zoom" role="group" aria-label="Image controls">
    <button class="less" aria-label="Zoom out" title="Zoom out (−)">${svg('minus')}</button>
    <button class="scale" aria-label="Reset zoom" title="Reset zoom (0)">1×</button>
    <button class="more" aria-label="Zoom in" title="Zoom in (+)">${svg('plus')}</button>
    <button class="expand" aria-label="Full screen" title="Full screen (F)">${svg('expand')}</button>
    <button class="close-view" aria-label="Back to overview" title="Back to overview (Esc)" hidden>${svg('close')}</button>
  </div>`);
const hint = shelf.querySelector('.hint span');
const map = shelf.querySelector('.map');
const marker = map.firstElementChild;
map.style.backgroundImage = `url("${folder}thumb.webp")`;
const less = shelf.querySelector('.less');
const more = shelf.querySelector('.more');
const scale = shelf.querySelector('.scale');
const expand = shelf.querySelector('.expand');
const close = shelf.querySelector('.close-view');
const zoomControls = shelf.querySelector('.zoom');
let detail = detailView(surface, print, original, folder, requestPaint);
surface.setAttribute('aria-describedby', 'hint');
surface.setAttribute('aria-keyshortcuts', 'Enter + - 0 ArrowLeft ArrowRight ArrowUp ArrowDown Escape');
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const ratio = 16 / 9;
const fitWidth = r => Math.min(r.width, r.height * ratio);
const bounds = () => surface.getBoundingClientRect();
const fit = r => {
  const w = fitWidth(r);
  return { x: (r.width - w) / 2, y: (r.height - w / ratio) / 2, w };
};
let logo, score, effects, paused = false;
let stopIntro, enabled, magnified = false, expanded = false;
let view, target, rect, home, tween, paintFrame, inertia;
const fingers = new Map();
let gesture, lastTap = 0, lastPoint, mapDrag, inspected;

function updateControls() {
  const zoom = magnified ? Math.max(1, target.w / fitWidth(rect)) : 1;
  const canZoom = enabled && print.naturalWidth > 0;
  surface.tabIndex = canZoom ? 0 : -1;
  less.disabled = scale.disabled = !magnified;
  more.disabled = !canZoom || (magnified && target.w >= limit() - 1);
  expand.disabled = !canZoom;
  expand.hidden = expanded;
  close.hidden = !magnified && !expanded;
  if (magnified || expanded) {
    if (lighting.parentElement !== zoomControls) zoomControls.prepend(lighting);
  } else if (lighting.parentElement === zoomControls) playback.after(lighting);
  const label = Number(zoom.toFixed(1)) + '×';
  if (scale.textContent !== label) scale.textContent = label;
  const message = magnified
    ? (touch.matches ? 'Drag to pan · Pinch to zoom' : 'Drag to pan · Double-click to reset')
    : (touch.matches ? 'Tap or pinch to zoom' : 'Click or scroll to zoom');
  if (hint.textContent !== message) hint.textContent = message;
}

function getLighting() {
  if (motion.matches || paused) return;
  score ??= scoreFor(folder);
  effects ??= illumination({ year, surface, print, folder, score, load,
    cameraPending: () => Boolean(paintFrame) });
  return effects;
}
function syncLighting() {
  lighting.hidden = motion.matches || !enabled || !print.naturalWidth;
  const label = paused ? 'Play motion' : 'Pause motion';
  lighting.setAttribute('aria-label', label);
  lighting.title = label + ' (P)';
  lighting.innerHTML = svg(paused ? 'resume' : 'pause');
  if (lighting.hidden || paused) {
    effects?.pause();
    return;
  }
  const current = getLighting();
  current.ready.then(ok => {
    if (current !== effects || paused || !enabled || motion.matches) return;
    if (!ok) { lighting.hidden = true; return; }
    current.place(magnified ? view : null, rect);
    current.play();
  });
}
lighting.onclick = () => {
  paused = !paused;
  syncLighting();
};
function finishIntro() {
  stopIntro = null;
  root.classList.remove('pending', 'playing', 'changing');
  enabled = true;
  root.classList.add('ready');
  playback.innerHTML = svg('replay') + '<span>Replay</span>';
  playback.setAttribute('aria-label', 'Replay animation');
  playback.title = 'Replay animation (R)';
  updateControls();
  syncLighting();
  if (print.naturalWidth) {
    // Also warm the first zoom for visitors who skip the opening.
    if (!motion.matches) detail.prepare();
    detail.sharpen(fitWidth(bounds()));
  }
}
function startIntro(from = null) {
  if (stopIntro || magnified || expanded) return;
  enabled = false;
  root.classList.remove('pending', 'ready');
  root.classList.add('playing');
  root.classList.toggle('changing', !!from);
  playback.style.setProperty('--progress', '0%');
  syncLighting();
  playback.innerHTML = svg('skip') + '<span>Skip intro</span>';
  playback.setAttribute('aria-label', 'Skip intro');
  playback.title = 'Skip intro (Esc)';
  updateControls();
  score ??= scoreFor(folder);
  let percent = 0;
  stopIntro = playIntro({
    year, folder, print, surface, from, score, effects: getLighting(),
    onLogo: result => { logo = result; },
    onProgress(progress) {
      const next = Math.floor(progress * 100);
      if (percent < 55 && next >= 55) {
        // The optional 4K zoom preview should never delay the last cues.
        const preview = detail;
        if (effects) effects.ready.then(() => preview.prepare());
        else preview.prepare();
      }
      if (next !== percent) playback.style.setProperty('--progress', next + '%');
      percent = next;
    },
    onFinish: finishIntro,
  });
}
playback.addEventListener('click', () => stopIntro ? stopIntro() : startIntro());
motion.addEventListener('change', () => {
  if (motion.matches) stopIntro?.();
  syncLighting();
});
touch.addEventListener('change', updateControls);
print.addEventListener('load', () => {
  updateControls();
  if (enabled) syncLighting();
  if (enabled && !magnified) detail.sharpen(fitWidth(bounds()));
});
function fallbackPrint() {
  stopIntro?.();
  if (print.src !== original) print.src = original;
  else {
    const link = document.createElement('a');
    link.className = 'open';
    link.href = original;
    link.textContent = 'Retry loading the image';
    surface.after(link);
  }
}
print.addEventListener('error', fallbackPrint);

// The camera is measured in CSS pixels, relative to the visible surface.
// Preserve an image coordinate under the cursor or the centre of a pinch.
function limit() {
  return Math.max(4 * fitWidth(rect), detail.maxWidth(target));
}
function constrain({x, y, w}) {
  const h = w / ratio;
  return {
    x: w <= rect.width ? (rect.width - w) / 2 : clamp(x, rect.width - w, 0),
    y: h <= rect.height ? (rect.height - h) / 2 : clamp(y, rect.height - h, 0),
    w,
  };
}
function requestPaint() {
  if (!paintFrame && magnified) paintFrame = requestAnimationFrame(paint);
}
function paint(now) {
  paintFrame = 0;
  if (!magnified) return;
  if (tween) {
    const t = clamp((now - tween.time) / tween.duration, 0, 1);
    const f = 1 - (1 - t) ** 3;
    for (const k of ['x','y','w']) view[k] = tween.from[k] + (target[k] - tween.from[k]) * f;
    if (t >= 1) {
      const exiting = tween.exiting;
      tween = null;
      if (exiting) return leaveZoom();
    } else requestPaint();
  } else if (inertia) {
    const dt = clamp(now - inertia.time, 0, 40);
    inertia.time = now;
    const decay = Math.exp(-dt / 190);
    const next = constrain({ x: view.x + inertia.x * dt, y: view.y + inertia.y * dt, w: view.w });
    if (next.x === view.x) inertia.x = 0;
    if (next.y === view.y) inertia.y = 0;
    view = next;
    target = { ...view };
    inertia.x *= decay;
    inertia.y *= decay;
    if (Math.hypot(inertia.x, inertia.y) < .03) inertia = null;
    else requestPaint();
  }
  const moving = Boolean(tween || inertia || fingers.size || mapDrag);
  detail.draw(view, moving, target);
  // A new position or a late photo map can change the local zoom limit.
  const atLimit = target.w >= limit() - 1;
  if (more.disabled !== atLimit) more.disabled = atLimit;
  effects?.place(view, rect, now, moving);
  const visible = (pos, w, dim) => [clamp(-pos / w, 0, 1), Math.min(1, dim / w)];
  const [x, w] = visible(view.x, view.w, rect.width);
  const [y, h] = visible(view.y, view.w / ratio, rect.height);
  const area = `${x},${y},${w},${h}`;
  if (area !== markerArea) {
    markerArea = area;
    marker.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%`;
  }
}
let markerArea;
function move(next, duration = 0, exiting = false, focusPoint) {
  inertia = null;
  const resizing = next.w !== target.w;
  target = exiting ? next : constrain(next);
  // Plan the first event immediately. For a burst of trackpad or pointer
  // moves, draw() will use the latest destination on the very next frame.
  if (!exiting && (!paintFrame || focusPoint)) detail.aim(target, focusPoint);
  if (duration && !motion.matches) {
    tween = { time: performance.now(), duration, from: { ...view }, exiting };
  } else {
    tween = null;
    if (exiting) return leaveZoom();
    view = { ...target };
  }
  requestPaint();
  if (resizing || close.hidden) updateControls();
}
function enterZoom() {
  closeNote();
  home = bounds();
  const initial = fit(home);
  magnified = true;
  root.classList.add('magnified');
  rect = bounds();
  view = {
    x: home.left - rect.left + initial.x,
    y: home.top - rect.top + initial.y,
    w: initial.w,
  };
  target = { ...view };
  detail.size(rect.width, rect.height);
}
function fadeOverview() {
  if (motion.matches || expanded) return;
  // Animate only the returning UI. The artwork stays opaque throughout.
  for (const element of [document.querySelector('header'), shelf]) {
    element.animate([{opacity: 0}, {opacity: 1}], {
      duration: 460, easing: 'cubic-bezier(.22,.65,.35,1)',
    });
  }
}
function leaveZoom() {
  magnified = false;
  lastTap = 0;
  inspected = null;
  inertia = tween = null;
  const restoreFocus = document.activeElement === close || document.activeElement === scale ||
    document.activeElement === less;
  root.classList.remove('magnified');
  detail.hide();
  effects?.place(null);
  updateControls();
  fadeOverview();
  if (restoreFocus) surface.focus({preventScroll:true});
}
function reset(animate = true) {
  if (!magnified || (animate && tween?.exiting)) return;
  const f = fit(home);
  move({ x: home.left - rect.left + f.x, y: home.top - rect.top + f.y, w: f.w },
    animate ? 250 : 0, true);
}
function zoomAt(factor, point, destination = point, duration = 220, focus = false) {
  if (!enabled || !print.naturalWidth) return;
  if ((!magnified || tween?.exiting) && factor <= 1) return;
  if (!magnified) enterZoom();
  const min = fitWidth(rect);
  const w = clamp(Math.max(target.w, min) * factor, min, limit());
  if (w <= min + .5 && !fingers.size) return reset(duration > 0);
  const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  const from = point || center;
  const to = focus || !destination ? center : destination;
  // A tap near a corner cannot always be centred at the first zoom.
  // Keep that point for subsequent +/- presses until the user pans or
  // chooses another centre with the wheel, a pinch or the map.
  const anchor = !point && inspected ? inspected : {
    u: (from.x - rect.left - target.x) / target.w,
    v: (from.y - rect.top - target.y) / target.w,
  };
  if (point) inspected = focus ? anchor : null;
  move({
    x: to.x - rect.left - anchor.u * w,
    y: to.y - rect.top - anchor.v * w,
    w,
  }, duration, false, factor > 1 ? anchor : null);
}
function inspect(point) {
  const width = fitWidth(bounds());
  zoomAt(clamp(3100 / width, 2.35, 4.8), point, null, 360, true);
}
function pan(dx, dy, duration) {
  inspected = null;
  if (magnified) move({ x: target.x + dx, y: target.y + dy, w: target.w }, duration);
}

more.onclick = () => zoomAt(1.65);
less.onclick = () => zoomAt(1 / 1.65);
scale.onclick = () => reset();
function setExpanded(value) {
  closeNote();
  if (value === expanded) return;
  const focal = magnified && value ? {
    u: (rect.width / 2 - target.x) / target.w,
    v: (rect.height / 2 - target.y) * ratio / target.w,
    width: target.w,
  } : null;
  reset(false);
  expanded = value;
  root.classList.toggle('expanded', value);
  if (!value) fadeOverview();
  if (focal) {
    enterZoom();
    const w = Math.max(fitWidth(rect), focal.width);
    move({x: rect.width / 2 - focal.u * w, y: rect.height / 2 - focal.v * w / ratio, w});
  }
  updateControls();
  surface.focus({preventScroll:true});
}
function fullscreen() {
  if (!enabled) return;
  if (expanded) {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => setExpanded(false));
    setExpanded(false);
  } else {
    setExpanded(true);
    // On phones without Fullscreen API support the in-page view fills the window.
    if (document.fullscreenEnabled) root.requestFullscreen().catch(() => {});
  }
}
expand.onclick = fullscreen;
close.onclick = () => expanded ? fullscreen() : reset();
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) setExpanded(false);
});

surface.addEventListener('wheel', e => {
  if (!enabled) return;
  e.preventDefault();
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 300 : 1;
  if (magnified && !e.ctrlKey && (e.shiftKey || Math.abs(e.deltaX) > .5)) {
    pan(-(e.shiftKey ? e.deltaY : e.deltaX) * unit, e.shiftKey ? 0 : -e.deltaY * unit, 70);
    return;
  }
  const delta = clamp(-e.deltaY * unit * (e.ctrlKey ? .009 : .0025), -.65, .65);
  const point = { x: e.clientX, y: e.clientY };
  zoomAt(Math.exp(delta), point, point, e.ctrlKey ? 50 : 130);
}, { passive: false });

const position = e => ({x: e.clientX, y: e.clientY});
function pinch() {
  const [a,b] = fingers.values();
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
  };
}
surface.addEventListener('pointerdown', e => {
  if (!enabled || e.button !== 0 || fingers.size >= 2) return;
  inertia = null;
  surface.setPointerCapture(e.pointerId);
  const p = position(e);
  fingers.set(e.pointerId, p);
  gesture = { start: p, moved: fingers.size > 1, time: performance.now(), vx: 0, vy: 0 };
});
surface.addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return;
  const previous = fingers.get(e.pointerId);
  const before = fingers.size > 1 && pinch();
  const p = position(e);
  fingers.set(e.pointerId, p);
  if (Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) > 4) gesture.moved = true;
  // A second tap mustn't freeze the initial zoom half way through.
  if (gesture.moved && tween) {
    tween = null;
    target = { ...view };
  }
  if (before) {
    const after = pinch();
    zoomAt(after.d / before.d, before, after, 0);
    return;
  }
  if (!gesture.moved || !magnified) return;
  surface.classList.add('dragging');
  const now = performance.now();
  const dt = Math.max(6, now - gesture.time);
  const dx = p.x - previous.x, dy = p.y - previous.y;
  gesture.vx = .4 * gesture.vx + .6 * dx / dt;
  gesture.vy = .4 * gesture.vy + .6 * dy / dt;
  gesture.time = now;
  pan(dx, dy);
});
function lift(e) {
  if (!fingers.delete(e.pointerId)) return;
  if (fingers.size) {
    gesture.start = fingers.values().next().value;
    gesture.moved = true;
    gesture.time = performance.now();
    return;
  }
  surface.classList.remove('dragging');
  const now = performance.now();
  if (magnified && target.w <= fitWidth(rect) + .5) reset();
  else if (e.type === 'pointerup' && !gesture.moved) {
    const point = position(e);
    const double = now - lastTap < 320 && lastPoint &&
      Math.hypot(point.x - lastPoint.x, point.y - lastPoint.y) < 28;
    if (!magnified) {
      inspect(point);
      lastTap = 0;
    } else if (double) {
      reset();
      lastTap = 0;
    } else {
      lastTap = now;
      lastPoint = point;
    }
  } else if (magnified && e.type === 'pointerup' && e.pointerType !== 'mouse' &&
      !motion.matches && now - gesture.time < 70 && Math.hypot(gesture.vx, gesture.vy) > .23) {
    inertia = { x: clamp(gesture.vx, -3, 3), y: clamp(gesture.vy, -3, 3), time: now };
  }
  requestPaint();
}
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(name, lift);

function navigateMap(e) {
  if (!mapDrag || !magnified) return;
  const r = map.getBoundingClientRect();
  inspected = { u: clamp((e.clientX - r.left) / r.width, 0, 1),
    v: clamp((e.clientY - r.top) / r.height, 0, 1) / ratio };
  move({ x: rect.width / 2 - target.w * inspected.u,
    y: rect.height / 2 - target.w * inspected.v, w: target.w });
}
map.addEventListener('pointerdown', e => {
  map.setPointerCapture(e.pointerId);
  mapDrag = true;
  navigateMap(e);
});
map.addEventListener('pointermove', navigateMap);
map.addEventListener('lostpointercapture', () => { mapDrag = false; requestPaint(); });

window.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
  const key = e.key.toLowerCase();
  if (key === 'escape') {
    if (stopIntro) stopIntro();
    else if (magnified) reset();
    else if (expanded) fullscreen();
    else return;
  } else if (key === 'r' && !e.repeat) startIntro();
  else if (!enabled) return;
  else if (key === 'p' && !lighting.hidden && !e.repeat) lighting.click();
  else if (key === '+' || key === '=') zoomAt(1.4);
  else if (key === '-' || key === '_') zoomAt(1 / 1.4);
  else if (key === '0' || key === 'home') reset();
  else if (key === 'f' && !e.repeat) fullscreen();
  else if ((key === 'enter' || key === ' ') && e.target === surface) magnified ? reset() : inspect();
  else if (magnified && key.startsWith('arrow')) {
    const step = e.shiftKey ? .55 : .16;
    pan(({arrowleft:1, arrowright:-1}[key] || 0) * rect.width * step,
      ({arrowup:1, arrowdown:-1}[key] || 0) * rect.height * step, 120);
  } else return;
  e.preventDefault();
});
new ResizeObserver(() => {
  const next = bounds();
  if (!magnified) {
    effects?.place(null);
    if (enabled && print.naturalWidth) detail.sharpen(fitWidth(next));
    return;
  }
  if (next.width === rect.width && next.height === rect.height) return;
  const u = (rect.width / 2 - view.x) / view.w;
  const v = (rect.height / 2 - view.y) / view.w;
  const w = view.w / fitWidth(rect) * fitWidth(next);
  rect = next;
  root.classList.remove('magnified');
  home = bounds();
  root.classList.add('magnified');
  detail.size(rect.width, rect.height);
  move({ x: rect.width / 2 - u * w, y: rect.height / 2 - v * w, w });
}).observe(surface);

// Keep normal links for new tabs, script-free visits and copy-link. For
// ordinary selections the same canvas carries the logo across the URL change.
const links = [...shelf.querySelectorAll('nav a')];
const initialYear = year;
let navigation = 0;
async function selectYear(link, push) {
  closeNote();
  const token = ++navigation;
  const next = Number(link.textContent);
  if (year === next) return;
  try {
    const { html, url } = await pageFor(link);
    if (token !== navigation) return;
    const page = new DOMParser().parseFromString(html, 'text/html');
    const image = page.querySelector('#print');
    const file = page.querySelector('.download');
    const heading = page.querySelector('h1 img');
    if (!image || !file || !heading || Number(page.documentElement.dataset.year) !== next) {
      throw new Error('Inconsistent year');
    }
    if (push) history.pushState({ review: next }, '', url);
    if (expanded) fullscreen();
    reset(false);
    const from = motion.matches ? null : capture(surface, logo, year);
    stopIntro?.(true);
    stopIntro = null;
    effects?.destroy();
    score = effects = logo = null;
    detail.destroy();
    enabled = false;
    year = next;
    root.dataset.year = year;
    const tiles = page.documentElement.dataset.tiles;
    if (tiles) root.dataset.tiles = tiles;
    else delete root.dataset.tiles;
    document.title = page.title;
    document.querySelector('link[rel="canonical"]').href = page.querySelector('link[rel="canonical"]').href;
    // 2026 opts out of previews. Use the same metadata as a direct
    // visit in both directions, including browser history navigation.
    const previewTags = 'meta[name="description"], meta[name="robots"]';
    document.head.querySelectorAll(previewTags).forEach(tag => tag.remove());
    document.head.append(...page.head.querySelectorAll(previewTags));
    document.querySelector('h1').replaceChildren(heading);
    for (const a of links) {
      if (a === link) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    for (const attr of ['href','download','aria-label','title']) {
      download.setAttribute(attr, file.getAttribute(attr));
    }
    original = download.href;
    folder = download.getAttribute('href').replace(/review\.png$/, '');
    map.style.backgroundImage = 'url("' + folder + 'thumb.webp")';
    surface.setAttribute('aria-label', year + ' collage');
    for (const attr of ['width','height','alt']) print.setAttribute(attr, image.getAttribute(attr));
    print.src = raster(image.getAttribute('src'));
    surface.parentElement.querySelector('a.open')?.remove();
    detail = detailView(surface, print, original, folder, requestPaint);
    if (motion.matches) finishIntro();
    else startIntro(from);
  } catch {
    // A failed, interrupted or unsupported upgrade is still a real page.
    if (token === navigation) location.assign(link.href);
  }
}
for (const link of links) {
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.altKey || event.shiftKey || event.metaKey ||
        event.ctrlKey || link.origin !== location.origin) return;
    event.preventDefault();
    selectYear(link, true);
  });
}
window.addEventListener('popstate', event => {
  const link = links.find(a => Number(a.textContent) === (event.state?.review ?? initialYear));
  if (link) selectYear(link, false);
});

if (motion.matches) finishIntro();
else startIntro();
if (print.complete && !print.naturalWidth) fallbackPrint();

