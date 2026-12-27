/* Local-clock notes; the featured film plays only while visible. */
(() => {
  const clamp = value => Math.max(0, Math.min(100, value));
  const timestamp = value => typeof value === 'number' ? value : Date.parse(value);
  function gapPercent(now, start, end) {
    const from = timestamp(start);
    return clamp((now - from) / (timestamp(end) - from) * 100);
  }
  // Reuse the current birthday interval across frames, but recalculate it
  // when a birthday passes or the device clock moves in either direction.
  let birthday;
  function ageInYears(now, birth) {
    if (!birthday || birthday.birth !== birth || now < birthday.from || now >= birthday.until) {
      const born = new Date(birth);
      const year = new Date(now).getUTCFullYear();
      // 9 April at 07:00 UK time is 06:00 UTC (BST).
      const anniversary = y => Date.UTC(y, born.getUTCMonth(), born.getUTCDate(), born.getUTCHours(), born.getUTCMinutes());
      const lastYear = now < anniversary(year) ? year - 1 : year;
      birthday = {birth, years:lastYear - born.getUTCFullYear(), from:anniversary(lastYear), until:anniversary(lastYear + 1)};
    }
    return birthday.years + (now - birthday.from) / (birthday.until - birthday.from);
  }
  function remaining(now, at) {
    const start = timestamp(at);
    const seconds = Math.ceil(Math.max(0, start - now) / 1000);
    return {days: Math.floor(seconds / 86400), hours: Math.floor(seconds / 3600) % 24,
      minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60, started: now >= start};
  }
  function countdownEffect(millisecondsLeft, thresholds={glow:10,ripple:5,combined:1}) {
    if (millisecondsLeft <= 0 || millisecondsLeft > thresholds.glow * 86400000) return 'original';
    if (millisecondsLeft <= thresholds.combined * 86400000) return 'combined';
    return millisecondsLeft <= thresholds.ripple * 86400000 ? 'ripple' : 'glow';
  }
  const units = ['days', 'hours', 'minutes', 'seconds'];
  const secondsZoom = seconds => easedProgress(0, 1, (59-seconds)/39);
  function countdownStage(seconds) {
    if (seconds <= 0) return {unit:'elapsed', intensity:1, grayscale:1, zoom:1, blackout:1, settling:true, still:true};
    const minute = 60, hour = 3600, day = 86400;
    const unit = seconds >= day ? 'days' : seconds >= hour ? 'hours' : seconds >= minute ? 'minutes' : 'seconds';
    // Make the last day and hour matter even on a five-day scale.
    const intensity = seconds > day ? easedProgress(0, .6, (5*day-seconds)/(4*day))
      : seconds > hour ? easedProgress(.6, .9, (day-seconds)/(day-hour))
      : easedProgress(.9, 1, (hour-seconds)/(hour-minute));
    const grayscale = seconds > day ? easedProgress(0, .25, (2*day-seconds)/day)
      : easedProgress(.25, 1, (day-seconds)/(day-minute));
    return {unit, intensity, grayscale, zoom:secondsZoom(seconds), blackout:easedProgress(0, 1, (minute-seconds)/50),
      settling:seconds <= 12, still:seconds <= 10};
  }
  function spinAt(seconds) {
    return easedProgress(1, 2.4, (40 - seconds) / 28);
  }
  function elapsedDays(now, at) {
    return Math.max(0, Math.floor((now - timestamp(at)) / 86400000));
  }
  const shortHorizon = Date.UTC(2035,0,1);
  function lifeProgress(now,birth,years=85,scenario=false){
    return scenario?gapPercent(now,birth,shortHorizon):clamp(ageInYears(now,birth)/years*100);
  }
  function easedProgress(from,to,progress){
    const t=Math.max(0,Math.min(1,progress));return from+(to-from)*t*t*(3-2*t);
  }
  // The same calculations are exercised by the boundary/date tests in Node.
  if (typeof module !== 'undefined' && module.exports) module.exports = {gapPercent, ageInYears, remaining, countdownEffect, countdownStage, spinAt, elapsedDays, lifeProgress, easedProgress};
  if (typeof document === 'undefined') return;
  const panel = document.querySelector('.time-notes');
  const page = document.querySelector('body');
  const config = window.siteContent?.time;
  if (!panel || !config) return;
  const assetRoot = new URL('.', document.currentScript.src);
  const birth = Date.parse(config.birth), gapStart = Date.parse(config.gapStart), gapEnd = Date.parse(config.gapEnd);
  const events = config.events.map(event => {
    const start = event.at ? Date.parse(event.at) : Infinity;
    const finish = event.endsAt ? Date.parse(event.endsAt) : start + (event.durationMinutes || 0) * 60000;
    return {...event, start, finish};
  }).sort((a, b) => a.start - b.start);
  const startById = new Map(events.map(event => [event.id, event.start]));
  function fitBand() {
    const width = document.documentElement.clientWidth;
    panel.style.setProperty('--countdown-page-width',width+'px');
    if (window.innerWidth > width) page.style.setProperty('--scrollbar-width', (window.innerWidth-width)+'px');
  }
  fitBand();window.addEventListener('resize',fitBand);
  if(window.ResizeObserver)new ResizeObserver(fitBand).observe(document.documentElement);
  function eventDate(event) {
    if (!event.at) return 'date TBC';
    const options = {timeZone:event.timeZone || 'Europe/London', day:'numeric', month:event.timeZone ? 'long' : 'short', year:'numeric'};
    if (!event.provisional) Object.assign(options, {hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
    const date = new Intl.DateTimeFormat('en-GB', options).format(new Date(event.at));
    return event.provisional ? date : date + (event.timeZone ? ' local time' : ' UK');
  }
  const list = panel.querySelector('.countdown-events');
  const completedSection = panel.querySelector('.completed-events');
  const completedList = completedSection.querySelector('.countdown-events');
  const rows = events.map(event => {
    const row = document.createElement('li');
    row.className = 'countdown-event'; row.dataset.event = event.id;
    row.classList.toggle('is-tbc', !event.at);
    const title = document.createElement('h3');
    const link = document.createElement(event.href ? 'a' : 'span');
    link.className = 'event-logo';
    link.title = `${event.name} - ${eventDate(event)}`;
    if (event.href) { link.href = event.href; link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    if (event.logo) {
      const logo = document.createElement('img'); logo.src = new URL(event.logo, assetRoot).href; logo.alt = event.name;
      if (event.id === 'tmua') { logo.width = 1418; logo.height = 1418; }
      link.append(logo);
    } else if (event.id === 'redemption' || event.id === 'absolution') {
      link.classList.add('redemption-wordmark');
      const numeral = document.createElement('span'); numeral.className = 'redemption-iv'; numeral.textContent = event.id === 'redemption' ? 'IV' : 'V';
      const name = document.createElement('span'); name.textContent = event.id === 'redemption' ? 'Redemption' : 'Absolution';
      link.append(numeral, document.createTextNode(' '), name);
    } else link.textContent = event.name;
    title.append(link);
    const completedInfo = document.createElement('div');
    completedInfo.className = 'completed-event-info';
    const completedName = document.createElement('span');
    completedName.className = 'completed-event-name';
    completedName.textContent = event.name;
    completedInfo.append(completedName);
    if (event.at) {
      const completedDate = document.createElement('time');
      completedDate.dateTime = event.at;
      const dateParts=new Intl.DateTimeFormat('en-GB', {timeZone:event.timeZone || 'Europe/London',day:'numeric',month:'short',year:'numeric'}).formatToParts(new Date(event.at));
      for(const part of dateParts){if(['day','year'].includes(part.type)){const number=document.createElement('span');number.className='technical-value';number.textContent=part.value;completedDate.append(number);}else completedDate.append(document.createTextNode(part.value));}
      completedInfo.append(completedDate);
    }
    const values = document.createElement('div'); values.className = 'countdown-values';
    values.innerHTML = '<span class="countdown-days"><span class="countdown-square"><span class="countdown-number" data-days></span></span><span class="countdown-label" data-day-label>days</span></span><span class="countdown-clock" hidden><span><b data-hours></b><span class="countdown-label">hrs</span></span><span><b data-minutes></b><span class="countdown-label">mins</span></span><span><b data-seconds></b><span class="countdown-label">secs</span></span></span>';
    const leading = document.createElement('span');
    leading.className = 'countdown-leading';
    leading.hidden = true;
    leading.innerHTML = '<span><b>00</b><span class="countdown-label">days</span></span><span><b>00</b><span class="countdown-label">hrs</span></span>';
    values.prepend(leading);
    const elapsed = document.createElement('div');
    elapsed.className = 'elapsed-time';
    elapsed.innerHTML = '<span class="elapsed-prefix">T+</span>';
    elapsed.hidden = true;
    elapsed.setAttribute('aria-label', 'Time elapsed');
    const square = values.querySelector('.countdown-square');
    const frame = document.createElement('span'); frame.className = 'countdown-frame';
    const pulse = document.createElement('span'); pulse.className = 'countdown-pulse';
    pulse.setAttribute('aria-hidden', 'true');
    const halo = document.createElement('span'); halo.className = 'countdown-halo';
    halo.setAttribute('aria-hidden', 'true');
    square.replaceWith(frame); frame.append(square, halo, pulse);
    row.append(title, completedInfo, values, elapsed);
    values.querySelectorAll('.countdown-clock > span').forEach(unit => {
      const colon = document.createElement('span');
      colon.className = 'countdown-colon'; colon.textContent = ':';
      colon.setAttribute('aria-hidden', 'true'); unit.prepend(colon);
    });
    list.append(row);
    return {event, row, title, link, frame, leading, values, elapsed, primary:values.querySelector('.countdown-days'), clock:row.querySelector('.countdown-clock'), days:row.querySelector('[data-days]'),
      label:row.querySelector('[data-day-label]'), hours:row.querySelector('[data-hours]'),
      minutes:row.querySelector('[data-minutes]'), seconds:row.querySelector('[data-seconds]')};
  });
  const age = panel.querySelector('[data-exact-age]');
  age.title = 'Years since 9 April 2008, 07:00 UK time, with the fraction measured between birthdays. Uses your device’s clock.';
  const percent = panel.querySelector('[data-gap-percent]');
  const progress = panel.querySelector('.gap-progress');
  const horizonButton=panel.querySelector('.age-horizon'),lifeBar=panel.querySelector('.life-progress'),horizonLabel=panel.querySelector('[data-horizon-label]'),lifePercent=panel.querySelector('[data-life-percent]');
  let horizonHovered=false,horizonFocused=false,horizonPinned=false;
  let horizonFrame=0,horizonDisplayed=null,horizonTarget=0,horizonStamp=0;
  let lastScenario, lastYears, lastPinned;
  function paintLife(value){
    horizonDisplayed=value;lifeBar.value=value;
    writeNumber(lifePercent, value.toFixed(2)+'%', !document.hidden);
    const now = Date.now();
    const normal=lifeProgress(now,birth,window.LayoutChoices?.get().lifeYears||85),short=lifeProgress(now,birth,85,true);
    const blend=Math.max(0,Math.min(1,(value-normal)/Math.max(.001,short-normal)));
    const colour=[255,139,25].map((channel,i)=>Math.round(channel+([186,48,72][i]-channel)*blend));
    horizonButton.style.setProperty('--scenario-mix',String(blend));
    horizonButton.style.setProperty('--life-colour','rgb('+colour.join(',')+')');
  }
  function animateLife(stamp){
    const delta=Math.min(64,Math.max(0,stamp-horizonStamp));horizonStamp=stamp;
    const distance=horizonTarget-horizonDisplayed;
    if(Math.abs(distance)<.005){paintLife(horizonTarget);horizonFrame=0;return;}
    paintLife(horizonDisplayed+distance*(1-Math.exp(-delta/95)));
    horizonFrame=requestAnimationFrame(animateLife);
  }
  function updateLife(){
    if(!lifeBar)return;
    const scenario=horizonHovered||horizonFocused||horizonPinned,years=window.LayoutChoices?.get().lifeYears||85;
    const percentage=lifeProgress(Date.now(),birth,years,scenario);
    if (scenario !== lastScenario || years !== lastYears) {
      lifeBar.setAttribute('aria-label',scenario?'Life elapsed to 1 January 2035':'Life elapsed against an assumed '+years+'-year lifespan');
      horizonLabel.textContent=scenario?'Short timeline scenario':'Business-as-usual scenario';
      horizonButton.dataset.scenario=String(scenario);
      lastScenario = scenario;
      lastYears = years;
    }
    if (horizonPinned !== lastPinned) {
      horizonButton.setAttribute('aria-pressed',String(horizonPinned));
      lastPinned = horizonPinned;
    }
    horizonTarget=percentage;
    if(horizonDisplayed===null||motion.matches||document.hidden){cancelAnimationFrame(horizonFrame);horizonFrame=0;paintLife(percentage);return;}
    if(!horizonFrame){
      if(Math.abs(horizonTarget-horizonDisplayed)<.005)paintLife(percentage);
      else{horizonStamp=performance.now();horizonFrame=requestAnimationFrame(animateLife);}
    }
  }
  if(horizonButton){
    const hoverArea=panel.querySelector('.age-stat')||horizonButton;
    hoverArea.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse'){horizonHovered=true;updateLife();}});
    hoverArea.addEventListener('pointerleave',()=>{horizonHovered=false;updateLife();});
    horizonButton.addEventListener('focus',()=>{horizonFocused=horizonButton.matches(':focus-visible');updateLife();});
    horizonButton.addEventListener('blur',()=>{horizonFocused=false;updateLife();});
    horizonButton.addEventListener('click',()=>{horizonPinned=!horizonPinned;horizonFocused=false;updateLife();});
    horizonButton.addEventListener('keydown',event=>{if(event.key==='Escape'){horizonPinned=horizonFocused=horizonHovered=false;updateLife();}});
    window.addEventListener('layoutchoiceschange',updateLife);
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  motion.addEventListener('change',updateLife);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&horizonFrame){cancelAnimationFrame(horizonFrame);horizonFrame=0;paintLife(horizonTarget);}});
  const largeVideo = matchMedia('(min-width: 1101px)');
  const nextTitle = panel.querySelector('.next-event-title');
  const titleText = nextTitle.querySelector('span');
  let headerEvent;
  function displayLogo(parts) {
    if (parts === headerEvent) return;
    if (headerEvent) {
      headerEvent.title.append(headerEvent.link);
      headerEvent.title.hidden = false;
      delete nextTitle.dataset.event;
    }
    headerEvent = parts;
    titleText.setAttribute('aria-hidden', String(Boolean(parts)));
    if (parts) {
      nextTitle.dataset.event = parts.event.id;
      nextTitle.append(parts.link);
      parts.title.hidden = true;
    }
  }
  let layoutChange, returnFrame;
  let featuredEvent, featuredMedia, showcase;
  function syncShowcase(event, left) {
    const show = event?.id === 'brighton' && left >= 300000;
    if (!show && showcase) {
      showcase.destroy();
      showcase = null;
    } else if (show && !showcase) {
      showcase = window.BrightonShowcase?.mount(featuredMedia.row, event);
      showcase?.setPaused(featuredMedia.paused);
    }
  }
  function updatePlaybackButton(button, playing) {
    button.setAttribute('aria-label', playing ? 'Pause video' : 'Play video');
    button.title = playing ? 'Pause video' : 'Play video';
    button.classList.toggle('is-playing', playing);
  }
  function syncMedia() {
    if (!featuredMedia) return;
    const {video, button, event, visible, paused} = featuredMedia;
    const poster = new URL(largeVideo.matches && event.film.largePoster ? event.film.largePoster : event.film.poster, assetRoot).href;
    if (video.poster !== poster) video.poster = poster;
    const still = motion.matches || navigator.connection?.saveData || featuredMedia.blackout;
    showcase?.setPaused(paused);
    button.hidden = Boolean(still || video.error);
    if (!visible || document.hidden || still) { video.pause(); return; }
    const filmPath = largeVideo.matches && event.film.largeSrc ? event.film.largeSrc : featuredMedia.defaultSrc;
    const src = new URL(filmPath, assetRoot).href;
    if (video.getAttribute('src') !== src) {
      const position = video.currentTime;
      // A paused resize still needs a decoded frame from the new composition.
      if (paused) video.preload = 'auto';
      video.onloadedmetadata = () => { if (position < video.duration) video.currentTime = position; };
      video.src = src;
    }
    if (paused) video.pause();
    else if (video.paused) video.play().catch(() => { if (video.paused) updatePlaybackButton(button, false); });
  }
  // Shot start in seconds and object-position for narrow (x) and wide (y) crops.
  // Use the presented frame, so the crop changes on the cut even during slow motion.
  function frameFilm(video, shots) {
    if (!shots) return;
    let current;
    function positionAt(time) {
      const shot = shots.findLast(([start]) => start <= time);
      if (!shot || current === shot) return;
      current = shot;
      video.style.objectPosition = shot[1];
    }
    const sync = () => positionAt(video.currentTime);
    video.addEventListener('seeked', sync);
    if (video.requestVideoFrameCallback) {
      video.requestVideoFrameCallback(function frame(_, {mediaTime}) {
        if (featuredMedia?.video !== video) return;
        positionAt(mediaTime);
        video.requestVideoFrameCallback(frame);
      });
    } else video.addEventListener('timeupdate', sync);
  }
  function featureMedia(event) {
    if (event === featuredEvent) return;
    featuredEvent = event;
    if (featuredMedia) {
      featuredMedia.observer.disconnect();
      featuredMedia.video.pause?.();
      featuredMedia.nodes.forEach(node => node.remove());
      featuredMedia.row.classList.remove('has-event-film');
      featuredMedia = null;
    }
    if (!event?.film) return;
    const row = rows.find(parts => parts.event === event).row;
    const video = document.createElement('video');
    const filmStage=document.createElement('div');filmStage.className='event-film-stage';
    video.className = 'event-film';
    video.muted = true; video.defaultMuted = true; video.loop = true; video.playsInline = true;
    video.preload = 'none';
    video.setAttribute('aria-hidden', 'true'); video.tabIndex = -1;
    frameFilm(video, event.film.framing);
    const button = document.createElement('button');
    button.className = 'event-film-toggle'; button.type = 'button';
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="film-play" d="m8 5 11 7-11 7Z"/><path class="film-pause" d="M7 5h3v14H7zm7 0h3v14h-3z"/></svg>';
    updatePlaybackButton(button, false);
    button.addEventListener('click', () => {
      featuredMedia.paused = !video.paused;
      syncMedia();
    });
    video.addEventListener('playing', () => { updatePlaybackButton(button, true); });
    video.addEventListener('pause', () => { updatePlaybackButton(button, false); });
    video.addEventListener('error', () => { button.hidden = true; });
    const observer = new IntersectionObserver(([entry]) => {
      if (featuredMedia?.video !== video) return;
      featuredMedia.visible = entry.isIntersecting; syncMedia();
    });
    const defaultSrc = event.film.av1Src && video.canPlayType?.('video/mp4; codecs="av01.0.09M.08"')
      ? event.film.av1Src : event.film.src;
    featuredMedia = {event, row, video, button, observer, defaultSrc, visible:false, paused:false, nodes:[filmStage, button]};
    filmStage.append(video);
    row.classList.add('has-event-film'); row.prepend(filmStage); row.append(button);
    observer.observe(row); syncMedia();
  }
  const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const hide = (node, hidden) => { if (node.hidden !== hidden) node.hidden = hidden; };
  const writeNumber = window.writeRollingNumber;
  const writeDays = (node, text, roll) => {
    if (node.textContent === text) return;
    node.style.setProperty('--digits', text.length);
    node.classList.toggle('is-single-digit', /^\d$/.test(text));
    writeNumber(node, text, roll);
  };
  let finalMinute;
  // Keep the heading exactly where it was. The film must clear it before passing it.
  function measureFocus() {
    if (!finalMinute || !nextTitle.getBoundingClientRect) return;
    const heading = nextTitle.parentElement.getBoundingClientRect();
    const mark = finalMinute.parts.link.getBoundingClientRect();
    const top = heading.bottom + (innerHeight <= 680 ? 12 : 24);
    finalMinute.fadeDistance = Math.max(.01, (top - mark.bottom - 8) / top);
    panel.style.setProperty('--start-top', top + 'px');
    finalMinute.last = null;
  }
  window.addEventListener('resize', measureFocus);
  // An absolutely positioned logo may finish loading without resizing the title.
  nextTitle.addEventListener('load', measureFocus, true);
  if (window.ResizeObserver) new ResizeObserver(measureFocus).observe(nextTitle);
  function paintFocus(now) {
    if (!finalMinute) return;
    const state = finalMinute;
    // Keep the zero alone for four seconds, including on reload and tab resume.
    const remaining = Math.max(-5.2, (state.start - now) / 1000);
    if (state.last === remaining) return;
    state.last = remaining;
    const seconds = Math.max(0, remaining);
    const reveal = easedProgress(0, 1, (-remaining - 4) / 1.2);
    panel.style.setProperty('--reveal', reveal.toFixed(5));
    panel.classList.toggle('show-elapsed', reveal > 0);
    // Drive the film edges and type from fractional time, without restarting
    // one-second CSS transitions at each digit change.
    // Cover even the last sliver of the page when the film goes fully black.
    const spread = easedProgress(0, 1, (60 - seconds) / 50);
    // The edge starts almost quadratically. Spread the fade over the whole approach.
    const opacity = seconds === 0 ? reveal : easedProgress(1, 0, Math.sqrt(spread / state.fadeDistance));
    panel.style.setProperty('--spread', spread.toFixed(7));
    nextTitle.style.setProperty('--mark-opacity', opacity.toFixed(5));
    nextTitle.classList.toggle('mark-hidden', opacity === 0);
    const caption = seconds === 0 ? .72 * reveal : easedProgress(0, 1, (seconds - 10) / 50);
    state.parts.values.style.setProperty('--label-opacity', caption.toFixed(5));
    state.parts.row.style.setProperty('--seconds-zoom', secondsZoom(seconds).toFixed(6));
    const frame = state.parts.frame;
    frame.style.setProperty('--fourth-beat', easedProgress(0, .72, (25 - seconds) / 2).toFixed(4));
    frame.style.setProperty('--solid', (100 * easedProgress(0, 1, (11.25 - seconds) / 1.25)).toFixed(4) + '%');
    if (state.orbit && !motion.matches) state.orbit.playbackRate = spinAt(seconds);
  }
  function styleFeature(stage, nearest, now) {
    page.style.setProperty('--urgency', stage.intensity.toFixed(5));
    panel.style.setProperty('--grayscale', stage.grayscale.toFixed(5));
    page.style.setProperty('--blackout', stage.blackout.toFixed(5));
    panel.classList.toggle('is-close', stage.intensity > 0);
    panel.classList.toggle('is-settling', stage.settling);
    panel.classList.toggle('is-final-ten', stage.still);
    if (stage.unit === 'seconds' || stage.unit === 'elapsed') {
      if (finalMinute?.parts.event !== nearest) {
        const parts = rows.find(parts => parts.event === nearest);
        finalMinute = {parts, start:nearest.start, fadeDistance:1};
        measureFocus();
      }
      finalMinute.orbit = finalMinute.parts.frame.getAnimations?.().find(a => a.animationName === 'countdown-orbit-phase');
      paintFocus(now);
    } else if (finalMinute) {
      if (finalMinute.orbit) finalMinute.orbit.playbackRate = 1;
      finalMinute = null;
      panel.classList.remove('show-elapsed');
      nextTitle.classList.remove('mark-hidden');
    }
    if (featuredMedia) {
      const {video} = featuredMedia;
      const rate = Number((1 - .24 * stage.intensity).toFixed(2));
      if (video.defaultPlaybackRate !== rate) video.defaultPlaybackRate = rate;
      if (video.playbackRate !== rate) video.playbackRate = rate;
      if (featuredMedia.blackout !== stage.still) {
        featuredMedia.blackout = stage.still;
        syncMedia();
      }
    }
  }
  const handover = {duration:760, easing:'cubic-bezier(.4,0,.16,1)'};
  // Give the logo a head start without extending the change past the next tick.
  const secondsHandover = {...handover, delay:100, duration:handover.duration - 100, fill:'backwards'};
  const centreX = rect => rect.left + rect.width / 2;
  const centreY = rect => rect.top + rect.height / 2;
  function measureUnit(el) {
    return {box:el.getBoundingClientRect(), size:parseFloat(getComputedStyle(el).fontSize), text:el.textContent};
  }
  function captureHandover(parts, unit, secondary) {
    const incoming = parts[unit];
    const orbit = parts.frame.getAnimations().find(a => a.animationName === 'countdown-orbit-phase');
    return {
      frame:parts.frame.getBoundingClientRect(), logo:parts.link.getBoundingClientRect(),
      film:unit === 'seconds' ? parts.row.getBoundingClientRect() : null,
      controls:unit === 'seconds' ? timeline?.controls.getBoundingClientRect() : null,
      orbit, phase:orbit?.effect.getComputedTiming().progress,
      oldDigit:measureUnit(parts.days), oldLabel:measureUnit(parts.label),
      leading:parts.leading.hidden ? [] : [...parts.leading.children].filter(el => !el.hidden)
        .map(el => [el, el.getBoundingClientRect()]),
      digit:measureUnit(incoming), label:measureUnit(incoming.parentElement.querySelector('.countdown-label')),
      remaining:secondary.filter(el => !el.hidden && el !== incoming.parentElement)
        .map(el => [el, el.getBoundingClientRect()])
    };
  }
  function moveFrom(el, before) {
    const box = el.getBoundingClientRect();
    if (!box.width || !before.width) return;
    const dx = centreX(before) - centreX(box), dy = centreY(before) - centreY(box);
    el.animate([{transform:`translate(${dx}px,${dy}px) scale(${before.width/box.width})`},
      {transform:'none'}], handover);
  }
  function fadeToHeader(parts, old) {
    // Crossfade in place as the logo moves to the heading.
    const {link, row} = parts;
    const box = row.getBoundingClientRect();
    const outgoing = link.cloneNode(true);
    outgoing.removeAttribute('href');
    outgoing.setAttribute('aria-hidden', 'true');
    Object.assign(outgoing.style, {position:'absolute', pointerEvents:'none',
      left:(old.left - box.left)+'px', top:(old.top - box.top)+'px'});
    row.append(outgoing);
    const lift = Math.min(old.height * .45, Math.max(0, old.top - box.top));
    const fade = outgoing.animate([{opacity:1, transform:'none'}, {opacity:0, transform:`translateY(-${lift}px) scale(.84)`}],
      {duration:230, easing:'ease-in-out', fill:'forwards'});
    fade.onfinish = fade.oncancel = () => outgoing.remove();
    link.animate([{opacity:0}, {opacity:1}],
      {delay:100,duration:220,fill:'backwards',easing:'ease-out'});
  }
  function animateHandover(parts, before) {
    const {primary, frame, days, label, link, leading} = parts;
    const timing = headerEvent === parts ? secondsHandover : handover;
    if (before.film) {
      // Carry the existing film edges into the fixed layout, including wrapped mobile headers.
      const headingBottom = nextTitle.parentElement.getBoundingClientRect().bottom;
      panel.style.setProperty('--reserved-space', (before.film.bottom - headingBottom) + 'px');
      const top = before.film.top + 'px', bottom = (innerHeight - before.film.bottom) + 'px';
      parts.row.animate([{'--start-top':top, '--start-bottom':bottom}, {}], handover);
      // Ease the video's object-fit crop into the larger viewport as well.
      parts.row.querySelector('.event-film-stage')?.animate([{top, bottom}, {top:'0px', bottom:'0px'}], handover);
      if (before.controls) {
        const dest = timeline.controls.getBoundingClientRect();
        const x = before.controls.right - dest.right, y = before.controls.top - dest.top;
        timeline.controls.animate([{transform:`translate(${x}px,${y}px)`}, {transform:'none'}], handover);
      }
    }
    const box = frame.getBoundingClientRect();
    const scale = before.frame.width / box.width;
    const dx = centreX(before.frame) - centreX(box), dy = before.frame.top - box.top;
    // The new digits and label start at their old positions in the small clock.
    // Undo the frame's own translation and scaling to keep both paths continuous.
    for (const [el, from] of [[days, before.digit], [label, before.label]]) {
      const dest = measureUnit(el);
      const x = (centreX(from.box) - centreX(before.frame)) / scale + centreX(box) - centreX(dest.box);
      const y = (centreY(from.box) - before.frame.top) / scale + box.top - centreY(dest.box);
      const ratio = from.size / (dest.size * scale);
      const start = {transform:`translate(${x}px,${y}px) scale(${ratio})`};
      el.animate([start, {transform:'none'}], timing);
      if (el === label) el.animate([{opacity:1},{opacity:0,offset:.27},{opacity:0,offset:.5},{opacity:1}], handover.duration);
    }
    for (const old of [before.oldDigit, before.oldLabel]) {
      const ghost = document.createElement('span');
      ghost.className = 'retiring-unit';
      ghost.setAttribute('aria-hidden','true');
      ghost.textContent = old.text;
      ghost.style.fontSize = old.size / scale + 'px';
      ghost.style.top = (centreY(old.box) - before.frame.top) / scale + 'px';
      primary.append(ghost);
      const fade = ghost.animate([{opacity:1}, {opacity:0, transform:'translateY(-30%)'}],
        {duration:210, easing:'ease-out', fill:'forwards'});
      fade.onfinish = () => ghost.remove();
    }
    primary.classList.add('in-transit');
    const move = primary.animate([{transform:`translate(${dx}px,${dy}px) scale(${scale})`},
      {transform:'none'}], timing);
    move.onfinish = move.oncancel = () => primary.classList.remove('in-transit');
    for (const [el, old] of before.remaining) moveFrom(el, old);
    if (!leading.hidden) {
      for (const [el, old] of before.leading) moveFrom(el, old);
      const zero = leading.children[before.leading.length];
      const x = centreX(before.frame) - centreX(zero.getBoundingClientRect());
      zero.animate([{opacity:0,transform:`translateX(${x}px)`}, {opacity:1,transform:'none'}],
        {duration:480,delay:180,fill:'backwards',easing:'ease-out'});
    } else {
      // The final handover clears both zeroes while the seconds move to centre.
      const host = parts.row.getBoundingClientRect();
      for (const [el, old] of before.leading) {
        const ghost = el.cloneNode(true);
        ghost.className = 'departing-zero';
        ghost.setAttribute('aria-hidden', 'true');
        ghost.style.left = old.left - host.left + 'px';
        ghost.style.top = old.top - host.top + 'px';
        ghost.style.fontSize = getComputedStyle(el.querySelector('b')).fontSize;
        parts.row.append(ghost);
        const fade = ghost.animate([{opacity:.58}, {opacity:0,transform:'translateX(-10px)'}],
          {duration:240,fill:'forwards'});
        fade.onfinish = () => ghost.remove();
      }
    }
    if (headerEvent === parts) fadeToHeader(parts, before.logo);
    else moveFrom(link, before.logo);
    // Changing the orbit duration must not jump the illuminated edge.
    if (before.orbit) {
      before.orbit.currentTime = before.phase * before.orbit.effect.getTiming().duration;
    }
  }
  function renderUnits(parts, value, stage, roll) {
    const {row, clock, days, label, leading, primary, elapsed} = parts;
    // Supporting cards only show whole days. Rebuild the clock immediately
    // when a card becomes the featured event, even if its day count is unchanged.
    if (!stage && parts.cardDays === value.days && parts.started === value.started) return;
    parts.cardDays = stage ? null : value.days;
    parts.started = value.started;
    const unit = stage?.unit || 'days';
    const changed = row.dataset.unit !== unit;
    if (changed && row.dataset.unit === 'elapsed') {
      parts.values.append(clock);
      elapsed.hidden = true;
    }
    if (unit === 'elapsed') {
      if (changed) {
        displayLogo(parts);
        row.dataset.unit = unit;
        writeDays(days, '0', false);
        write(label, 'seconds');
        elapsed.append(clock);
        elapsed.hidden = false;
        clock.hidden = false;
        leading.hidden = true;
        for (const el of clock.children) el.hidden = false;
      }
      const seconds = Math.floor(value.elapsed / 1000);
      const clockValues = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
      for (const [i, key] of units.slice(1).entries()) {
        writeNumber(parts[key], String(clockValues[i]).padStart(2,'0'), roll && !changed);
      }
      return;
    }
    const first = units.indexOf(unit);
    const animate = changed && roll && stage && first > 0 && !motion.matches && first === units.indexOf(row.dataset.unit) + 1;
    const secondary = units.slice(1).map(key => parts[key].parentElement);
    const before = animate ? captureHandover(parts, unit, secondary) : null;
    // Measure the minutes layout before taking the feature out of the page flow.
    if (changed && unit === 'seconds') panel.classList.add('is-focusing');
    if (stage) displayLogo(unit === 'seconds' ? parts : null);
    if (changed) {
      row.dataset.unit = unit;
      leading.hidden = first !== 1 && first !== 2;
      leading.children[1].hidden = first !== 2;
    }
    if (unit === 'seconds' && changed) row.style.setProperty('--seconds-zoom', stage.zoom.toFixed(6));
    hide(clock, !stage || unit === 'seconds');
    const count = value[unit];
    if (before) days.textContent = before.digit.text;
    writeDays(days, String(count), roll && (!changed || animate) && (!stage?.still || count === 10));
    const name = count === 1 ? unit.slice(0, -1) : unit;
    write(label, value.started ? name + ' since' : name);
    for (const [i, el] of secondary.entries()) {
      if (changed) {
        el.hidden = i < first;
        el.classList.toggle('first-unit', i === first);
      }
      const key = units[i + 1];
      writeNumber(parts[key], String(value[key]).padStart(2, '0'), roll && !clock.hidden && !el.hidden);
    }
    if (before) animateHandover(parts, before);
  }
  let timer, frame, activeClock, inView = false, eventFirst = false, focused = false, lastSecond = -1;
  // Use the 1:00 tick to bring the real page back into view before the film
  // lifts out of the layout. This also works when reading the archive or footer.
  function returnToTop() {
    const from = window.scrollY, start = performance.now();
    function step(now) {
      const t = (now - start) / 740;
      window.scrollTo({top:easedProgress(from, 0, t), behavior:'instant'});
      returnFrame = t < 1 ? requestAnimationFrame(step) : null;
      if (!returnFrame) render(true);
    }
    returnFrame = requestAnimationFrame(step);
  }
  let lastAge, lastGap;
  function render(roll) {
    // Only the event timeline can be offset. Personal stats and audio use wall time.
    const wallTime = Date.now();
    const now = timeline?.now(wallTime) ?? wallTime;
    const second = Math.floor(now / 1000);
    if (focused && second === lastSecond) {
      paintFocus(now);
      return;
    }
    // The colon reaches zero on the same wall-clock boundary as the digits.
    // Deriving opacity from time avoids independent CSS animation phases/drift.
    if (activeClock) activeClock.parentElement.style.setProperty('--colon-opacity', motion.matches ? '.7' : String((1 - Math.cos(now % 1000 / 1000 * Math.PI * 2)) / 2));
    // Keep the first frame of every visible digit change, without repainting
    // a progress element or inspecting rolling digit nodes on intervening frames.
    const ageText = ageInYears(wallTime, birth).toFixed(7);
    if (!roll || ageText !== lastAge) {
      writeNumber(age, ageText, roll);
      lastAge = ageText;
    }
    const complete = gapPercent(wallTime, gapStart, gapEnd);
    const gapText = complete.toFixed(5);
    // Rounding can show 100.00000 just before the exact end of the interval.
    const reachedLimit = (complete === 0 || complete === 100) && progress.value !== complete;
    if (!roll || gapText !== lastGap || reachedLimit) {
      writeNumber(percent, gapText, roll);
      progress.value = complete;
      lastGap = gapText;
    }
    if (second === lastSecond) return;
    const nearest = events.find(event => event.at && event.finish > now);
    const left = nearest ? nearest.start - now : Infinity;
    window.countdownSounds?.sync(!timeline?.repeating && left <= 11000 && left >= -2000 ? wallTime + left : null);
    const returning = eventFirst && !focused && left <= 60000 && left > 0 && !document.hidden;
    panel.classList.toggle('is-recalling', returning);
    if (returning) {
      if (window.scrollY > 0 && !returnFrame && !motion.matches) returnToTop();
      if (returnFrame && left <= 59000) return;
    }
    lastSecond = second;
    updateLife();
    const promote = left <= 86400000;
    const finish = eventFirst && featuredEvent && now >= featuredEvent.finish;
    const heading = nextTitle.parentElement;
    const follow = inView && activeClock && (finish || (promote !== eventFirst
      && (promote || heading.getBoundingClientRect().top < window.innerHeight)
      && activeClock.parentElement.getBoundingClientRect().bottom > 0));
    const animate = follow && roll && !motion.matches && (finish || promote);
    const root = document.documentElement;
    const update = () => {
      if (lastSecond !== second) return;
      renderEvents(now, nearest, left, promote, roll);
      // Anchor the feature when it moves, without pulling readers away from the archive.
      if (follow) panel.parentElement.scrollIntoView({block:'start', behavior:'instant'});
      if (animate && finish && document.startViewTransition) {
        // The old black surface closes over the actual bounds of the new
        // film, or the archive when the last scheduled event has ended.
        const destination = list.querySelector('.is-next') || completedSection;
        const box = destination.getBoundingClientRect();
        const top = Math.max(0,Math.min(innerHeight,box.top));
        const bottom = Math.max(0,Math.min(innerHeight - top,innerHeight - box.bottom));
        root.style.setProperty('--return-top', top+'px');
        root.style.setProperty('--return-height', (innerHeight - top - bottom)+'px');
      }
    };
    if (animate && document.startViewTransition) {
      root.dataset.countdownChange = finish ? 'finish' : 'promote';
      const change = layoutChange = document.startViewTransition(update);
      change.finished.finally(() => {
        if (layoutChange !== change) return;
        layoutChange = null;
        delete root.dataset.countdownChange;
        root.style.removeProperty('--return-top');
        root.style.removeProperty('--return-height');
      });
    } else {
      update();
      if (animate) {
        const target = finish ? panel.parentElement : panel.querySelector('.time-stats');
        target.animate([{opacity:0, transform:finish ? 'translateY(12px)' : 'translateY(-24px)'}, {}],
          {duration:finish ? 900 : 700, easing:'ease-out'});
      }
    }
  }
  function renderEvents(now, nearest, left, promote, roll) {
    const stage = countdownStage(Math.ceil(left / 1000));
    const underway = stage.unit === 'elapsed';
    const focus = underway || stage.unit === 'seconds';
    if (focus !== focused) {
      if (focus && window.scrollY) window.scrollTo({top:0,behavior:'instant'});
      panel.classList.remove('is-recalling');
      panel.style.setProperty('--reserved-space','');
      if (!focus || underway) panel.classList.toggle('is-focusing', focus);
      panel.querySelector('.time-stats').inert = focus;
      completedSection.inert = focus;
      const footer = document.querySelector('.site-footer');
      if (footer) footer.inert = focus;
    }
    focused = focus;
    if (!eventFirst && (promote || !nearest) && nextTitle.querySelector('.footnote-trigger[aria-expanded="true"]')) {
      document.dispatchEvent(new Event('footnotereturn'));
    }
    eventFirst = promote;
    panel.classList.toggle('event-first', eventFirst);
    panel.classList.toggle('in-progress', underway);
    write(titleText, underway ? 'In progress' : eventFirst ? 'Next event' : 'Next events');
    const previousClock = activeClock;
    activeClock = rows.find(parts => parts.event === nearest)?.clock;
    hide(nextTitle, !nearest);
    hide(nextTitle.parentElement, !nearest && !timeline);
    const effect = nearest ? countdownEffect(left, nearest.effects) : 'original';
    if (panel.dataset.pulse !== effect) panel.dataset.pulse = effect;
    rows.forEach(parts => {
      parts.row.classList.toggle('is-next', parts.event === nearest);
      const inert = focus && parts.event !== nearest;
      if (parts.row.inert !== inert) parts.row.inert = inert;
      if (!parts.event.at) {
        writeDays(parts.days, 'TBC'); write(parts.label, ''); hide(parts.clock, true);
        return;
      }
      const value = remaining(now, parts.event.start);
      const finished = parts.event.finish <= now;
      parts.row.classList.toggle('is-past', finished);
      const destination = finished ? completedList : list;
      if (parts.row.parentElement !== destination) {
        // Keep each section chronological, including when the device clock changes.
        const after = [...destination.children].find(row => startById.get(row.dataset.event) > parts.event.start);
        destination.insertBefore(parts.row, after || null);
      }
      if (finished) value.days = elapsedDays(now, parts.event.start);
      else if (value.started) value.elapsed = now - parts.event.start;
      renderUnits(parts, value, parts.event === nearest ? stage : null, roll && activeClock === previousClock);
    });
    hide(completedSection, !completedList.children.length);
    if (!nearest) displayLogo(null);
    featureMedia(nearest);
    syncShowcase(nearest, left);
    styleFeature(stage, nearest, now);
  }
  function sync() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    panel.hidden = false;
    const active = inView && !document.hidden;
    panel.classList.toggle('is-paused', !active);
    render(false);
    syncMedia();
    if (!active) {
      // The last minute must still take over if someone is reading the footer.
      if (!document.hidden && activeClock) timer = window.setTimeout(sync, 1000);
      return;
    }
    const tick = () => {
      render(true);
      schedule();
    };
    // Paint the seven-decimal age on the next frame; the five-decimal gap
    // percentage changes roughly every four seconds.
    const schedule = () => {
      if (motion.matches) timer = setTimeout(tick, 1000);
      else frame = requestAnimationFrame(tick);
    };
    schedule();
  }
  const timeline = config.createTimeline?.(events, () => {
    layoutChange?.skipTransition();
    cancelAnimationFrame(returnFrame);
    returnFrame = null;
    window.countdownSounds?.sync(null);
    lastSecond = -1;
    sync();
  });
  new IntersectionObserver(entries => {inView = entries[0].isIntersecting; sync();}).observe(panel);
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
  largeVideo.addEventListener('change', syncMedia);
  sync();
})();
