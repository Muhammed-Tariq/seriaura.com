/* Shared footer for the main site and its standalone information pages. */
(() => {
  const root = new URL('.', document.currentScript.src);
  const local = path => new URL(path, root).href;
  const footer = document.querySelector('.site-footer');
  if (!footer) return;
  const startedAt = '2026-09-24T14:13:59+01:00'; // First commit containing the site.
  footer.innerHTML = `
    <div class="footer-top">
      <div class="footer-identity">
        <a class="brand footer-brand" href="${local('home')}" aria-label="Seriaura — Home">
          <span class="brand-crop"><img class="logo logo-white" src="${local('assets/logo.png')}" alt="セリアウラ" width="2000" height="2000"><img class="logo logo-orange" src="${local('assets/logo-orange.png')}" alt="" aria-hidden="true" width="2000" height="2000"></span>
        </a>
      </div>
      <div class="footer-connect">
        <div class="social-hub">
          <div class="social-links" id="footer-social-links" role="group" aria-label="Find me elsewhere"></div>
          <span class="social-page-status" role="status" aria-live="polite" aria-atomic="true"></span>
        </div>
      </div>
    </div>
    <div class="footer-bottom"><small class="footer-history"></small><a class="footer-credits" href="${local('credits/')}">Credits</a></div>
    <div class="copy-status" role="status" aria-live="polite" aria-atomic="true"></div>`;
  const history = footer.querySelector('.footer-history');
  let stamp;
  function addClock(label, iso, icon) {
    const clock = document.createElement('time');
    clock.className = 'footer-clock';
    clock.dateTime = iso;
    clock.tabIndex = 0;
    // Date formatting is only needed for the tooltip or a static fallback.
    function describe() {
      stamp ??= new Intl.DateTimeFormat('en-GB', {
        day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', timeZone:'Europe/London', timeZoneName:'short'
      });
      const text = stamp.format(new Date(iso));
      clock.title = (iso === startedAt ? 'Created on ' : 'Last updated on ') + text;
      return text;
    }
    clock.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icon}</svg><span class="clock-label" aria-hidden="true"><span>${label}</span></span>`;
    if (window.ArticleAge?.elapsed(iso)) {
      clock.append(window.ArticleAge.create('ledger', 0, iso, {clockLabel:label}));
      clock.addEventListener('pointerenter', describe, {once:true});
      clock.addEventListener('focus', describe, {once:true});
    } else {
      clock.append(describe());
    }
    history.append(clock);
  }
  addClock('Website age', startedAt, '<path d="M5 3h14M5 21h14M7 3v2c0 3.5 2 5 5 7-3 2-5 3.5-5 7v2m10-18v2c0 3.5-2 5-5 7 3 2 5 3.5 5 7v2"/><path fill="currentColor" stroke="none" d="M9 7h6l-3 3zm-.2 12c.4-1.8 1.8-2.8 3.2-3.8 1.4 1 2.8 2 3.2 3.8z"/>');
  const showUpdated = iso => addClock('Last updated', iso, '<path d="M3 5v5h5M3.6 10a8.5 8.5 0 1 1 .9 6M12 7v5l3 2"/>');
  // tools/stamp-site.cjs replaces this local fallback with the deployment date.
  // updated-at:start
  fetch(local('site-version.json'), {cache:'no-cache'})
    .then(response => {
      if (!response.ok) throw new Error('Site version unavailable');
      return response.json();
    })
    .then(({updatedAt}) => showUpdated(updatedAt))
    .catch(() => history.append('Last updated unavailable'));
  // updated-at:end
  // social-art:start
  // Local icon geometry; regenerated with node tools/build-social-icons.cjs.
  const socialIconArt = {
  "signal": "<svg class=\"social-icon\" data-social-icon=\"signal\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><path class=\"signal-outline\" d=\"M12 1.2a10.8 10.8 0 1 1-5.38 20.16l-5.48 1.5 1.5-5.48A10.8 10.8 0 0 1 12 1.2Z\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\" pathLength=\"100\" stroke-dasharray=\"5 2.14\"/><path d=\"M12 3.9a8.1 8.1 0 1 1-4.97 14.5l-2.6.72.72-2.6A8.1 8.1 0 0 1 12 3.9Z\"/></svg>",
  "envelope": "<svg class=\"social-icon\" data-social-icon=\"envelope\" viewBox=\"0 0 512 512\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><path class=\"social-piece mail-body\" d=\"M0 196L0 384c0 35.3 28.7 64 64 64l384 0c35.3 0 64-28.7 64-64l0-188-198.4 148.8c-34.1 25.6-81.1 25.6-115.2 0L0 196z\"/><path class=\"social-piece mail-flap\" d=\"M48 64c-26.5 0-48 21.5-48 48 0 15.1 7.1 29.3 19.2 38.4l208 156c17.1 12.8 40.5 12.8 57.6 0l208-156c12.1-9.1 19.2-23.3 19.2-38.4 0-26.5-21.5-48-48-48L48 64z\"/></svg>",
  "linkedin-in": "<svg class=\"social-icon\" data-social-icon=\"linkedin-in\" viewBox=\"0 0 448 512\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><path class=\"social-piece linkedin-stem\" d=\"M100.3 448l-92.9 0 0-299.1 92.9 0 0 299.1z\"/><path class=\"social-piece linkedin-dot\" d=\"M53.8 108.1C24.1 108.1 0 83.5 0 53.8 0 39.5 5.7 25.9 15.8 15.8s23.8-15.8 38-15.8 27.9 5.7 38 15.8 15.8 23.8 15.8 38c0 29.7-24.1 54.3-53.8 54.3z\"/><path class=\"social-piece linkedin-n\" d=\"M447.9 448l-92.7 0 0-145.6c0-34.7-.7-79.2-48.3-79.2-48.3 0-55.7 37.7-55.7 76.7l0 148.1-92.8 0 0-299.1 89.1 0 0 40.8 1.3 0c12.4-23.5 42.7-48.3 87.9-48.3 94 0 111.3 61.9 111.3 142.3l0 164.3-.1 0z\"/></svg>",
  "globe": "<svg class=\"social-icon\" data-social-icon=\"globe\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.25\" stroke-linecap=\"round\"><circle cx=\"12\" cy=\"12\" r=\"10.7\"/><path class=\"globe-back\" opacity=\".18\"/><path class=\"globe-front\"/></g></svg>",
  "substack": "<svg class=\"social-icon\" data-social-icon=\"substack\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><path class=\"social-piece stack-middle\" d=\"M22.539 8.242H1.46V5.406h21.08v2.836z\"/><path class=\"social-piece stack-page\" d=\"M1.46 10.812V24L12 18.11 22.54 24V10.812H1.46z\"/><path class=\"social-piece stack-top\" d=\"M22.54 0H1.46v2.836h21.08V0z\"/></svg>",
  "x": "<svg class=\"social-icon\" data-social-icon=\"x\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><defs><mask id=\"social-x-bird\" maskUnits=\"userSpaceOnUse\" x=\"-24\" y=\"-24\" width=\"72\" height=\"72\" style=\"mask-type:alpha\"><g class=\"social-piece x-bird-shape\"><path transform=\"translate(1.2 1.2) scale(.0421875)\" d=\"M459.4 151.7c.3 4.5 .3 9.1 .3 13.6 0 138.7-105.6 298.6-298.6 298.6-59.5 0-114.7-17.2-161.1-47.1 8.4 1 16.6 1.3 25.3 1.3 49.1 0 94.2-16.6 130.3-44.8-46.1-1-84.8-31.2-98.1-72.8 6.5 1 13 1.6 19.8 1.6 9.4 0 18.8-1.3 27.6-3.6-48.1-9.7-84.1-52-84.1-103l0-1.3c14 7.8 30.2 12.7 47.4 13.3-28.3-18.8-46.8-51-46.8-87.4 0-19.5 5.2-37.4 14.3-53 51.7 63.7 129.3 105.3 216.4 109.8-1.6-7.8-2.6-15.9-2.6-24 0-57.8 46.8-104.9 104.9-104.9 30.2 0 57.5 12.7 76.7 33.1 23.7-4.5 46.5-13.3 66.6-25.3-7.8 24.4-24.4 44.8-46.1 57.8 21.1-2.3 41.6-8.1 60.4-16.2-14.3 20.8-32.2 39.3-52.6 54.3z\"/></g></mask></defs><g class=\"social-piece x-bird\"><g class=\"social-piece x-bird-shape\"><path transform=\"translate(1.2 1.2) scale(.0421875)\" d=\"M459.4 151.7c.3 4.5 .3 9.1 .3 13.6 0 138.7-105.6 298.6-298.6 298.6-59.5 0-114.7-17.2-161.1-47.1 8.4 1 16.6 1.3 25.3 1.3 49.1 0 94.2-16.6 130.3-44.8-46.1-1-84.8-31.2-98.1-72.8 6.5 1 13 1.6 19.8 1.6 9.4 0 18.8-1.3 27.6-3.6-48.1-9.7-84.1-52-84.1-103l0-1.3c14 7.8 30.2 12.7 47.4 13.3-28.3-18.8-46.8-51-46.8-87.4 0-19.5 5.2-37.4 14.3-53 51.7 63.7 129.3 105.3 216.4 109.8-1.6-7.8-2.6-15.9-2.6-24 0-57.8 46.8-104.9 104.9-104.9 30.2 0 57.5 12.7 76.7 33.1 23.7-4.5 46.5-13.3 66.6-25.3-7.8 24.4-24.4 44.8-46.1 57.8 21.1-2.3 41.6-8.1 60.4-16.2-14.3 20.8-32.2 39.3-52.6 54.3z\"/></g></g><g class=\"social-piece x-thin\"><path class=\"social-piece x-spear\" d=\"M20.905 0H22.977L2.33 24H.258z\" stroke=\"currentColor\"/></g><g class=\"social-piece x-pierce\"><g mask=\"url(#social-x-bird)\"><g class=\"social-piece x-thin\"><path class=\"social-piece x-spear social-cutout social-cutout-stroke\" d=\"M20.905 0H22.977L2.33 24H.258z\"/></g></g></g><g class=\"social-piece x-bold\"><path class=\"social-cutout\" d=\"M.258 0H7.251L23.742 24H16.749z\"/><path fill-rule=\"evenodd\" d=\"M.258 0H7.251L23.742 24H16.749zM11.397 13.461l-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z\"/></g></svg>",
  "instagram": "<svg class=\"social-icon\" data-social-icon=\"instagram\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><rect x=\"1.2\" y=\"1.2\" width=\"21.6\" height=\"21.6\" rx=\"6.1\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\"/><g class=\"social-piece camera-lens\"><circle cx=\"12\" cy=\"12\" r=\"5.1\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.1\"/></g><circle class=\"social-piece camera-flash\" cx=\"18.3\" cy=\"5.7\" r=\"1.4\"/></svg>",
  "discord": "<svg class=\"social-icon\" data-social-icon=\"discord\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><path class=\"social-piece discord-body\" d=\"M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286z\"/><g class=\"social-piece discord-eyes\"><ellipse class=\"social-cutout\" cx=\"8.02\" cy=\"12.91\" rx=\"2.16\" ry=\"2.42\"/><ellipse class=\"social-cutout\" cx=\"15.99\" cy=\"12.91\" rx=\"2.16\" ry=\"2.42\"/></g></svg>",
  "strava": "<svg class=\"social-icon\" data-social-icon=\"strava\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><path class=\"social-piece strava-summit\" d=\"M10.463 8.229l2.836 5.598h4.172L10.463 0l-7 13.828h4.169z\"/><path class=\"social-piece strava-trail\" d=\"M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066z\"/></svg>",
  "goodreads": "<svg class=\"social-icon\" data-social-icon=\"goodreads\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><path class=\"social-piece goodreads-letter\" d=\"M17.346.026c.422-.083.859.037 1.179.325.346.284.55.705.557 1.153-.023.457-.247.88-.612 1.156l-2.182 1.748a.601.601 0 0 0-.255.43.52.52 0 0 0 .11.424 5.886 5.886 0 0 1 .832 6.58c-1.394 2.79-4.503 3.99-7.501 2.927a.792.792 0 0 0-.499-.01c-.224.07-.303.18-.453.383l-.014.02-.941 1.254s-.792.985.457.935c3.027-.119 3.817-.119 5.439-.01 2.641.18 3.806 1.903 3.806 3.275 0 1.623-1.036 3.383-3.809 3.383a117.46 117.46 0 0 0-5.517-.03c-.31.005-.597.013-.835.02-.228.006-.41.011-.52.011-.712 0-1.648-.186-1.66-1.068-.008-.729.624-1.12 1.11-1.172.43-.045.815.007 1.24.064.252.034.518.07.815.088.185.011.366.025.552.038.53.038 1.102.08 1.926.087.427.005.759.01 1.025.015.695.012.941.016 1.28-.015 1.248-.112 1.832-.61 1.832-1.376 0-.805-.584-1.264-1.698-1.414-1.564-.213-2.33-.163-3.72-.074a87.66 87.66 0 0 1-1.669.095c-.608.029-2.449.026-2.682-1.492-.053-.416-.073-1.116.807-2.325l.75-1.003c.36-.49.582-.898.053-1.559 0 0-.39-.468-.52-.638-1.215-1.587-1.512-4.08-.448-6.114 1.577-3.011 5.4-4.26 8.37-2.581.253.143.438.203.655.163.201-.032.27-.167.363-.344.02-.04.042-.082.067-.126.004-.01.241-.465.535-1.028l.734-1.41a1.493 1.493 0 0 1 1.041-.785ZM9.193 13.243c1.854.903 3.912.208 5.254-2.47 1.352-2.699.827-5.11-1.041-6.023C10.918 3.537 8.81 5.831 8.017 7.41c-1.355 2.698-.717 4.886 1.147 5.818Z\"/></svg>",
  "snapchat": "<svg class=\"social-icon\" data-social-icon=\"snapchat\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><path class=\"snapchat-shape\" fill-rule=\"evenodd\" d=\"M12.206 0.793 C13.196 0.793 16.553 1.069 18.136 4.614 C18.665 5.807 18.539 7.833 18.435 9.461 L18.432 9.521 C18.42 9.701 18.41 9.866 18.402 10.031 C18.477 10.076 18.605 10.121 18.803 10.121 C19.103 10.105 19.462 10.001 19.836 9.82 C20.001 9.732 20.18 9.716 20.3 9.716 C20.482 9.716 20.659 9.745 20.809 9.806 C21.259 9.955 21.543 10.285 21.543 10.644 C21.558 11.093 21.153 11.483 20.33 11.812 C20.241 11.841 20.121 11.887 19.986 11.931 C19.536 12.066 18.847 12.291 18.653 12.741 C18.563 12.965 18.592 13.265 18.773 13.609 L18.788 13.624 C18.848 13.76 20.314 17.099 23.579 17.638 C23.834 17.682 24.014 17.908 23.999 18.147 C23.999 18.222 23.984 18.296 23.954 18.372 C23.714 18.941 22.681 19.36 20.808 19.643 C20.749 19.734 20.688 20.018 20.644 20.213 C20.615 20.392 20.57 20.573 20.51 20.766 C20.434 21.037 20.24 21.171 19.955 21.171 L19.925 21.171 C19.79 21.171 19.612 21.14 19.387 21.097 C19.027 21.022 18.622 20.962 18.114 20.962 C17.814 20.962 17.515 20.977 17.201 21.036 C16.601 21.14 16.078 21.5 15.478 21.92 C14.625 22.519 13.652 23.208 12.184 23.208 C12.124 23.208 12.065 23.193 12.004 23.193 L11.855 23.193 C10.387 23.193 9.428 22.518 8.576 21.905 C7.977 21.485 7.469 21.126 6.869 21.021 C6.555 20.976 6.24 20.947 5.941 20.947 C5.401 20.947 4.983 21.036 4.669 21.096 C4.458 21.139 4.278 21.17 4.129 21.17 C3.755 21.17 3.606 20.946 3.546 20.75 C3.485 20.558 3.456 20.361 3.411 20.183 C3.365 20.002 3.306 19.689 3.245 19.613 C1.327 19.391 0.295 18.971 0.056 18.387 C0.025 18.324 0.004 18.237 0.001 18.162 C-0.014 17.919 0.166 17.697 0.421 17.653 C3.685 17.113 5.151 13.774 5.212 13.633 L5.228 13.604 C5.408 13.259 5.452 12.959 5.347 12.735 C5.152 12.301 4.463 12.077 4.015 11.926 C3.894 11.897 3.775 11.852 3.669 11.807 C2.562 11.372 2.412 10.877 2.472 10.534 C2.562 10.055 3.146 9.741 3.64 9.741 C3.786 9.741 3.91 9.77 4.023 9.815 C4.443 10.009 4.812 10.115 5.127 10.115 C5.361 10.115 5.511 10.055 5.592 10.01 L5.546 9.441 C5.448 7.815 5.321 5.79 5.853 4.604 C7.392 1.077 10.739 0.807 11.727 0.807 L12.146 0.792 L12.206 0.792 Z\"/></svg>",
  "youtube": "<svg class=\"social-icon\" data-social-icon=\"youtube\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><rect class=\"social-piece youtube-screen\" x=\"0\" y=\"3.55\" width=\"24\" height=\"16.9\" rx=\"5\"/><g class=\"social-piece youtube-play\"><path class=\"social-cutout\" d=\"M9.545 8.432 15.818 12l-6.273 3.568z\"/></g></svg>",
  "spotify": "<svg class=\"social-icon\" data-social-icon=\"spotify\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><circle cx=\"12\" cy=\"12\" r=\"12\"/><g fill=\"none\" class=\"social-cutout-stroke\" stroke-linecap=\"round\"><path class=\"social-piece bass-one\" d=\"M4.8 8.5Q12 6.3 19.5 9.7\" stroke-width=\"2\"/><path class=\"social-piece bass-two\" d=\"M5.8 12.1Q12 10.3 18.2 13.5\" stroke-width=\"1.8\"/><path class=\"social-piece bass-three\" d=\"M6.7 16Q12 14.8 17 17\" stroke-width=\"1.5\"/></g></svg>",
  "letterboxd": "<svg class=\"social-icon\" data-social-icon=\"letterboxd\" viewBox=\"0 0 640 512\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><path class=\"social-piece reel-right\" d=\"M521.3 128C586.9 128 640 181.1 640 246.6S586.9 365.2 521.3 365.2c-42.5 0-79.7-22.3-100.7-55.8 11.4-18.2 18-39.7 18-62.8s-6.6-44.6-18-62.8l.8-1.2c20.8-32.3 56.8-53.9 97.9-54.6l2 0z\"/><path class=\"social-piece reel-middle\" d=\"M320 128c42.5 0 79.7 22.3 100.7 55.8-11.4 18.2-18 39.7-18 62.8s6.6 44.6 18 62.8l-.8 1.2c-20.8 32.3-56.8 53.9-97.9 54.6l-2 0c-42.5 0-79.7-22.3-100.7-55.8 11.4-18.2 18-39.7 18-62.8s-6.6-44.6-18-62.8l.8-1.2c20.8-32.3 56.8-53.9 97.9-54.6l2 0z\"/><path class=\"social-piece reel-left\" d=\"M118.7 128c42.5 0 79.7 22.3 100.7 55.8-11.4 18.2-18 39.7-18 62.8s6.6 44.6 18 62.8l-.8 1.2c-20.8 32.3-56.8 53.9-97.9 54.6l-2 0C53.1 365.1 0 312.1 0 246.6S53.1 128 118.7 128z\"/></svg>",
  "steam": "<svg class=\"social-icon\" data-social-icon=\"steam\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><path class=\"social-piece steam-mark\" d=\"M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z\"/></svg>",
  "github": "<svg class=\"social-icon\" data-social-icon=\"github\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><path class=\"github-shape\" d=\"M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12\" data-ears=\"[[374,6,1.5,0],[384,6,1.5,0],[410,4,-1.5,0],[469,6,0,1.5],[481,5,0,1.5],[492,5,0,1.5],[502,5,0,-1.5],[511,5,0,-1.5],[520,5,0,-1.5]]\"/></svg>",
  "osu": "<svg class=\"social-icon\" data-social-icon=\"osu\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" focusable=\"false\" xmlns=\"http://www.w3.org/2000/svg\"><path class=\"social-piece osu-word\" d=\"M7.698 10.362c-.1855-.2184-.4189-.3905-.7002-.5162-.2813-.1257-.6104-.1885-.9874-.1885s-.7046.0628-.9829.1885-.5088.2978-.6912.5162c-.1827.2185-.3203.4773-.413.7765-.0928.2993-.1391.6194-.1391.9605 0 .3412.0463.6584.1391.9516.0927.2933.2303.5491.413.7675.1824.2185.4129.3891.6912.5116.2783.1226.6059.1841.9829.1841s.7061-.0615.9875-.1841c.2813-.1226.5146-.2931.7002-.5116.1855-.2184.3231-.4742.413-.7675.0897-.2931.1346-.6104.1346-.9516 0-.3411-.0449-.6612-.1346-.9605-.0899-.2992-.2276-.558-.4131-.7765zm-.965 2.8096c-.1467.2484-.3875.3725-.7227.3725-.3291 0-.567-.1241-.7136-.3725-.1467-.2483-.2199-.6059-.2199-1.0727s.0732-.8243.2199-1.0727c.1466-.2482.3844-.3725.7136-.3725.3352 0 .5759.1243.7227.3725.1466.2484.2199.6059.2199 1.0727.0001.4668-.0733.8245-.2199 1.0727zm11.8894-.8303-.0898-4.3896a4.5409 4.5409 0 0 1 .6912-.0539c.2334 0 .4668.0179.7002.0539l-.0898 4.3896c-.2096.0359-.41.0538-.6015.0538a3.4957 3.4957 0 0 1-.6103-.0538zm1.3196 1.4003c0 .2215-.0179.443-.0538.6643a4.2055 4.2055 0 0 1-.6553.0538 4.1414 4.1414 0 0 1-.6642-.0538 4.0882 4.0882 0 0 1-.0539-.6553c0-.2154.018-.4367.0539-.6643a4.0876 4.0876 0 0 1 .6552-.0538c.2155 0 .4368.018.6643.0538.0359.2276.0538.446.0538.6553zm-3.2226-4.0305c.2095 0 .422.018.6373.0539v4.4614c-.1916.0659-.4443.1302-.7585.193-.3141.0629-.6418.0943-.9829.0943-.3052 0-.5985-.024-.8798-.0718-.2813-.0479-.5282-.1495-.7405-.3052-.2125-.1555-.3815-.3829-.5072-.6823-.1257-.2991-.1885-.697-.1885-1.1938V9.765a3.8725 3.8725 0 0 1 .6373-.0539c.2094 0 .4219.018.6373.0539v2.4596c0 .2455.0194.4474.0584.6059.0388.1586.0988.2843.1795.377a.6606.6606 0 0 0 .3007.1974c.1197.0391.2603.0584.4219.0584.2214 0 .407-.0209.5566-.0628V9.765a3.8218 3.8218 0 0 1 .6284-.0539zm-4.3625 2.6841c.0538.1497.0808.3321.0808.5476 0 .2215-.0464.428-.1392.6194-.0928.1916-.2274.3577-.4039.4982-.1766.1407-.3905.2514-.6418.3322-.2514.0808-.5356.1212-.8528.1212a5.2984 5.2984 0 0 1-.395-.0135 3.1226 3.1226 0 0 1-.3456-.0448 4.0482 4.0482 0 0 1-.3277-.0763 3.9336 3.9336 0 0 1-.35-.1166 2.5768 2.5768 0 0 1 .0852-.4893 3.0737 3.0737 0 0 1 .1751-.4802c.1975.0779.3844.1362.561.1751.1765.039.3605.0584.5521.0584.0838 0 .175-.0075.2738-.0225a.9945.9945 0 0 0 .2737-.0808.6467.6467 0 0 0 .2109-.1526c.0569-.0628.0853-.145.0853-.2469 0-.1436-.0434-.2469-.1302-.3097-.0868-.0628-.208-.1181-.3636-.1661l-.5565-.1616c-.3352-.0956-.5969-.2379-.7855-.4263-.1885-.1886-.2827-.4713-.2827-.8484 0-.4547.163-.8108.4892-1.0682.3261-.2573.7705-.386 1.333-.386.2334 0 .4638.0211.6913.0629.2273.0419.4578.1048.6912.1885-.012.1557-.0419.3173-.0897.4847-.048.1676-.1048.3142-.1706.4398a3.58 3.58 0 0 0-.4757-.1571 2.18 2.18 0 0 0-.5477-.0673c-.2034 0-.3621.0314-.4758.0943-.1137.0629-.1705.1631-.1705.3007 0 .1317.0403.2244.1211.2783.0809.0538.1959.1048.3456.1526l.5117.1526c.1675.048.3187.1063.4533.1751.1347.0688.2498.1541.3456.2558.0958.1016.1707.2272.2246.3768z\"/><path class=\"social-piece osu-ring\" d=\"M12 0C5.3726 0 0 5.3726 0 12.0001 0 18.6273 5.3726 24 12 24c6.6275 0 12-5.3727 12-11.9999C24 5.3726 18.6275 0 12 0zm0 22.8c-5.9647 0-10.8-4.8354-10.8-10.7999C1.2 6.0353 6.0353 1.2 12 1.2s10.8 4.8353 10.8 10.8001C22.8 17.9646 17.9647 22.8 12 22.8z\"/><circle class=\"social-piece osu-echo\" cx=\"12\" cy=\"12\" r=\"11.4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\".7\"/></svg>"
};
  // social-art:end
  const profiles = [
    { name: 'Email', icon: 'envelope', copy: 'hi@muhammedtariq.com' },
    { name: 'LinkedIn', icon: 'linkedin-in', href: 'https://www.linkedin.com/in/muhammed5371/' },
    { name: 'Personal website', icon: 'globe', href: 'https://www.muhammedtariq.com/' },
    { name: 'Substack', icon: 'substack', href: 'https://substack.com/@seriaura' },
    { name: 'Signal', icon: 'signal', copy: 'seriaura.53' },
    { name: 'Instagram', icon: 'instagram', href: 'https://www.instagram.com/_muhammedtariq/' },
    { name: 'Discord', icon: 'discord', copy: 'seriaura' },
    { name: 'Strava', icon: 'strava', href: 'https://www.strava.com/athletes/160737412' },
    { name: 'Goodreads', icon: 'goodreads', href: 'https://www.goodreads.com/user/show/193354807-muhammed-tariq' },
    { name: 'X', icon: 'x', href: 'https://x.com/Seriaura_' },
    { name: 'YouTube', icon: 'youtube', href: 'https://www.youtube.com/@seriaura' },
    { name: 'Spotify', icon: 'spotify', href: 'https://open.spotify.com/user/h32v6o66m76ypv7ztlzv1q0pc?si=60d42ea38a4e4dc0' },
    { name: 'Letterboxd', icon: 'letterboxd', href: 'https://letterboxd.com/Seriaura/' },
    { name: 'Steam', icon: 'steam', href: 'https://steamcommunity.com/id/Seriaura/' },
    { name: 'GitHub', icon: 'github', href: 'https://github.com/Muhammed-Tariq' },
    { name: 'osu!', icon: 'osu', href: 'https://osu.ppy.sh/users/18736758' },
    { name: 'Snapchat', icon: 'snapchat', copy: 'seriaura' }
  ];
  const grid = footer.querySelector('.social-links');
  const shapeStops = new Set();
  const smooth = t => t * t * (3 - 2 * t);
  const ease = (t, start, end) => smooth(Math.min(1, Math.max(0, (t - start) / (end - start))));

  function globeGesture(control) {
    const front = control.querySelector('.globe-front');
    const back = control.querySelector('.globe-back');
    const samples = Array.from({length: 73}, (_, i) => [Math.sin(i * Math.PI / 36), Math.cos(i * Math.PI / 36)]);
    // The latitude lines are fixed. Project them once, then rotate only
    // the three meridians and reuse the original artwork on reset.
    function project(angle, latitude) {
      const sin = Math.sin(angle), cos = Math.cos(angle);
      let near = '', far = '', previous;
      for (const [s, c] of samples) {
        const x = latitude ? cos * s : c * sin;
        const y = latitude ? sin : s;
        const z = c * cos;
        const tilted = y * .94 - z * .342;
        const visible = y * .342 + z * .94 >= 0;
        const point = (visible === previous ? 'L' : 'M')
          + (12 + (x * .978 - tilted * .208) * 10.3).toFixed(3) + ' '
          + (12 + (x * .208 + tilted * .978) * 10.3).toFixed(3);
        if (visible) near += point;
        else far += point;
        previous = visible;
      }
      return [near, far];
    }
    const fixed = [-.6, 0, .6].map(angle => project(angle, true));
    function draw(t) {
      const rotation = smooth(t) * Math.PI * 2 / 3;
      const lines = [0, 1, 2].map(i => project(i * Math.PI / 3 + rotation + .3, false)).concat(fixed);
      return [0, 1].map(side => lines.map(line => line[side]).join(''));
    }
    const resting = draw(0);
    return t => {
      const [near, far] = t ? draw(t) : resting;
      front.setAttribute('d', near);
      back.setAttribute('d', far);
    };
  }

  function earGesture(path, original) {
    let offset = 0;
    const ears = JSON.parse(path.dataset.ears).map(([start, length, left, right]) => {
      const prefix = original.slice(offset, start);
      offset = start + length;
      return {prefix, base: Number(original.slice(start, offset)), left, right};
    });
    const tail = original.slice(offset);
    return t => {
      const both = .45 * (ease(t, .7, .82) - ease(t, .82, 1));
      const a = ease(t, 0, .18) - ease(t, .18, .35) + both;
      const b = ease(t, .35, .53) - ease(t, .53, .7) + both;
      let d = '';
      for (const {prefix, base, left, right} of ears) {
        d += prefix + ' ' + (base + left * a + right * b).toFixed(4) + ' ';
      }
      path.setAttribute('d', d + tail);
    };
  }

  function ghostGesture(path, original) {
    // Keep a single continuous outline. The scalloped hem trails the head,
    // and only the little sleeve on the right lifts to wave.
    const points = Array.from(original.matchAll(/([MLC]?)([-\d.]+) ([-\d.]+)/g), ([, command, px, py]) => {
      const x = Number(px), y = Number(py);
      const hem = ease(y, 12, 21);
      const sleeve = ease(x, 18.4, 20.8) * ease(y, 14, 11.6);
      return {command: command || ' ', x: x - 12, y, hem, sleeve};
    });
    return t => {
      const tuck = ease(t, 0, .105) - ease(t, .105, .23)
        + .46 * (ease(t, .62, .765) - ease(t, .765, .875));
      const lift = ease(t, .1, .345) - ease(t, .398, .76)
        + .17 * (ease(t, .765, .86) - ease(t, .86, .99));
      const wave = ease(t, .15, .31) - .84 * ease(t, .31, .422)
        + .84 * ease(t, .422, .535) - ease(t, .535, .695);
      const reach = .67 * lift + .65 * Math.sin(wave * 2.9);
      const tilt = -.108 * (ease(t, .12, .33) - ease(t, .51, .755)) + .04 * tuck;
      const ripple = ease(t, .08, .31) - ease(t, .57, 1);
      const sway = ripple * Math.sin(t * 11);
      const squash = .092 * tuck - .032 * lift;
      const drift = -.48 * lift + .26 * tuck;
      let d = '';
      for (const {command, x, y, hem, sleeve} of points) {
        const flutter = hem * ripple * Math.sin(t * 14 - x * .31);
        const dx = drift + x * squash * .68 - tilt * (y - 10) + sleeve * reach + hem * sway;
        const dy = (22 - y) * squash - 2.5 * lift + tilt * x - 2.84 * sleeve * wave + flutter;
        d += command + (12 + x + dx).toFixed(2) + ' ' + (y + dy).toFixed(2);
      }
      d += 'Z';
      // Cut the eyes out of the ink so the cell highlight shows through.
      const open = ease(t, .12, .215) - ease(t, .62, .725);
      const wink = ease(t, .35, .405) - ease(t, .51, .565);
      if (open > 0) {
        for (const side of [-1, 1]) {
          const blink = side === 1 ? wink : 0;
          const x = 12 + side * 2.6 + drift + .6 * lift;
          const y = 8 + 14 * squash - 2.5 * lift + tilt * side * 2.6;
          const width = (2.24 + .8 * blink) * open;
          const height = (2.28 - 1.58 * blink) * open;
          const bend = 1.42 * blink;
          d += `M${x - width / 2} ${y}c0 ${-height - bend} ${width} ${-height - bend} ${width} 0c0 ${height - bend} ${-width} ${height - bend} ${-width} 0z`;
        }
      }
      path.setAttribute('d', d);
    };
  }

  function shapeGesture(control) {
    const platform = control.dataset.platform;
    if (platform === 'globe') return globeGesture(control);
    if (platform !== 'github' && platform !== 'snapchat') return;
    const path = control.querySelector('path');
    const original = path.getAttribute('d');
    const render = platform === 'github' ? earGesture(path, original) : ghostGesture(path, original);
    return t => t ? render(t) : path.setAttribute('d', original);
  }

  function animateShape(control, render) {
    const duration = control.dataset.platform === 'globe' ? 1500 : 1200;
    return new Promise(resolve => {
      const start = performance.now();
      let frame;
      const stop = () => {
        cancelAnimationFrame(frame);
        render(0);
        shapeStops.delete(stop);
        resolve();
      };
      const tick = now => {
        const t = Math.max(0, (now - start) / duration);
        if (t >= 1 || reducedMotion.matches || document.hidden || !control.isConnected) return stop();
        render(t);
        frame = requestAnimationFrame(tick);
      };
      shapeStops.add(stop);
      frame = requestAnimationFrame(tick);
    });
  }
  function createControl(profile) {
    if (!profile) {
      const empty = document.createElement('span');
      empty.className = 'social-link social-empty';
      empty.setAttribute('aria-hidden','true');
      empty.innerHTML = '<svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="m7 7 10 10M17 7 7 17"/></svg>';
      return empty;
    }
    const control = document.createElement(profile.copy ? 'button' : 'a');
    control.className = 'social-link';
    control.dataset.platform = profile.icon;
    control.setAttribute('aria-label', profile.copy ? `Copy ${profile.name}: ${profile.copy}` : profile.name);
    if (profile.copy) { control.type = 'button'; control.dataset.copy = profile.copy; control.dataset.copyLabel = profile.name; }
    else {
      control.href = profile.href;
      if (new URL(profile.href).origin !== root.origin) {control.target = '_blank'; control.rel = 'noopener noreferrer';}
    }
    control.innerHTML = socialIconArt[profile.icon];
    if(profile.icon==='x'){
      // Clip only the moving artwork at the grid dividers, leaving the cell's
      // shared fading highlight free to extend past the outer grid edge.
      const viewport=document.createElement('span');viewport.className='social-icon-viewport';
      viewport.append(control.querySelector('svg'));control.append(viewport);
    }
    const draw = shapeGesture(control);
    if (draw) draw(0);
    // Finish a small gesture even after hover leaves, rather than snapping back.
    const playGesture = () => {
      if (reducedMotion.matches || grid.hasAttribute('aria-busy') || control.classList.contains('is-animating')) return;
      control.classList.add('is-animating');
      const finished = draw ? animateShape(control, draw) : Promise.allSettled(
        control.getAnimations({subtree:true}).filter(animation => animation.animationName).map(animation => animation.finished)
      );
      finished.then(() => control.classList.remove('is-animating'));
    };
    control.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') playGesture(); });
    control.addEventListener('pointerdown', event => { if (event.pointerType === 'touch') playGesture(); },{passive:true});
    control.addEventListener('focus', () => { if (control.matches(':focus-visible')) playGesture(); });
    return control;
  }
  const pages = [];
  const pageCount = Math.ceil(profiles.length / 8);
  const pager = document.createElement('button');
  pager.type = 'button';
  pager.className = 'social-link social-page';
  pager.setAttribute('aria-controls', grid.id);
  grid.append(pager);
  let requestedPage = 0, transitionSerial = 0, activeAnimations = [];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function showPage(index, announce = false) {
    // Build later pages only on first use. A page change retains the same
    // central button, including keyboard focus and assistive technology state.
    const controls = pages[index] ??= Array.from({length:8}, (_, i) => createControl(profiles[index * 8 + i]));
    grid.querySelectorAll('.social-link:not(.social-page)').forEach(control => control.remove());
    controls.slice(0,4).forEach(control => grid.insertBefore(control,pager));
    grid.append(...controls.slice(4));
    grid.dataset.page = String(index+1);
    pager.innerHTML = `<span class="social-page-number" aria-hidden="true">${index+1}</span>`;
    pager.setAttribute('aria-label', `Links page ${index+1} of ${pageCount}. Show page ${(index+1)%pageCount+1}`);
    if (announce) footer.querySelector('.social-page-status').textContent = `Links page ${index+1} of ${pageCount}`;
  }
  function cancelAnimations() {
    activeAnimations.forEach(animation => animation.cancel());
    activeAnimations = [];
  }
  function animateIcons(entering) {
    return [...grid.children].map((cell,i) => {
      const icon = cell.querySelector('.social-icon,.empty-icon,.social-page-number');
      const x = 1-i%3, y = 1-Math.floor(i/3);
      const inward = `translate(${x*10}px,${y*10}px) perspective(160px) rotateX(${-y*18}deg) rotateY(${x*18}deg) rotateZ(${x*12}deg) scale(.65)`;
      const resting = {opacity:1,transform:'none'};
      const arriving = {opacity:0,transform:inward};
      return icon.animate(entering?[arriving,resting]:[resting,arriving], {
        duration:entering?180:120, easing:'cubic-bezier(.22,1,.36,1)', fill:'forwards'
      });
    });
  }
  async function transitionPage() {
    // A 300ms transition is the cooldown; extra clicks cannot restart the fade.
    const serial = ++transitionSerial;
    cancelAnimations();
    if (reducedMotion.matches) {showPage(requestedPage,true);grid.removeAttribute('aria-busy');return;}
    grid.setAttribute('aria-busy','true');
    activeAnimations = animateIcons(false);
    await Promise.all(activeAnimations.map(animation => animation.finished.catch(() => {})));
    if (serial !== transitionSerial) return;
    cancelAnimations();showPage(requestedPage,true);
    activeAnimations = animateIcons(true);
    await Promise.all(activeAnimations.map(animation => animation.finished.catch(() => {})));
    if (serial !== transitionSerial) return;
    cancelAnimations();
    grid.removeAttribute('aria-busy');
  }
  showPage(0);
  pager.addEventListener('click', () => {
    if(grid.hasAttribute('aria-busy'))return;
    requestedPage = (requestedPage+1)%pageCount;
    transitionPage();
  });
  reducedMotion.addEventListener('change', () => {
    if (!reducedMotion.matches) return;
    shapeStops.forEach(stop=>stop());
    // Leave the focused link in place when only its hover gesture changed.
    if (!grid.hasAttribute('aria-busy')) return;
    transitionSerial++;
    cancelAnimations();
    showPage(requestedPage,true);
    grid.removeAttribute('aria-busy');
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)shapeStops.forEach(stop=>stop());});
  let statusTimer;
  async function copyText(button) {
    const value = button.dataset.copy;
    const status = footer.querySelector('.copy-status');
    clearTimeout(statusTimer);
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else {
        const input = document.createElement('textarea');
        input.value = value; input.style.cssText = 'position:fixed;opacity:0;left:0;top:0';
        document.body.append(input); input.select();
        const copied = document.execCommand('copy'); input.remove(); button.focus({ preventScroll: true });
        if (!copied) throw new Error('Copy unavailable');
      }
      status.textContent = `${button.dataset.copyLabel || 'Text'} copied: ${value}`;
    } catch {
      status.textContent = `Copy unavailable. ${value}`;
    }
    status.classList.add('is-visible');
    statusTimer = setTimeout(() => status.classList.remove('is-visible'), 4500);
  }
  footer.addEventListener('click', event => {
    const button = event.target.closest('[data-copy]');
    if (button) copyText(button);
  });
  document.querySelectorAll('[data-copy]').forEach(button => {
    if (!footer.contains(button)) button.addEventListener('click', () => copyText(button));
  });
  document.querySelectorAll('.brand').forEach(brand => brand.addEventListener('click', event => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const destination = new URL(brand.href);
    if (destination.pathname === location.pathname && location.hash === '#home') {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  }));

  /* Anchor each reveal until it has faded out, including rapid re-entries. */
  function mountBrandReveals() {
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const controls=[];
    function mount(host){
      if(host.classList.contains('radial-brand'))return;
      const crop=host.querySelector('.brand-crop')||host;
      const orange=host.querySelector('.logo-orange,.primary-orange');
      const white=host.querySelector('.logo-white,.specimen-mark:not(.primary-orange)');
      if(!orange||!white)return;
      const base=document.createElement('span');base.className='radial-base';
      white.before(base);base.append(white);
      const layer=document.createElement('span');layer.className='radial-ink';layer.setAttribute('aria-hidden','true');
      orange.before(layer);layer.append(orange);host.classList.add('radial-brand');
      let value=0,target=0,frame=0,stamp=0,hovered=false,focused=false,touched=false,touchTimer,leaveTimer,x=.5,y=.5,exitPoint=null,box;
      let width, height;
      function measure(){
        box=layer.getBoundingClientRect();
        width=layer.clientWidth||box.width;
        height=layer.clientHeight||box.height;
      }
      function paint(){
        // No mask or layout measurement is needed at rest. The first input
        // captures the dimensions and ResizeObserver keeps them up to date.
        if(value===0){
          layer.style.maskImage=base.style.maskImage='';
          layer.style.opacity='0';
          base.style.opacity='1';
          return;
        }
        if(!box)measure();
        const cx=x*width,cy=y*height;
        const reach=Math.hypot(Math.max(cx,width-cx),Math.max(cy,height-cy));
        const feather=Math.max(24,Math.min(180,width*.4)),radius=value*(reach+feather);
        const start=Math.max(0,radius-feather),centre=`${x*100}% ${y*100}%`;
        layer.style.maskImage=`radial-gradient(circle at ${centre}, #000 ${start}px, transparent ${radius}px)`;
        // Add complementary alpha coverage instead of stacking white underneath.
        base.style.maskImage=`radial-gradient(circle at ${centre}, transparent ${start}px, #000 ${radius}px)`;
        layer.style.opacity='1';
        base.style.opacity=value===1?'0':'1';
      }
      function tick(now){
        frame=0;const step=Math.min(64,Math.max(0,now-stamp))/(target===1?280:450);stamp=now;
        if(target===0&&exitPoint){const amount=1-Math.exp(-step*450/55);x+=(exitPoint.x-x)*amount;y+=(exitPoint.y-y)*amount;}
        value+=Math.sign(target-value)*Math.min(Math.abs(target-value),step);paint();
        if(value!==target)frame=requestAnimationFrame(tick);
      }
      function sync(){
        // Leave the white artwork intact until the orange image can cover it.
        target=(hovered||focused||touched)&&orange.complete&&orange.naturalWidth?1:0;
        if(motion.matches||document.hidden){cancelAnimationFrame(frame);frame=0;value=target;paint();return;}
        if(!frame&&target!==value){stamp=performance.now();frame=requestAnimationFrame(tick);}
      }
      function origin(event){
        measure();
        x=box.width?Math.max(0,Math.min(1,(event.clientX-box.left)/box.width)):.5;
        y=box.height?Math.max(0,Math.min(1,(event.clientY-box.top)/box.height)):.5;
      }
      if(!orange.complete)orange.addEventListener('load',sync,{once:true});
      crop.addEventListener('pointerenter',event=>{if(event.pointerType==='touch')return;clearTimeout(leaveTimer);if(value===0)origin(event);hovered=true;sync();});
      crop.addEventListener('pointerdown',event=>{
        if(event.pointerType!=='touch')return;
        clearTimeout(touchTimer);if(value===0)origin(event);touched=true;sync();
      },{passive:true});
      const releaseTouch=()=>{clearTimeout(touchTimer);touchTimer=setTimeout(()=>{touched=false;sync();},500);};
      crop.addEventListener('pointerup',event=>{if(event.pointerType==='touch')releaseTouch();},{passive:true});
      crop.addEventListener('pointerleave',event=>{
        clearTimeout(leaveTimer);
        if(motion.matches){hovered=false;sync();return;}
        measure();
        const point={x:Math.max(0,Math.min(1,(event.clientX-box.left)/box.width)),y:Math.max(0,Math.min(1,(event.clientY-box.top)/box.height))};
        leaveTimer=setTimeout(()=>{exitPoint=point;if(value===1){x=point.x;y=point.y;}hovered=false;sync();},160);
      });
      crop.addEventListener('pointercancel',()=>{clearTimeout(leaveTimer);clearTimeout(touchTimer);hovered=touched=false;sync();});
      host.addEventListener('focus',()=>{focused=host.matches(':focus-visible');if(focused&&!hovered&&value===0){x=y=.5;measure();}sync();});
      host.addEventListener('blur',()=>{focused=false;sync();});
      const resize=new ResizeObserver(()=>{
        box=null;
        if(value>0)paint();
      });
      resize.observe(layer);
      controls.push(sync);paint();
    }
    document.querySelectorAll('.brand,.primary-specimen').forEach(mount);
    motion.addEventListener('change',()=>controls.forEach(sync=>sync()));
    document.addEventListener('visibilitychange',()=>controls.forEach(sync=>sync()));
  }
  mountBrandReveals();
})();
