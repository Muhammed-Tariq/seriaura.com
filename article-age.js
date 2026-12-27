/* Compact publication details. Preferences change presentation, never source dates. */
(() => {
  const key='seriaura-article-age-v3';
  const defaults=Object.freeze({style:'ledger',months:0});
  const styles=Object.freeze([
    {id:'byline',name:'Byline',group:'compact',visibility:'Unboxed',description:'The live age clock and lightly separated publication details, without filled boxes.'},
    {id:'ledger',name:'Ledger',group:'compact',visibility:'Fine rules',description:'A small countdown followed by individual date, reading-time and article-class boxes.'},
    {id:'inset',name:'Inset',group:'compact',visibility:'Soft surface',description:'The same live countdown, paired with softly filled metadata boxes.'}
  ]);
  const validStyle=value=>styles.some(style=>style.id===value);
  function validate(value){return {style:validStyle(value?.style)?value.style:defaults.style,months:0};}
  function read(){try{return validate(JSON.parse(localStorage.getItem(key)));}catch(_){return {...defaults};}}
  let settings=read(),timer;
  // Count completed calendar months in UTC, including end-of-month anniversaries.
  function ageMonths(iso,now=new Date()){
    const date=new Date(iso);
    if(!iso||!Number.isFinite(date.getTime())||!Number.isFinite(now.getTime())||date>now)return null;
    let months=(now.getUTCFullYear()-date.getUTCFullYear())*12+now.getUTCMonth()-date.getUTCMonth();
    const day=Math.min(date.getUTCDate(),new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,0)).getUTCDate());
    const anniversary=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),day,date.getUTCHours(),date.getUTCMinutes(),date.getUTCSeconds(),date.getUTCMilliseconds()));
    if(now<anniversary)months--;
    return Math.max(0,months);
  }
  function ageAmount(months){const amount=months>=12?Math.floor(months/12):months,unit=months>=12?'year':'month';return amount+' '+unit+(amount===1?'':'s');}
  function elapsed(iso,now=Date.now()){
    const start=Date.parse(iso);if(!Number.isFinite(start)||!Number.isFinite(now)||start>now)return null;
    const seconds=Math.floor((now-start)/1000);
    return {days:Math.floor(seconds/86400),hours:Math.floor(seconds/3600)%24,minutes:Math.floor(seconds/60)%60,seconds:seconds%60};
  }

  const tracked=new Set();
  function alignPulse(note) {
    // Start every visible colon at the same point in the current wall second.
    note.style.setProperty('--age-phase',-(Date.now()%1000)+'ms');
  }
  const observer='IntersectionObserver' in window ? new IntersectionObserver(entries=>{
    for (const {target,isIntersecting} of entries) {
      target.classList.toggle('age-paused',!isIntersecting);
      if (isIntersecting) alignPulse(target);
    }
    tick(false);
  }) : null;
  const publishedDates=new Map();
  function updateCounter(note,roll=false){
    const value=elapsed(note.dataset.published);if(!value)return;
    for(const field of note.querySelectorAll('[data-age-unit]')){
      const unit=field.dataset.ageUnit,text=unit==='days'?String(value.days):String(value[unit]).padStart(2,'0');
      window.writeRollingNumber(field,text,roll);
    }
    const clockLabel=note.dataset.clockLabel;
    const label=value.days+' '+(value.days===1?'day':'days')+(clockLabel?'':' old');
    note.setAttribute('aria-label',(clockLabel||'Article age')+': '+label+', '+value.hours+' hours, '+value.minutes+' minutes and '+value.seconds+' seconds');
    note.style.setProperty('--age-digits',String(value.days).length);
    if(!clockLabel){
      const iso=note.dataset.published;
      if(!publishedDates.has(iso))publishedDates.set(iso,new Date(iso).toLocaleString('en-GB',{timeZone:'UTC'}));
      const label='Published '+publishedDates.get(iso)+' UTC; '+ageAmount(ageMonths(iso))+' ago.';
      if(note.title!==label)note.title=label;
    }
  }
  function tick(roll=true){
    clearTimeout(timer);
    if(document.hidden)return;
    let visible=false;
    for(const note of tracked){
      if(!note.isConnected){observer?.unobserve(note);tracked.delete(note);continue;}
      if(note.classList.contains('age-paused'))continue;
      visible=true;
      updateCounter(note,roll);
    }
    if(visible)timer=setTimeout(tick,1000-Date.now()%1000);
  }
  function create(style,months,published=null,{sample=false,clockLabel}={}){
    const note=document.createElement('span');note.className='article-age';note.dataset.ageStyle=validStyle(style)?style:defaults.style;
    if(!elapsed(published)){note.textContent=ageAmount(months)+' old';return note;}
    note.dataset.published=published;
    if(clockLabel){note.dataset.clockLabel=clockLabel;note.setAttribute('role','timer');}
    note.innerHTML='<span class="age-day-tile"><b data-age-unit="days"></b></span><span class="age-clock">'+['hours','minutes','seconds'].map(unit=>'<span class="age-clock-unit"><b data-age-unit="'+unit+'"></b></span>').join('')+'</span>';
    alignPulse(note);
    updateCounter(note);
    if(!sample){
      tracked.add(note);
      if(observer)observer.observe(note);
      else {clearTimeout(timer);timer=setTimeout(tick,1000-Date.now()%1000);}
    }
    return note;
  }
  function removeNote(note){if(!note)return;observer?.unobserve(note);tracked.delete(note);note.remove();}
  function formatMeta(meta){
    const date=meta.querySelector('time[datetime]');
    if(date&&Number.isFinite(Date.parse(date.getAttribute('datetime')))){
      date.dataset.fullDate ||= date.textContent;date.title=date.dataset.fullDate;
      date.textContent=new Date(date.getAttribute('datetime')).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
      date.setAttribute('aria-label',date.dataset.fullDate);
    }
    const reading=meta.querySelector('.reading-time');
    if(reading){reading.dataset.fullReading ||= reading.textContent;reading.title=reading.dataset.fullReading;reading.setAttribute('aria-label',reading.dataset.fullReading);reading.textContent=reading.dataset.fullReading.replace(/ min read$/,' min');}
  }
  function renderHome(){
    const choice=settings;
    for(const meta of document.querySelectorAll('.home-writings .blog-meta')){
      formatMeta(meta);
      meta.classList.add('writing-instrument');meta.dataset.ageStyle=choice.style;
    }
    window.dispatchEvent(new Event('readingartchange'));
  }
  function render(){
    renderHome();const header=document.querySelector('.post-header');if(!header)return;
    const meta=header.querySelector('.blog-meta');if(!meta)return;
    let context=header.querySelector('.post-context');
    if(!context){context=document.createElement('div');context.className='post-context';meta.before(context);context.append(meta);}
    removeNote(context.querySelector('.article-age'));formatMeta(meta);
    const choice=settings,published=meta.querySelector('time[datetime]')?.getAttribute('datetime'),months=ageMonths(published);
    context.dataset.ageStyle=choice.style;
    if(months!==null)context.append(create(choice.style,months,published));
  }
  function set(value){settings=validate({...settings,...value});let saved=true;try{localStorage.setItem(key,JSON.stringify(settings));}catch(_){saved=false;}render();window.dispatchEvent(new Event('articleagechange'));return saved;}
  window.ArticleAge={styles,defaults,get:()=>({...settings}),set,ageMonths,elapsed,create};
  document.addEventListener('writingschange',renderHome);
  window.addEventListener('storage',event=>{if(event.key===key||event.key===null){settings=read();render();window.dispatchEvent(new Event('articleagechange'));}});
  document.addEventListener('visibilitychange',()=>{
    document.documentElement.classList.toggle('age-document-hidden',document.hidden);
    if(!document.hidden)tracked.forEach(alignPulse);
    tick(false);
  });
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',render,{once:true});else render();
})();
