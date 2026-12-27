/* The clearspace example becomes the playing field for both rounds. */
document.addEventListener('DOMContentLoaded', () => {
  const example = document.querySelector('.space-good');
  if (!example) return;
  const box = example.querySelector('.example-art');
  const pair = box.querySelector('.clearspace-pair');
  const logo = pair.querySelector('.protected-mark');
  const image = logo.querySelector('img');
  const partner = pair.querySelector('.partner-mark');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hold = 760;
  logo.style.setProperty('--hold', hold + 'ms');
  logo.insertAdjacentHTML('beforeend', `
    <svg class="clearspace-proof" aria-hidden="true">
      <svg viewBox="0 0 2030 618" overflow="visible">
        <path d="M96 0H0V96M1934 0H2030V96M2030 522V618H1934M96 618H0V522"/>
      </svg>
      <rect width="100%" height="100%" pathLength="1"/>
    </svg>`);
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'partner-handle';
  handle.setAttribute('aria-label', 'Move /joshbuild with the arrow keys. Escape to reset.');
  partner.before(handle);
  handle.append(partner);
  partner.draggable = false;
  example.querySelector('figcaption').insertAdjacentHTML('beforeend',
    '<span class="drag-hint"><svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M10 1v18M1 10h18M7 4l3-3 3 3M16 7l3 3-3 3M7 16l3 3 3-3M4 7l-3 3 3 3"/></svg>Drag /joshbuild</span>');

  const dialog = document.createElement('dialog');
  dialog.className = 'clearspace-arena';
  dialog.setAttribute('aria-label', 'Corner Seriaura with /joshbuild');
  dialog.innerHTML = '<div class="image-preview-toolbar"><button type="button" class="image-preview-close clearspace-exit" aria-label="Exit clearspace chase"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>';
  const frameBorder = document.createElement('div');
  frameBorder.className = 'clearspace-frame';
  dialog.append(frameBorder);
  box.append(dialog);
  const state = example.dataset;
  state.stage = 'box';
  const runner = {el:logo}, player = {el:handle};
  const marks = [runner, player];
  let width, height, margin, topMargin, drag, pending, frame, previous, started, trappedAt, idle;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const smoothstep = t => t * t * (3 - 2 * t);
  const field = () => dialog.open ? dialog : box;
  const playable = () => state.stage === 'box' || state.stage === 'full';

  // Store centres relative to the play area, including the one-heart margin.
  // CSS still sets the resting sizes and common baseline at every breakpoint.
  function measure() {
    for (const {el} of marks) el.style.translate = '';
    const area = field().getBoundingClientRect();
    width = area.width;
    height = area.height;
    margin = Math.min(width, height) * (dialog.open ? .027 : .04);
    // Leave the top right cross clear even when a logo reaches that corner.
    topMargin = dialog.open ? Math.max(margin, dialog.querySelector('.image-preview-toolbar').offsetTop + 32) : margin;
    for (const item of marks) {
      const rect = item.el.getBoundingClientRect();
      item.w = rect.width / 2;
      item.h = rect.height / 2;
      item.x = item.homeX = rect.left - area.left + item.w;
      item.y = item.homeY = rect.top - area.top + item.h;
    }
    if (dialog.open) {
      dialog.style.setProperty('--margin', margin + 'px');
      dialog.style.setProperty('--top-margin', topMargin + 'px');
    }
  }
  function place(item, x, y) {
    item.x = clamp(x, margin + item.w, width - margin - item.w);
    item.y = clamp(y, topMargin + item.h, height - margin - item.h);
    item.el.style.translate = (item.x - item.homeX) + 'px ' + (item.y - item.homeY) + 'px';
  }
  function unpin() {
    if (!trappedAt) return;
    trappedAt = 0;
    image.style.transformOrigin = '';
    example.classList.remove('is-cornered', 'is-crowded');
  }
  function wake() {
    if (!frame) {
      started = previous = performance.now();
      frame = requestAnimationFrame(flee);
    }
  }
  function flee(now) {
    frame = 0;
    // A high-rate pen or mouse can deliver several moves in one paint.
    // Only sample the field and write transforms for the latest one.
    const oldX = player.x;
    if (pending) {
      const area = field().getBoundingClientRect();
      place(player, pending.x - area.left, pending.y - area.top);
      pending = null;
    }
    if (!playable()) return;
    const dt = clamp(now - previous, 1, 34) / 1000;
    previous = now;
    // Lean just the ink. Neither the grip point nor the hit boxes rotate.
    if (!reduced.matches) {
      const tilt = clamp((player.x - oldX) / dt / 580, -2.75, 2.75);
      partner.style.rotate = tilt ? tilt.toFixed(2) + 'deg' : '';
    }
    const dx = runner.x - player.x, dy = runner.y - player.y;
    const rx = runner.w + player.w, ry = runner.h + player.h;
    const gap = Math.hypot(Math.max(0, Math.abs(dx) - rx), Math.max(0, Math.abs(dy) - ry));
    const reach = Math.min(width, height) * .22;
    const edgeX = Math.min(runner.x, width - runner.x) <= runner.w + margin + 1;
    const edgeY = Math.min(runner.y - topMargin, height - margin - runner.y) <= runner.h + 1;
    const overlapping = Math.abs(dx) < rx && Math.abs(dy) < ry;
    example.classList.toggle('is-overlapping', overlapping);

    // Only sustained pressure against two walls counts. Backing off releases it.
    if (edgeX && edgeY && gap < reach * .42) {
      example.classList.toggle('is-crowded', overlapping);
      if (!trappedAt) {
        trappedAt = now;
        image.style.rotate = '';
        image.style.transformOrigin = (runner.x < width / 2 ? 'left' : 'right') + (runner.y < height / 2 ? ' top' : ' bottom');
        example.classList.add('is-cornered');
        clearTimeout(idle);
      }
      if (now - trappedAt >= hold) {
        example.classList.remove('is-cornered');
        fracture();
        return;
      }
    } else {
      unpin();
      if (gap >= reach) {
        image.style.rotate = '';
        if (partner.style.rotate) frame = requestAnimationFrame(flee);
        return;
      }
      // Repel the lettering by its footprint rather than just its centre.
      // A blocked component slides along the wall instead of changing sides.
      let vx = dx / rx, vy = dy / ry;
      if (edgeX && vx * (runner.x - width / 2) >= 0) vx = 0;
      if (edgeY && vy * (runner.y - height / 2) >= 0) vy = 0;
      if (!vx && !vy) {
        if (edgeX && edgeY) {
          image.style.rotate = partner.style.rotate = '';
          return;
        }
        if (edgeY) vx = runner.x < width / 2 ? -1 : 1;
        else vy = runner.y <= height / 2 ? -1 : 1;
      }
      // Ease into a run and slow as the gap opens. Cushion each axis
      // separately so the logo can slide along one wall towards another.
      const speed = Math.max(width, height) * (dialog.open ? .82 : 1.25);
      const pace = smoothstep(clamp((now - started) / 105, 0, 1)) * (.07 + .93 * smoothstep(1 - gap / reach));
      const stride = dt * speed * pace / Math.hypot(vx, vy);
      const step = (delta, room) => Math.sign(delta) * Math.min(Math.abs(delta), room * (1 - Math.exp(-dt / .035)));
      const roomX = (vx < 0 ? runner.x : width - runner.x) - margin - runner.w;
      const roomY = (vy < 0 ? runner.y - topMargin : height - runner.y - margin) - runner.h;
      const along = step(vx * stride, roomX);
      if (!reduced.matches) image.style.rotate = clamp(along / dt / 650, -1.65, 1.65).toFixed(2) + 'deg';
      place(runner, runner.x + along, runner.y + step(vy * stride, roomY));
    }
    frame = requestAnimationFrame(flee);
  }

  function animate(el, frames, duration, options = {}) {
    if (reduced.matches) return Promise.resolve();
    return el.animate(frames, {duration, easing:'ease-in-out', fill:'both', ...options}).finished.catch(() => {});
  }
  // The clip and its one-pixel rim share the same bounds and timeline.
  // Move the rim just beyond the viewport during the full-screen chase.
  const fullBorder = {inset:'-1px',borderRadius:'0px'};
  const clip = ({inset, borderRadius}) => 'inset(' + inset + ' round ' + borderRadius + ')';
  function panelBounds(r) {
    const edges = [r.top, dialog.clientWidth - r.right, dialog.clientHeight - r.bottom, r.left];
    const {backgroundColor, borderRadius} = getComputedStyle(box);
    const border = {inset:edges.join('px ') + 'px',borderRadius};
    return {border, surface:{clipPath:clip(border),backgroundColor}};
  }
  function translate(x,y) {
    return 'translate(' + x + 'px,' + y + 'px)';
  }
  // The inside of the bend faces the new space. Land with the feet on
  // the baseline while the last few pixels of the wall finish moving.
  function escapePath(x, y) {
    const inward = runner.y < height / 2 ? 1 : -1;
    const curve = inward * Math.min(48, Math.hypot(x, y) * .14);
    const turn = -inward * Math.sign(x) * 4;
    return [
      {transform:translate(x, y)},
      {transform:translate(x * .62, y * .6 + curve) + ' rotate(' + turn + 'deg) scale(1.04,.98)', offset:.4},
      {transform:translate(-x * .012, -y * .018) + ' rotate(' + (-turn / 3) + 'deg) scale(.985,1.02)', offset:.835},
      {transform:translate(0, 0)}
    ];
  }
  async function expand() {
    state.stage = 'expanding';
    const panel = box.getBoundingClientRect();
    const before = marks.map(item => ({x:panel.left + item.x, y:panel.top + item.y}));
    dialog.prepend(pair);
    dialog.showModal();
    handle.focus({preventScroll:true});
    // Reparenting a captured element releases its pointer in some browsers.
    if (drag) handle.setPointerCapture(drag.id);
    measure();
    place(player, before[1].x, before[1].y);
    // Escape into the space opened by the moving wall. If the example is
    // near the edge of the screen, take the longer way out instead.
    const left = player.x > width * .72 || (player.x > width * .28 && before[0].x < player.x);
    const up = player.y > height * .68 || (player.y > height * .32 && before[0].y < player.y);
    place(runner, width * (left ? .23 : .77), height * (up ? .21 : .79));
    example.classList.remove('is-overlapping');
    const duration = 660;
    const bounds = panelBounds(panel);
    await Promise.all([
      animate(dialog, [bounds.surface, {clipPath:clip(fullBorder),backgroundColor:getComputedStyle(dialog).backgroundColor}], duration),
      animate(frameBorder, [bounds.border, fullBorder], duration),
      animate(logo, escapePath(before[0].x - runner.x, before[0].y - runner.y), duration),
      animate(handle, [{transform:translate(before[1].x - player.x, before[1].y - player.y)},{transform:'none'}], duration)
    ]);
    if (state.stage !== 'expanding') return;
    clearEffects();
    unpin();
    state.stage = 'full';
    resize();
    if (drag) wake();
  }

  // Cut on the boundaries of the five glyphs in the 1886 × 474 master.
  // Both halves of each glyph use the same zigzag. Each heart gets one
  // piece of its own, with its pivot on the centre of the original pixels.
  function cut(layer, vertices, x, y) {
    const part = image.cloneNode();
    part.removeAttribute('style');
    part.className = '';
    part.loading = 'eager';
    const point = (x, y) => (x / 1886 * 100) + '% ' + (y / 474 * 100) + '%';
    part.style.clipPath = 'polygon(' + vertices.map(([x,y]) => point(x,y)).join(',') + ')';
    part.style.transformOrigin = point(x, y);
    layer.append(part);
    return part;
  }
  function heart(layer, i) {
    const x = 595 + i * 104;
    return cut(layer, [[x,0],[x+72,0],[x+72,72],[x,72]], x+36, 36);
  }
  async function fracture() {
    const reassemble = !dialog.open;
    state.stage = reassemble ? 'cracking' : 'burst';
    clearTimeout(idle);
    if (!reassemble) example.classList.remove('is-overlapping');
    if (reduced.matches) return reassemble ? expand() : contract();

    const pieces = document.createElement('div');
    pieces.className = 'clearspace-fragments';
    pieces.setAttribute('aria-hidden','true');
    logo.append(pieces);
    image.style.visibility = 'hidden';
    const flights = [];
    const horizontal = runner.x < width / 2 ? 1 : -1;
    const vertical = runner.y < height / 2 ? 1 : -1;
    const size = runner.w * 2;
    function launch(piece, x, y) {
      const u = x / 1886 - .5, v = y / 474 - .5;
      const i = flights.length;
      const variation = Math.sin(i * 2.4);
      const delay = (0.5 - horizontal * u) * 76;
      if (reassemble) {
        // The crack travels from the point of contact towards the wall.
        // The fragments hang for a beat, then catch on the original baseline.
        const dx = size * (horizontal * .085 + u * .26 + variation * .022);
        const dy = size * (vertical * .078 + v * .237 + variation * .025);
        const pose = n => translate(dx*n, dy*n) + ' rotate(' + (variation * 16 * n) + 'deg)';
        flights.push(animate(piece, [
          {transform:pose(0), easing:'cubic-bezier(.15,.7,.25,1)'},
          {transform:pose(1), offset:.36, easing:'ease-in'},
          {transform:pose(.89), offset:.52, easing:'cubic-bezier(.54,0,.4,1)'},
          {transform:pose(-.055), offset:.84, easing:'ease-out'},
          {transform:pose(0)}
        ], 555, {delay, easing:'linear'}));
      } else {
        // The second time the halves spin away independently and fall.
        // Keep the whole arc on the open side of both walls.
        const reach = Math.min(size * 1.75, width * .38, height * .38);
        const vx = reach * (horizontal * (.77 + .22 * variation) + u * .94);
        const vy = reach * (vertical * (.92 + .22 * Math.cos(i * 1.6)) + v * .77 - .34);
        const spin = variation * 150;
        const arc = [0, .15, .32, .5, .67, .83, 1].map(t => ({
          offset:t,
          transform:translate(vx*t*(1.3-.3*t), vy*t+reach*.48*t*t) + ' rotate(' + spin*t + 'deg)',
          opacity:1 - smoothstep(clamp((t - .5) * 2, 0, 1))
        }));
        flights.push(animate(piece, arc, 710 + variation * 95, {delay, easing:'linear'}));
      }
    }
    const edges = [0,375,735,1145,1520,1886];
    for (let i=0; i<5; i++) {
      const a = edges[i], b = edges[i+1], mid = (a+b)/2;
      const rise = i % 2 ? 1 : -1;
      const seam = [[a,282-rise*55],[mid+31,285+rise*16],[mid-28,303-rise*15],[b,302+rise*58]];
      launch(cut(pieces, [[a,107],[b,107],...seam.slice().reverse()], mid, 196), mid, 196);
      launch(cut(pieces, [...seam,[b,474],[a,474]], mid, 387), mid, 387);
    }
    for (let i=0; i<7; i++) launch(heart(pieces,i), 631+i*104, 36);
    await Promise.all(flights);
    if (!pieces.isConnected) return;
    if (reassemble) {
      pieces.remove();
      image.style.visibility = '';
      expand();
    } else contract();
  }

  // The lettering arrives first. The seven hearts drop into their own
  // slots in reading order, finishing just as the two layouts coincide.
  function restoreLogo(home, duration) {
    if (reduced.matches) return;
    image.style.clipPath = 'inset(22.57% 0 0)';
    const hearts = document.createElement('div');
    hearts.className = 'clearspace-hearts';
    hearts.setAttribute('aria-hidden','true');
    logo.append(hearts);
    const land = [
      {transform:'translateY(-25%)',opacity:0},
      {transform:'translateY(3%)',opacity:1,offset:.7},
      {transform:'translateY(0)',opacity:1}
    ];
    return Promise.all([
      animate(logo, [{transform:home},{transform:home}], duration),
      animate(image, land, 240, {delay:duration - 430}),
      ...Array.from({length:7}, (_,i) => animate(heart(hearts, i), land, 180, {delay:duration - 340 + 26*i}))
    ]);
  }

  async function contract() {
    if (state.stage === 'returning') return;
    const broken = state.stage === 'burst';
    const panel = box.getBoundingClientRect();
    const bounds = panelBounds(panel);
    const {backgroundColor} = getComputedStyle(dialog);
    const {inset, borderRadius} = getComputedStyle(frameBorder);
    // Preserve the exact mid-flight pose when Escape interrupts expansion.
    const before = marks.map(({el,x,y,homeX,homeY}) => {
      const pose = getComputedStyle(el).transform;
      return translate(x - homeX, y - homeY) + (pose === 'none' ? '' : ' ' + pose);
    });
    state.stage = 'returning';
    // Escape can interrupt the burst while its fragments are still visible.
    if (broken) logo.querySelector('.clearspace-fragments')?.remove();
    clearEffects();
    unpin();
    example.classList.remove('is-overlapping', 'is-dragging');
    cancelAnimationFrame(frame);
    pending = null;
    image.style.rotate = partner.style.rotate = '';
    image.style.visibility = '';
    measure();
    // Both layouts centre the same pair. Move each mark home in step with
    // the edges of the panel, so reparenting at the end is invisible.
    const duration = 600;
    const dx = panel.left + (panel.width - width) / 2;
    const dy = panel.top + (panel.height - height) / 2;
    await Promise.all([
      animate(dialog, [{clipPath:clip({inset,borderRadius}),backgroundColor}, bounds.surface], duration),
      animate(frameBorder, [{inset,borderRadius}, bounds.border], duration),
      ...marks.map(({el},i) => {
        const home = translate(dx,dy);
        if (broken && el === logo) return restoreLogo(home, duration);
        return animate(el, [{transform:before[i]},{transform:home}], duration);
      })
    ]);
    if (state.stage === 'returning') reset();
  }

  function clearEffects() {
    for (const el of [dialog, frameBorder, logo, handle, image]) el.getAnimations().forEach(effect => effect.cancel());
  }
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(idle);
    unpin();
    if (drag && handle.hasPointerCapture(drag.id)) handle.releasePointerCapture(drag.id);
    pending = drag = null;
    const expanded = dialog.open;
    clearEffects();
    example.classList.remove('is-playing', 'is-dragging', 'is-overlapping');
    logo.querySelector('.clearspace-fragments')?.remove();
    logo.querySelector('.clearspace-hearts')?.remove();
    image.style.clipPath = '';
    image.style.visibility = '';
    image.style.rotate = partner.style.rotate = '';
    if (expanded) {
      dialog.close();
      box.append(pair);
      handle.focus({preventScroll:true});
    }
    for (const {el} of marks) {
      const from = el.style.translate;
      el.style.translate = '';
      if (!expanded && from) animate(el, [{translate:from},{translate:'0px 0px'}], 390,
        {fill:'none',easing:'cubic-bezier(.2,.8,.25,1.06)'});
    }
    width = 0;
    state.stage = 'box';
  }
  function move(x, y) {
    clearTimeout(idle);
    example.classList.add('is-playing');
    place(player, x, y);
    wake();
  }
  handle.addEventListener('pointerdown', event => {
    if (!playable() || !event.isPrimary || event.button !== 0) return;
    clearTimeout(idle);
    // If the player catches it during the return spring, grab it in place.
    const moving = !width && handle.getAnimations().length;
    const positions = moving && marks.map(({el}) => el.getBoundingClientRect());
    clearEffects();
    example.classList.add('is-playing', 'is-dragging');
    if (!width) measure();
    if (positions) {
      const area = box.getBoundingClientRect();
      marks.forEach((item,i) => place(item, positions[i].left - area.left + item.w, positions[i].top - area.top + item.h));
    }
    const rect = handle.getBoundingClientRect();
    drag = {id:event.pointerId, x:event.clientX - rect.left - player.w, y:event.clientY - rect.top - player.h};
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id || state.stage === 'burst' || state.stage === 'returning') return;
    pending = {x:event.clientX - drag.x, y:event.clientY - drag.y};
    wake();
  });
  function release(event) {
    if (event.pointerId !== drag?.id) return;
    drag = null;
    example.classList.remove('is-dragging');
    if (state.stage === 'box') idle = setTimeout(reset, 950);
  }
  handle.addEventListener('pointerup', release);
  handle.addEventListener('pointercancel', release);
  handle.addEventListener('lostpointercapture', event => {
    if (!handle.hasPointerCapture(event.pointerId)) release(event);
  });
  handle.addEventListener('blur', () => {
    if (state.stage === 'box' && !drag && width) reset();
  });
  handle.addEventListener('keydown', event => {
    if (!playable()) return;
    const arrows = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if (!arrows[event.key]) return;
    event.preventDefault();
    if (!width) measure();
    const [x,y] = arrows[event.key];
    move(player.x + x * width / 24, player.y + y * height / 16);
  });
  // WebKit can leave focus on the document while a button is dragged.
  // The full-screen round uses the native dialog cancel event instead.
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || dialog.open || !width) return;
    if (event.target !== handle && !drag && state.stage !== 'cracking') return;
    event.preventDefault();
    reset();
  });
  function dismiss() {
    if (dialog.open) contract();
    else reset();
  }
  dialog.addEventListener('cancel', event => {event.preventDefault();dismiss();});
  dialog.querySelector('.clearspace-exit').addEventListener('click', dismiss);
  dialog.addEventListener('wheel', event => event.preventDefault(), {passive:false});
  function resize() {
    if (!width || !playable()) return;
    const area = field().getBoundingClientRect();
    if (area.width === width && area.height === height) return;
    const points = marks.map(item => [item.x / width, item.y / height]);
    measure();
    marks.forEach((item,i) => place(item, points[i][0]*width, points[i][1]*height));
  }
  window.addEventListener('resize', resize);
  reduced.addEventListener('change', () => {
    if (!reduced.matches) return;
    image.style.rotate = partner.style.rotate = '';
    example.getAnimations({subtree:true}).forEach(effect => effect.finish());
  });
  window.addEventListener('pagehide', reset);
}, {once:true});
