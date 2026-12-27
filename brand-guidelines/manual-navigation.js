/* Section tracking; menu, focus and flower behaviour come from sidebar.js. */
(() => {
  const sidebar = document.querySelector('[data-manual-navigation]');
  if (!sidebar) return;
  const links = [...sidebar.querySelectorAll('nav a')];
  const sections = links.map(link => document.querySelector(link.hash));
  const compact = matchMedia('(max-width:1100px)');
  const slot = sidebar.closest('.manual-navigation-slot');
  let current = links.find(link => link.hasAttribute('aria-current'));
  let frame = 0, layoutChanged = true;

  function update() {
    frame = 0;
    const threshold = Math.max(150, innerHeight * .25, compact.matches ? sidebar.getBoundingClientRect().bottom + 64 : 0);
    let index = sections.length - 1;
    if (!scrollY || scrollY + innerHeight < document.documentElement.scrollHeight - 2) {
      while (index > 0 && sections[index].getBoundingClientRect().top > threshold) index--;
    }
    // Only the layout can move the column horizontally. Keep its coordinates
    // for the sticky-to-fixed switch at the footer without writing on scroll.
    if (layoutChanged) {
      layoutChanged = false;
      const {left, width} = slot.getBoundingClientRect();
      const height = sidebar.offsetHeight;
      slot.style.setProperty('--manual-rail-left', left + 'px');
      slot.style.setProperty('--manual-rail-width', width + 'px');
      slot.style.setProperty('--manual-nav-height', height + 'px');
    }
    if (current === links[index]) return;
    current?.removeAttribute('aria-current');
    current = links[index];
    current.setAttribute('aria-current', 'location');
    window.siteSidebar?.spinFlower(current);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function resize() {
    layoutChanged = true;
    schedule();
  }
  window.addEventListener('scroll', schedule, {passive:true});
  window.addEventListener('resize', resize);
  window.addEventListener('hashchange', schedule);
  const observer = new ResizeObserver(resize);
  observer.observe(document.querySelector('.manual-content'));
  observer.observe(sidebar);
  observer.observe(slot);
  update();
})();
