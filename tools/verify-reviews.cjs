// Run with --built to check the actual shipping tiles as well as the viewer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { chromium, webkit } = require('playwright');
const { createServer } = require('./serve.cjs');
const built = process.argv.includes('--built');
const directory = built ? '_site' : '.';
const server = createServer(directory);
const { reviewYears: years } = require('./review-tiles.cjs');

async function verifyArt(year) {
  const folder = path.join(directory, 'assets', 'reviews', String(year));
  const file = path.join(folder, 'review.png');
  const {width, height} = await sharp(file).metadata();
  assert.equal(width * 9, height * 16);
  if (built) {
    assert(fs.readFileSync(file).equals(fs.readFileSync(path.join('assets', 'reviews', String(year), 'review.png'))));
  }
  if (width > 1920) {
    for (const [name, size] of [['overview.webp',1920], ['large.webp',3840]]) {
      if (!built && size === 3840) continue;
      const expected = await sharp(file).resize(size).raw().toBuffer();
      const actual = await sharp(path.join(folder,name)).raw().toBuffer();
      assert(actual.equals(expected), year + ' lossless overview at ' + size);
    }
  }
  const { pieces, duration, fills, logo, paths, cards, outlines } = JSON.parse(fs.readFileSync(path.join(folder, 'motion.json')));
  assert.equal(pieces.filter(p => p[6] === 'word').length, 1);
  const signature = pieces.findIndex(p => p[6] === 'word');
  assert(pieces.slice(signature + 1, signature + 8).every(p => p[6] === 'beat'));
  assert.deepEqual(logo.strokes.map(s => s.length), [328,144,204,300,312,256,144]);
  const frame = pieces.filter(p => p[6].startsWith('frame'));
  assert.equal(frame.length, 4);
  assert(frame.every(p => p[4] + p[5] < 3400), year + ' early border');
  if (year === 2026) {
    // Protect the mosaic against accidentally exporting an older print.
    const sample = await sharp(file).extract({ left:2207, top:3084, width:19, height:19 })
      .removeAlpha().raw().toBuffer();
    const colors = new Set();
    for (let i = 0; i < sample.length; i += 3) colors.add(sample.readUIntBE(i, 3));
    assert(colors.size <= 20, 'Check the redaction on the Seven Sisters photo');
    assert(pieces.some(p => p[0] === 395 && p[1] === 1035 && p[6] === 'write'),
      'Letterkenny marker is part of the opening');
    const lenses = pieces.filter(p => p[6] === 'lens');
    assert.equal(lenses.length, 20);
    assert(lenses.every(([, , , , , , ,x,y]) => x >= 620 && x <= 921 && y >= 801 && y <= 1015));
    assert.equal(pieces.filter(p => p[6] === 'mini').length, 41);
    assert(Object.values(paths).every(path => path.length >= 8 && path.length % 2 === 0));
    assert.deepEqual(paths[536].slice(-2), [7258,1965], 'Arrow stops before the Vitality label');
    assert.equal(cards.length, 52);
    assert.deepEqual([0,1,2].map(depth => cards.filter(c => c[6] === depth).length), [16,25,11]);
    for (const [x,y,w,h,u,v] of cards) {
      assert(x >= 2240 && y >= 1072 && x+w <= 3200 && y+h <= 1960);
      assert(u >= 0 && v >= 2*888 && u+w <= 960 && v+h <= 2901);
    }
    assert.equal(outlines.length, 3);
    for (const {u,v,w,h,start,stroke,coords} of outlines) {
      assert(u >= 0 && v >= 0 && u+w/2 <= 1190 && v+h/2 <= 1392);
      assert(start > 0 && start < duration && coords.length > 10);
      assert.equal(coords.length % (stroke ? 6 : 2), 0);
    }
    for (const [name,w,h] of [['quiet.webp',400,408],['lights.webp',1760,724],
      ['outlines.webp',1190,1392],['ribbons.webp',832,640],
      ['albums.webp',1024,2304],['emblem.webp',612,285],
      ['objectives.webp',960,2901],['ink.webp',3840,2160],['window.webp',430,526]]) {
      const im = await sharp(path.join(folder,name)).metadata();
      assert.equal(im.width, w);
      assert.equal(im.height, h);
    }
  }
  const labels = await sharp(path.join(folder, 'cuts.webp')).raw().toBuffer();
  const counts = new Uint32Array(pieces.length + 1);
  for (let i = 0; i < labels.length; i += 3) {
    const k = labels[i] + labels[i+1] * 256;
    if (!k) continue;
    const [x,y,w,h,start,ms] = pieces[k - 1];
    const col = i / 3 % 1920, row = Math.floor(i / 3 / 1920);
    if (col < x || col >= x+w || row < y || row >= y+h || labels[i+2] > fills.length)
      throw Error(year + ': invalid piece ' + k);
    counts[k]++;
    if (start + ms > duration) throw Error(year + ': clipped animation ' + k);
  }
  assert(counts.subarray(1).every(n => n > 0));
  if (built && width > 1920) {
    const {data,info} = await sharp(file).raw().toBuffer({resolveWithObject:true});
    const step = 960;
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const name = (x/step) + '-' + (y/step) + '.png';
        const tile = await sharp(path.join(folder,'tiles',name)).raw().toBuffer({resolveWithObject:true});
        const left = Math.max(0,x-2), top = Math.max(0,y-2);
        assert.equal(tile.info.width, Math.min(width,x+step+2)-left);
        assert.equal(tile.info.height, Math.min(height,y+step+2)-top);
        const stride = tile.info.width * info.channels;
        for (let row=0; row<tile.info.height; row++) {
          const begin = ((top+row)*width+left)*info.channels;
          if (!data.subarray(begin,begin+stride).equals(tile.data.subarray(row*stride,row*stride+stride)))
            throw Error(year + ': mismatch in ' + name);
        }
      }
    }
  }
  console.log(year, width + '×' + height, pieces.length + ' animated pieces checked');
}

async function test(engine, base) {
  const browser = await engine.launch(engine === chromium ? {channel:'msedge'} : {});
  const errors = [];
  async function pageWith(options = {}) {
    const page = await browser.newPage({ viewport:{width:1366,height:768}, ...options });
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
    page.setDefaultTimeout(16000);
    return page;
  }
  try {
    const page = await pageWith();
    const image = page.locator('.surface');
    const ready = () => page.waitForSelector('html.ready:not(.playing)');
    const zoomed = () => page.locator('html').evaluate(el => el.classList.contains('magnified'));
    for (const year of years) {
      if (year === years[0]) await page.goto(base + '/' + year);
      else await page.locator('nav a', {hasText:String(year)}).click();
      await page.waitForSelector('html[data-year="' + year + '"].playing:not(.ready)');
      assert.equal(await page.locator('html.changing').count(), year === years[0] ? 0 : 1);
      assert.equal(new URL(page.url()).pathname.replace(/\/$/, ''), '/' + year);
      assert.equal(await page.title(), year + ' Year in Review — Seriaura');
      const heading = page.getByRole('heading', {name:'Year Review ' + year, exact:true});
      await heading.locator('img').evaluate(img => img.decode());
      assert.equal(await heading.locator('img').getAttribute('src'), '/assets/reviews/' + year + '/title.svg');
      assert.equal(await page.locator('.download').getAttribute('download'), 'Seriaura-' + year + '.png');
      assert.equal(await page.locator('nav [aria-current]').innerText(), String(year));
      assert.deepEqual(await page.locator('nav a').allTextContents(), years.map(String));
      assert(await page.locator('.more').isDisabled());
      await image.click();
      await page.keyboard.press('+');
      assert(!await zoomed(), 'early interactions are locked');
      await page.waitForFunction(() => {
        const bar = document.querySelector('.playback');
        return parseFloat(bar.style.getPropertyValue('--progress')) >= 25;
      });
      assert(await image.locator('canvas:visible').count() === 1);
      if (year !== 2026 && !process.argv.includes('--full')) await page.locator('.playback').click();
      else {
        await page.waitForFunction(() => parseFloat(document.querySelector('.playback')
          .style.getPropertyValue('--progress')) >= 91);
        assert(await page.evaluate(() => {
          const surface = document.querySelector('.surface');
          surface.dispatchEvent(new WheelEvent('wheel', { deltaY: -420 }));
          window.dispatchEvent(new KeyboardEvent('keydown', { key: '+' }));
          return document.documentElement.matches('.playing:not(.ready,.magnified)') &&
            document.querySelector('.more').disabled && document.querySelector('.expand').disabled;
        }), 'locked to the last frame');
      }
      await ready();
      assert(await page.locator('#print').isVisible());
      assert.equal(await image.locator('canvas.opening').count(), 0);
      await page.waitForSelector('canvas.ambient');
      assert.equal(await image.locator('canvas.ambient').count(), 1);
      assert.equal(await image.locator('.oxford-window').count(), year === 2026 ? 1 : 0);
      assert.equal(await image.locator('.mockfish-window').count(), year === 2026 ? 1 : 0);
      assert(await page.locator('.more').isEnabled());
    }
    if (process.argv.includes('--full')) {
      // The blink layers cover the relevant ink when it is off. Check the
      // live alpha range, including the persistent lighting after the intro.
      await page.waitForFunction(() => {
        const film = document.querySelector('.ambient');
        const c = film.getContext('2d');
        const k = film.width / 1920;
        const alpha = (x,y,w,h) => {
          const values = c.getImageData(x*k,y*k,w*k,h*k).data;
          let peak = 0;
          for (let i = 3; i < values.length; i += 4) peak = Math.max(peak,values[i]);
          return peak;
        };
        const points = [alpha(927,270,7,7),alpha(1555,946,10,9),alpha(1645,946,10,9),
          alpha(1054,52,48,43),alpha(1570,177,112,76),
          alpha(1513,377,31,14),alpha(1383,751,11,15),
          alpha(490,800,56,91),alpha(1055,880,20,40),
          alpha(803,157,7,6),alpha(1780,402,13,6),
          alpha(1763,491,10,5),alpha(1823,495,10,6)];
        if (points[1] !== points[2] || Math.abs(points[1] - points[9]) > 1)
          throw Error('The label and stars should pulse together');
        const ranges = window.lightingRanges ??= points.map(() => [255,0]);
        return points.map((v,i) => {
          ranges[i][0] = Math.min(ranges[i][0],v);
          ranges[i][1] = Math.max(ranges[i][1],v);
          return ranges[i][1] - ranges[i][0] > (i < 3 || i === 9 ? 240 : 6);
        }).every(Boolean);
      }, null, {polling: 120});
    }
    const clock = page.frameLocator('.oxford-window iframe');
    await clock.locator('.is-next[data-event="oxford"] .countdown-number').waitFor();
    assert(await clock.locator('video').evaluate(v => v.muted && v.loop));
    assert.equal(await clock.locator('.is-next').evaluate(el => getComputedStyle(el).maskImage), 'none');
    assert(await image.locator('.oxford-window').evaluate(el =>
      el.inert && getComputedStyle(el).pointerEvents === 'none'));
    await clock.locator('.event-logo img').evaluate(img => img.decode());
    assert(await clock.locator('.event-logo img').evaluate(img => {
      const { x, width } = img.getBoundingClientRect();
      return width > 0 && Math.abs(x + width / 2 - innerWidth / 2) < 1.3;
    }), 'Oxford centred within the inset');
    await page.waitForFunction(() => {
      const game = document.querySelector('video.mockfish-window.loaded');
      return game && game.muted && game.loop && game.playsInline && game.inert &&
        !game.paused && game.currentTime > .1 && game.videoWidth === 900 &&
        getComputedStyle(game).pointerEvents === 'none';
    });
    // Sample the top and bottom of the belt. A flattened projection can move
    // at the top and leave a second, static image visible at the bottom.
    await page.waitForFunction(() => {
      const overlay = document.querySelector('.ambient');
      const c = overlay.getContext('2d');
      const k = overlay.width / 1920;
      const sample = (x,y) => c.getImageData(x*k, y*k, 15*k, 10*k).data;
      const samples = [sample(207,7), sample(242,93), sample(275,108)];
      const last = window.sleevesAtRest ??= samples;
      return samples.every((patch,i) => {
        let changes = 0;
        for (let j = 0; j < patch.length; j += 4) {
          if (patch[j+3] !== 255) throw Error('Gap in the projected cover strip');
          if (Math.abs(patch[j] - last[i][j]) > 7) changes++;
        }
        return changes > patch.length / 24;
      });
    });
    await page.locator('.download').hover();
    assert.deepEqual(await page.locator('.download svg path').evaluateAll(nodes =>
      nodes.map(n => getComputedStyle(n).animationName)), ['download-insert','download-catch']);
    await page.locator('.lighting').click();
    assert.equal(await image.locator('canvas.ambient').count(), 0);
    assert.equal(await image.locator('.oxford-window,.mockfish-window').count(), 0);
    await page.keyboard.press('p');
    await page.waitForSelector('canvas.ambient');
    const loaded = () => page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name));
    assert(!(await loaded()).some(url => url.includes('/tiles/') || url.endsWith('2026/review.png')));
    await page.locator('.playback').click();
    await page.waitForSelector('html.playing:not(.ready)');
    assert.equal(await page.locator('.changing').count(), 0);
    if (process.argv.includes('--full')) {
      await page.waitForFunction(() => {
        const c = document.querySelector('.opening')?.getContext('2d');
        if (!c) return false;
        const time = parseFloat(document.querySelector('.playback').style.getPropertyValue('--progress'));
        if (time > 10) throw Error('No white aperture in teaser');
        const data = c.getImageData(300,450,1320,250).data;
        let white = 0, lit = 0;
        for (let i = 0; i < data.length; i += 24) {
          if (Math.min(data[i],data[i+1],data[i+2]) > 198) white++;
          if (data[i] > 55) lit++;
        }
        return white > 400 && lit < 7500;
      });
    }
    await page.keyboard.press('Escape');
    await ready();
    await image.dblclick({position:{x:220,y:160}});
    assert(await zoomed());
    assert(await page.locator('.zoom .lighting').isVisible());
    await page.waitForFunction(() => parseFloat(document.querySelector('.scale').textContent) > 2);
    await page.waitForFunction(() => performance.getEntriesByType('resource')
      .some(r => r.name.includes('/tiles/') || r.name.endsWith('2026/review.png')));
    if (built) assert(!(await loaded()).some(url => url.endsWith('2026/review.png')));
    await page.waitForTimeout(450);
    const location = () => page.locator('.map div').getAttribute('style');
    const before = await location();
    await page.mouse.move(750,360);
    await page.mouse.down();
    await page.mouse.move(400,130,{steps:10});
    await page.mouse.up();
    await page.waitForTimeout(80);
    assert.notEqual(await location(), before);
    await page.locator('.map').click({position:{x:8,y:9}});
    await page.waitForTimeout(90);
    assert(await page.locator('.map div').evaluate(m => parseFloat(m.style.left) < 1));
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(230);
    assert(await page.locator('.map div').evaluate(m => parseFloat(m.style.left) > 1));
    await page.keyboard.press('0');
    assert(await page.evaluate(() => {
      const surface = document.querySelector('.surface');
      for (let i = 0; i < 15; i++) surface.dispatchEvent(new WheelEvent('wheel', { deltaY: 550 }));
      return !document.documentElement.classList.contains('magnified') ||
        [...surface.querySelectorAll('img')].every(im => getComputedStyle(im).visibility === 'hidden');
    }), 'no underlying second border while zooming out');
    await page.waitForSelector('html:not(.magnified)');
    await page.waitForFunction(() => ['header','.shelf'].every(selector => {
      const opacity = Number(getComputedStyle(document.querySelector(selector)).opacity);
      return opacity > 0 && opacity < 1;
    }));
    await page.mouse.move(610,355);
    await page.mouse.wheel(0,-330);
    await page.waitForSelector('html.magnified');
    await page.keyboard.press('Escape');
    await page.waitForSelector('html:not(.magnified)');
    await page.locator('.expand').click();
    await page.waitForSelector('html.expanded');
    await page.locator('.close-view').click();
    await page.waitForSelector('html:not(.expanded)');
    await page.goBack();
    await page.waitForSelector('html.changing[data-year="2025"]');
    await page.goForward();
    await page.waitForSelector('html.changing[data-year="2026"]');
    await page.keyboard.press('Escape');
    await ready();
    await page.close();

    const phone = await pageWith({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
      deviceScaleFactor:2,reducedMotion:'reduce'});
    await phone.goto(base + '/2026');
    await phone.waitForSelector('html.ready:not(.playing)');
    assert(!await phone.locator('canvas:visible').count());
    assert(!(await phone.evaluate(() => performance.getEntriesByType('resource')
      .some(r => /cuts\.webp|sky\.webp|quiet\.webp|lights\.webp|ink\.webp|objectives\.webp|albums\.webp|emblem\.webp|ribbons\.webp|outlines\.webp|mockfish\.mp4|oxford\.html|motion\.json/.test(r.name)))));
    await phone.locator('.surface').tap();
    await phone.waitForSelector('html.magnified');
    await phone.locator('.more').tap();
    assert(await phone.locator('.scale').evaluate(el => parseFloat(el.textContent) > 5));
    await phone.setViewportSize({ width:844, height:390 });
    await phone.waitForFunction(() => innerWidth === 844);
    await phone.locator('.scale').tap();
    await phone.waitForSelector('html:not(.magnified)');
    await phone.emulateMedia({reducedMotion:'no-preference'});
    await phone.waitForSelector('.ambient');
    for (const [width,height] of [[320,320],[320,568],[370,320],[390,844],[410,375],[480,360],[490,550],[568,320],[768,1024],[820,620],[820,700],[912,800],[1024,768]]) {
      await phone.setViewportSize({width,height});
      await phone.waitForFunction(w => innerWidth === w, width);
      assert(await phone.evaluate(() => {
        const rect = sel => document.querySelector(sel).getBoundingClientRect();
        const surface = rect('.surface'), nav = rect('nav'), tools = rect('.zoom');
        const heading = rect('h1'), actions = rect('.actions');
        return document.documentElement.scrollWidth <= innerWidth+1 &&
          document.documentElement.scrollHeight <= innerHeight+1 &&
          Math.abs(surface.width - surface.height*16/9) <= 1 &&
          (heading.right <= actions.left + 1 || heading.top >= actions.bottom) &&
          nav.top >= surface.bottom-1 && tools.top >= surface.bottom-1 &&
          tools.left > 0 && tools.right <= innerWidth+1 &&
          (nav.left >= tools.right || nav.right <= tools.left || nav.top >= tools.bottom);
      }), 'controls at ' + width);
    }
    await phone.emulateMedia({reducedMotion:'reduce'});
    await phone.waitForSelector('.ambient', {state:'detached'});
    if (engine === chromium) {
      await phone.setViewportSize({width:390,height:844});
      const dev = await phone.context().newCDPSession(phone);
      const {x,y,width,height} = await phone.locator('.surface').boundingBox();
      const pinch = (type, d) => dev.send('Input.dispatchTouchEvent', {
        type, touchPoints: d ? [-1,1].map((v,id) => ({x:x+width/2+v*d, y:y+height/2, id})) : [],
      });
      await pinch('touchStart', 28);
      for (const d of [40,60,85,110]) await pinch('touchMove', d);
      await pinch('touchEnd');
      await phone.waitForSelector('html.magnified');
      assert(await phone.locator('.scale').evaluate(el => parseFloat(el.textContent) > 3));
      await phone.locator('.close-view').tap();
      await phone.waitForSelector('html:not(.magnified)');
    }
    await phone.locator('nav a[href="/2025"]').tap();
    await phone.waitForSelector('html[data-year="2025"].ready');
    await phone.close();
    const noScript = await pageWith({javaScriptEnabled:false});
    await noScript.goto(base + '/2024/');
    assert(await noScript.locator('#print').isVisible());
    assert(await noScript.locator('noscript a.open').isVisible());
    await noScript.locator('noscript a.open').click();
    await noScript.waitForURL('**/assets/reviews/2024/review.png');
    await noScript.goBack();
    assert.equal(await noScript.locator('nav a').count(), years.length);
    assert.deepEqual(errors,[]);
    console.log(engine.name() + ' desktop, touch, orientation, motion preferences and static fallback passed');
  } finally { await browser.close(); }
}
server.listen(0,'127.0.0.1',async () => {
  try {
    for (const year of years) await verifyArt(year);
    const base = 'http://127.0.0.1:' + server.address().port;
    for (const year of [2022, 2023]) {
      for (const route of ['/' + year, '/assets/reviews/' + year + '/review.png', '/assets/reviews/' + year + '/thumb.webp']) {
        assert.equal((await fetch(base + route, {method:'HEAD'})).status, 404, route);
      }
    }
    for (const engine of [chromium,webkit]) await test(engine,base);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally { server.close(); }
});

