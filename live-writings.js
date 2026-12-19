// Keep the static archive visible until a newer list is ready.
(() => {
  if (location.hostname !== 'www.seriaura.com') return;
  let list = document.querySelector('.home-writings .post-list');
  let timer, pending = false, receivedLive = false;

  const href = link => link.getAttribute('href');
  const published = link => Date.parse(link.querySelector('time').dateTime);
  // article-age.js shortens "min read" on screen and keeps the source label.
  function readingTime(link) {
    const reading = link.querySelector('.reading-time');
    return reading.dataset.fullReading || reading.textContent;
  }
  function sameEntry(a, b) {
    return href(a) === href(b) && published(a) === published(b) &&
      readingTime(a) === readingTime(b) &&
      a.querySelector('h3').textContent === b.querySelector('h3').textContent &&
      a.querySelector('.post-summary > p').textContent === b.querySelector('.post-summary > p').textContent;
  }

  function update(html) {
    if (!html || list.contains(document.activeElement)) return;
    const template = document.createElement('template');
    template.innerHTML = html;
    const next = template.content.querySelector('ol.post-list');
    if (!next) return;
    const current = [...list.querySelectorAll('.post-link')];
    const incoming = [...next.querySelectorAll('.post-link')];
    if (incoming.length < current.length) return;
    if (incoming.length === current.length && incoming.every((link,i) => sameEntry(link, current[i]))) return;

    // A stale edge response must not displace the pin or any more recent post.
    if (current.some((link,i) => link.querySelector('.post-pin')
      ? href(link) !== href(incoming[i]) || !incoming[i].querySelector('.post-pin')
      : !(published(incoming[i]) >= published(link)))) return;
    list.replaceWith(next);
    list = next;
    list.dispatchEvent(new Event('writingschange', {bubbles:true}));
  }

  async function refresh() {
    clearTimeout(timer);
    if (pending || document.hidden) return;
    pending = true;
    try {
      const response = await fetch('/api/writings', {signal:AbortSignal.timeout(10000)});
      if (!response.ok) return;
      const backup = response.headers.get('X-Writings-Source') === 'backup';
      if (backup && receivedLive) return;
      update((await response.json()).html);
      if (!backup) receivedLive = true;
    } catch {
      // On timeout, network failure or invalid data leave the current list intact.
    } finally {
      pending = false;
      if (!document.hidden) timer = setTimeout(refresh, 30000);
    }
  }
  document.addEventListener('visibilitychange', refresh);
  refresh();
})();
