// The static build supplies lossless 960 px crops with a two-pixel bleed.
// Source previews and the smaller, 1080p years also work with just the PNG.
export function detailView(surface, print, original, folder, repaint) {
  const canvas = document.createElement('canvas');
  canvas.className = 'detail';
  const ctx = canvas.getContext('2d');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  surface.append(canvas);
  const width = Number(print.getAttribute('width'));
  const height = Number(print.getAttribute('height'));
  const tileSize = Number(document.documentElement.dataset.tiles);
  const cache = new Map();
  let timer, pixelRatio, lastWidth, lastHeight, needed = new Set();
  let base = print, upgrading = false, disposed = false;

  // Keep the first frame inexpensive on small screens. After the intro, a
  // desktop or tablet with more physical pixels can use a sharper overview.
  async function sharpen(fittedWidth) {
    const demand = fittedWidth * devicePixelRatio;
    if (upgrading || demand <= base.naturalWidth || base.naturalWidth >= width) return;
    upgrading = true;
    const image = new Image();
    image.alt = '';
    image.draggable = false;
    image.src = tileSize && demand <= 3840 ? folder + 'large.webp' : original;
    try {
      await image.decode();
      if (disposed) return;
      if (base !== print) base.remove();
      base = image;
      print.after(base);
      repaint();
    } catch {
      // The lossless 1080p print is still present and zoom remains available.
    } finally { upgrading = false; }
  }

  function request(key, url) {
    if (cache.has(key)) return;
    const image = new Image();
    image.decoding = 'async';
    const item = { image, loaded: false };
    cache.set(key, item);
    image.src = url;
    image.decode().then(() => {
      item.loaded = true;
      if (needed.has(key)) repaint();
    }).catch(() => {
      // Retain the overview behind a failed tile. A later pan can retry it.
      if (cache.get(key) === item) cache.delete(key);
    });
  }
  function size(w, h) {
    pixelRatio = Math.min(devicePixelRatio, 4096 / Math.max(w, h));
    if (w === lastWidth && h === lastHeight && canvas.width === Math.round(w * pixelRatio)) return;
    lastWidth = w;
    lastHeight = h;
    canvas.width = Math.round(w * pixelRatio);
    canvas.height = Math.round(h * pixelRatio);
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  }
  function draw({x, y, w}, moving) {
    if (!print.naturalWidth) return;
    canvas.hidden = false;
    ctx.clearRect(0, 0, lastWidth, lastHeight);
    ctx.imageSmoothingQuality = moving ? 'low' : 'high';
    ctx.drawImage(base, x, y, w, w * height / width);
    const scale = w / width;
    clearTimeout(timer);
    needed = new Set();
    if (width <= base.naturalWidth || w * pixelRatio < base.naturalWidth * 1.08) return;
    if (!tileSize) {
      needed.add('original');
      const full = cache.get('original');
      if (full?.loaded) ctx.drawImage(full.image, x, y, w, w * height / width);
      else timer = setTimeout(() => request('original', original), moving ? 100 : 0);
      return;
    }
    // Limit requests to the viewport. The small overlaps cover fractional
    // device pixels at the tile boundaries, including at non-integer zoom.
    const left = Math.max(0, Math.floor(-x / (tileSize * scale)));
    const top = Math.max(0, Math.floor(-y / (tileSize * scale)));
    const right = Math.ceil(Math.min(width, (lastWidth - x) / scale) / tileSize);
    const bottom = Math.ceil(Math.min(height, (lastHeight - y) / scale) / tileSize);
    for (let row = top; row < bottom; row++) {
      for (let column = left; column < right; column++) {
        const key = column + '-' + row;
        needed.add(key);
        const tile = cache.get(key);
        if (!tile?.loaded) continue;
        cache.delete(key);
        cache.set(key, tile);
        const img = tile.image;
        ctx.drawImage(img, x + Math.max(0, column * tileSize - 2) * scale,
          y + Math.max(0, row * tileSize - 2) * scale, img.width * scale, img.height * scale);
      }
    }
    // A pinch can pass through a dozen tiles in a few frames. Wait for
    // movement to settle before starting downloads for the new area.
    timer = setTimeout(() => {
      for (const key of needed) request(key, folder + 'tiles/' + key + '.png');
      for (const key of cache.keys()) {
        if (cache.size <= Math.max(12, needed.size + 4)) break;
        if (!needed.has(key)) cache.delete(key);
      }
    }, moving ? 90 : 0);
  }
  function hide() {
    clearTimeout(timer);
    needed.clear();
    canvas.hidden = true;
    canvas.width = 0;
    lastWidth = 0;
    cache.clear();
  }
  function destroy() {
    disposed = true;
    hide();
    if (base !== print) base.remove();
    canvas.remove();
  }
  return { size, draw, hide, width, sharpen, destroy };
}

