// This script is loaded only by oxford.html. Keep the schedule in content.js.
window.siteContent.time.createTimeline = (events, refresh) => {
  const oxford = events.find(event => event.id === 'oxford');
  const start = Date.parse(oxford.at);
  const panel = document.querySelector('.time-notes');
  const controls = panel.querySelector('.countdown-preview');
  const select = controls.querySelector('select');
  const replay = controls.querySelector('[data-replay]');
  let interval;

  function selectTime() {
    const value = select.value;
    const from = value === 'finish' ? oxford.finish - 5000 : start - Number(value) * 1000;
    // Leave twenty seconds to watch the transition before repeating.
    const until = (from < start ? start : oxford.finish) + 20000;
    interval = value ? {from, duration:until - from, selectedAt:Date.now()} : null;
    replay.hidden = !interval;
  }

  function restart() {
    selectTime();
    window.scrollTo({top:0, behavior:'instant'});
    refresh();
    if (!interval || panel.classList.contains('event-first')) return;
    const heading = controls.parentElement;
    const hero = panel.querySelector('.is-next');
    if (hero && hero.getBoundingClientRect().bottom > innerHeight) {
      // Keep the stats in view for the swap at the 24-hour boundary.
      const target = select.value === '86405' ? panel : heading;
      target.scrollIntoView({block:'start', behavior:'instant'});
    }
  }

  // Keep the page useful even after Oxford has left the live schedule.
  select.value = events.find(event => event.at && event.finish > Date.now()) === oxford ? '' : '65';
  selectTime();
  select.addEventListener('change', restart);
  replay.addEventListener('click', restart);
  return {
    controls,
    repeating:false,
    now(wallTime) {
      const elapsed = interval ? Math.max(0, wallTime - interval.selectedAt) : 0;
      // An unattended preview should only beep on the first pass.
      this.repeating = Boolean(interval && elapsed >= interval.duration);
      return interval ? interval.from + elapsed % interval.duration : wallTime;
    }
  };
};
