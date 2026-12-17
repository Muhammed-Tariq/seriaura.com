const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const cheerio=require('cheerio'),{Text}=require('domhandler');
const {countdownEffect}=require('../time.js');
const context={window:{}};vm.runInNewContext(fs.readFileSync('content.js','utf8'),context);
const config=context.window.siteContent.time;
for(const event of config.events.filter(event=>event.effects)){
  const {glow,ripple,combined}=event.effects,day=86400000;
  for(const [remaining,effect] of [[glow*day+1,'original'],[glow*day,'glow'],[ripple*day,'ripple'],[combined*day,'combined'],[0,'original']])assert.equal(countdownEffect(remaining,event.effects),effect,event.id);
}
const $=cheerio.load(fs.readFileSync('countdowns/index.html','utf8')),cache=new WeakMap();
function wrap(node){
  if(!node)return null;if(cache.has(node))return cache.get(node);
  const el={node,style:{setProperty(){}},addEventListener(){},pause(){},
    get className(){return $(node).attr('class')||'';},set className(value){$(node).attr('class',value);},
    get textContent(){return $(node).text();},set textContent(value){$(node).text(value);},
    get innerHTML(){return $(node).html();},set innerHTML(value){$(node).html(value);},
    get hidden(){return $(node).attr('hidden')!==undefined;},set hidden(value){if(value)$(node).attr('hidden','');else $(node).removeAttr('hidden');},
    get children(){return $(node).children().toArray().map(wrap);},get parentElement(){return wrap(node.parent);},
    querySelector:s=>wrap($(node).find(s)[0]),querySelectorAll:s=>$(node).find(s).toArray().map(wrap),
    getAttribute:key=>$(node).attr(key)??null,setAttribute:(key,value)=>$(node).attr(key,String(value)),
    append:(...items)=>items.forEach(item=>$(node).append(item.node)),prepend:item=>$(node).prepend(item.node),
    insertBefore:(item,before)=>before?$(before.node).before(item.node):$(node).append(item.node),
    replaceWith:item=>$(node).replaceWith(item.node),remove:()=>$(node).remove(),
    classList:{add:name=>$(node).addClass(name),remove:name=>$(node).removeClass(name),toggle:(name,on)=>$(node).toggleClass(name,on)},
    dataset:new Proxy({},{get:(_,key)=>$(node).attr('data-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())),set:(_,key,value)=>{$(node).attr('data-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),String(value));return true;}})
  };
  for(const key of ['src','poster','value','href'])Object.defineProperty(el,key,{get:()=>$(node).attr(key),set:value=>$(node).attr(key,String(value))});
  cache.set(node,el);return el;
}
const listeners={};
const doc={hidden:false,documentElement:{clientWidth:390},currentScript:{src:'http://localhost/time.js'},querySelector:s=>wrap($(s)[0]),createElement:tag=>wrap($('<'+tag+'>')[0]),createTextNode:value=>wrap(new Text(value)),addEventListener:(name,fn)=>{listeners[name]=fn;}};
const win={siteContent:{time:config},location:{search:''},addEventListener(){},setTimeout(){}};
let now=Date.parse('2026-11-13T12:00:00Z');
class TestDate extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
new Function('document','window','navigator','matchMedia','IntersectionObserver','requestAnimationFrame','cancelAnimationFrame','performance','Date','clearTimeout',fs.readFileSync('rolling-number.js','utf8')+'\n'+fs.readFileSync('time.js','utf8'))(doc,win,{},()=>({matches:true,addEventListener(){}}),class{observe(){}disconnect(){}},()=>0,()=>{},{now:()=>0},TestDate,()=>{});
const current=()=>$('.is-next').attr('data-event');
now=Date.parse('2026-12-14T11:59:59Z');listeners.visibilitychange();
assert.equal(current(),'oxford');assert.equal($('.is-next [data-seconds]').text(),'01');
assert.match($('.is-next video.event-film').attr('poster'),/oxford-interview-wide-poster\.webp$/);
const at = instant => {now = instant; listeners.visibilitychange();};
const elapsed = () => $('.is-next .countdown-clock b').toArray().map(el => $(el).text()).join(':');
for (const [id, start, finish, last, next, poster] of [
  ['oxford','2026-12-14T12:00Z','2026-12-15T10:05Z','22:04:59','battersea-5k','battersea-5k'],
  ['battersea-5k','2027-02-13T11:11Z','2027-02-13T11:31Z','00:19:59','chase-the-moon','chase-the-moon'],
  ['chase-the-moon','2027-02-24T19:04Z','2027-02-24T19:44Z','00:39:59','bath','bath-half'],
  ['bath','2027-03-14T10:30Z','2027-03-14T12:00Z','01:29:59','brighton','brighton-marathon'],
  ['brighton','2027-04-04T08:45Z','2027-04-04T11:45Z','02:59:59','ironman','ironman-france'],
  ['ironman','2027-09-12T05:30Z','2027-09-12T16:30Z','10:59:59',undefined]
]) {
  const event = config.events.find(event => event.id === id);
  at(Date.parse(start) - 86401000);
  assert.equal(current(),id);
  assert.equal($('.is-next .event-logo').attr('href'),event.href);
  assert.ok(fs.existsSync(event.logo),event.logo);
  const {framing, ...files} = event.film;
  for (const file of Object.values(files)) assert.ok(fs.existsSync(file),file);
  if (framing) {
    assert.equal(framing[0][0],0);
    framing.forEach(([start, position], i) => {
      if (i) assert.ok(start>framing[i-1][0]);
      assert.match(position,/^\d+% \d+%$/);
    });
  }
  assert.equal($('.event-first').length,0);
  assert.equal($('.next-event-title span').first().text(),'Next events');
  at(Date.parse(start) - 86400000);
  assert.equal($('.event-first').length,1);
  assert.equal($('.next-event-title span').first().text(),'Next event');
  at(Date.parse(start));
  assert.equal(current(),id);
  assert.equal($('.event-first.in-progress.is-focusing .elapsed-time:not([hidden]) .elapsed-prefix').text(),'T+');
  assert.equal($('.is-next [data-days]').text(),'0');
  assert.equal($('.is-next [data-day-label]').text(),'seconds');
  assert.equal(elapsed(),'00:00:00');
  at(Date.parse(finish) - 1);
  assert.equal(current(),id);
  assert.equal(elapsed(),last);
  assert.equal($('.is-next [data-days]').text(),'0');
  assert.equal($('.completed-events [data-event='+id+']').length,0);
  assert.equal($('video.event-film').length,1);
  at(Date.parse(finish));
  assert.equal($('.completed-events [data-event='+id+']').length,1);
  assert.equal($('.in-progress').length,0);
  assert.equal($('.is-focusing').length,0);
  assert.equal(current(),next);
  assert.equal($('video.event-film').length,poster ? 1 : 0);
  if (poster) assert.ok($('.is-next video').attr('poster').endsWith(poster+'-poster.webp'));
}
assert.equal($('.completed-events .countdown-event').length,config.events.length);
console.log('Passed event effects, 24-hour priority, T+ windows, film handovers and archive.');
