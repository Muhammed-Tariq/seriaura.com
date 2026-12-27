/* The official wording has some unofficial footnotes. */
(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  // Keep punctuation attached to the visible wording, including in a wider slot.
  document.querySelectorAll('.copy-swap').forEach(button => {
    const next = button.nextSibling;
    let punctuation = '';
    if (next?.nodeType === Node.ELEMENT_NODE && next.matches('.swap-ending')) {
      punctuation = next.textContent; next.remove();
    } else if (next?.nodeType === Node.TEXT_NODE && /^[,.!?;:]/.test(next.textContent)) {
      punctuation = next.textContent[0]; next.textContent = next.textContent.slice(1);
    }
    if (punctuation) button.querySelectorAll('.swap-original,.swap-alternative').forEach(phrase => {
      if (!phrase.textContent.endsWith(punctuation)) phrase.textContent += punctuation;
    });
  });
  const paragraphs = [...new Set([...document.querySelectorAll('.copy-swap')].map(button => button.closest('p')))];
  const running = new WeakMap();
  const finish = paragraph => {
    running.get(paragraph)?.forEach(animation => animation.cancel());
    running.delete(paragraph);
    paragraph.querySelector('.phrase-ghost')?.remove();
    paragraph.style.height = '';
  };
  paragraphs.forEach(paragraph => {
    const live = document.createElement('span');
    live.className = 'phrase-live';
    live.append(...paragraph.childNodes);
    paragraph.append(live);
    paragraph.classList.add('phrase-paragraph');
  });
  function transition(button, active, immediate = false) {
    if (button.getAttribute('aria-pressed') === String(active)) return;
    const paragraph = button.closest('p');
    finish(paragraph);
    const live = paragraph.querySelector('.phrase-live');
    const original = button.querySelector('.swap-original');
    const alternative = button.querySelector('.swap-alternative');
    const ghost = !immediate && !reducedMotion.matches ? live.cloneNode(true) : null;
    const oldHeight = ghost && paragraph.getBoundingClientRect().height;
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', (active ? alternative : original).textContent);
    original.hidden = active;
    alternative.hidden = !active;
    original.setAttribute('aria-hidden', String(active));
    alternative.setAttribute('aria-hidden', String(!active));
    if (!ghost) return;
    const duration = 200;
    const options = {duration, easing: 'cubic-bezier(.22,.68,0,1)', fill: 'both'};
    const animations = [];
    const animate = (element, frames) => animations.push(element.animate(frames, options));
    const newHeight = paragraph.getBoundingClientRect().height;
    if (Math.abs(oldHeight - newHeight) > .5) animate(paragraph, [{height: `${oldHeight}px`}, {height: `${newHeight}px`}]);
    ghost.className = 'phrase-live phrase-ghost';
    ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
    ghost.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
    paragraph.append(ghost);
    animate(ghost, [{opacity: 1}, {opacity: 0}]);
    animate(live, [{opacity: 0}, {opacity: 1}]);
    running.set(paragraph, animations);
    Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (running.get(paragraph) === animations) finish(paragraph);
    });
  }
  document.querySelectorAll('.copy-swap').forEach(button => {
    button.setAttribute('aria-label', button.querySelector('.swap-original').textContent);
    let hovered = false, pinned = false, dismissed = false, pointerType;
    const clearFootprint = () => button.querySelectorAll('.swap-footprint').forEach(fragment => fragment.remove());
    const render = () => transition(button, !dismissed && (hovered || pinned || button.matches(':focus-visible')));
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      // Keep each original line fragment hoverable while the shorter text reflows.
      const paragraph = button.closest('p').getBoundingClientRect();
      const rects = Array.from(button.getClientRects());
      dismissed = false; hovered = true; render();
      for (const rect of rects) {
        const fragment = document.createElement('span');
        fragment.className = 'swap-footprint';
        fragment.setAttribute('aria-hidden', 'true');
        Object.assign(fragment.style, {
          left: (rect.left - paragraph.left) + 'px', top: (rect.top - paragraph.top) + 'px',
          width: rect.width + 'px', height: rect.height + 'px'
        });
        button.append(fragment);
      }
    });
    button.addEventListener('pointerleave', event => {
      if (event.pointerType === 'touch') return;
      clearFootprint();
      hovered = false; render();
    });
    window.addEventListener('resize', clearFootprint);
    button.addEventListener('focus', () => { dismissed = false; render(); });
    button.addEventListener('blur', () => { pinned = false; render(); });
    button.addEventListener('pointerdown', event => { pointerType = event.pointerType; });
    button.addEventListener('click', event => {
      // Mouse clicks never pin a hover reveal. Touch and keyboard can toggle it.
      if (event.detail !== 0 && pointerType !== 'touch') return;
      pinned = !pinned; dismissed = !pinned; render();
    });
    button.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); button.click(); }
      if (event.key === 'Escape') { dismissed = true; pinned = hovered = false; render(); }
    });
    document.addEventListener('pointerdown', event => {
      if (!button.contains(event.target)) { pinned = hovered = false; dismissed = true; render(); }
    });
  });
  window.addEventListener('resize', () => paragraphs.forEach(finish));
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) paragraphs.forEach(finish);
  });

  document.querySelectorAll('.example[data-corrected-label]').forEach(figure => {
    const art = figure.querySelector('.example-art');
    const before = document.createElement('div'), after = document.createElement('div');
    before.className = 'misuse-before'; after.className = 'misuse-after';
    after.setAttribute('aria-hidden', 'true');
    before.append(...art.childNodes);
    if (figure.classList.contains('partner-unequal')) {
      document.querySelectorAll('#partners .partner-equal .example-art > img').forEach(image => after.append(image.cloneNode(true)));
    } else {
      const image = document.createElement('img');
      image.loading = 'lazy';
      image.src = '../assets/brand/logo.png'; image.alt = ''; image.width = 1886; image.height = 474;
      image.className = 'specimen-mark'; after.append(image);
    }
    if (figure.matches('.cut-aura, .missing-hearts, .wrong-order, .six-hearts')) {
      const cutAura = figure.classList.contains('cut-aura');
      const six = figure.classList.contains('six-hearts');
      const swap = figure.classList.contains('wrong-order');
      const missingAll = figure.classList.contains('missing-hearts');
      // Seven slots share three distinct pixel crops from the source mark.
      const hearts = [1,2,3,2,1,2,1].map((crop,index) => {
        const x = 595 + 104 * index;
        let effect = '', delay = 0;
        if (missingAll || (cutAura && (index < 2 || index > 4))) {
          effect = 'new-heart';
          delay = cutAura ? 140 + [0,1,0,0,0,2,3][index] * 45 : index * 45;
        } else if (six) {
          if (index === 3 || index === 4) {
            effect = 'new-heart';
            delay = index === 3 ? 500 : 590;
          } else {
            effect = index < 3 ? 'shift-left' : 'shift-right';
          }
        } else if (swap && (index === 1 || index === 5)) {
          effect = index === 1 ? 'swap-left' : 'swap-right';
        }
        return `<img class="rebuild-heart ${effect}" loading="lazy" src="../assets/brand/heart-${crop}.png" alt="" width="72" height="72" style="left:${x/1886*100}%;--pop-delay:${delay}ms">`;
      }).join('');
      // Two complementary clips of the same heart occupy one slot until it breaks.
      const broken = six ? ['left','right'].map(side =>
        `<img class="rebuild-heart broken-${side}" loading="lazy" src="../assets/brand/heart-2.png" alt="" width="72" height="72" style="left:${959/1886*100}%">`).join('') : '';
      const letters = cutAura ? [['a',735,410],['u',1145,375],['ra',1520,366]].map(([name,x,width],index) =>
        `<img class="typed-glyph" loading="lazy" src="../assets/brand/glyph-${name}.png" alt="" width="${width}" height="367" style="left:${x/1886*100}%;width:${width/1886*100}%;--type-delay:${.13+index*.09}s">`).join('') : '';
      before.innerHTML = `<div class="logo-rebuild"><img class="rebuild-word" src="../assets/brand/logo.png" alt="Seriaura lettering" width="1886" height="474">${letters}${hearts}${broken}</div>`;
    }
    if (figure.classList.contains('recolouring')) {
      after.querySelector('img').src = '../assets/brand/logo-orange.png';
    }
    art.append(before, after);
    figure.classList.add('correctable');
    figure.setAttribute('role', 'button'); figure.tabIndex = 0;
    const caption = figure.querySelector('figcaption');
    const originalLabel = caption.lastChild.textContent.trim();
    const correctedLabel = figure.dataset.correctedLabel;
    figure.setAttribute('aria-label', `Preview correction: ${originalLabel} → ${correctedLabel}`);
    const labels = document.createElement('span');
    labels.className = 'correction-labels';
    labels.setAttribute('aria-hidden', 'true');
    for (const text of [originalLabel, correctedLabel]) {
      const label = document.createElement('span');
      label.textContent = text;
      labels.append(label);
    }
    caption.lastChild.replaceWith(labels);
    const verdict = figure.querySelector('.verdict');
    verdict.setAttribute('aria-hidden','true');
    verdict.innerHTML = '<svg viewBox="0 0 24 24"><path class="verdict-cross" d="M6 6 18 18M18 6 6 18"/><path class="verdict-tick" d="m4 12 5 5L20 6"/></svg>';
  });
  document.querySelectorAll('.example.correctable').forEach(target => {
    let hovered = false, pinned = false, dismissed = false, pointerType;
    const render = () => {
      const active = !dismissed && (hovered || pinned || target.matches(':focus-visible'));
      target.classList.toggle('is-corrected',active); target.setAttribute('aria-pressed',String(active));
      const verdict = target.querySelector('.verdict');
      if (verdict) { verdict.dataset.state = active ? 'correct' : 'incorrect'; verdict.classList.toggle('good',active); verdict.classList.toggle('bad',!active); }
    };
    render();
    target.addEventListener('pointerenter',event=>{if(event.pointerType==='touch')return;hovered=true;dismissed=false;render();});
    target.addEventListener('pointerleave',()=>{hovered=false;render();});
    target.addEventListener('focus',()=>{dismissed=false;render();});
    target.addEventListener('blur',()=>{pinned=false;render();});
    target.addEventListener('pointerdown',event=>{pointerType=event.pointerType;});
    target.addEventListener('click',event=>{if(event.detail && pointerType!=='touch')return;pinned=!pinned;dismissed=!pinned;render();});
    target.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' '){event.preventDefault();target.click();}
      if(event.key==='Escape'){pinned=hovered=false;dismissed=true;render();}
    });
  });

  // Count each name separately, even if playback coalesces several presses.
  const why = document.querySelector('.naming-why');
  let hideWhy;
  document.querySelectorAll('#naming [data-why]').forEach(name => {
    let older = -Infinity, last = -Infinity;
    name.addEventListener('click', () => {
      const now = performance.now();
      const repeated = now - older < 3000;
      older = last;
      last = now;
      if (!repeated && why.getAttribute('aria-hidden') === 'true') return;
      why.setAttribute('aria-hidden', 'false');
      clearTimeout(hideWhy);
      hideWhy = setTimeout(() => why.setAttribute('aria-hidden', 'true'), 4200);
    });
  });

  const trigger = document.querySelector('.bard-email');
  const warning = document.querySelector('#bard-warning');
  const sirenAudio = document.createElement('audio');
  sirenAudio.className = 'warning-audio';
  sirenAudio.preload = 'none';
  sirenAudio.src = '../assets/brand/missile-alert-original-light.wav';
  sirenAudio.volume = .6;
  sirenAudio.loop = true;
  document.body.append(sirenAudio);
  if (!navigator.connection?.saveData && 'IntersectionObserver' in window) {
    const warmAlarm = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      warmAlarm.disconnect();
      sirenAudio.preload = 'auto';
    }, {rootMargin:'600px'});
    warmAlarm.observe(trigger);
  }
  let warningFrame;
  const syncWarning = () => {
    const time = sirenAudio.currentTime;
    const on = reducedMotion.matches || (!sirenAudio.paused && window.BARD_ALARM_CUES?.some(([start,end]) => time >= start && time < end));
    const pulse = on ? 'on' : 'off';
    if (warning.dataset.pulse !== pulse) warning.dataset.pulse = pulse;
    if (warning.open && !reducedMotion.matches) warningFrame = requestAnimationFrame(syncWarning);
  };
  reducedMotion.addEventListener('change', () => {
    cancelAnimationFrame(warningFrame);
    if (warning.open && !document.hidden) syncWarning();
  });
  function silence() {
    cancelAnimationFrame(warningFrame); warning.dataset.pulse = 'off';
    sirenAudio.pause(); sirenAudio.currentTime = 0;
  }
  function siren() {
    sirenAudio.currentTime = 0;
    sirenAudio.play().catch(error => {
      if (error.name !== 'AbortError') { silence(); warning.dataset.pulse = 'on'; }
    });
  }
  trigger.addEventListener('click', event => {
    event.preventDefault();
    if (warning.open) return;
    warning.showModal();
    siren();
    syncWarning();
  });
  // The copy affordance is the joke; it never writes to the clipboard or opens mail.
  ['copy', 'cut', 'dragstart', 'contextmenu'].forEach(type => trigger.addEventListener(type, event => event.preventDefault()));
  document.addEventListener('copy', event => {
    if (window.getSelection()?.containsNode(trigger, true)) event.preventDefault();
  });
  warning.addEventListener('click', event => {
    if (!event.target.closest('.warning-panel')) warning.close();
  });
  // Keep the viewport, scrollbar and font measurements exactly as they were.
  // Consume scroll gestures in the overlay instead of changing root overflow.
  warning.addEventListener('wheel', event => event.preventDefault(), {passive:false});
  warning.addEventListener('touchmove', event => event.preventDefault(), {passive:false});
  warning.addEventListener('keydown', event => {
    if (['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)) event.preventDefault();
  });
  warning.addEventListener('close', () => {
    silence(); trigger.focus({preventScroll:true});
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) silence();
    else if (warning.open) { siren(); syncWarning(); }
  });
  window.addEventListener('pagehide', silence);
})();
