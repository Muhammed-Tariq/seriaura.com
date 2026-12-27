/* Hide only when JavaScript is available; always recover from slow assets. */
(() => {
  const root = document.documentElement;
  const art = new URL('assets/text-art.txt', document.currentScript.src);
  let artwork;
  // The ribbon, page texture and optional editor sample share one text source.
  window.siteArtwork = () => artwork ??= fetch(art).then(response => {
    if (!response.ok) throw Error('Text artwork unavailable');
    return response.text();
  }).then(text => text.replace(/\s+/g, ' ').trim());
  if (document.currentScript.hasAttribute('data-artwork')) window.siteArtwork().catch(()=>{});
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  root.classList.add('site-loading');
  root.classList.add('navigation-pending');
  // Show the white logo immediately. Only the sweep needs both images.
  let logoFade, sweep, contentReady = false;
  function finishSweep() {
    if (!sweep || !contentReady || document.readyState !== 'complete') return;
    // Finish this pass off the right edge. Nothing else waits for it.
    const timing = sweep.effect.getComputedTiming();
    sweep.effect.updateTiming({iterations:(timing.currentIteration ?? 0) + 1});
  }
  function startSweep({target: image}) {
    if (!image.matches?.('.sidebar .sidebar-logo, .sidebar .logo-orange')) return;
    if (motion.matches) return;
    const crop = image.closest('.brand-crop');
    const white = crop.querySelector('.sidebar-logo');
    const orange = crop.querySelector('.logo-orange');
    if (image === white) logoFade = crop.animate([{opacity:0}, {opacity:1}], {duration:200, easing:'ease'});
    if (![white,orange].every(img => img?.complete && img.naturalWidth)) return;
    document.removeEventListener('load', startSweep, true);
    const brand = crop.closest('.brand');
    if (brand.matches(':hover,:focus-within') || !CSS.supports('mask-image','radial-gradient(black,transparent)')) return;

    // Keep both images fixed so the browser never rounds two opposing
    // transforms differently on fractional-width mobile logos.
    const mask = document.createElement('span');
    mask.className = 'brand-sweep';
    mask.setAttribute('aria-hidden','true');
    mask.style.cssText = 'position:absolute;inset:0;z-index:1;pointer-events:none;' +
      'background:var(--ground,#1b1b1b);' +
      'mask:radial-gradient(ellipse 24% 190%,black 34%,transparent) 165% 50% / 200% 100% no-repeat';
    const artwork = orange.cloneNode(false);
    artwork.className = 'logo';
    mask.append(artwork);
    crop.append(mask);
    // A double-width mask moves right as its position decreases. Its centre
    // travels from -65% to 165% of the logo, clearing both ends between passes.
    sweep = mask.animate([{maskPosition:'165% 50%'}, {maskPosition:'-65% 50%'}],
      {id:'brand-sweep',duration:1000,iterations:Infinity,fill:'both'});
    const cancel = () => {
      mask.remove();
      sweep?.cancel();
    };
    brand.addEventListener('pointerenter',cancel);
    brand.addEventListener('focus',cancel);
    motion.addEventListener('change',cancel);
    sweep.onfinish = sweep.oncancel = () => {
      mask.remove();
      motion.removeEventListener('change',cancel);
      brand.removeEventListener('pointerenter',cancel);
      brand.removeEventListener('focus',cancel);
      sweep = null;
    };
    finishSweep();
  }
  document.addEventListener('load', startSweep, true);
  window.addEventListener('load', () => {
    document.removeEventListener('load', startSweep, true);
    finishSweep();
  }, {once:true});
  async function showArtwork(positioned) {
    const images = document.querySelectorAll('.sidebar .sidebar-logo, .sidebar .logo-orange');
    await Promise.allSettled([...images].map(image => image.decode()));
    // The white mark fades in once. Its orange sweep can keep cycling.
    await logoFade?.finished.catch(() => {});
    // Start the ribbon while the photos load, unless the visible part of the
    // curve depends on the final scroll position of a section or footnote.
    if (root.dataset.initialSection || location.hash) await positioned;
    if (!revealed) await window.revealHomeRibbon?.();
  }

  let revealed = false;
  const reveal = () => {
    if (revealed) return;
    revealed = true;
    root.classList.remove('site-loading');
    root.classList.remove('navigation-pending');
    root.classList.add('site-ready');
    document.dispatchEvent(new Event('siteentrance'));
    // Release the whole-page opacity layer once the entrance ends. Keeping it
    // composited can make long pages disappear/repaint during iPad scrolling.
    setTimeout(() => root.classList.add('entrance-complete'), 650);
  };
  // A stalled decoration must not keep the page hidden or lock the sidebar
  // to its incoming section after the safety reveal.
  let fallback;
  const deadline = new Promise(resolve => {
    fallback = setTimeout(() => { reveal(); resolve(); }, 3500);
  });
  async function positionPage() {
    await Promise.allSettled([
      document.fonts.ready,
      window.siteReady
    ]);
    // The closing grid and ribbon can settle over several ResizeObserver
    // passes. Resolve a deep link only after its document position is stable.
    const section = window.HomeRoutes?.section() || location.hash.slice(1);
    const destination = ['musings', 'thousings', 'writings'].includes(section)
      ? document.getElementById(section) : null;
    if (destination) {
      let previous, stable = 0;
      for (let frame = 0; frame < 30 && stable < 3; frame++) {
        await new Promise(requestAnimationFrame);
        const top = destination.getBoundingClientRect().top + scrollY;
        stable = previous !== undefined && Math.abs(top - previous) < .5 ? stable + 1 : 0;
        previous = top;
      }
    }
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    // Native anchor scrolling can run before fonts and generated notes settle.
    if (/^#footnote-(?:ref-)?[a-z]+-\d+$/.test(location.hash)) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant', block: 'center' });
    } else if (destination) {
      destination.scrollIntoView({ behavior: 'instant', block: 'start' });
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const positioned = positionPage();
    await Promise.allSettled([positioned, Promise.race([showArtwork(positioned), deadline])]);
    clearTimeout(fallback);
    reveal();
    // A slow connection may have triggered the page's safety reveal already.
    contentReady = true;
    finishSweep();
    // Keep the incoming sidebar selection until the corrected anchor scroll
    // has landed, then hand selection back to normal reading-position updates.
    if (root.dataset.initialSection) requestAnimationFrame(() => {
      delete root.dataset.initialSection;
      document.dispatchEvent(new Event('initialsectionready'));
    });
  }, { once: true });
})();
