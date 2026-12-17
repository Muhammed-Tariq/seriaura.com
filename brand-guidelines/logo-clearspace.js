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
  let width, height, margin, topMargin, drag, frame, previous, started, trappedAt, idle;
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
  }
  function place(item, x, y) {
    item.x = clamp(x, margin + item.w, width - margin - item.w);
    item.y = clamp(y, topMargin + item.h, height - margin - item.h);
    item.el.style.translate = (item.x - item.homeX) + 'px ' + (item.y - item.homeY) + 'px';
  }
  function unpin() {
    trappedAt = 0;
    example.classList.remove('is-cornered', 'is-crowded');
  }
  function wake() {
    if (!frame && playable()) {
      started = previous = performance.now();
      frame = requestAnimationFrame(flee);
    }
  }
  function flee(now) {
    frame = 0;
    if (!playable()) return;
    const dt = clamp(now - previous, 1, 34) / 1000;
    previous = now;
    const dx = runner.x - player.x, dy = runner.y - player.y;
    const rx = runner.w + player.w, ry = runner.h + player.h;
    const gap = Math.hypot(Math.max(0, Math.abs(dx) - rx), Math.max(0, Math.abs(dy) - ry));
    const reach = Math.min(width, height) * .22;
    const edgeX = Math.min(runner.x, width - runner.x) <= runner.w + margin + 1;
    const edgeY = Math.min(runner.y - topMargin, height - margin - runner.y) <= runner.h + 1;
    const overlapping = Math.abs(dx) < rx && Math.abs(dy) < ry;
    handle.style.opacity = overlapping ? '.38' : '';

    // Only sustained pressure against two walls counts. Backing off releases it.
    if (edgeX && edgeY && gap < reach * .42) {
      example.classList.toggle('is-crowded', overlapping);
      if (!trappedAt) {
        trappedAt = now;
        example.classList.add('is-cornered');
        clearTimeout(idle);
      }
      if (now - trappedAt >= 760) {
        trappedAt = 0;
        example.classList.remove('is-cornered');
        fracture();
        return;
      }
    } else {
      unpin();
      if (gap >= reach) return;
      // Repel the lettering by its footprint rather than just its centre.
      // A blocked component slides along the wall instead of changing sides.
      let vx = dx / rx, vy = dy / ry;
      if (edgeX && vx * (runner.x - width / 2) >= 0) vx = 0;
      if (edgeY && vy * (runner.y - height / 2) >= 0) vy = 0;
      if (!vx && !vy) {
        if (edgeX && edgeY) return;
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
      place(runner, runner.x + step(vx * stride, roomX), runner.y + step(vy * stride, roomY));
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
    handle.style.opacity = '';
    const duration = 660;
    const bounds = panelBounds(panel);
    await Promise.all([
      animate(dialog, [bounds.surface, {clipPath:clip(fullBorder),backgroundColor:'#363636'}], duration),
      animate(frameBorder, [bounds.border, fullBorder], duration),
      ...marks.map(({el,x,y}, i) => {
        const from = translate(before[i].x - x, before[i].y - y);
        return animate(el, [{transform:from},{transform:'none'}], duration);
      })
    ]);
    if (state.stage !== 'expanding') return;
    clearEffects();
    unpin();
    state.stage = 'full';
    resize();
    if (drag) wake();
  }

  // Adjacent triangles share jagged cuts through the original lettering.
  // Separate the seven hearts along the clear strip above the letters.
  async function fracture() {
    const reassemble = !dialog.open;
    state.stage = reassemble ? 'cracking' : 'burst';
    clearTimeout(idle);
    if (!reassemble) handle.style.opacity = '';
    const pieces = document.createElement('div');
    pieces.className = 'clearspace-fragments';
    pieces.setAttribute('aria-hidden','true');
    logo.append(pieces);
    image.style.visibility = 'hidden';
    const flights = [];
    const size = runner.w * 2;
    const inward = runner.x < width / 2 ? 1 : -1;
    const lift = runner.y < height / 2 ? .34 : -.52;
    function shard(vertices) {
      const fragment = image.cloneNode();
      fragment.removeAttribute('style');
      fragment.loading = 'eager';
      fragment.style.clipPath = 'polygon(' + vertices.map(([x,y]) => x + '% ' + y + '%').join(',') + ')';
      const x = vertices.reduce((sum,p) => sum + p[0],0) / vertices.length;
      const y = vertices.reduce((sum,p) => sum + p[1],0) / vertices.length;
      fragment.style.transformOrigin = x + '% ' + y + '%';
      pieces.append(fragment);
      const dx = size * ((x - 50) / 85 + inward * (reassemble ? .56 : .32) + Math.random() * .24 - .12);
      const dy = size * ((y - 50) / 130 + lift * (reassemble ? 1.6 : 1) - Math.random() * .36);
      const spin = Math.random() * 210 - 105;
      const pose = t => translate(dx*t, dy*t + size*.34*t*t) + ' rotate(' + spin*t + 'deg)';
      if (reassemble) {
        // The same cuts open twice. The first time each piece retraces its
        // flight, settling back into the lettering before the walls move.
        flights.push(animate(fragment, [
          {transform:'none'}, {transform:pose(.04),offset:.12}, {transform:pose(.34)}
        ], 330, {iterations:2,direction:'alternate'}));
      } else flights.push(animate(fragment, [
        {transform:'none',opacity:1}, {transform:pose(.035),opacity:1,offset:.18},
        {transform:pose(.59),opacity:.75,offset:.57}, {transform:pose(1),opacity:0}
      ], 700 + Math.random() * 200));
    }
    if (!reduced.matches) {
      for (let i = 0; i < 7; i++) {
        const x = (579 + i * 104) * 100 / 1886;
        shard([[x,0],[x+5.5,0],[x+5.5,22.57],[x,22.57]]);
      }
      const rows = [22.57,60,100].map((y,j) => Array.from({length:9}, (_,i) =>
        [i*12.5 + (i && i < 8 ? Math.random()*9-4.5 : 0), y + (j === 1 ? Math.random()*28-14 : 0)]));
      for (let j=0;j<2;j++) for (let i=0;i<8;i++) {
        const [a,b] = rows[j].slice(i,i+2), [c,d] = rows[j+1].slice(i,i+2);
        shard([a,b,c]); shard([b,c,d]);
      }
    }
    await Promise.all(flights);
    if (!pieces.isConnected) return;
    if (reassemble) {
      pieces.remove();
      image.style.visibility = '';
      expand();
    } else contract();
  }

  async function contract() {
    if (state.stage === 'returning') return;
    const broken = state.stage === 'burst';
    const panel = box.getBoundingClientRect();
    const bounds = panelBounds(panel);
    const {backgroundColor} = getComputedStyle(dialog);
    const {inset, borderRadius} = getComputedStyle(frameBorder);
    const before = marks.map(({el}) => el.getBoundingClientRect());
    state.stage = 'returning';
    clearEffects();
    unpin();
    handle.style.opacity = '';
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
      ...marks.map(({el,homeX,homeY,w,h},i) => {
        const from = translate(before[i].left + w - homeX, before[i].top + h - homeY);
        const home = translate(dx,dy);
        if (broken && el === logo) {
          return animate(el, [{transform:home,opacity:0},{transform:home,opacity:1}], duration / 2, {delay:duration / 2});
        }
        return animate(el, [{transform:from},{transform:home}], duration);
      })
    ]);
    if (state.stage === 'returning') reset();
  }

  function clearEffects() {
    for (const el of [dialog, frameBorder, logo, handle]) el.getAnimations().forEach(effect => effect.cancel());
  }
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(idle);
    unpin();
    if (drag && handle.hasPointerCapture(drag.id)) handle.releasePointerCapture(drag.id);
    drag = null;
    const expanded = dialog.open;
    clearEffects();
    example.classList.remove('is-playing');
    logo.querySelector('.clearspace-fragments')?.remove();
    image.style.visibility = '';
    handle.style.opacity = '';
    if (expanded) {
      dialog.close();
      box.append(pair);
      handle.focus({preventScroll:true});
    }
    for (const {el} of marks) {
      const from = el.style.translate;
      el.style.translate = '';
      if (!expanded && from) animate(el, [{translate:from},{translate:'0px 0px'}], 350, {fill:'none'});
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
    clearEffects();
    example.classList.add('is-playing');
    if (!width) measure();
    const rect = handle.getBoundingClientRect();
    drag = {id:event.pointerId, x:event.clientX - rect.left - player.w, y:event.clientY - rect.top - player.h};
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id || state.stage === 'burst' || state.stage === 'returning') return;
    const area = field().getBoundingClientRect();
    move(event.clientX - area.left - drag.x, event.clientY - area.top - drag.y);
  });
  function release(event) {
    if (event.pointerId !== drag?.id) return;
    drag = null;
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
    if (event.key === 'Escape') {event.preventDefault();dismiss();return;}
    if (!playable()) return;
    const arrows = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if (!arrows[event.key]) return;
    event.preventDefault();
    if (!width) measure();
    const [x,y] = arrows[event.key];
    move(player.x + x * width / 24, player.y + y * height / 16);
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
  window.addEventListener('pagehide', reset);
}, {once:true});
