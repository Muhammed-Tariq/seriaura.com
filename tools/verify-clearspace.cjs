const assert = require('node:assert/strict');
const {chromium, webkit} = require('playwright');
const {createServer} = require('./serve.cjs');

async function checkChase(browser, base, mobile) {
  const viewport = mobile ? {width:390, height:844} : {width:1440, height:900};
  const page = await browser.newPage({viewport, hasTouch:mobile, isMobile:mobile});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  await page.goto(base + '/brand-guidelines/');
  await page.locator('html.entrance-complete').waitFor();
  const example = page.locator('.space-good');
  const mark = example.locator('.protected-mark');
  const partner = example.locator('button.partner-handle .partner-mark');
  const dialog = example.locator('dialog.clearspace-arena');
  const field = example.locator('.example-art');
  const pieces = mark.locator('.clearspace-fragments img');
  const dashed = () => mark.evaluate(el => {
    const style = getComputedStyle(el);
    return style.outlineStyle === 'dashed' && style.outlineColor !== 'rgba(0, 0, 0, 0)';
  });
  const stage = name => page.waitForFunction(expected =>
    document.querySelector('.space-good').dataset.stage === expected, name, {timeout:4000});
  async function checkFrame() {
    await page.waitForFunction(() => {
      const box = document.querySelector('.space-good .example-art');
      const frame = box.querySelector('.clearspace-frame');
      const progress = frame.getAnimations()[0]?.effect.getComputedTiming().progress;
      if (!(progress > .2 && progress < .8)) return false;
      const style = getComputedStyle(frame);
      const surface = getComputedStyle(frame.closest('dialog'));
      const bounds = frame.getBoundingClientRect();
      return style.border === getComputedStyle(box).border && parseFloat(style.borderRadius) > 0 &&
        bounds.width > box.clientWidth && bounds.width < innerWidth &&
        Math.abs(parseFloat(surface.clipPath.slice(6)) - bounds.top) < .1 &&
        frame.getAnimations()[0].effect.getTiming().easing === 'ease-in-out';
    }, null, {timeout:1300});
  }
  async function checkCaption(crowded) {
    const label = crowded ? 'Crowding' : 'Clearspace';
    await page.waitForFunction(crowded => {
      const caption = document.querySelector('.space-good figcaption');
      const visible = selector => getComputedStyle(caption.querySelector(selector)).opacity === '1';
      const old = caption.querySelector(crowded ? '.correction-labels > :first-child' : '.correction-labels > :last-child');
      return getComputedStyle(old).visibility === 'hidden' && visible(crowded ? '.verdict-cross' : '.verdict-tick') &&
        visible(crowded ? '.correction-labels > :last-child' : '.correction-labels > :first-child');
    }, crowded, {timeout:1200});
    assert.equal(await example.locator('.correction-labels > :visible').innerText(), label);
  }
  await example.evaluate(el => el.scrollIntoView({block:'center', behavior:'instant'}));
  await example.evaluate(el => Promise.all([...el.querySelectorAll('img')].map(image => image.decode())));
  assert.equal(await page.locator('.space-bad').count(), 0, 'The Crowding example is gone');
  const reference = await page.locator('.clearspace-demonstration').boundingBox();
  assert((await field.boundingBox()).width >= reference.width - 1, 'The chase spans the full column');
  assert(await dashed(), 'A dashed outline marks the resting clearspace');
  await checkCaption(false);
  const home = await mark.boundingBox(), start = await partner.boundingBox();
  const scroll = await page.evaluate(() => scrollY);

  // Use a native touch sequence so missing pointer capture or touch-action
  // causes the same cancellation or page scroll a phone user would see.
  const cdp = mobile && await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints});
  async function corner(full, {reduced = false, escapeAtCrack = false} = {}) {
    const area = await (full ? dialog : field).boundingBox();
    const box = await partner.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    if (mobile) await touch('touchStart', {x,y});
    else { await page.mouse.move(x,y); await page.mouse.down(); }
    try {
      // Approach from the centre of the field, steering towards the nearest corner.
      for (let step = 0; step < 80; step++) {
        if (await example.evaluate(el => el.classList.contains('is-cornered'))) break;
        const logo = await mark.boundingBox();
        const cx = logo.x + logo.width / 2, cy = logo.y + logo.height / 2;
        const x = cx + logo.width * (cx <= area.x + area.width / 2 ? .62 : -.62);
        const y = cy + logo.height * (cy <= area.y + area.height / 2 ? .4 : -.4);
        if (mobile) await touch('touchMove', {x,y});
        else await page.mouse.move(x,y);
        await page.waitForTimeout(25);
      }
      const trapped = await mark.boundingBox();
      assert(await example.evaluate(el => el.classList.contains('is-cornered')), 'The cornered logo starts the hold');
      assert(!(await dashed()), 'Dragging hides the dashed outline');
      const side = Math.min(trapped.x - area.x, area.x + area.width - trapped.x - trapped.width);
      const top = trapped.y - area.y, bottom = area.y + area.height - trapped.y - trapped.height;
      const inset = Math.min(area.width, area.height) * .06;
      // The full-screen field leaves space above the logos for the exit button.
      const atEnd = top < (full ? 64 : inset) || bottom < inset;
      assert(side >= 0 && side < inset && top >= 0 && bottom >= 0 && atEnd, 'The logo retreats to a real corner');
      if (reduced) {
        assert.equal(await mark.evaluate(el => el.getAnimations({subtree:true}).length), 0);
        await stage(full ? 'box' : 'full');
        assert.equal(await pieces.count(), 0);
        return;
      }
      await page.waitForFunction(() => {
        const line = document.querySelector('.clearspace-proof rect');
        const remaining = parseFloat(getComputedStyle(line).strokeDashoffset);
        return remaining > .1 && remaining < .95;
      }, null, {timeout:750});
      if (!full) {
        // Push into the shaking mark, even if a near miss already pinned it.
        const point = {x:trapped.x + trapped.width/2, y:trapped.y + trapped.height/2};
        if (mobile) await touch('touchMove', point);
        else await page.mouse.move(point.x,point.y);
        await checkCaption(true);
        await stage('cracking');
        assert.equal(await pieces.count(), 17, 'Five split letters and seven individual hearts');
        await page.waitForFunction(() => {
          const shards = document.querySelectorAll('.space-good[data-stage="cracking"] .clearspace-fragments img');
          return new Set([...shards].map(img => getComputedStyle(img).transform)).size > 1;
        }, null, {timeout:1500});
        assert(!(await dialog.isVisible()), 'The first crack happens inside the example');
        if (escapeAtCrack) {
          await page.keyboard.press('Escape');
          return;
        }
        await stage('expanding');
        await checkFrame();
        assert.equal(await pieces.count(), 0);
        assert(await mark.locator('.specimen-mark').isVisible(), 'The logo reassembles before expanding');
      }
      await stage(full ? 'burst' : 'full');
    } finally {
      if (mobile) await touch('touchEnd');
      else await page.mouse.up();
    }
  }
  async function checkReset() {
    await stage('box');
    await example.evaluate(el => Promise.allSettled(el.getAnimations({subtree:true}).map(animation => animation.finished)));
    assert(!(await dialog.isVisible()));
    assert(await dashed(), 'Reset restores the clearspace outline');
    await checkCaption(false);
    assert.equal(await example.locator('.clearspace-fragments').count(), 0);
    assert.equal(await example.locator('.clearspace-hearts').count(), 0);
    assert.equal(await mark.locator('.specimen-mark').evaluate(el => getComputedStyle(el).clipPath), 'none');
    assert(await mark.locator('.specimen-mark').isVisible(), 'The intact logo is visible again');
    assert.equal(await page.evaluate(() => scrollY), scroll, 'The page stays at the example');
    for (const [element, original] of [[mark,home],[partner,start]]) {
      const box = await element.boundingBox();
      assert(Math.abs(box.x-original.x) < 1 && Math.abs(box.y-original.y) < 1, 'The logos return to their original positions');
    }
  }
  await corner(false);
  const close = dialog.locator('.clearspace-exit');
  const button = await close.boundingBox();
  assert(viewport.width-button.x-button.width < 32 && button.y < 32, 'The exit is in the top right corner');
  if (mobile) await close.tap();
  else await page.keyboard.press('Escape');
  await checkReset();
  await corner(false);
  assert(await dialog.evaluate(el => el.matches(':modal')), 'Cornering the logo opens the arena');
  const arena = await dialog.boundingBox();
  assert(arena.width >= viewport.width - 1 && arena.height >= viewport.height - 1);
  for (const [element, original] of [[mark,home],[partner,start]]) {
    const box = await element.boundingBox();
    assert(Math.abs(box.width-original.width) < 1 && Math.abs(box.height-original.height) < 1,
      'Expanding the field keeps each logo at its original size');
  }
  await corner(true);
  assert(await pieces.count() > 1, 'The trapped logo breaks into pieces');
  await stage('returning');
  await checkFrame();
  assert.equal(await pieces.count(), 0, 'No burst fragments remain on return');
  assert.equal(await mark.locator('.clearspace-hearts img').count(), 7, 'The seven hearts land individually');
  await checkReset();
  if (!mobile) {
    await corner(false, {escapeAtCrack:true});
    await checkReset();
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await corner(false, {reduced:true});
  await corner(true, {reduced:true});
  await checkReset();
  assert.deepEqual(errors, []);
  await page.close();
  console.log(`Clearspace chase and return passed with ${mobile ? 'touch' : 'mouse and Escape'}.`);
}

(async () => {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    const useWebKit = process.argv.includes('--webkit');
    browser = await (useWebKit ? webkit.launch({executablePath:process.env.WEBKIT_EXECUTABLE_PATH}) :
      chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'}));
    await checkChase(browser, base, false);
    if (!useWebKit) await checkChase(browser, base, true); // Native touch injection uses CDP.
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
