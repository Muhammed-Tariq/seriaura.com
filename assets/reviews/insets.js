import { raster } from './sources.js';

// The inset uses the same native 7680 × 4320 coordinates as the print.
function position(frame, surface, view, left, top, rotation = 0, factor = 1) {
  if (!frame) return 0;
  const w = view?.w ?? Math.min(surface.clientWidth, surface.clientHeight * 16 / 9);
  const scale = w / 7680;
  const x = (view?.x ?? (surface.clientWidth - w) / 2) + left * scale;
  const y = (view?.y ?? (surface.clientHeight - w * 9 / 16) / 2) + top * scale;
  if (view && (x > view.width + 18 * scale || y > view.height + 18 * scale ||
      x + 450 * scale < 0 || y + 270 * scale < 0)) {
    if (!frame.hidden) frame.hidden = true;
    return 0;
  }
  if (frame.hidden) frame.hidden = false;
  frame.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale * factor + ') rotate(' + rotation + 'deg)';
  return scale;
}

// Keep the miniature on the same camera as the print, even between frames of
// a pinch. The original rings and shadow sit above the moving card. Even at
// full blackout there should be no text showing through from the still print.
export function oxford(surface, folder) {
  let windowFrame, size;
  function place(view) {
    const scale = position(windowFrame, surface, view, 3650, 1222);
    if (!scale) return;
    // Resize the live document itself. CSS zoom on a transformed iframe
    // can leave part of its backing surface blank in WebKit.
    const width = scale > .9 ? 800 : scale > .45 ? 400 : 200;
    if (width === size) return;
    const live = windowFrame.firstElementChild;
    size = width;
    live.width = width;
    live.height = width * 468 / 800;
    live.style.setProperty('--clock-fit', .526 * 800 / width);
  }
  function show(view) {
    if (windowFrame) return;
    const holder = document.createElement('div');
    holder.className = 'oxford-window';
    holder.style.setProperty('--foreground', 'url("' + raster(folder + 'window.webp') + '")');
    holder.setAttribute('aria-hidden', 'true');
    holder.inert = true;
    const live = document.createElement('iframe');
    live.width = 800;
    live.height = 468;
    live.tabIndex = -1;
    live.title = 'Oxford countdown';
    live.addEventListener('load', () => live.classList.add('loaded'));
    live.src = folder + 'oxford.html';
    holder.append(live);
    windowFrame = holder;
    place(view);
    surface.append(holder);
  }
  function hide() {
    windowFrame?.remove();
    windowFrame = null;
    size = null;
  }
  return { place, show, hide };
}

// The portfolio clip includes the clock and move list. Its crop matches the
// photographed window, including the dark margin around the buttons.
export function mockfish(surface, folder) {
  let game;
  function place(view) {
    if (!game) return;
    const hidden = game.hidden;
    // Keep WebKit decoding at 900 × 762 even when zoomed out. The 188 px
    // print width is applied in the camera transform, after decoding.
    position(game, surface, view, 5663.22, 3118.24, -2.8624, 188 / 900);
    if (game.hidden !== hidden) {
      if (game.hidden) game.pause();
      else game.play().catch(() => {});
    }
  }
  function show(view) {
    if (game) return;
    const video = document.createElement('video');
    video.className = 'mockfish-window';
    video.inert = true;
    video.setAttribute('aria-hidden', 'true');
    video.playsInline = video.muted = video.defaultMuted = video.loop = true;
    video.addEventListener('playing', () => video.classList.add('loaded'), { once: true });
    video.addEventListener('error', () => video.classList.remove('loaded'));
    video.src = folder + 'mockfish.mp4';
    game = video;
    place(view);
    surface.append(video);
    // Leave the still frame intact if the browser disallows autoplay.
    if (!video.hidden) video.play().catch(() => {});
  }
  function hide() {
    if (!game) return;
    game.pause();
    game.remove();
    game = null;
  }
  return { place, show, hide };
}
