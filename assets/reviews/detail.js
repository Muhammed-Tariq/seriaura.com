import { photoMap } from './sources.js';

// Coordinates below are print pixels, independent of screen density and
// zoom. The six matrix entries place a unit rectangle on the artboard.
function patch(key, low, high, a, b, c, d, e, f, native = 0) {
  const cx = e + (a + c) / 2, cy = f + (b + d) / 2;
  const rx = (Math.abs(a) + Math.abs(c)) / 2, ry = (Math.abs(b) + Math.abs(d)) / 2;
  return { key, low, high, a, b, c, d, e, f, cx, cy, rx, ry, native, area: Math.abs(a*d - b*c) / 2 };
}

// A long, tilted photo often has empty corners as big as the viewport.
// Test both of its own axes as well as the screen-aligned bounding box.
function intersects(p, view, padX = 0, padY = 0) {
  const dx = view.cx - p.cx, dy = view.cy - p.cy;
  const w = view.rx + padX, h = view.ry + padY;
  if (Math.abs(dx) > w + p.rx || Math.abs(dy) > h + p.ry) return false;
  if (!p.b && !p.c) return true;
  return Math.abs(p.a * dy - p.b * dx) <= p.area + Math.abs(p.a) * h + Math.abs(p.b) * w &&
    Math.abs(p.c * dy - p.d * dx) <= p.area + Math.abs(p.c) * h + Math.abs(p.d) * w;
}

// A close-up sees a handful of the thousands of photo fragments. Index the
// rotated bounds once, then reuse the same shortlist for nearby pan events.
// The final intersection test still uses the original tilted rectangle.
function neighbourhoods(width, height, rows) {
  const span = 480, cols = Math.ceil(width / span), count = Math.ceil(height / span);
  const col = x => Math.min(cols - 1, Math.max(0, Math.floor(x / span)));
  const row = y => Math.min(count - 1, Math.max(0, Math.floor(y / span)));
  const bins = Array.from({ length: cols * count }, () => []);
  const groups = new Map();
  for (let i = 0; i < rows.length; i++) {
    const [name, low, high, a, b, c, d, e, f, native] = rows[i];
    const p = patch('photos/' + name + '.webp', low, high, a,b,c,d,e,f,native);
    // The first, untiled previews use the short suffix s. All other
    // resolutions of the same picture share a name before the first dash.
    const family = name.split('-', 1)[0];
    const id = family === name && high && name.endsWith('s') ? name.slice(0,-1) : family;
    if (!groups.has(id)) groups.set(id, { ready: 0 });
    p.group = groups.get(id);
    p.order = i;
    p.seen = 0;
    const right = col(p.cx + p.rx), bottom = row(p.cy + p.ry);
    for (let y = row(p.cy - p.ry); y <= bottom; y++)
      for (let x = col(p.cx - p.rx); x <= right; x++) bins[y * cols + x].push(p);
  }
  let stamp = 0, previous = -1;
  const found = [];
  return function lookup({ cx, cy, rx, ry }, dx = 0, dy = 0) {
    const x0 = col(cx - rx - dx), x1 = col(cx + rx + dx);
    const y0 = row(cy - ry - dy), y1 = row(cy + ry + dy);
    const first = y0 * cols + x0, last = y1 * cols + x1;
    if (first === last) return bins[first];
    const region = first * bins.length + last;
    if (region !== previous) {
      previous = region;
      stamp++;
      found.length = 0;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          for (const p of bins[y * cols + x]) {
            if (p.seen === stamp) continue;
            p.seen = stamp;
            found.push(p);
          }
        }
      }
      found.sort((a, b) => a.order - b.order);
    }
    return found;
  };
}

export function detailView(surface, print, original, folder, repaint) {
  const canvas = document.createElement('canvas');
  canvas.className = 'detail';
  const ctx = canvas.getContext('2d');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  surface.append(canvas);
  const width = Number(print.getAttribute('width'));
  const height = Number(print.getAttribute('height'));
  const lossless = Number(document.documentElement.dataset.tiles);
  const step = lossless || 960;
  const small = navigator.deviceMemory <= 4 || matchMedia('(pointer: coarse)').matches;
  const connection = navigator.connection;
  const saving = connection?.saveData || /2g/.test(connection?.effectiveType);
  const limited = saving || connection?.effectiveType === '3g' || connection?.downlink < 2;
  const parallel = limited ? 3 : small ? 4 : 6;
  // Budget by decoded area, since photos and edge tiles have different sizes.
  const budget = (small ? 18 : 36) * 1024 * 1024;
  const cache = new Map(), pending = new Map(), failed = new Map();
  const tiles = [], lenses = [], empty = [], visiblePhotos = [];
  const masked = typeof LENS_MASKS === 'undefined' ? null : LENS_MASKS[document.documentElement.dataset.year];
  let nearby = () => empty, pass = 0;
  let base = print, preparing = false, disposed = false, fitted = 0;
  let pixelRatio, lastWidth, lastHeight, pixels = 0, timer, refine = false;
  let wanted = new Map(), planned, rendered, padX, padY, focusTile, focusPhoto;
  const prefetch = 120;
  const full = 100;
  const deep = 1.65;
  function grid(target, directory, size, overlap) {
    for (let y = 0; y < height; y += size) {
      for (let x = 0; x < width; x += size) {
        const left = Math.max(0, x - overlap), top = Math.max(0, y - overlap);
        const w = Math.min(width, x + size + overlap) - left;
        const h = Math.min(height, y + size + overlap) - top;
        const key = directory + '/' + x / size + '-' + y / size;
        const tile = patch(key + '.webp', 0, 0, w, 0, 0, h, left, top);
        if (target === tiles && lossless) tile.exact = key + '.png';
        if (target === lenses && masked) tile.opaque = !masked.includes(x / size + '-' + y / size + '.webp');
        target.push(tile);
      }
    }
  }
  grid(tiles, 'tiles', step, 2);
  if (!saving) grid(lenses, 'lens', 480, 4);

  // Prepare a continuous middle resolution while the intro is finishing.
  // Zoom never has to wait for (or decode) a 33-megapixel PNG.
  function prepare(zooming = false) {
    if (preparing || disposed || (limited && !zooming)) return;
    preparing = true;
    photoMap(folder).then(rows => {
      if (disposed) return;
      nearby = neighbourhoods(width, height, rows);
      planned = null;
      repaint();
    }).catch(() => {}); // The print is still fully zoomable on its own.
    if (print.src === original) return;
    const image = new Image();
    image.alt = '';
    image.draggable = false;
    image.decoding = 'async';
    image.fetchPriority = zooming ? 'high' : 'low';
    image.src = folder + 'focus.webp';
    image.decode().catch(error => {
      if (!lossless || disposed) throw error;
      image.src = folder + 'large.webp';
      return image.decode();
    }).then(() => {
      if (disposed) return;
      base = image;
      rendered = planned = null;
      sharpen(fitted);
      repaint();
    }).catch(() => { /* Keep the opening print under the tiles. */ });
  }

  function sharpen(fittedWidth) {
    fitted = fittedWidth;
    if (fitted * devicePixelRatio <= print.naturalWidth) {
      if (base !== print) base.remove();
      return;
    }
    prepare();
    if (base !== print && !base.isConnected) print.after(base);
  }

  function trim() {
    for (const [key, img] of cache) {
      if (pixels <= budget) break;
      if (wanted.get(key) < prefetch) continue;
      pixels -= img.naturalWidth * img.naturalHeight;
      cache.delete(key);
    }
  }

  function pump() {
    if (disposed) return;
    for (const [key, priority] of wanted) {
      if (pending.size >= parallel) break;
      if (cache.has(key) || pending.has(key) || failed.get(key) > performance.now()) continue;
      // Do not let a background polish pass occupy all the download slots.
      if (priority >= full && pending.size >= 2) break;
      if (priority >= prefetch && pixels >= budget) break;
      const image = new Image();
      image.decoding = 'async';
      image.fetchPriority = priority < 10 ? 'high' : priority >= full ? 'low' : 'auto';
      pending.set(key, image);
      image.src = folder + key;
      image.decode().then(() => {
        if (pending.get(key) !== image) return;
        pixels += image.naturalWidth * image.naturalHeight;
        cache.set(key, image);
        trim();
        // A prefetched tile may be inside the margin of the last frame.
        // Include it on the next pan even if the camera moves just a pixel.
        rendered = null;
        if (wanted.get(key) < prefetch) repaint();
      }).catch(() => {
        if (pending.get(key) === image) {
          failed.set(key, performance.now() + 5000);
          planned = null;
        }
      }).finally(() => {
        if (pending.get(key) === image) pending.delete(key);
        pump();
      });
    }
  }

  function size(w, h) {
    // A modest margin lets the compositor handle small pans at native
    // resolution without rasterizing the entire screen for every event.
    const room = n => Math.max(0, Math.floor((4096 / devicePixelRatio - n) / 2));
    padX = Math.min(144, Math.round(w * .13), room(w));
    padY = Math.min(112, Math.round(h * .13), room(h));
    const cw = w + 2 * padX, ch = h + 2 * padY;
    pixelRatio = Math.min(devicePixelRatio, 4096 / Math.max(cw, ch));
    if (w === lastWidth && h === lastHeight && canvas.width === Math.round(cw * pixelRatio)) return;
    lastWidth = w;
    lastHeight = h;
    canvas.width = Math.round(cw * pixelRatio);
    canvas.height = Math.round(ch * pixelRatio);
    canvas.style.cssText = 'left:-' + padX + 'px;top:-' + padY + 'px;width:' + cw + 'px;height:' + ch + 'px';
    rendered = planned = null;
  }

  function viewport({ x, y, w }) {
    const unit = width / w;
    const rx = lastWidth * unit / 2, ry = lastHeight * unit / 2;
    return { cx: rx - x * unit, cy: ry - y * unit, rx, ry, density: pixelRatio / unit };
  }

  // A tiny print can hold a very large original. Let its native pixels
  // reach the screen, without raising the zoom limit over the whole poster.
  function maxWidth(view) {
    const here = viewport(view);
    let density = Math.max(12, 6 * pixelRatio);
    for (const p of nearby(here)) {
      if (p.native > density && intersects(p, here)) density = p.native;
    }
    // Panning away at high magnification must never force a jump out.
    return Math.max(view.w, width * density / pixelRatio);
  }

  // Request the destination as soon as the wheel, pinch or map moves.
  // The camera can take several frames to catch up with this position.
  function aim(view, focusPoint) {
    if (!lastWidth || disposed) return;
    if (planned && planned.x === view.x && planned.y === view.y && planned.w === view.w) return;
    planned = { ...view };
    const target = viewport(view);
    const queue = [];
    if (target.density * width > 1920) prepare(true);
    // The first tick of a wheel or pinch may barely change the scale.
    // Start the one tile under the pointer now, ahead of the next frame.
    if (focusPoint && !saving) {
      const x = focusPoint.u * width, y = focusPoint.v * width;
      focusTile = tiles.find(p => Math.abs(x - p.cx) < p.rx && Math.abs(y - p.cy) < p.ry);
      // A second wheel tick or a continuing pinch can cross the print's
      // resolution in one frame. Warm just the lowest level at the finger.
      // Never speculate on a constrained connection or outside this area.
      if (!limited && target.density > .58 && target.density <= 1) {
        const point = { cx: x, cy: y, rx: 0, ry: 0 };
        focusPhoto = nearby(point).find(p => p.low === 1 && p.high && intersects(p, point));
      }
    }
    function add(p, priority) {
      const dx = Math.abs(p.cx - target.cx), dy = Math.abs(p.cy - target.cy);
      const gap = Math.max(dx - p.rx - target.rx, dy - p.ry - target.ry);
      if (gap <= 0 && intersects(p, target)) {
        const distance = p === focusTile ? 0 : Math.hypot(dx / (target.rx + p.rx), dy / (target.ry + p.ry));
        if (cache.has(p.exact)) queue.push([p.exact, priority + 10 * distance]);
        else {
          queue.push([p.key, priority + 10 * distance]);
          if (refine && p.exact && target.density < deep) queue.push([p.exact, full + distance]);
        }
      } else if (!priority && gap < 180 && !limited && pixels < budget * .9 && !cache.has(p.exact)) {
        queue.push([p.key, prefetch + gap]);
      }
    }
    if (target.density * width > 3840 || (base === print && target.density * width > 2600)) {
      for (const tile of tiles) add(tile, 0);
    } else if (focusTile) add(focusTile, 0);
    if (target.density > 1) {
      focusPhoto = null;
      for (const p of nearby(target)) {
        if (p.low >= target.density) break;
        if (target.density > p.low && (!p.high || target.density <= p.high)) add(p, 3);
      }
    } else if (focusPhoto && target.density > .58 && intersects(focusPhoto, target)) {
      queue.push([focusPhoto.key, 1]);
    }
    if (refine && target.density >= deep) {
      for (const lens of lenses) add(lens, full);
    }
    wanted = new Map(queue.sort((a, b) => a[1] - b[1]));
    for (const [key, image] of pending) {
      if (wanted.has(key)) continue;
      pending.delete(key);
      image.removeAttribute('src');
    }
    trim();
    pump();
  }

  function draw(view, moving, destination = view) {
    if (!print.naturalWidth) return;
    canvas.hidden = false;
    const here = viewport(view);
    if (moving || here.density < .92) {
      clearTimeout(timer);
      timer = 0;
      if (refine) planned = null;
      refine = false;
    } else if (!timer && !refine && !saving && (lossless || here.density >= deep)) {
      // A stationary camera can afford the pixel-exact pass, or a smaller,
      // edge-aware tile at deep zoom. Photographs never wait for either.
      const delay = limited ? 780 : here.density >= deep ? 210 : 380;
      timer = setTimeout(() => { timer = 0; refine = true; planned = null; repaint(); }, delay);
    }
    aim(destination);
    // Repaint once at rest so fractional CSS translations never leave
    // small lettering between two physical pixels after a drag.
    if (moving && rendered && rendered.w === view.w) {
      const dx = view.x - rendered.x, dy = view.y - rendered.y;
      if (Math.abs(dx) <= padX && Math.abs(dy) <= padY) {
        canvas.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0)';
        return;
      }
    }
    rendered = { ...view };
    canvas.style.transform = '';
    const cw = lastWidth + padX * 2, ch = lastHeight + padY * 2;
    ctx.setTransform(canvas.width / cw, 0, 0, canvas.height / ch, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingQuality = moving ? 'low' : 'medium';
    const scale = view.w / width;
    ctx.translate(view.x + padX, view.y + padY);
    ctx.scale(scale, scale);
    const visible = p => intersects(p, here, padX / scale, padY / scale);
    function paint(p, key) {
      const img = cache.get(key);
      if (!img) return;
      cache.delete(key);
      cache.set(key, img);
      ctx.save();
      ctx.transform(p.a, p.b, p.c, p.d, p.e, p.f);
      ctx.drawImage(img, 0, 0, 1, 1);
      ctx.restore();
    }
    // Skip the lower tier only with complete opaque coverage of the canvas,
    // including pan margins. Keep it at the antialiased outer edges and
    // beneath any missing or transparent tile. Native photos still go last.
    const zoom = here.density >= deep ? lenses.filter(visible) : empty;
    const covered = zoom.length && view.x + padX < -1 && view.y + padY < -1 &&
      view.x + view.w > lastWidth + padX + 1 && view.y + scale * height > lastHeight + padY + 1 &&
      zoom.every(p => p.opaque && cache.has(p.key));
    if (!covered) {
      const near = here.density * width > 2600 ? tiles.filter(visible) : empty;
      if (!near.length || near.some(p => !cache.has(p.key) && !cache.has(p.exact))) {
        ctx.drawImage(base, 0, 0, width, height);
      }
      for (const tile of near) paint(tile, cache.has(tile.exact) ? tile.exact : tile.key);
    }
    for (const lens of zoom) paint(lens, lens.key);
    if (here.density > 1) {
      // Keep a preview while a finer tile is missing. Once the visible
      // portion is complete, paint just one tier to avoid doubling the
      // translucent edges of shadows, thin strokes and tilted pictures.
      pass++;
      visiblePhotos.length = 0;
      for (const p of nearby(here, padX / scale, padY / scale)) {
        if (p.low >= here.density) break;
        if (!visible(p)) continue;
        const loaded = cache.has(p.key);
        if (!p.high || here.density <= p.high) {
          if (!loaded) p.group.ready = -pass;
          else if (p.group.ready !== -pass) p.group.ready = pass;
        }
        if (loaded) visiblePhotos.push(p);
      }
      for (const p of visiblePhotos) {
        if (p.high && here.density > p.high && p.group.ready === pass) continue;
        paint(p, p.key);
      }
    }
  }
  function hide() {
    clearTimeout(timer);
    timer = 0;
    refine = false;
    rendered = planned = focusTile = focusPhoto = null;
    wanted.clear();
    for (const image of pending.values()) image.removeAttribute('src');
    pending.clear();
    canvas.hidden = true;
    canvas.width = canvas.height = 0;
    lastWidth = 0;
    trim();
  }
  function destroy() {
    disposed = true;
    hide();
    cache.clear();
    if (base !== print) base.remove();
    canvas.remove();
  }
  return { size, aim, draw, hide, maxWidth, prepare, sharpen, destroy };
}
