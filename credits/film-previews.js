(() => {
  const button = document.querySelector('.film-preview-toggle');
  const videos = document.querySelectorAll('#film-previews video');
  const visible = new Set();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const autoplay = () => !(motion.matches || navigator.connection?.saveData);
  let enabled = autoplay();

  function sync() {
    const label = enabled ? 'Pause previews' : 'Play previews';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.classList.toggle('is-playing', enabled);
    for (const video of videos) {
      if (!enabled || document.hidden || !visible.has(video)) {
        video.pause();
      } else if (video.paused) {
        video.play().catch(error => {
          if (error.name === 'NotAllowedError') {
            enabled = false;
            sync();
          }
        });
      }
    }
  }

  // Fetch the posters as the reader approaches the films, including when
  // autoplay is disabled. Decoding the movies still waits for visibility.
  const posters = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      target.poster = target.dataset.poster;
      posters.unobserve(target);
    }
  }, {rootMargin:'650px 0px'});
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    sync();
  });
  for (const video of videos) {
    posters.observe(video);
    observer.observe(video);
  }
  button.addEventListener('click', () => {
    enabled = !enabled;
    sync();
  });
  motion.addEventListener('change', () => { enabled = autoplay(); sync(); });
  document.addEventListener('visibilitychange', sync);
  button.hidden = false;
  sync();
})();
