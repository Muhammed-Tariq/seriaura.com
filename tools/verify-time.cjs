const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {gapPercent, ageInYears, remaining, countdownEffect, elapsedDays} = require('../time.js');
const context = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../content.js'),'utf8'),context);
const config = context.window.siteContent.time;
const epoch = Date.parse;
const day = 86400000;
for (const [left,effect] of [[10*day+1,'original'],[10*day,'glow'],[5*day+1,'glow'],[5*day,'ripple'],[day+1,'ripple'],[day,'combined'],[1,'combined'],[0,'original'],[-1,'original']]) {
  assert.equal(countdownEffect(left),effect,`Effect at ${left}ms remaining`);
}

assert.equal(gapPercent(epoch(config.gapStart)-1,config.gapStart,config.gapEnd),0);
assert.equal(gapPercent(epoch(config.gapStart),config.gapStart,config.gapEnd),0);
assert.equal(gapPercent(epoch(config.gapStart)+235*86400000,config.gapStart,config.gapEnd),50);
assert.ok(gapPercent(epoch('2027-09-30T12:00:00+01:00'),config.gapStart,config.gapEnd)<100);
assert.equal(gapPercent(epoch(config.gapEnd),config.gapStart,config.gapEnd),100);
assert.equal(gapPercent(epoch(config.gapEnd)+1,config.gapStart,config.gapEnd),100);
assert.equal(ageInYears(epoch(config.birth),config.birth),0);
assert.equal(ageInYears(epoch('2026-04-09T06:00:00Z'),config.birth),18);
assert.ok(ageInYears(epoch('2026-04-09T05:59:59.999Z'),config.birth)<18);
assert.equal(ageInYears(epoch('2027-10-09T06:00:00Z'),config.birth),19.5,'Leap birthday year has 366 days');
assert.equal(ageInYears(epoch('2028-04-09T06:00:00Z'),config.birth),20);
assert.equal(ageInYears(epoch('2026-04-09T06:00:00Z'),config.birth),18,'A clock jump back restores the right birthday interval');
assert.equal(ageInYears(epoch('2026-04-09T06:00:00Z'),'2010-04-09T06:00:00Z'),16,'Changing the birth date resets the interval');
assert.equal(gapPercent(epoch(config.gapStart)+235*day,epoch(config.gapStart),epoch(config.gapEnd)),50);
for (const [id,utc] of [
  ['tmua','2026-10-13T12:00:00Z'],
  ['oxford','2026-12-14T12:00:00Z'],
  ['battersea-5k','2027-02-13T11:11:00Z'],
  ['chase-the-moon','2027-02-24T19:04:00Z'],
  ['bath','2027-03-14T10:30:00Z'],
  ['brighton','2027-04-04T08:45:00Z'],
  ['ironman','2027-09-12T05:30:00Z']
]) {
  const event = config.events.find(event=>event.id===id);
  assert.equal(epoch(event.at),epoch(utc),'UK daylight-saving offset');
  assert.deepEqual(remaining(epoch(utc)-90061000,event.at),{days:1,hours:1,minutes:1,seconds:1,started:false});
  assert.deepEqual(remaining(epoch(utc)-1,event.at),{days:0,hours:0,minutes:0,seconds:1,started:false});
  assert.deepEqual(remaining(epoch(utc)-1,epoch(event.at)),remaining(epoch(utc)-1,event.at));
  assert.deepEqual(remaining(epoch(utc),event.at),{days:0,hours:0,minutes:0,seconds:0,started:true});
  assert.deepEqual(remaining(epoch(utc)+1000,event.at),{days:0,hours:0,minutes:0,seconds:0,started:true});
}
for (const elapsed of [-1,0,1,86399999,86400000,9*day,10*day,100*day]) assert.equal(elapsedDays(epoch(config.events[0].at)+elapsed,config.events[0].at),Math.max(0,Math.floor(elapsed/day)));
console.log('Date boundaries, leap years, and UK offsets passed.');

const {chromium,webkit} = require('playwright');
const {createServer} = require('./serve.cjs');
(async()=>{
  fs.mkdirSync(path.join(__dirname,'../.preview-refresh'),{recursive:true});
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { await verifyBrowsers(`http://127.0.0.1:${server.address().port}/`); }
  finally {await new Promise(resolve => server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});

async function verifyBrowsers(base) {
  const engines = [[chromium, {channel:process.env.BROWSER_CHANNEL || 'msedge'}]];
  if (!process.argv.includes('--chromium-only')) engines.push([webkit, {executablePath:process.env.WEBKIT_EXECUTABLE_PATH}]);
  for (const [engine,options] of engines) {
    const browser = await engine.launch({headless:true,...options});
    try {
      const page = await browser.newPage({viewport:{width:1920,height:1080},timezoneId:'America/Los_Angeles'});
      const errors=[]; page.on('pageerror',error=>errors.push(error.message));
      await page.clock.install({time:new Date('2026-09-30T12:00:00Z')});
      await page.goto(base);
      await page.waitForFunction(()=>document.documentElement.classList.contains('entrance-complete'));
      assert.equal(await page.locator('.time-notes').count(),0,'Countdown sidebar removed from Home');
      assert.equal(await page.locator('script[src="time.js"],link[href="time.css"]').count(),0,'Home no longer loads the countdown code');
      const counting = page.locator('.small-things a[href="countdowns/"]');
      assert.equal((await counting.innerText()).replaceAll('\u2060',''),'counting');
      assert.match((await counting.locator('..').innerText()).replaceAll('\u2060',''),/counting down to things/);
      await counting.click();
      await page.waitForURL('**/countdowns/');
      await page.waitForFunction(()=>document.documentElement.classList.contains('entrance-complete'));
      assert.equal(await page.locator('h1').innerText(),'Countdowns');
      assert.equal(await page.locator('h1').evaluate(el=>getComputedStyle(el).textAlign),'left');
      assert.match(await page.locator('[data-event="tmua"] .event-logo').getAttribute('title'),/13:00 UK/);
      assert.equal(await page.locator('.countdown-date,.time-detail').count(),0,'Full dates are removed from the layout');
      await page.evaluate(()=>document.fonts.ready);
      assert.deepEqual(await page.locator('.countdown-square').first().evaluate(el=>[getComputedStyle(el).fontFamily.replaceAll('"',''),getComputedStyle(el).fontWeight]),['Space Grotesk, sans-serif','600']);
      assert.deepEqual(await page.locator('.time-label').first().evaluate(el=>[getComputedStyle(el).fontFamily.replaceAll('"',''),getComputedStyle(el).fontWeight]),['Space Grotesk, sans-serif','400']);
      assert.match(await page.locator('[data-exact-age]').innerText(),/^18\.\d{7}$/);
      assert.match(await page.locator('[data-gap-percent]').innerText(),/^\d+\.\d{5}$/);
      assert.equal(await page.locator('.pulse-picker,[name="countdown-pulse"]').count(),0,'Preview menu removed');
      await page.evaluate(()=>localStorage.setItem('countdown-pulse-preview','combined'));
      await page.reload();
      await page.waitForFunction(()=>document.documentElement.classList.contains('entrance-complete'));
      assert.equal(await page.locator('.time-notes').getAttribute('data-pulse'),'original','Old saved selection is ignored');
      const tmuaAt = epoch(config.events.find(event=>event.id==='tmua').at);
      const settleLayout = () => page.waitForFunction(()=>!document.documentElement.dataset.countdownChange);
      for (const [left,style] of [[10*day+1000,'original'],[10*day,'glow'],[5*day+1000,'glow'],[5*day,'ripple'],[day+1000,'ripple'],[day,'combined']]) {
        await page.clock.setSystemTime(new Date(tmuaAt-left));
        await page.clock.runFor(100);
        if (left === day) {
          await settleLayout();
          await page.clock.runFor(1000); // The 1 day digit has now rolled into hours.
        }
        assert.equal(await page.locator('.time-notes').getAttribute('data-pulse'),style);
        const pulse = page.locator('.is-next .countdown-pulse');
        const animation = {original:'none',glow:'countdown-glow',ripple:'countdown-ripple',combined:'heartbeat-ripple'};
        assert.equal(await pulse.evaluate(el=>getComputedStyle(el).animationName),animation[style]);
        assert.equal(await page.locator('.countdown-halo:visible').count(),style==='combined'?1:0,'Extra glow only appears for the combined option');
        if (style==='combined') assert.equal(await page.locator('.is-next .countdown-halo').evaluate(el=>getComputedStyle(el).animationName),'heartbeat-glow');
        assert.equal(await page.locator('.countdown-pulse:visible').count(),style==='original'?0:1,'Only the big countdown pulses within its thresholds');
      }
      // Cross each threshold by ticking forward, without a reload.
      for (const [days,before,after] of [[10,'original','glow'],[5,'glow','ripple'],[1,'ripple','combined']]) {
        await page.clock.setSystemTime(new Date(tmuaAt-days*day-1000));
        await page.clock.runFor(100);
        assert.equal(await page.locator('.time-notes').getAttribute('data-pulse'),before);
        await page.clock.runFor(1000);
        if (days === 1) await settleLayout();
        assert.equal(await page.locator('.time-notes').getAttribute('data-pulse'),after);
      }
      await page.clock.setSystemTime(new Date('2026-09-30T12:00:00Z'));
      await page.clock.runFor(100);
      assert.equal(await page.locator('.time-notes h2:visible > span').innerText(),'Next events');
      assert.equal(await page.locator('.event-logo img').count(),config.events.length);
      await page.locator('.event-logo img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
      assert.match(await page.locator('[data-event="tmua"] img').getAttribute('src'),/assets\/events\/tmua\.svg$/);
      assert.equal(await page.locator('.countdown-colon:visible').count(),3);
      assert.equal(await page.locator('.countdown-colon').first().getAttribute('aria-hidden'),'true');
      assert.equal(await page.locator('.countdown-colon').first().evaluate(el=>getComputedStyle(el).animationName),'none');
      const colonOpacity=await page.locator('.countdown-colon').first().evaluate(el=>getComputedStyle(el).opacity);
      await page.clock.runFor(250);
      assert.notEqual(await page.locator('.countdown-colon').first().evaluate(el=>getComputedStyle(el).opacity),colonOpacity,'Colons fade smoothly');
      assert.equal(await page.locator('[data-colon-toggle],.countdown-controls').count(),0);
      assert.equal(await page.locator('.countdown-event').count(),config.events.length);
      assert.equal(await page.locator('[data-event="oxford"] [data-days]').innerText(),'75');
      assert.equal(await page.locator('.countdown-clock:visible').count(),1);
      assert.equal(await page.locator('[data-event="tmua"] .countdown-clock').isVisible(),true);
      assert.equal(await page.locator('.is-next .countdown-frame').evaluate(el=>getComputedStyle(el).animationDuration),'3s');
      assert.equal(await page.locator('[data-event="bath"] .countdown-square').evaluate(el=>getComputedStyle(el,'::before').animationDuration),'5s');
      const trail = () => page.locator('.is-next .countdown-square').evaluate(el=>getComputedStyle(el,'::before').backgroundImage);
      const orbit = await trail();
      const age = await page.locator('[data-exact-age]').innerText();
      const gap = Number(await page.locator('[data-gap-percent]').innerText());
      await page.evaluate(()=>{
        window.progressWrites=0;
        window.progressObserver=new MutationObserver(records=>{window.progressWrites+=records.length;});
        window.progressObserver.observe(document.querySelector('.gap-horizon progress'),{attributeFilter:['value']});
      });
      await page.clock.runFor(4500);
      const writes=await page.evaluate(()=>{window.progressObserver.disconnect();return window.progressWrites;});
      assert.ok(writes>=1 && writes<=3, `Progress only repaints with its five-decimal number, got ${writes} updates`);
      const gapIncrement = Number(await page.locator('[data-gap-percent]').innerText())-gap;
      assert.ok(gapIncrement>0&&gapIncrement<=0.000021,'Five-decimal gap percentage advances over time');
      await page.clock.runFor(250);
      assert.notEqual(await trail(),orbit,'Red trail moves');
      await page.clock.runFor(3500);
      assert.notEqual(await page.locator('[data-exact-age]').innerText(),age,'Seven-decimal age updates');
      const clockSize=await page.locator('[data-event="tmua"] [data-hours]').evaluate(el=>getComputedStyle(el).fontSize);
      const sizes=[];
      // Isolate digit sizing from the enlargement in the last five days.
      for(const days of [1234,123,11,9,6]) {
        await page.clock.setSystemTime(new Date(epoch(config.events[0].at)-(days*86400+123)*1000));
        await page.clock.runFor(100);
        const fit=await page.locator('[data-event="tmua"]').evaluate(row=>{
          const number=row.querySelector('[data-days]'),box=number.parentElement;
          const rect=number.getBoundingClientRect(),frame=box.getBoundingClientRect();
          return {text:number.textContent,size:parseFloat(getComputedStyle(number).fontSize),clock:getComputedStyle(row.querySelector('[data-hours]')).fontSize,comfortable:rect.width<frame.width*.82&&rect.height<frame.height*.96};
        });
        assert.equal(fit.text,String(days));
        assert.ok(fit.comfortable,`${days} fits comfortably`);
        assert.equal(fit.clock,clockSize,'Clock units do not resize with day digits');
        sizes.push(fit.size);
      }
      assert.ok(sizes[0]<sizes[1]&&sizes[1]<sizes[2]&&sizes[2]<sizes[3]&&sizes[3]===sizes[4],'Day font adapts to digit count');
      await page.clock.setSystemTime(new Date('2026-09-30T12:00:00Z'));
      await page.clock.runFor(100);
      for (const width of [3440,2560,1920,1600,1401,1400,1399,1366,1200,1101,1100,1001,1000,999,900,851,850,768,600,390,360,320]) {
        await page.setViewportSize({width,height:1080});
        await page.locator('.time-notes').scrollIntoViewIfNeeded();
        await page.clock.runFor(100);
        const layout=await page.evaluate(()=>{
          const panel=document.querySelector('.time-notes').getBoundingClientRect();
          const heading=document.querySelector('h1').getBoundingClientRect();
          const boxes=[...document.querySelectorAll('.time-notes .time-value,.countdown-square,.countdown-clock,.event-logo img')].filter(el=>el.getClientRects().length).map(el=>el.getBoundingClientRect());
          const stats=document.querySelector('.time-stats').getBoundingClientRect();
          const next=document.querySelector('.countdown-event.is-next').getBoundingClientRect();
          const others=[...document.querySelectorAll('.countdown-event:not(.is-next)')].map(el=>el.getBoundingClientRect());
          const bath=document.querySelector('[data-event="bath"]').getBoundingClientRect();
          const brighton=document.querySelector('[data-event="brighton"]').getBoundingClientRect();
          const ironman=document.querySelector('[data-event="ironman"]').getBoundingClientRect();
          const oxford=document.querySelector('[data-event="oxford"]').getBoundingClientRect();
          const centre=document.documentElement.clientWidth/2;
          const art=document.querySelector('[data-event="tmua"] .event-logo').getBoundingClientRect();
          const image=document.querySelector('[data-event="tmua"] img').getBoundingClientRect();
          const values=document.querySelector('.is-next .countdown-values').getBoundingClientRect();
          const columnCentre=next.left+next.width/2;
          return {overflow:document.documentElement.scrollWidth>innerWidth,inside:boxes.every(box=>box.left>=0&&box.right<=innerWidth),separate:panel.top>=heading.bottom,centred:Math.abs(stats.left+stats.width/2-centre)<1,grid:others.every((box,i)=>box.top>=next.bottom&&others.slice(i+1).every(other=>box.right<=other.left+1||other.right<=box.left+1||box.bottom<=other.top+1||other.bottom<=box.top+1)),fillsPage:Math.abs(document.querySelector('.countdown-events').getBoundingClientRect().width-panel.width)<1,artContained:image.width>0&&image.height>0&&image.top>=art.top-1&&image.bottom<=art.bottom+1,artClear:((art.right+20<=values.left)||(art.bottom+20<=values.top))&&image.left>=art.left-1&&image.right<=art.right+1,clockCentred:innerWidth<1400||Math.abs(values.left+values.width/2-columnCentre)<1};
        });
        assert.deepEqual(layout,{overflow:false,inside:true,separate:true,centred:true,grid:true,fillsPage:true,artContained:true,artClear:true,clockCentred:true},`${engine.name()} ${width}`);
        if([1920,1001,900,390].includes(width)) await page.screenshot({path:path.join(__dirname,`../.preview-refresh/time-${engine.name()}-${width}.png`)});
      }
      await page.setViewportSize({width:1920,height:1080});
      await page.locator('.time-notes').scrollIntoViewIfNeeded();
      await page.waitForFunction(()=>!document.querySelector('.time-notes').classList.contains('is-paused'));
      await page.clock.setSystemTime(new Date('2026-10-13T11:59:58Z'));
      await page.clock.runFor(100);
      await page.waitForFunction(()=>document.querySelector('.is-next')?.dataset.unit === 'seconds');
      assert.equal(await page.locator('[data-event="tmua"] [data-seconds]').innerText(),'02');
      await page.clock.runFor(2100);
      await settleLayout();
      assert.equal(await page.locator('[data-event="tmua"] .countdown-clock').isVisible(),false);
      assert.equal(await page.locator('[data-event="tmua"] [data-day-label]').innerText(),'days since');
      assert.equal(await page.locator('.completed-events').isVisible(),true);
      assert.equal(await page.locator('.completed-events [data-event="tmua"] [data-days]').innerText(),'0');
      const completedStyle = await page.locator('[data-event="tmua"] .countdown-square').evaluate(el=>{
        const style=getComputedStyle(el,'::before');
        return {direction:style.animationDirection,duration:style.animationDuration,background:style.backgroundImage};
      });
      assert.equal(completedStyle.direction,'reverse');
      assert.equal(completedStyle.duration,'5s');
      assert.match(completedStyle.background,/75, 154, 112/,'Completed border is green');
      assert.equal(await page.locator('[data-event="oxford"] .countdown-clock').isVisible(),true);
      const oxfordSeconds = await page.locator('[data-event="oxford"] [data-seconds]').evaluate(el=>[Date.now(),Number(el.textContent)]);
      const untilOxford = remaining(oxfordSeconds[0],config.events.find(event=>event.id==='oxford').at);
      assert.ok((oxfordSeconds[1]-untilOxford.seconds+60)%60<=1,'A newly featured clock catches up before display');
      assert.equal(await page.locator('.time-notes').getAttribute('data-pulse'),'original','Effect resets for the next event');
      assert.ok(await page.evaluate(()=>document.querySelector('[data-event="oxford"]').getBoundingClientRect().bottom<=document.querySelector('[data-event="tmua"]').getBoundingClientRect().top),'New nearest event moves to the top');
      assert.equal(await page.locator('[data-event="oxford"] .countdown-frame').evaluate(el=>getComputedStyle(el).animationDuration),'3s');
      await page.clock.setSystemTime(new Date(tmuaAt+day));
      await page.clock.runFor(100);
      assert.equal(await page.locator('.completed-events [data-days]').innerText(),'1');
      assert.equal(await page.locator('.completed-events [data-day-label]').innerText(),'day since');
      await page.clock.setSystemTime(new Date(tmuaAt+4*day));
      await page.clock.runFor(100);
      assert.equal(await page.locator('.completed-events [data-days]').innerText(),'4');
      assert.equal(await page.locator('.completed-events [data-day-label]').innerText(),'days since');
      assert.equal(await page.locator('.completed-events .completed-event-name').innerText(),'TMUA');
      assert.equal(await page.locator('.completed-events time').innerText(),'13 Oct 2026');
      assert.ok((await page.locator('.completed-events .countdown-square').boundingBox()).width<=72,'Completed elapsed-day indicator stays compact');
      for (const width of [3440,1920,1400,1101,1001,768,390,320]) {
        await page.setViewportSize({width,height:1080});
        assert.ok(await page.locator('.time-notes').evaluate(panel=>{
          const visible=[...panel.querySelectorAll('.countdown-number,.event-logo,.event-logo img')].filter(el=>el.getClientRects().length);
          return document.documentElement.scrollWidth<=innerWidth && visible.every(el=>{
            const rect=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect();
            return rect.left>=parent.left-1&&rect.right<=parent.right+1&&rect.top>=parent.top-1&&rect.bottom<=parent.bottom+1;
          });
        }),`Current events and large wordmark fit at ${width}px`);
      }
      await page.setViewportSize({width:1920,height:1080});
      await page.locator('.time-notes').scrollIntoViewIfNeeded();
      await page.waitForFunction(()=>!document.querySelector('.time-notes').classList.contains('is-paused'));
      await page.clock.setSystemTime(new Date('2026-12-16T12:00:00Z'));
      await page.clock.runFor(100);
      assert.equal(await page.locator('.is-next').getAttribute('data-event'),'battersea-5k');
      assert.match(await page.locator('.is-next .event-logo').getAttribute('title'),/13 Feb 2027.*11:11 UK/);
      assert.match(await page.locator('[data-event="chase-the-moon"] .event-logo').getAttribute('title'),/24 Feb 2027.*19:04 UK/);
      const supporting = page.locator('.time-notes > .countdown-events > .countdown-event:not(.is-next)');
      for (const width of [320,390,600,601,768,850,851,1024,1100,1101,1920]) {
        await page.setViewportSize({width,height:1080});
        await page.clock.runFor(100);
        const rows = await supporting.evaluateAll(cards => {
          const counts = new Map();
          for (const card of cards) {
            const top = Math.round(card.getBoundingClientRect().top);
            counts.set(top, (counts.get(top) || 0) + 1);
          }
          return [...counts.values()];
        });
        assert.deepEqual(rows, width >= 851 ? [4] : [2,2], `Upcoming races at ${width}px`);
      }
      await page.clock.setSystemTime(new Date('2027-03-14T12:00:00Z'));
      await page.clock.runFor(100);
      const symbols = page.locator('.completed-events :is([data-event="battersea-5k"],[data-event="chase-the-moon"]) .event-logo img');
      assert.equal(await symbols.count(),2);
      assert.ok(await symbols.evaluateAll(images=>images.every(img=>img.height>=54 && img.width<=76 &&
        Math.abs(img.width / img.height - img.naturalWidth / img.naturalHeight)<.03)), 'Full badges fit in the archive');
      assert.equal(await page.locator('[data-event="bath"] [data-day-label]').innerText(),'days since');
      assert.equal(await page.locator('[data-event="brighton"] .countdown-clock').isVisible(),true);
      await page.clock.setSystemTime(new Date('2027-04-04T23:00:00Z'));
      await page.clock.runFor(100);
      assert.equal(await page.locator('.completed-events [data-event="brighton"] [data-days]').innerText(),'0');
      assert.equal(await page.locator('.is-next').getAttribute('data-event'),'ironman');
      assert.equal(await page.locator('.countdown-clock:visible').count(),1,'The provisional start includes the race time');
      assert.match(await page.locator('[data-event="ironman"] .event-logo').getAttribute('title'),/12 September 2027/);
      await page.clock.setSystemTime(new Date('2027-09-13T08:45:01Z'));
      await page.clock.runFor(100);
      assert.equal(await page.locator('.countdown-clock:visible').count(),0);
      assert.equal(await page.locator('.countdown-event.is-past').count(),config.events.length);
      assert.equal(await page.locator('.countdown-event.is-tbc').count(),0);
      assert.equal(await page.locator('.countdown-pulse:visible,.countdown-halo:visible').count(),0,'No effects when all dated events have started');
      await page.clock.setSystemTime(new Date('2026-09-30T12:00:00Z'));
      await page.clock.runFor(100);
      assert.equal(await page.locator('.completed-events').isVisible(),false,'Changing the clock back restores the upcoming section');
      await page.emulateMedia({reducedMotion:'reduce'});
      assert.equal(await page.locator('.is-next .countdown-frame').evaluate(el=>getComputedStyle(el).animationName),'none');
      assert.equal(await page.locator('.countdown-square').first().evaluate(el=>getComputedStyle(el,'::before').animationName),'none');
      assert.equal(await page.locator('.countdown-colon').first().evaluate(el=>getComputedStyle(el).animationName),'none');
      for (const [days,style] of [[9,'glow'],[4,'ripple'],[.5,'combined']]) {
        await page.clock.setSystemTime(new Date(tmuaAt-days*day));
        await page.clock.runFor(1100);
        assert.equal(await page.locator('.time-notes').getAttribute('data-pulse'),style);
        assert.equal(await page.locator('.is-next .countdown-pulse').evaluate(el=>getComputedStyle(el).animationName),'none','Reduced motion disables each pulse');
        assert.equal(await page.locator('.countdown-halo:visible').count(),0,'Reduced motion hides the extra glow');
      }
      await page.setViewportSize({width:390,height:360});
      await page.evaluate(()=>window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));
      await page.waitForFunction(()=>document.querySelector('.time-notes').classList.contains('is-paused'));
      await page.emulateMedia({reducedMotion:'no-preference'});
      assert.equal(await page.locator('.is-next .countdown-pulse').evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
      assert.equal(await page.locator('.is-next .countdown-halo').evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
      const frozen=await page.locator('[data-exact-age]').innerText();
      await page.clock.runFor(1100);
      assert.equal(await page.locator('[data-exact-age]').innerText(),frozen,'No age updates offscreen');
      await page.locator('.back-home').click();
      await page.waitForURL(/\/(?:home\/?|index\.html#home)$/);
      assert.equal(await page.locator('.time-notes').count(),0,'Home remains free of the countdown panel');
      assert.deepEqual(errors,[]);
      console.log(`${engine.name()}: responsive layout, ticking, next-event handover, reduced motion and offscreen pause passed.`);
    } finally {await browser.close();}
  }
}
