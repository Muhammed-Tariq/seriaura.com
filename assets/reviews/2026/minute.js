// Run the same event, digit rolls, handover, orbit and blackout as /countdowns.
// The miniature has its own timeline, a silent copy of the film and no audio UI.
{
  const time = window.siteContent.time;
  const oxford = time.events.find(event => event.id === 'oxford');
  time.events = [{
    ...oxford,
    href: null,
    film: {src: 'assets/reviews/2026/oxford.mp4', poster: oxford.film.poster},
  }];
  time.createTimeline = ([event]) => {
    const epoch = Date.now();
    return {
      controls: document.querySelector('.time-stats'),
      now(wallTime) {
        // 1:00, 59 ... 01 and a full beat on zero before the next minute.
        return event.start - 60000 + Math.max(0, wallTime - epoch) % 61000;
      },
    };
  };
}
