const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({headless:true,channel:'msedge'});
  const context = await browser.newContext({viewport:{width:1920,height:1080},permissions:['clipboard-read','clipboard-write']});
  const page = await context.newPage();
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:4173/');
  await page.evaluate(()=>document.fonts.ready);
  await page.evaluate(()=>window.siteReady);
  for(const width of [1920,1440,1280]) {
    await page.setViewportSize({width,height:1080});
    await page.waitForTimeout(180);
    assert.ok(await page.locator('.site-footer').evaluate(e => {
      const css = getComputedStyle(e);
      return Math.abs(parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)) < 1;
    }), 'Footer uses equal horizontal margins');
    const clearance=await page.evaluate(()=>{
      const points=[...document.querySelectorAll('.text-ribbon path')].flatMap(p=>p.getAttribute('d').slice(1).split(' L').map(pair=>pair.split(',').map(Number)));
      return Math.min(...points.filter(p=>p[1]>=0 && p[1]<document.querySelector('main').offsetHeight).map(p=>p[0]))-ribbonSidebarEdge;
    });
    assert.ok(clearance>16*width/1920,`Ribbon stays clear of the sidebar at ${width}: ${clearance}`);
    const originalNavTop = (await page.locator('.sidebar nav').boundingBox()).y;
    await page.evaluate(() => scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.sidebar .brand')).opacity === '1');
    const footerNav = await page.locator('.sidebar nav').boundingBox();
    assert.ok(footerNav.y >= 24 && footerNav.y <= 73, 'Navigation parks at the top while the footer logo is visible');
    assert.equal(await page.locator('.sidebar .brand').evaluate(e => e.inert), true, 'Hidden duplicate logo leaves the tab order');
    if (width === 1920) await page.screenshot({path:'preview-bottom.png'});
    await page.evaluate(() => scrollTo({top:0,behavior:'instant'}));
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.sidebar .brand')).opacity === '1');
    await page.waitForTimeout(550);
    assert.ok(Math.abs((await page.locator('.sidebar nav').boundingBox()).y - originalNavTop) < 1, 'Scrolling back restores the centered sidebar');
    assert.equal(await page.locator('.sidebar .brand').evaluate(e => e.inert), false);
  }
  await page.setViewportSize({width:1920,height:1080});
  await page.locator('[data-section="musings"]').click();
  await page.waitForFunction(()=>document.querySelector('[data-section="musings"] .flower').dataset.angle==='180');
  await page.waitForFunction(()=>document.querySelector('[data-section="musings"] .flower').getAnimations().length===0);
  await page.mouse.move(1200,100);
  await page.locator('[data-section="musings"]').hover();
  await page.waitForFunction(()=>document.querySelector('[data-section="musings"] .flower').dataset.angle==='360');
  await page.waitForFunction(()=>document.querySelector('[data-section="musings"] .flower').getAnimations().length===0);
  await page.mouse.move(1200,100);
  assert.equal(await page.locator('[data-section="musings"] .flower').evaluate(e=>e.getAnimations().length),0);
  await page.locator('[data-section="home"]').click();
  await page.locator('.site-footer').scrollIntoViewIfNeeded();
  await page.locator('.footer-brand').hover();
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.footer-brand .logo')).filter === 'contrast(1) brightness(1)');
  assert.ok((await page.locator('.footer-brand .brand-crop').boundingBox()).width>(await page.locator('.sidebar .brand-crop').boundingBox()).width);
  assert.equal(await page.locator('.social-link:not(.social-page)').count(),8);
  assert.equal(await page.locator('.footer-history [role="timer"]').count(),2);
  assert.equal(await page.locator('.footer-history time').first().getAttribute('datetime'),'2026-09-24T14:13:59+01:00');
  assert.equal(await page.getByRole('link',{name:'Letterboxd',exact:true}).count(),0);
  const expectedLinks={LinkedIn:'https://www.linkedin.com/in/muhammed5371/','Personal website':'https://www.muhammedtariq.com/',Substack:'https://substack.com/@seriaura',Instagram:'https://www.instagram.com/_muhammedtariq/',Strava:'https://www.strava.com/athletes/160737412'};
  for(const [name,url] of Object.entries(expectedLinks)) {
    assert.equal(await page.getByRole('link',{name,exact:true,includeHidden:true}).getAttribute('href'),url);
  }
  const pager=page.locator('.social-links:not([aria-busy]) .social-page');
  await pager.click();
  assert.equal(await page.getByRole('link',{name:'X',exact:true}).getAttribute('href'),'https://x.com/Seriaura_');
  assert.equal(await page.getByRole('link',{name:'Goodreads',exact:true}).getAttribute('href'),'https://www.goodreads.com/user/show/193354807-muhammed-tariq');
  await pager.click();
  await pager.click();
  for(const [name,value] of [['Email','hi@muhammedtariq.com'],['Discord','seriaura']]) {
    await page.getByRole('button',{name:`Copy ${name}: ${value}`,exact:true}).click();
    await page.waitForFunction(text=>document.querySelector('.copy-status').textContent.includes(`copied: ${text}`),value);
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),value);
  }
  const iconUrls=await page.locator('.social-icon').evaluateAll(icons=>icons.map(icon=>icon.src));
  for(const url of iconUrls) { const result=await page.request.get(url);assert.equal(result.status(),200);assert.match(await result.text(),/<svg/); }
  await page.locator('.site-footer').screenshot({path:'preview-footer-desktop.png'});
  for(const width of [768,390,320]) {
    await page.setViewportSize({width,height:844});
    await page.locator('.site-footer').scrollIntoViewIfNeeded();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    if (width <= 1100) {
      assert.equal(await page.locator('.sidebar').evaluate(e => e.classList.contains('at-footer')), false, 'Phone menu retains its sticky layout');
      assert.ok((await page.locator('.sidebar nav').boundingBox()).y >= 0);
    }
    if(width===390) await page.locator('.site-footer').screenshot({path:'preview-footer-mobile.png'});
  }
  for(const [path,title] of [['brand-guidelines','Brand guidelines.'],['payment','Payment.']]) {
    await page.goto(`http://127.0.0.1:4173/${path}/`);
    await page.waitForFunction(() => document.documentElement.classList.contains('site-ready'));
    assert.equal(await page.locator('h1').innerText(),title);
    assert.equal(await page.locator('.footer-links a').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
    assert.equal(await page.evaluate(() => Math.round(document.querySelector('.site-footer').getBoundingClientRect().bottom + scrollY)), await page.evaluate(() => document.documentElement.scrollHeight), 'Short-page footer reaches the bottom');
  }
  await page.getByRole('button',{name:'Copy Email: hi@muhammedtariq.com',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.copy-status').textContent.includes('Email copied'));
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'hi@muhammedtariq.com');
  await page.locator('.footer-brand').click();
  await page.waitForURL('**/index.html#home');
  await page.waitForFunction(() => document.querySelector('[data-section="home"]')?.getAttribute('aria-current') === 'page' && document.documentElement.classList.contains('site-ready'));
  await page.locator('.site-footer').scrollIntoViewIfNeeded();
  await page.locator('.footer-brand').click();
  await page.waitForFunction(() => scrollY === 0);
  assert.deepEqual(errors,[]);
  console.log('PASS: sidebar clearance, 180° selection/hover, footer logo hover, nine icons, all profile URLs, clipboard copies, responsive footer, two standalone pages.');
  await browser.close();
})().catch(error=>{console.error(error);process.exit(1)});
