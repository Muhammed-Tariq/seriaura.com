// Exercise the editor as a visitor would. Set --built to check shipped assets.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium, webkit } = require('playwright');
const { createServer } = require('./serve.cjs');
const built = process.argv.includes('--built');
const capture = process.argv.includes('--capture');
const server = createServer(built ? '_site' : '.');

async function run(engine) {
  const browser = await engine.launch(engine === chromium ? { channel: 'msedge' } : {});
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 940 } });
    const page = await context.newPage(),
      errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url() + ' ' + r.status());
    });
    page.setDefaultTimeout(8000);
    const go = async (url) => {
      await page.goto(base + url, { waitUntil: 'domcontentloaded' });
      await page.locator('html.entrance-complete').waitFor();
    };
    // A returning visitor may have previously picked one of the retired designs.
    await page.addInitScript(() => {
      localStorage.setItem('seriaura-layouts-v1', JSON.stringify({
        home: 'ticket', sidebar: 'terminal', writings: 'stamp', lifeYears: 93
      }));
    });
    await go('/');
    const panel = page.locator('#site-options');
    assert.equal(await panel.count(), 0);
    assert.equal(await page.evaluate(() => LayoutChoices.get().lifeYears), 93);
    assert.equal(await page.locator('html[data-sidebar-style],html[data-writing-style]').count(), 0);
    await page.locator('.footer-options').click();
    await panel.waitFor();
    await panel.evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)));
    assert.deepEqual(await panel.locator('[role=tab]').evaluateAll(tabs => tabs.map(t => t.id)),
      ['tab-glow','tab-background','tab-motion']);
    await page.locator('#tab-glow').focus();
    await page.keyboard.press('End');
    assert.equal(await page.locator('#tab-motion').getAttribute('aria-selected'), 'true');
    await page.keyboard.press('Home');
    assert.equal(await page.locator('#tab-glow').getAttribute('aria-selected'), 'true');
    assert.equal(await page.evaluate(() =>
      performance.getEntriesByType('resource').filter(r => r.name.endsWith('text-art.txt')).length), 1);
    await page.keyboard.press('Escape');
    await panel.waitFor({state:'hidden'});
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({width, height: 900});
      await page.waitForFunction(w => innerWidth === w, width);
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.home-writings .writing-instrument')].every(
          m => m.scrollWidth <= m.clientWidth + 1 && m.getBoundingClientRect().right <= innerWidth + 1
        ) && document.documentElement.scrollWidth <= innerWidth + 1
      );
      if (width < 1101) {
        await page.locator('.menu-toggle').click();
        assert(await page.locator('.sidebar nav').isVisible());
        await page.keyboard.press('Escape');
      }
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    for (const path of ['/brand-guidelines/', '/vibes/', '/countdowns/', '/countdowns/oxford.html', '/credits/']) {
      await go(path);
      const link = page.locator('a.back-home');
      for (const width of [320, 1440]) {
        await page.setViewportSize({width, height: 900});
        assert(await link.evaluate(el => {
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          return el.textContent.trim() === 'Home' && new URL(el.href).pathname === '/home' &&
            style.fontStyle === 'normal' && style.fontSize === '19px' &&
            getComputedStyle(el, '::before').width === '38px' &&
            rect.height >= 44 && rect.left >= 0 && rect.right <= innerWidth;
        }), path + ' Bookplate link at ' + width);
        if (capture && engine === chromium && path === '/credits/') {
          const {x,y,width:w,height} = await link.boundingBox();
          await page.screenshot({path: '.preview-refresh/bookplate-' + width + '.png',
            clip:{x:x-10,y:y-4,width:w+20,height:height+8}});
        }
      }
    }
    await page.locator('a.back-home').click();
    await page.locator('html.entrance-complete').waitFor();
    if (built) {
      const thumb = page.locator('.polaroid img[data-original]').first();
      await thumb.evaluate((el) => el.decode());
      const url = await thumb.evaluate((el) => el.src);
      await thumb.evaluate((el) => el.click());
      await page.waitForFunction((src) => document.querySelector('.image-preview-image')?.src === src, url);
    }
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      built ? 'production' : 'source',
      'original menu, Writings, navigation and Bookplate links passed'
    );
  } finally {
    await browser.close();
  }
}
(async () => {
  if (capture) fs.mkdirSync('.preview-refresh', { recursive: true });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(chromium);
    if (!process.argv.includes('--edge')) await run(webkit);
  } finally {
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
