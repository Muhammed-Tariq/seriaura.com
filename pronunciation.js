/* Shared inline name pronunciation controls. */
(() => {
  if (!document.querySelector('.pronunciation')) return;
  const links = [...document.querySelectorAll('.pronunciation')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const hovered = new WeakSet();
  const speakerActive = link => hovered.has(link) || link.matches(':focus-visible,.is-playing');
  const syncSpeaker = link => {
    if (!link) return;
    link.querySelectorAll('.speaker-wave').forEach(wave => {
      if (reducedMotion.matches) wave.classList.remove('is-animating');
      else if (speakerActive(link)) wave.classList.add('is-animating');
      // Inactive waves stop independently at their next cycle boundary.
    });
  };
  let activeAudio, playingLink, playbackTimer;
  let playbackRequest = 0;
  const clearSpeaker = () => {
    playingLink?.classList.remove('is-playing');
    syncSpeaker(playingLink);
  };
  const stop = () => {
    clearTimeout(playbackTimer);
    playbackRequest++;
    activeAudio.pause();
    clearSpeaker();
  };
  links.forEach(link => {
    // Keep the short local clips buffered and reuse them on subsequent clicks.
    const audio = document.createElement('audio');
    audio.className = 'pronunciation-audio';
    audio.preload = navigator.connection?.saveData ? 'none' : 'auto';
    audio.src = link.href;
    if (!activeAudio) {
      activeAudio = audio;
      document.body.append(audio);
    }
    audio.addEventListener('ended', () => { if (audio === activeAudio && audio.ended) clearSpeaker(); });
    audio.addEventListener('pause', () => { if (audio === activeAudio && audio.paused) clearSpeaker(); });
    audio.addEventListener('error', () => { if (audio === activeAudio) clearSpeaker(); });
    audio.addEventListener('playing', () => {
      if (audio === activeAudio && !audio.paused && !audio.ended) {
        link.classList.add('is-playing');
        syncSpeaker(link);
      }
    });
    link.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      hovered.add(link); syncSpeaker(link);
    });
    link.addEventListener('pointerleave', () => { hovered.delete(link); syncSpeaker(link); });
    link.addEventListener('focus', () => syncSpeaker(link));
    link.addEventListener('blur', () => syncSpeaker(link));
    link.querySelectorAll('.speaker-wave').forEach(wave => {
      wave.addEventListener('animationiteration', event => {
        if (event.animationName === 'speaker-pulse' && !speakerActive(link)) wave.classList.remove('is-animating');
      });
    });
    link.addEventListener('click', event => {
      event.preventDefault();
      // Let the current word finish instead of repeatedly clipping its opening.
      if (!audio.paused && !audio.ended) return;
      stop();
      if (activeAudio !== audio) {
        activeAudio.replaceWith(audio);
        activeAudio = audio;
      }
      playingLink = link;
      const request = playbackRequest;
      // A brief settling time turns a burst of clicks into one pronunciation.
      playbackTimer = setTimeout(() => {
        if (audio.error) audio.load();
        if (audio.currentTime) audio.currentTime = 0;
        audio.play().catch(error => {
          if (request === playbackRequest && error.name !== 'AbortError') clearSpeaker();
        });
      }, 180);
    });
  });
  reducedMotion.addEventListener('change', () => links.forEach(syncSpeaker));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  window.addEventListener('pagehide', stop);
})();
