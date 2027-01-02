// Use the same UTC birthday intervals as the live clock in time.js.
// The earlier dates are the Photoshop ModifyDate values in the selected
// PNGs. For 2026 the fixed age is the instant this note was requested.
const made = {
  2024: '2025-01-01T04:01:42Z',
  2025: '2026-01-03T19:41:07Z',
  2026: '2027-01-02T16:02:58Z',
};
const memories = {
  2024: "This was the first time I learned I can put loads of really cool activities in these collages, and at the time I was so proud of myself for making these! Little did I know that I didn't cram nearly as much into this as I'd later on do...",
  2025: "This was such a massive jump from 2024, and I think that's super visible in just <em>how much</em> there is here. This tracks well. Every year keeps on getting so much better!",
  2026: "I originally thought that an 8K image would suffice, and I was completely wrong (note how there's just no Twitter posts anymore)!",
};

function age(now) {
  const year = new Date(now).getUTCFullYear();
  const last = year - Number(now < Date.UTC(year, 3, 9, 6));
  const start = Date.UTC(last, 3, 9, 6);
  const span = Date.UTC(last + 1, 3, 9, 6) - start;
  const value = last - 2008 + (now - start) / span;
  // A seventh decimal place changes only about every three seconds.
  const next = (.5 + Math.round(value * 1e7) - value * 1e7) * span / 1e7;
  return { text: value.toFixed(7), wait: Math.ceil(next) + 1 };
}

export function reviewNote(actions) {
  const slot = document.createElement('div');
  slot.className = 'review-info';
  slot.innerHTML = `
    <button type="button" aria-label="About this collage" aria-controls="review-note" aria-expanded="false">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/>
        <path d="M11 11h1v5m-1.4 0h2.8"/><circle cx="12" cy="7.7" r="1.12" stroke="none" fill="currentColor"/>
      </svg>
    </button>
    <aside id="review-note" tabindex="0" hidden></aside>`;
  actions.insertBefore(slot, actions.querySelector('.download'));
  const button = slot.querySelector('button');
  const note = slot.querySelector('aside');
  let live, timer, leave, pinned = false;

  function tick() {
    clearTimeout(timer);
    if (note.hidden || document.hidden) return;
    const { text, wait } = age(Date.now());
    live.textContent = text;
    timer = setTimeout(tick, wait);
  }
  function position() {
    if (note.hidden) return;
    const { bottom } = button.getBoundingClientRect();
    const right = Math.max(12, innerWidth - actions.getBoundingClientRect().right + 8);
    note.style.setProperty('--note-top', Math.round(bottom + 2) + 'px');
    note.style.right = Math.min(right, Math.max(12, innerWidth - note.offsetWidth - 12)) + 'px';
  }
  function open() {
    clearTimeout(leave);
    if (!note.hidden) return;
    const year = document.documentElement.dataset.year;
    const then = made[year];
    const when = year === '2026' ? 'this year' : 'in ' + year;
    note.setAttribute('aria-label', 'About the ' + year + ' collage');
    note.innerHTML = `<p>This is my best attempt to summarise all the really fun stuff I've done ${when}. I made this when I was <time datetime="${then}">${age(Date.parse(then)).text}</time>, and I'm now <span class="age-now"></span>!</p>
      <p>It's worth keeping in mind that this is only as good a reconstruction of how I experienced ${year} as the photos I've taken were, and that there is so much I felt and experienced that didn't make it.</p>
      <p>${memories[year]}</p>
      <p>Events are not given to scale. Seriaura takes no responsibility for any overstimulations.</p>`;
    live = note.querySelector('.age-now');
    button.setAttribute('aria-expanded', 'true');
    note.hidden = false;
    note.scrollTop = 0;
    tick();
    position();
  }
  function close() {
    clearTimeout(leave);
    clearTimeout(timer);
    pinned = false;
    if (note.hidden) return;
    note.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }
  slot.onpointerenter = event => { if (event.pointerType !== 'touch') open(); };
  slot.onpointerleave = () => {
    if (!pinned && !note.matches(':focus') && !button.matches(':focus-visible')) leave = setTimeout(close, 180);
  };
  button.onfocus = () => { if (button.matches(':focus-visible')) open(); };
  button.onclick = () => {
    if (pinned) close();
    else { open(); pinned = true; }
  };
  slot.onfocusout = event => { if (!slot.contains(event.relatedTarget)) close(); };
  document.addEventListener('pointerdown', event => {
    if (!note.hidden && !slot.contains(event.target)) close();
  }, true);
  window.addEventListener('keydown', event => {
    if (note.hidden) return;
    if (event.key === 'Escape') {
      if (note.contains(document.activeElement)) button.focus({ preventScroll: true });
      close();
      event.preventDefault();
    } else if (note.contains(event.target) && [' ', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.stopPropagation();
    }
  }, true);
  window.addEventListener('resize', position);
  document.addEventListener('visibilitychange', tick);
  return close;
}
