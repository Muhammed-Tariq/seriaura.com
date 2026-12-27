const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {createServer} = require('./serve.cjs');

async function run() {
  const server = createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base = `http://127.0.0.1:${server.address().port}/`;
  let browser;
  try {
    browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
    const page = await browser.newPage({viewport:{width:1440,height:900}}), errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    await page.addInitScript(()=>{
      window.ribbonResizes=0;
      for(const key of ['width','height']) {
        const descriptor=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,key);
        Object.defineProperty(HTMLCanvasElement.prototype,key,{...descriptor,set(value){
          if(this.classList.contains('ribbon-canvas'))window.ribbonResizes++;
          descriptor.set.call(this,value);
        }});
      }
    });
    const sidebar = page.locator('.sidebar');
    const nav = sidebar.locator('nav');
    const toggle = sidebar.locator('.menu-toggle');
    const crop = sidebar.locator('.brand-crop');
    const ready = () => page.waitForFunction(() => document.documentElement.classList.contains('entrance-complete')
      && !document.querySelector('.sidebar .brand-sweep'));
    const settled = atFooter => page.waitForFunction(expected => {
      const sidebar = document.querySelector('.sidebar');
      return sidebar.classList.contains('at-footer') === expected && !sidebar.getAnimations().length;
    }, atFooter);
    for(const width of [1440,390]) {
      await page.setViewportSize({width,height:900});await page.goto(base);await ready();
      assert.equal(await page.locator('.text-ribbon').getAttribute('data-renderer'),'webgl');
      assert.ok(await page.locator('.polaroid img').evaluateAll(images=>images.length > 0 &&
        images.every(img=>img.loading==='eager'&&img.complete&&img.naturalWidth>0)),'Every photo is ready before scrolling');
      const tiles=await page.locator('.ribbon-tile').evaluateAll(tiles=>tiles.map(tile=>{
        const data=tile.getContext('2d').getImageData(0,0,tile.width,tile.height).data;
        return {top:parseFloat(tile.style.top),height:parseFloat(tile.style.height),ink:data.some((value,i)=>i%4===3&&value>0)};
      }));
      assert.ok(tiles.length>0 && tiles.every(tile=>tile.ink),'Prepared tiles contain actual ribbon pixels');
      for(let i=1;i<tiles.length;i++) assert.ok(Math.abs(tiles[i].top-tiles[i-1].top-tiles[i-1].height)<1,'Prepared river has no gaps between tiles');
      // On compact screens the persistent control is the toggle. The list
      // overlays the page only while the menu is open.
      const compact = width <= 1100;
      const control = compact ? toggle : nav;
      assert.equal(await toggle.isVisible(), compact);
      assert.equal(await nav.isVisible(), !compact);
      const baseline = await control.boundingBox();
      for(const section of ['musings','thousings','writings','home']) {
        if (compact) {
          await toggle.click();
          await nav.waitFor({state:'visible'});
          assert.equal(await toggle.getAttribute('aria-expanded'),'true');
          assert.equal(await nav.evaluate(el => el.inert),false);
          assert.ok(Math.abs((await nav.boundingBox()).x - baseline.x) < .1, 'Dropdown aligns with its toggle');
        }
        await nav.locator(`[data-section="${section}"]`).click();
        await page.waitForFunction(section => {
          const current = document.querySelector('.sidebar [data-section][aria-current]');
          return current?.dataset.section === section && (section !== 'home' || scrollY === 0);
        },section);
        assert.equal(await nav.locator('[aria-current]').count(),1);
        if (compact) {
          await nav.waitFor({state:'hidden'});
          assert.equal(await toggle.getAttribute('aria-expanded'),'false');
          assert.equal(await nav.evaluate(el => el.inert),true);
          await page.waitForFunction(() => document.querySelector('.sidebar .menu-current').textContent ===
            document.querySelector('.sidebar [aria-current] span:last-child').textContent);
        }
        const box=await control.boundingBox();
        assert.ok(Math.abs(box.x-baseline.x)<.1,'Changing sections never moves the sidebar horizontally');
      }
      if(width>1100) {
        const resizes=await page.evaluate(async()=>{
          scrollTo({top:0,behavior:'instant'});await new Promise(requestAnimationFrame);
          const start=ribbonResizes;
          for(let i=0;i<80;i++){scrollTo({top:i*35,behavior:'instant'});await new Promise(requestAnimationFrame)}
          return ribbonResizes-start;
        });
        assert.ok(resizes<40,`Scroll does not repeatedly reallocate the drawing surface (${resizes} resizes over 80 frames)`);
      }
      // Seeing the footer intentionally tucks away the duplicate logo. The
      // navigation must stay available and return to its exact starting spot.
      await page.evaluate(() => scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
      await settled(true);
      const tucked = await control.boundingBox();
      assert.ok(tucked.y >= -.1 && tucked.y < baseline.y && Math.abs(tucked.x-baseline.x) < .1);
      assert.ok(await sidebar.locator('.brand').evaluate(el => el.inert));
      await page.evaluate(async()=>{
        const max=document.documentElement.scrollHeight-innerHeight;
        for(let i=0;i<12;i++){scrollTo({top:i%2?0:max,behavior:'instant'});await new Promise(requestAnimationFrame)}
      });
      await settled(false);
      const after=await control.boundingBox();
      assert.ok(Math.abs(after.x-baseline.x)<.1&&Math.abs(after.y-baseline.y)<.1,'Rapid scrolling restores the sidebar position');
      assert.equal(await page.locator('#thousings').evaluate(el=>getComputedStyle(el).textAlign),width>1100?'right':'start');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      assert.equal(await crop.locator('img').count(),2,'Only the two permanent logo layers remain');
      const aligned = () => crop.evaluate(el => {
        const white = el.querySelector('.radial-base .logo-white');
        const orange = el.querySelector('.radial-ink .logo-orange');
        const a = white.getBoundingClientRect(), b = orange.getBoundingClientRect();
        return white.naturalWidth && orange.naturalWidth && a.width > 0 &&
          ['x','y','width','height'].every(key => Math.abs(a[key] - b[key]) < .01);
      });
      assert.ok(await aligned(), 'White and orange artwork share the same bounds');
      await crop.hover();
      await page.waitForFunction(() => {
        const base = document.querySelector('.sidebar .radial-base');
        const ink = document.querySelector('.sidebar .radial-ink');
        return base.style.opacity === '0' && ink.style.opacity === '1' &&
          [base,ink].every(layer => getComputedStyle(layer).maskImage.startsWith('radial-gradient('));
      });
      assert.ok(await aligned(), 'Only the masks move when the colour changes');
      await page.screenshot({path:`.preview-refresh/sidebar-gradient-${width}.png`});
      await page.mouse.move(0,0);
      await page.waitForFunction(() => document.querySelector('.sidebar .radial-base').style.opacity === '1' &&
        document.querySelector('.sidebar .radial-ink').style.opacity === '0');
      console.log(`${width}px: prepared ribbon tiles, eager photos, section navigation, footer transition, radial logo and fast scrolling passed`);
    }
    assert.deepEqual(errors,[]);
  } finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
}
run().catch(error=>{console.error(error);process.exitCode=1});
