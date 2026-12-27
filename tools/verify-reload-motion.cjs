const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

// Hold individual resources instead of relying on a particular network speed.
function hold() {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  return {pending, release};
}

(async () => {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
  try {
    const root = path.resolve(__dirname, '..');
    const page = await browser.newPage();
    const errors = [];
    const blockers = new Map();
    let archiveRequests = 0;
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== 'http://localhost') return route.abort();
      let file = decodeURIComponent(url.pathname).slice(1);
      if (file === 'now-archive.json') archiveRequests++;
      if (['','home','musings','writings'].includes(file)) file = 'index.html';
      if (file.endsWith('/')) file += 'index.html';
      const absolute = path.resolve(root, file);
      if (!absolute.startsWith(root + path.sep)) return route.abort();
      await blockers.get(file)?.pending;
      await route.fulfill({path:absolute});
    });
    await page.addInitScript(() => {
      window.entrances = [];
      window.stages = [];
      const visible = selector => [...document.querySelectorAll(selector)].some(el =>
        el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
      const content = '.sidebar nav,.menu-toggle,.opening,.continuation,.scrapbook,.site-footer';
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        const effect = animate.call(this,frames,options);
        if (effect.id === 'ribbon-arrival') {
          const logo = document.querySelector('.sidebar .brand-crop');
          if (visible('.sidebar .sidebar-logo') && getComputedStyle(logo).opacity === '1') window.stages.push('logo');
          if (!visible(content + ',.lyric-field')) window.stages.push('ribbon');
          effect.finished.then(() => window.stages.push('ribbon finished'));
        }
        if (['brand-sweep','ribbon-arrival'].includes(effect.id)) {
          window.entrances.push({id:effect.id, duration:effect.effect.getTiming().duration,
            transforms:frames.map(frame => frame.transform), y:this.offsetTop + this.parentElement.getBoundingClientRect().top});
        }
        return effect;
      };
      document.addEventListener('siteentrance', () => {
        if (visible('.opening') && visible('.sidebar nav,.menu-toggle') && visible('.lyric-field'))
          window.stages.push('background and content');
        const fades = ['.opening','.lyric-field'].map(selector => document.querySelector(selector).getAnimations()[0]);
        if (fades.every(Boolean)) {
          Promise.all(fades.map(fade => fade.ready)).then(() => {
            window.fades = fades.map(fade => ({
              name:fade.animationName, start:fade.startTime, timing:fade.effect.getTiming()
            }));
          });
        }
        window.sweepingAtReveal = document.getAnimations().some(a => a.id === 'brand-sweep');
      });
    });
    const crop = page.locator('.sidebar .brand-crop');
    const ready = () => page.waitForSelector('html.entrance-complete');
    const checkOrder = async () => {
      assert.deepEqual(await page.evaluate(() => window.stages),
        ['logo','ribbon','ribbon finished','background and content']);
      const [copy,art] = await page.evaluate(() => window.fades);
      assert.equal(copy.name,'site-appear');
      assert.deepEqual(art,copy,'The text art and the copy share a start time, duration and easing');
    };
    const finished = () => page.waitForFunction(() =>
      document.documentElement.classList.contains('ribbon-entered') &&
      !document.querySelector('.brand-sweep,.ribbon-curtain'));
    for (const width of [1440,390]) {
      await page.setViewportSize({width,height:900});
      const css = hold(), text = hold(), image = hold(), archive = hold();
      archiveRequests = 0;
      if (width === 1440) blockers.set('now-archive.json', archive);
      const whiteFirst = width === 1440;
      blockers.set(whiteFirst ? 'assets/logo-orange.png' : 'assets/logo.png', image);
      blockers.set(width === 1440 ? 'style.css' : 'mediaqueries.css', css);
      blockers.set('assets/text-art.txt', text);
      await page.goto('http://localhost/',{waitUntil:'commit'});
      await page.waitForFunction(selector => document.querySelector(selector)?.naturalWidth > 0,
        whiteFirst ? '.sidebar .logo-white' : '.sidebar .logo-orange');
      if (whiteFirst) assert.ok(await crop.locator('.logo-white').isVisible());
      assert.equal(await crop.locator('.brand-sweep').count(), 0);
      image.release();
      await page.waitForFunction(() => document.getAnimations().some(a =>
        a.id === 'brand-sweep' && a.effect.getComputedTiming().currentIteration >= 1));
      const first = await crop.boundingBox();
      assert.ok(first.y > 0 && first.y < 900 && first.width > 100);
      const artwork = await crop.evaluate(el => {
        const mask = el.querySelector('.brand-sweep');
        const ink = mask.querySelector('img');
        const base = el.querySelector('.logo-white').getBoundingClientRect();
        const [pass] = mask.getAnimations();
        const style = getComputedStyle(mask);
        const positions = [1000,1300,1500,1700,1999].map(time => {
          pass.currentTime = time;
          const rect = ink.getBoundingClientRect();
          // CSS mask positions are relative to the space left after sizing the mask.
          const size = parseFloat(style.maskSize);
          return {
            centre:size / 2 + (100 - size) * parseFloat(style.maskPosition) / 100,
            aligned:['x','y','width','height'].every(k => Math.abs(rect[k] - base[k]) < .01)
          };
        });
        return {src:ink.currentSrc, filter:getComputedStyle(ink).filter, repeat:style.maskRepeat, positions};
      });
      assert.equal(artwork.src, 'http://localhost/assets/logo-orange.png');
      assert.equal(artwork.filter, 'none');
      assert.equal(artwork.repeat, 'no-repeat');
      assert.ok(artwork.positions.every(p => p.aligned), 'Only the mask moves across the artwork');
      assert.deepEqual(artwork.positions.map(p => Math.round(p.centre)), [-65,4,50,96,165]);
      css.release();
      await page.waitForLoadState('domcontentloaded');
      const trigger = page.locator('.history-trigger');
      if (width === 1440) {
        await ready(); // Exercise the independent 3.5 s safety reveal.
        assert.ok(await page.evaluate(() => window.sweepingAtReveal));
        assert.ok(await page.locator('.opening').isVisible());
        assert.equal(await page.locator('.text-ribbon').getAttribute('data-renderer'),'webgl',
          'A stalled text request uses the built-in line');
        assert.equal(await page.locator('.brand-sweep').count(),1);
        assert.equal(archiveRequests, 1, 'Past updates start loading before any clicks');
        await trigger.click();
        assert.equal(await page.locator('#now-archive').isVisible(), false, 'An early click waits for real rows');
        archive.release();
      }
      text.release();
      await finished();
      await ready();
      if (width === 390) await checkOrder();
      const last = await crop.boundingBox();
      for (const k of ['x','y','width','height']) assert.ok(Math.abs(first[k]-last[k]) < .01, width+'px logo '+k);
      assert.equal(await page.locator('.sidebar .radial-ink').count(),1);
      assert.equal(await page.locator('.text-ribbon').getAttribute('data-renderer'),'webgl');
      const versions = page.locator('.history-version');
      await versions.first().waitFor({state:'attached'});
      if (width === 390) await trigger.click();
      await versions.first().waitFor();
      assert.equal(await page.locator('.history-menu-status').isVisible(), false);
      const months = page.locator('#now-copy [data-gap-months]');
      assert.match(await months.textContent(), /^\d+\.\d{5}$/);
      await page.getByRole('menuitemradio',{name:'October 2026'}).click();
      await page.waitForSelector('#now-copy[data-month="2026-10"]');
      assert.equal(await months.count(), 0);
      assert.ok((await page.locator('.now-following').textContent()).startsWith("I'm strongly convinced that AI could soon be smarter than humans at almost everything."));
      await page.getByRole('menuitemradio',{name:'December 2026'}).click();
      await page.waitForSelector('#now-copy[data-month="2026-12"]');
      assert.match(await months.textContent(), /^\d+\.\d{5}$/);
      assert.equal(archiveRequests, 1, 'Opening and switching reuse the preloaded archive');
      await page.keyboard.press('Escape');
      await page.locator('#now-archive').waitFor({state:'hidden'});
      blockers.clear();
    }
    await page.setViewportSize({width:1440,height:900});
    // The ribbon and texture now share the same text. Hold just the texture font.
    await page.addInitScript(() => {
      const load = document.fonts.load.bind(document.fonts);
      const gate = new Promise(resolve => {window.releaseTexture = resolve;});
      document.fonts.load = (spec, ...args) => spec.includes('Glow Source Code')
        ? gate.then(() => load(spec,...args)) : load(spec,...args);
    });
    await page.reload();
    await page.waitForFunction(() => window.stages.includes('ribbon finished'));
    await page.locator('.opening').waitFor({timeout:1500});
    assert.equal(await page.locator('.lyric-rest').count(),0,'Copy appears while the texture font is pending');
    await page.evaluate(() => window.releaseTexture());
    blockers.clear();
    await page.locator('html[data-lyric-ready="true"]').waitFor();
    await finished();
    await checkOrder();
    const effects = await page.evaluate(() => window.entrances);
    assert.deepEqual(effects.map(e => [e.id,e.duration]), [['brand-sweep',1000],['ribbon-arrival',540]]);
    assert.ok(effects.find(e => e.id === 'ribbon-arrival').transforms.every(value => value.startsWith('translate')));
    assert.ok(await page.evaluate(() => window.sweepingAtReveal), 'Page reveal must not wait for a sweep');
    for (const selector of ['.sidebar .brand-crop', '.footer-brand .brand-crop']) {
      const mark = page.locator(selector);
      await mark.hover();
      // The two masks must own the crossfade, even when the page CSS loads last.
      const layers = await mark.evaluate(el => [...el.querySelectorAll('img')].map(img =>
        [getComputedStyle(img).opacity, getComputedStyle(img).transitionDuration]));
      assert.deepEqual(layers, [['1','0s'],['1','0s']], selector + ' keeps both images painted');
      await page.waitForFunction(s => document.querySelector(s + ' .radial-base').style.opacity === '0', selector);
      await page.mouse.move(0,0);
      await page.waitForFunction(s => document.querySelector(s + ' .radial-ink').style.opacity === '0', selector);
    }
    await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'));
    await page.goto('http://localhost/musings');
    await finished();
    await checkOrder();
    assert.ok(await page.evaluate(() => scrollY > 0 && Math.abs(window.entrances.find(e =>
      e.id === 'ribbon-arrival').y) <= 1), 'Deep links reveal the visible section');
    const counter = page.locator('#now-copy [data-gap-months]');
    assert.equal(await counter.textContent(), '9.53226');
    assert.ok(await counter.evaluate(el => {
      const digits = getComputedStyle(el), prose = getComputedStyle(el.parentElement);
      return ['fontFamily','fontSize','fontWeight','lineHeight','color'].every(key => digits[key] === prose[key]);
    }), 'Month counter inherits the surrounding prose style');
    await page.clock.setFixedTime(new Date('2026-12-15T12:00:30Z'));
    await counter.locator('.rolling-digit-track').first().waitFor({state:'attached', timeout:3000});
    assert.equal(await counter.textContent(), '9.53225');
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.reload();
    await ready();
    assert.deepEqual(await page.evaluate(() => window.entrances), []);
    assert.ok(await page.locator('.ribbon-layer').isVisible());
    assert.ok(await page.locator('.lyric-field').isVisible());
    assert.ok(await page.locator('.opening').isVisible());
    for (const [instant, expected] of [['2027-01-01T00:00:00Z','9.00000'],['2027-03-31T23:00:00Z','6.00000'],['2027-09-30T23:00:00Z','0.00000']]) {
      await page.clock.setFixedTime(new Date(instant));
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      assert.equal(await counter.textContent(), expected);
      assert.equal(await counter.locator('.rolling-digit').count(), 0);
    }
    assert.deepEqual(errors, []);
    console.log('Passed logo and ribbon order, synchronised text and background, glow and hover, archive preloading, slow assets, reloads, deep links and reduced motion.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
