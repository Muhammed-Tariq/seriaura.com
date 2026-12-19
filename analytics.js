(() => {
  const key = 'seriaura-analytics-opt-out';
  const excluded = () => localStorage.getItem(key) === '1';

  // The preferences page itself never loads Cloudflare, even before opting out.
  if (document.currentScript.hasAttribute('data-preferences')) {
    const status = document.getElementById('status');
    const toggle = document.getElementById('toggle');
    function render() {
      try {
        const off = excluded();
        status.textContent = off ? 'Visits from this browser are excluded.' : 'Visits from this browser can be counted.';
        toggle.textContent = off ? 'Include my visits' : 'Exclude my visits';
        toggle.hidden = false;
      } catch {
        status.textContent = 'Site storage is unavailable. Analytics will stay off while storage is blocked.';
        toggle.hidden = true;
      }
    }
    toggle.addEventListener('click', () => {
      try {
        if (excluded()) localStorage.removeItem(key);
        else localStorage.setItem(key, '1');
        render();
      } catch {
        status.textContent = 'Your browser could not save this change. Your previous setting still applies.';
      }
    });
    window.addEventListener('storage', render);
    window.addEventListener('pageshow', render);
    render();
    return;
  }

  // Ignore deployment aliases and check the preference before any third-party request.
  if (location.hostname !== 'www.seriaura.com') return;
  try {
    if (excluded()) return;
  } catch {
    return;
  }
  // A live edit can reload an open article without a new visit.
  try {
    const refreshed = sessionStorage.getItem('seriaura-article-refresh');
    if (refreshed) sessionStorage.removeItem('seriaura-article-refresh');
    if (refreshed === location.pathname && performance.getEntriesByType('navigation')[0]?.type === 'reload') return;
  } catch {}
  const beacon = document.createElement('script');
  beacon.type = 'module';
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  beacon.dataset.cfBeacon = '{"token":"541eead2a71e4750abd88ffa8cd8dc01"}';
  document.body.append(beacon);
})();
