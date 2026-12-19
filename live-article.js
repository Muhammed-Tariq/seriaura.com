// Check only the article headers. Reloading a changed page also rebuilds its footnotes and artwork.
(() => {
  if (location.hostname !== 'www.seriaura.com') return;
  const {revision, checked} = document.currentScript.dataset;
  let timer, pending = false;

  function schedule() {
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(check, 30000);
  }
  async function check() {
    clearTimeout(timer);
    if (pending || document.hidden) return;
    pending = true;
    try {
      const response = await fetch(location.href, {method:'HEAD', signal:AbortSignal.timeout(10000)});
      if (!response.ok || response.headers.get('X-Writings-Source') !== 'feed') return;
      const next = response.headers.get('X-Article-Revision');
      if (!next || next === revision || Number(response.headers.get('X-Writings-Checked')) <= Number(checked)) return;
      if (document.hidden || !getSelection()?.isCollapsed || document.querySelector('dialog[open]')) return;
      if ([...document.querySelectorAll('audio,video')].some(media => !media.paused)) return;

      // This is still the same visit. Let the browser restore the reading position.
      try { sessionStorage.setItem('seriaura-article-refresh', location.pathname); } catch {}
      location.reload();
    } catch {
      // Keep the article readable through a connection or feed failure.
    } finally {
      pending = false;
      schedule();
    }
  }
  document.addEventListener('visibilitychange', check);
  schedule();
})();
