const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const {countdownStage,spinAt} = require('../time.js');

for (const [boundary, before, after] of [[86400,'days','hours'],[3600,'hours','minutes'],[60,'minutes','seconds']]) {
  assert.equal(countdownStage(boundary).unit, before);
  assert.equal(countdownStage(boundary - 1).unit, after);
}
assert.equal(countdownStage(5 * 86400).intensity, 0);
assert.equal(countdownStage(2 * 86400).grayscale, 0);
assert.equal(countdownStage(86400).grayscale, .25);
assert.equal(countdownStage(60).grayscale, 1);
assert.equal(countdownStage(60).blackout, 0);
assert.equal(countdownStage(10).blackout, 1);
assert.equal(countdownStage(11).still, false);
assert.equal(countdownStage(59).zoom, 0);
assert.equal(countdownStage(20).zoom, 1);
assert.equal(countdownStage(1).zoom, 1);
assert.equal(spinAt(59), 1);
assert.equal(spinAt(10), 2.4);
for (let sec=40; sec>12; sec--) assert.ok(spinAt(sec) < spinAt(sec-1));
const {cue} = require('../countdown-sounds');
assert.equal(cue(48000).length, 7200);
for (const rate of [44100,48000]) {
  const go = cue(rate,true);
  assert.equal(go.length, Math.round(rate * 1.39));
  const windowSize = Math.round(rate * .04);
  const power = samples => samples.reduce((sum,x) => sum + x*x, 0) / samples.length;
  const end = power(go.slice(-windowSize)), body = power(go.slice(windowSize,2 * windowSize));
  assert.ok(Math.abs(end / body - 1) < .02, 'The final beep must sustain right to the cut');
}

(async () => {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',args:['--allow-file-access-from-files']});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      window.audioTests = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (at) {
        window.audioTests.push({at, duration:this.buffer.duration, audible:this.buffer.getChannelData(0).some(v => Math.abs(v) > .02)});
        return start.call(this,at);
      };
    });
    const initialTime = Date.parse('2026-12-12T19:00:00Z');
    let now = initialTime;
    const advance = async ms => {
      now += ms;
      await page.evaluate(time => { Date.now = () => time; }, now);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    };
    await page.clock.setFixedTime(new Date(now));
    await page.goto(pathToFileURL(path.join(__dirname,'../countdowns/index.html')).href);
    const hero = page.locator('.is-next');
    assert.equal(await page.locator('#brighton-preview, .countdown-preview, [data-replay]').count(), 0);
    const brighton = await page.evaluate(() => Date.parse(window.siteContent.time.events.find(e => e.id === 'brighton').at));
    // Jump the browser clock between independent cases, then advance through each handover.
    const jump = async time => {
      now = time;
      await page.evaluate(time => {
        window.scrollTo({top:0,behavior:'instant'});
        Date.now = () => time;
        document.dispatchEvent(new Event('visibilitychange'));
      }, now);
    };
    const beforeBrighton = seconds => jump(brighton - seconds * 1000);
    const number = hero.locator('[data-days]');
    const label = hero.locator('[data-day-label]');
    const header = page.locator('.next-event-title');
    const headingText = header.locator('span').first();
    const headingNote = header.locator('.footnote-trigger');
    const square = hero.locator('.countdown-square');
    await header.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await hero.getAttribute('data-event'), 'oxford');
    assert.equal(await page.locator('.countdown-note').count(), 0);
    const home = page.locator('.back-home');
    assert.equal(await page.locator('[data-race-sound]').count(), 0);
    // Compare the rendered gradients. Inheriting the same angle does not help
    // if an independent transform also rotates the border.
    for (const [days, effect] of [[16,'glow'],[7,'ripple'],[2,'combined']]) {
      await beforeBrighton(days * 86400);
      assert.equal(await page.locator('.time-notes').getAttribute('data-pulse'), effect);
      const samples = await hero.locator('.countdown-frame').evaluate(frame => {
        const orbit = frame.getAnimations().find(a => a.animationName === 'countdown-orbit-phase');
        const square = frame.querySelector('.countdown-square');
        const lights = [...frame.querySelectorAll('.countdown-pulse,.countdown-halo')].filter(el => el.getClientRects().length);
        return [.13,.42,.84].map(phase => {
          orbit.currentTime = phase * orbit.effect.getTiming().duration;
          const border = getComputedStyle(square,'::before');
          return {image:border.backgroundImage, transform:border.transform, masks:lights.map(el => getComputedStyle(el).maskImage)};
        });
      });
      assert.equal(new Set(samples.map(s => s.image)).size, 3);
      for (const {image,transform,masks} of samples) {
        assert.equal(transform, 'none');
        assert.deepEqual(masks, effect === 'combined' ? [image,image] : [image]);
      }
    }
    for (const [width, viewportHeight] of [[1920,1080],[1600,720],[1440,900],[768,1024],[844,390],[568,320],[390,844],[320,568]]) {
      await page.setViewportSize({width,height:viewportHeight});
      await advance(0);
      await page.locator('.countdown-heading').evaluate(el => el.scrollIntoView({behavior:'instant'}));
      let height = 0, previousSize = 0, previousUnit = '', previousX = 0;
      let title, centre;
      for (const [secondsLeft,unit,count] of [[604800,'days',3],[117736,'days',3],[44616,'hours',2],
        [4103,'hours',2],[1815,'minutes',1],[59,'seconds',0],[45,'seconds',0],
        [20,'seconds',0],[10,'seconds',0]]) {
        await beforeBrighton(secondsLeft);
        const prioritised = await page.locator('.event-first').count();
        if (!prioritised) await page.locator('.countdown-heading').evaluate(el => el.scrollIntoView({behavior:'instant'}));
        // Let scroll and resize observers settle before reading the boxes.
        await advance(0);
        assert.equal(await hero.getAttribute('data-event'), 'brighton');
        assert.equal(await hero.getAttribute('data-unit'), unit);
        if (unit === 'seconds') {
          assert.equal(await header.locator('.event-logo img').getAttribute('alt'), 'Brighton Marathon');
          assert.equal(await header.locator('.event-logo').evaluate(el => getComputedStyle(el).filter), 'grayscale(1)');
          assert.equal(await hero.locator('.event-logo').count(), 0);
        } else {
          assert.equal(await headingText.innerText(), prioritised ? 'Next event' : 'Next events');
          assert.equal(await headingNote.isVisible(), !prioritised);
          assert.equal(await hero.locator('.event-logo img').isVisible(), true);
        }
        const head = await header.boundingBox();
        if (prioritised && unit !== 'seconds') {
          const back = await home.boundingBox();
          assert.ok(back.y >= 0 && head.y > back.y + back.height,
            width + ' ' + secondsLeft + ' Home above heading ' + JSON.stringify({back,head}));
        }
        const mark = await header.locator(unit === 'seconds' ? 'img' : 'span').boundingBox();
        if (unit !== 'seconds' || secondsLeft === 59) {
          assert.ok(mark.y >= 0 && mark.y >= head.y - 1 && mark.y + mark.height <= head.y + head.height + 1, width + ' ' + secondsLeft);
          if (unit === 'minutes') title = mark;
          if (unit === 'seconds') {
            assert.ok(Math.abs(mark.x - title.x) < 1, 'Logo starts where the heading was');
            assert.ok(Math.abs(mark.y + mark.height/2 - title.y - title.height/2) < 1);
          }
        }
        assert.equal(await label.isVisible(), secondsLeft !== 10);
        if (secondsLeft !== 10) {
          const caption = await label.boundingBox();
          assert.ok(caption.y + caption.height <= viewportHeight, width + ' ' + secondsLeft);
        }
        const zeros = await hero.locator('.countdown-leading b:visible').allTextContents();
        assert.deepEqual(zeros, unit === 'hours' ? ['00'] : unit === 'minutes' ? ['00','00'] : []);
        assert.equal(await number.evaluate(el => getComputedStyle(el).userSelect), 'none');
        assert.equal(await hero.locator('.countdown-clock b:visible').count(), count);
        assert.equal(await page.locator('video').count(), 1);
        const box = await hero.locator('.countdown-values').boundingBox();
        assert.ok(box.x >= 0 && Math.abs(box.x*2 + box.width - width) < 2, width + ' ' + secondsLeft);
        const frame = await square.boundingBox();
        const size = frame.width, x = frame.x + size/2;
        if (previousUnit !== unit || secondsLeft === 45 || secondsLeft === 20)
          assert.ok(size > previousSize, [width,secondsLeft,size,previousSize].join(' '));
        if (secondsLeft === 10) assert.equal(size, previousSize);
        if (unit === 'seconds') {
          assert.ok(Math.abs(x - width/2) < 1);
          if (secondsLeft === 59) {
            centre = frame.y + size/2;
            assert.ok(mark.y + mark.height < frame.y);
            assert.equal(await header.isVisible(), true);
          }
          if (secondsLeft === 20 || secondsLeft === 10) assert.equal(await header.isVisible(), false);
          assert.ok(Math.abs(frame.y + size/2 - centre) < 1);
          assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden');
        }
        else if (unit !== previousUnit) assert.ok(x > previousX);
        previousX = x;
        previousUnit = unit;
        previousSize = size;
        const nextHeight = (await hero.boundingBox()).height;
        if (secondsLeft !== 59) assert.ok(nextHeight >= height - 1, [width,secondsLeft,height,nextHeight].join(' '));
        height = nextHeight;
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      await beforeBrighton(-3600);
      assert.equal(await number.textContent(), '0');
      assert.deepEqual(await hero.boundingBox(), {x:0,y:0,width,height:viewportHeight});
      const plus = await hero.locator('.elapsed-time').boundingBox();
      const zero = await square.boundingBox();
      assert.equal(await label.isVisible(), true);
      assert.equal(await label.textContent(), 'seconds');
      const seconds = await label.boundingBox();
      assert.ok(plus.y >= seconds.y + seconds.height, width + ' T+ caption clearance');
      assert.equal(await header.isVisible(), true);
      assert.equal(await header.locator('.event-logo').evaluate(el => getComputedStyle(el).filter),'none');
      const logo = await header.locator('img').boundingBox();
      assert.ok(logo.y + logo.height + 8 <= zero.y || logo.x + logo.width + 8 <= zero.x, width + ' T+ clearance');
      assert.ok(plus.y > zero.y + zero.height && plus.y + plus.height <= viewportHeight);
    }
    await page.locator('.countdown-heading').evaluate(el => el.scrollIntoView({behavior:'instant'}));
    await page.waitForSelector('.time-notes:not(.is-paused)');
    await beforeBrighton(44616);
    await hero.evaluate(el => Promise.all(el.getAnimations({subtree:true})
      .filter(a => a.transitionProperty === 'filter').map(a => a.finished)));
    const filters = await hero.locator('.event-film-stage, .event-logo').evaluateAll(nodes =>
      nodes.map(el => getComputedStyle(el).filter));
    assert.equal(filters[0], filters[1]);
    assert.match(filters[0], /^grayscale\(0\.\d+\)$/);
    assert.deepEqual(await hero.locator('.countdown-halo, .countdown-pulse').evaluateAll(nodes =>
      nodes.map(el => getComputedStyle(el).animationName)), ['heartbeat-glow','heartbeat-ripple']);
    assert.ok(await hero.locator('video').evaluate(el => el.playbackRate < 1));
    const stats = page.locator('.time-stats');
    const archive = page.locator('.completed-events');
    await page.mouse.move(0,0);
    const dimmed = page.locator('.time-stats, .completed-events, .back-home, .time-notes > ol > li:not(.is-next), .footer-bottom');
    const opacities = () => dimmed.evaluateAll(nodes => nodes.map(el => Number(getComputedStyle(el).opacity)));
    assert.ok((await opacities()).every(o => o < 1));
    assert.equal(await hero.evaluate(el => getComputedStyle(el).opacity),'1');
    assert.equal(await archive.isVisible(), true);
    assert.equal(await archive.locator('.countdown-event').count(), 5);
    await beforeBrighton(305);
    await advance(5000);
    assert.equal(await hero.locator('.brighton-reel').count(), 8);
    await advance(1000);
    assert.equal(await hero.locator('.brighton-reel').count(), 0);
    assert.equal(await hero.locator('.event-logo img').isVisible(), true);
    // A tall window lets us see the statistics under the advancing bottom edge.
    await page.setViewportSize({width:1366,height:1280});
    await beforeBrighton(65);
    const originalScroll = await page.evaluate(() => {
      window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
      return scrollY;
    });
    assert.ok(originalScroll > 500);
    const underlay = page.locator('.time-stats,.time-notes > ol > li:not(.is-next),.completed-events,.footer-bottom');
    const positions = () => underlay.evaluateAll(nodes =>
      nodes.map(el => Math.round(el.getBoundingClientRect().top + scrollY)));
    const originalPositions = await positions();
    await advance(5000);
    await page.waitForFunction(start => scrollY > 0 && scrollY < start - 30, originalScroll);
    await page.waitForFunction(() => scrollY === 0);
    await advance(1000);
    assert.deepEqual(await positions(), originalPositions);
    await page.mouse.wheel(0,850);
    await page.waitForTimeout(1150);
    assert.equal(await page.evaluate(() => scrollY),0);
    const covered = () => hero.evaluate(el => {
      const style = getComputedStyle(el);
      const gap = parseFloat(style.getPropertyValue('--start-bottom')) * (1 - Number(style.getPropertyValue('--spread')));
      return innerHeight - gap > document.querySelector('.time-stats').getBoundingClientRect().top;
    });
    const painted = () => underlay.evaluateAll(nodes => nodes.every(el =>
      getComputedStyle(el).visibility === 'visible' && Number(getComputedStyle(el).opacity) > .5));
    assert.ok((await stats.boundingBox()).y < 1280 && !await covered());
    assert.ok(await painted());
    await advance(41000);
    assert.ok(await covered());
    assert.ok(await painted());
    assert.deepEqual(await positions(), originalPositions);
    await page.setViewportSize({width:1366,height:768});
    const pulseStyle = () => hero.locator('.countdown-frame, .countdown-halo, .countdown-pulse').evaluateAll(nodes =>
      nodes.map(el => [getComputedStyle(el).animationName, getComputedStyle(el).animationDuration]));
    for (const [secondsLeft,unit,digits] of [[86405,'hours','23'],[3605,'minutes','59'],[65,'seconds','59']]) {
      await beforeBrighton(secondsLeft);
      if (unit === 'hours') {
        assert.equal(await headingText.innerText(), 'Next events');
        await headingNote.focus();
        assert.match(await page.locator('.footnote-popup:visible').innerText(), /countdown-warranting events in my life/);
        assert.ok((await stats.boundingBox()).y < (await hero.boundingBox()).y);
        await advance(5000);
        await page.waitForFunction(() => document.getAnimations().some(a => a.animationName === 'pass-behind'));
        await page.waitForFunction(() => !document.documentElement.dataset.countdownChange);
        assert.equal(await header.innerText(), 'Next event');
        assert.equal(await page.locator('.footnote-popup').isVisible(), false);
        assert.ok((await stats.boundingBox()).y > (await hero.boundingBox()).y);
        assert.ok((await page.locator('.next-event-title').boundingBox()).y >= 0);
        await advance(1100);
      } else {
        await advance(6100);
      }
      assert.equal(await hero.getAttribute('data-unit'), unit);
      assert.equal(await number.textContent(), digits);
      if (unit === 'seconds') {
        const gap = await hero.evaluate(row => {
          const logo = row.querySelector('.event-logo[aria-hidden=true]');
          const frame = row.querySelector('.countdown-frame');
          const [fade] = logo.getAnimations();
          const [move] = frame.parentElement.getAnimations();
          let clearance = Infinity;
          for (let t = 0; t < fade.effect.getTiming().duration; t += 10) {
            fade.currentTime = move.currentTime = t;
            clearance = Math.min(clearance, frame.getBoundingClientRect().top - logo.getBoundingClientRect().bottom);
          }
          fade.currentTime = move.currentTime = 0;
          return clearance;
        });
        assert.ok(gap > 0, 'The outgoing logo must stay clear of the expanding seconds frame');
      }
      assert.ok(await hero.locator('.countdown-days').evaluate(el => el.getAnimations().length > 0));
      assert.ok(await number.evaluate(el => el.getAnimations().length > 0));
      await hero.locator('.countdown-days').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
      assert.equal(await hero.locator('.retiring-unit').count(), 0);
    }
    const fastPulse = [['countdown-orbit-phase','1s'],['final-heartbeat-glow','1.8s'],['final-heartbeat-ripple','1.8s']];
    assert.deepEqual(await pulseStyle(), fastPulse);
    const headerOpacity = () => header.evaluate(el =>
      Number(getComputedStyle(el).opacity) * Number(getComputedStyle(el.querySelector('.event-logo')).opacity));
    const initial = await header.boundingBox();
    await advance(5000);
    assert.deepEqual(await header.boundingBox(), initial);
    assert.ok(await headerOpacity() > 0 && await headerOpacity() < 1);
    await beforeBrighton(45);
    const geometry = () => hero.evaluate(el => ({
      mask:getComputedStyle(el).maskImage, size:el.querySelector('.countdown-square').getBoundingClientRect().width,
      opacity:Number(getComputedStyle(el.querySelector('[data-day-label]')).opacity)
    }));
    const start = await geometry();
    await advance(350);
    const later = await geometry();
    assert.notEqual(start.mask,later.mask);
    assert.ok(start.size < later.size && start.opacity > later.opacity, 'Film, square and caption change between ticks');
    await beforeBrighton(30);
    const rate = () => hero.locator('.countdown-frame').evaluate(el => el.getAnimations().find(a => a.animationName === 'countdown-orbit-phase').playbackRate);
    const angles = () => hero.locator('.countdown-frame, .countdown-halo, .countdown-pulse, .countdown-square').evaluateAll(nodes =>
      nodes.map(el => getComputedStyle(el).getPropertyValue('--countdown-orbit-angle')));
    const fourth = () => square.evaluate(el => Number(getComputedStyle(el).getPropertyValue('--fourth-beat')));
    const pattern = () => square.evaluate(el => getComputedStyle(el).getPropertyValue('--countdown-trail-stops'));
    const trail = await pattern();
    assert.ok(Math.abs(await rate() - spinAt(30)) < .001);
    assert.equal(await fourth(),0);
    await advance(10000);
    assert.ok(Math.abs(await rate() - spinAt(20)) < .001);
    assert.ok(await fourth() > .7);
    await advance(7000);
    assert.ok(Math.abs(await rate() - spinAt(13)) < .001);
    assert.equal(await pattern(), trail);
    assert.deepEqual(await pulseStyle(), fastPulse);
    const phase = await angles();
    assert.equal(new Set(phase).size,1);
    await page.waitForTimeout(85);
    const moved = await angles();
    assert.notEqual(moved[0],phase[0]);
    assert.equal(new Set(moved).size,1);
    await beforeBrighton(15);
    await advance(3100);
    const colours = () => square.evaluate(el => {
      const ctx = document.createElement('canvas').getContext('2d');
      return ['::before','::after'].map(p => {
        ctx.clearRect(0,0,1,1);
        ctx.fillStyle = getComputedStyle(el,p).backgroundColor;
        ctx.fillRect(0,0,1,1);
        return Array.from(ctx.getImageData(0,0,1,1).data);
      });
    });
    const transitions = await square.evaluate(el => {
      const changes = el.getAnimations({subtree:true}).filter(a => a.transitionProperty === 'background-color');
      for (const change of changes) { change.pause(); change.currentTime = 925; }
      return changes.length;
    });
    assert.equal(transitions, 1);
    const halfway = await colours();
    assert.equal(halfway[0][3], 0);
    assert.ok(halfway[1][0] > 0 && halfway[1][0] < 27);
    await square.evaluate(el => el.getAnimations({subtree:true}).filter(a => a.transitionProperty).forEach(a => a.finish()));
    await advance(1000);
    assert.equal(await number.textContent(), '11');
    assert.ok(Math.abs(await rate() - 2.4) < .001);
    const fill = (await colours())[0][3];
    assert.ok(fill > 0 && fill < 255, 'The outline fades to solid red');
    assert.equal(await pattern(), trail);
    assert.equal(await label.isVisible(), true);
    await advance(1000);
    assert.equal(await number.textContent(), '10');
    assert.equal(await hero.evaluate(el => Number(getComputedStyle(el).getPropertyValue('--spread'))), 1);
    assert.equal(await label.isVisible(), false);
    assert.equal(await number.locator('.rolling-digit-track').count(), 1);
    assert.equal(await hero.locator('.countdown-frame').evaluate(el => getComputedStyle(el).animationPlayState), 'paused');
    assert.deepEqual(await colours(), [[255, 38, 59, 255], [0, 0, 0, 255]]);
    assert.equal(await hero.locator('.countdown-pulse').isVisible(), false);
    assert.equal(await hero.locator('.event-film-stage').evaluate(el => getComputedStyle(el).opacity), '0');
    assert.equal(await hero.locator('video').evaluate(el => el.paused), true);
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.back-home')).opacity) < .1);
    await home.hover();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.back-home')).opacity === '1');
    await page.mouse.move(0,0);
    await advance(1000);
    assert.equal(await number.textContent(), '9');
    assert.equal(await number.locator('.rolling-digit-track').count(), 0);
    await advance(1000);
    assert.equal(await number.textContent(), '8');
    assert.equal(await number.locator('.rolling-digit-track').count(), 0);
    await advance(7000);
    assert.equal(await number.textContent(), '1');
    assert.equal(await label.isVisible(), false);
    const lastSquare = await square.boundingBox();
    await advance(1000);
    assert.equal(await header.isVisible(), false);
    assert.equal(await label.isVisible(), false);
    assert.equal(await hero.locator('.elapsed-prefix').isVisible(), false);
    assert.equal(await number.textContent(), '0');
    assert.deepEqual(await square.boundingBox(), lastSquare);
    assert.equal(await stats.isVisible(), true);
    await advance(3900);
    assert.equal(await hero.locator('.elapsed-prefix').isVisible(), false);
    await advance(700);
    assert.ok(await headerOpacity() > 0 && await headerOpacity() < .28);
    assert.equal(await label.isVisible(), true);
    await advance(700);
    assert.equal(await headerOpacity(), .28);
    await header.locator('.event-logo').hover();
    await page.waitForFunction(() => {
      const opacity = Number(getComputedStyle(document.querySelector('.next-event-title .event-logo')).opacity);
      return opacity > .3 && opacity < .95;
    });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.next-event-title .event-logo')).opacity === '1');
    await page.mouse.move(0,0);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.next-event-title .event-logo')).opacity === '0.28');
    assert.equal(await hero.locator('.elapsed-prefix').isVisible(), true);
    assert.deepEqual(await hero.locator('.countdown-clock b:visible').allTextContents(), ['00','00','05']);
    await advance(14700);
    assert.equal(await number.textContent(), '0');
    assert.deepEqual(await hero.locator('.countdown-clock b:visible').allTextContents(), ['00','00','20']);
    await beforeBrighton(-3600);
    assert.deepEqual(await hero.locator('.countdown-clock b:visible').allTextContents(), ['01','00','00']);
    assert.equal(await number.textContent(), '0');
    assert.equal(await archive.locator('[data-event=brighton]').count(), 0);
    await beforeBrighton(-10795);
    assert.deepEqual(await hero.locator('.countdown-clock b:visible').allTextContents(), ['02','59','55']);
    await advance(5000);
    await page.waitForFunction(() => ['event-arrive','panel-withdraw','zero-leave'].every(name =>
      document.getAnimations().some(a => a.animationName === name)));
    await page.waitForFunction(() => !document.documentElement.dataset.countdownChange);
    assert.equal(await hero.getAttribute('data-event'), 'ironman');
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflow),'hidden');
    assert.equal(await hero.locator('.event-logo').getAttribute('title'), 'IRONMAN France - 12 September 2027');
    assert.ok((await opacities()).every(o => o === 1));
    assert.equal(await archive.locator('[data-event=brighton]').count(), 1);
    assert.equal(await headingText.innerText(), 'Next events');
    assert.equal(await headingNote.isVisible(), true);
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.ok((await stats.boundingBox()).y < (await header.boundingBox()).y);
    assert.ok((await header.boundingBox()).y < (await hero.boundingBox()).y);
    await page.emulateMedia({reducedMotion:'reduce'});
    await beforeBrighton(15);
    assert.equal(await hero.locator('.countdown-pulse').isVisible(), false);
    assert.equal(await hero.locator('.countdown-frame').evaluate(el => el.getAnimations().length), 0);
    await beforeBrighton(44616);
    assert.equal(await hero.locator('.countdown-halo').isVisible(), false);
    assert.equal(await hero.locator('video').evaluate(el => el.paused), true);
    await jump(initialTime);
    assert.equal(await headingText.innerText(), 'Next events');
    assert.equal(await hero.getAttribute('data-event'), 'oxford');
    assert.equal(await page.locator('.completed-events .countdown-event').count(), 1);
    assert.equal(await page.locator('.completed-events').isVisible(), true);
    await page.evaluate(() => { window.audioTests.length = 0; });
    await page.keyboard.press('Shift');
    await beforeBrighton(10);
    await page.waitForFunction(() => window.audioTests.length > 0);
    const cues = await page.evaluate(() => window.audioTests.splice(0));
    assert.equal(cues.length,11);
    assert.ok(cues.every((cue,i) => cue.audible && Math.abs(cue.at - cues[0].at - i) < .001));
    assert.ok(cues.every((cue,i) => Math.abs(cue.duration - (i === 10 ? 1.39 : .15)) < .001));
    await jump(initialTime);
    assert.deepEqual(await page.evaluate(() => window.audioTests), []);
    await page.clock.setFixedTime(new Date('2026-12-14T11:59:49Z'));
    await page.reload();
    assert.equal(await number.textContent(),'11');
    await page.keyboard.press('Shift');
    await page.waitForFunction(() => window.audioTests.length > 0);
    assert.equal(await hero.getAttribute('data-event'),'oxford');
    assert.equal(await page.evaluate(() => window.audioTests.length),11);
    // Drive every scheduled event through its final minute, T+ and finish.
    await page.emulateMedia({reducedMotion:'no-preference'});
    const schedule = await page.evaluate(() => window.siteContent.time.events
      .filter(event => event.endsAt || event.durationMinutes)
      .map(({id,at,endsAt,durationMinutes}) => ({id, start:Date.parse(at),
        end:endsAt ? Date.parse(endsAt) : Date.parse(at) + durationMinutes * 60000}))
      .sort((a,b) => a.start - b.start));
    assert.deepEqual(schedule.map(event => event.id), ['oxford','battersea-5k','chase-the-moon','bath','brighton','ironman']);
    for (const [i,{id,start,end}] of schedule.entries()) {
      now = start - 65000;
      await page.clock.setFixedTime(new Date(now));
      await page.reload();
      await page.waitForSelector('.time-notes:not(.is-paused)');
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await hero.getAttribute('data-event'), id);
      assert.equal(await hero.getAttribute('data-unit'), 'minutes');
      await advance(6000);
      assert.equal(await hero.getAttribute('data-unit'), 'seconds');
      assert.equal(await header.getAttribute('data-event'), id);
      assert.ok(await painted());
      await hero.locator('.countdown-days').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
      await advance(35000);
      assert.deepEqual(await pulseStyle(), fastPulse);
      await advance(13000);
      await page.keyboard.press('Shift');
      await page.waitForFunction(() => window.audioTests.length === 11);
      await number.locator('.rolling-digit-track').first().waitFor({state:'detached'});
      await advance(1000);
      assert.equal(await number.textContent(), '10');
      assert.equal(await number.locator('.rolling-digit-track').count(), 1);
      await advance(1000);
      assert.equal(await number.textContent(), '9');
      assert.equal(await number.locator('.rolling-digit-track').count(), 0);
      await advance(9000);
      assert.equal(await number.textContent(), '0');
      assert.equal(await header.isVisible(), false);
      await advance(5300);
      assert.equal(await headerOpacity(), .28);
      assert.equal(await hero.locator('.elapsed-prefix').isVisible(), true);
      await advance(end - now);
      await page.waitForFunction(() => document.getAnimations().some(a => a.animationName === 'panel-withdraw'));
      await page.waitForFunction(() => !document.documentElement.dataset.countdownChange);
      assert.equal(await page.evaluate(() => document.querySelector('.is-next')?.dataset.event), schedule[i+1]?.id);
      assert.equal(await archive.locator('[data-event='+id+']').count(), 1);
      assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden');
      assert.ok(await underlay.evaluateAll(nodes => nodes.every(node => !node.inert)));
    }
    assert.deepEqual(errors, []);
    console.log('Passed layouts, handovers, shared orbit, heartbeat, final ten, race sound, reduced motion and all six live countdowns through T+.');
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
