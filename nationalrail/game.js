import {createRailLayer} from './rail-layer.mjs';
import {prepareRouteNames,routeTitle} from './route-names.mjs';
import {configureTheme,buildRegions,regionMatches,regionMask} from './interface.mjs';
import {normalise,createMatcher,parseSave,SAVE_KEY} from './matching.mjs';

const $=id=>document.getElementById(id);
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let data,stations,lines,found=new Set(),matcher,map,overlay,tab='lines',selected=null,saveAvailable=true,notificationTimer,completionTimer;
const byId=new Map(),byLine=new Map();
let regions,shade,shadeRenderer,challenge;
const openRegions=new Set(),expandedLines=new Set();
const stationOrder=new Intl.Collator('en-GB');
let progressVersion=0;
const address=window.location;
if(['/nationalrail/','/nationalrail/index.html'].includes(address.pathname)){
 window.history.replaceState(window.history.state,'','/nationalrail'+address.search+address.hash);
}
function updateLineContents(panel,group){
 if(panel.dataset.version===String(progressVersion))return;
 const names=group.stationIds.filter(id=>found.has(id)).map(id=>byId.get(id).name).sort(stationOrder.compare);
 panel.textContent=names.join(' · ');
 const remaining=group.stationIds.length-names.length;
 if(remaining){const unknown=document.createElement('span');unknown.className='unnamed-count';unknown.textContent=(names.length?' · ':'')+remaining+' unnamed';panel.append(unknown);}
 panel.dataset.version=String(progressVersion);
}
function lineSection(row,group){
 const section=document.createElement('div');section.className='line-section';
 const header=document.createElement('div');header.className='line-header';
 const toggle=document.createElement('button');toggle.type='button';toggle.className='line-toggle';
 const panel=document.createElement('div');panel.className='line-stations';panel.id='stations-'+group.id;
 toggle.setAttribute('aria-controls',panel.id);
 let animation;
 function sync(animate){
  const open=expandedLines.has(group.id);
  toggle.setAttribute('aria-expanded',String(open));
  toggle.setAttribute('aria-label',(open?'Collapse ':'Expand ')+group.displayName+' stations');
  panel.inert=!open;
  if(!animate||reducedMotion.matches){
   animation?.cancel();
   panel.hidden=!open;
   if(open)updateLineContents(panel,group);
   return;
  }
  const from=panel.getBoundingClientRect().height;
  animation?.cancel();
  if(open){updateLineContents(panel,group);panel.hidden=false;}
  const to=open?panel.scrollHeight:0;
  animation=panel.animate([{height:from+'px'},{height:to+'px'}],{duration:135,easing:'ease-out'});
  animation.onfinish=()=>{panel.hidden=!open;};
 }
 toggle.onclick=()=>{if(expandedLines.has(group.id))expandedLines.delete(group.id);else expandedLines.add(group.id);sync(true);};
 sync(false);header.append(row,toggle);section.append(header,panel);return section;
}
configureTheme($('theme'));
$('appearance-button').addEventListener('click',()=>$('appearance-dialog').showModal());
const escapeHTML=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const displayTitle=name=>escapeHTML(name).replaceAll('[UNKNOWN]','<span class="unknown-name">[UNKNOWN]</span>');
const number=n=>n.toLocaleString('en-GB');
function notify(message,kind='info',duration=kind==='success'?1800:4500){
 clearTimeout(notificationTimer);
 const el=$('notification');el.classList.remove('toast-enter','toast-leave');
 el.textContent=message;el.dataset.kind=kind;el.hidden=false;
 if(!reducedMotion.matches){void el.offsetWidth;el.classList.add('toast-enter');}
 notificationTimer=setTimeout(()=>{
  if(reducedMotion.matches){el.hidden=true;return;}
  el.classList.replace('toast-enter','toast-leave');
  notificationTimer=setTimeout(()=>{el.hidden=true;},130);
 },duration);
}
function completed(message){clearTimeout(completionTimer);$('completion-message').textContent=message;$('completion-message').hidden=false;completionTimer=setTimeout(()=>$('completion-message').hidden=true,9000);}
function save(){try{localStorage.setItem(SAVE_KEY,JSON.stringify({version:1,found:[...found],updatedAt:new Date().toISOString()}));saveAvailable=true;$('save-status').hidden=true;}catch{saveAvailable=false;$('save-status').hidden=false;$('save-status').textContent='Saving unavailable — this session only';}}
// Route titles can mention stations outside their own membership. Refresh both
// sets of rows without searching all 525 lines on every successful guess.
const affectedGroups = new Map(), rows = new Map();
let groups, regionGroups;
function indexProgress() {
 regionGroups = [...regions.values()].sort((a,b)=>Number(!!a.parent)-Number(!!b.parent)||a.name.localeCompare(b.name));
 groups = [...lines, ...regionGroups];
 for (const group of groups) {
  const ids = new Set(group.stationIds);
  for (const part of group.titleParts || []) {
   if (typeof part !== 'string') for (const id of part.ids) ids.add(id);
  }
  for (const id of ids) {
   if (!affectedGroups.has(id)) affectedGroups.set(id, []);
   affectedGroups.get(id).push(group);
  }
 }
}
function refreshRow(group) {
 const row = rows.get(group);
 if (!row) return;
 const {count, displayName:name} = group, total = group.stationIds.length;
 const open = expandedLines.has(group.id);
 if (open) updateLineContents(row.closest('.line-section').querySelector('.line-stations'),group);
 if (group.titleParts) row.nextElementSibling.setAttribute('aria-label',(open?'Collapse ':'Expand ')+name+' stations');
 if (row.querySelector('.progress-name').textContent !== name) row.querySelector('.progress-name').innerHTML = displayTitle(name);
 row.dataset.count = count;
 row.classList.toggle('is-complete',count===total);
 row.querySelector('.progress-count').textContent = count+' / '+total;
 row.querySelector('.progress-fill').style.width = 100*count/total+'%';
 row.setAttribute('aria-label',name+' — '+count+' of '+total+' stations found. Show on map.');
}
function updateProgress(ids) {
 progressVersion++;
 const pct = 100*found.size/stations.length;
 $('total-found').textContent = number(found.size);
 $('total-count').textContent = number(stations.length);
 $('total-percent').textContent = pct.toFixed(1);
 $('overall-progress').value = pct;
 $('overall-progress').textContent = pct.toFixed(1)+'%';
 const affected = ids ? new Set(ids.flatMap(id=>affectedGroups.get(id))) : groups;
 let titleChanged = false;
 for (const group of affected) {
  const name = group.titleParts ? routeTitle(group,found) : group.name;
  if (name !== group.displayName) titleChanged = true;
  group.displayName = name;
  group.count = group.stationIds.reduce((n,id)=>n+found.has(id),0);
  refreshRow(group);
 }
 if (!rows.size || (titleChanged && $('progress-filter').value)) renderList();
 // The layer has already drawn the restored stations on its first tiles.
 if (progressVersion > 1) overlay.schedule(ids);
}
const boundaryRequests = new Map();
async function boundaryFor(name, file = data.boundaries?.[name] || 'regions.json') {
 if (!boundaryRequests.has(file)) boundaryRequests.set(file,getJSON('data/'+file));
 try {
  const result = await boundaryRequests.get(file);
  const feature = result.features ? result.features.find(f=>f.properties.name===name) : result;
  if (feature?.properties.name !== name) throw Error('Missing region boundary');
  return feature;
 } catch (error) {
  boundaryRequests.delete(file);
  if (file !== 'regions.json') return boundaryFor(name, 'regions.json');
  throw error;
 }
}
let shadeVersion=0;
async function setSelection(group){
 if(selected===group)return;
 for(const [item,pressed] of [[selected,false],[group,true]]){
  if(!item)continue;
  const row=rows.get(item);
  if(row){row.classList.toggle('is-selected',pressed);row.setAttribute('aria-pressed',String(pressed));}
 }
 selected=group;overlay?.schedule();
 const version=++shadeVersion,pane=map?.getPane('regionShade');
 if(!pane)return;
 if(shade){
  pane.style.opacity='0';
  if(!reducedMotion.matches)await new Promise(resolve=>setTimeout(resolve,135));
  if(version!==shadeVersion)return;
  shade.remove();shade=null;
 }
 if(!group?.id.startsWith('region:'))return;
 try{
  const feature=await boundaryFor(group.name);
  if(version!==shadeVersion)return;
  shade=regionMask(map,feature,shadeRenderer);
  pane.getBoundingClientRect();
  pane.style.opacity='1';
 }catch{if(selected===group)notify('Could not load the region boundary. Select it again to retry.');}
}
function progressRow(group) {
 if (rows.has(group)) {
  const row = rows.get(group);
  return group.titleParts ? row.closest('.line-section') : row;
 }
 const row = document.createElement('button');
 row.type = 'button';
 row.className = 'progress-row' + (selected===group?' is-selected':'');
 row.style.setProperty('--line-color',group.color);
 row.dataset.group = group.id;
 row.setAttribute('aria-pressed',String(selected===group));
 row.innerHTML = '<span class="line-dot" aria-hidden="true"></span><span class="progress-name"></span><span class="progress-count"></span><span class="progress-track"><span class="progress-fill" style="display:block"></span></span>';
 row.onclick = () => {
  setSelection(selected===group?null:group);
  if (selected) {
   group.extent ??= L.latLngBounds(group.stationIds.map(id=>byId.get(id)).map(s=>[s.lat,s.lon]));
   map.flyToBounds(group.extent,{padding:[40,90],maxZoom:13,animate:!reducedMotion.matches,duration:.9});
  }
  if (innerWidth<=700) toggleSidebar(false);
 };
 rows.set(group,row);
 const element = group.titleParts ? lineSection(row,group) : row;
 refreshRow(group);
 return element;
}
function renderList() {
 if (!groups) return;
 const filter = $('progress-filter').value.trim().toLowerCase();
 const list = document.createDocumentFragment(), containers = new Map();
 let heading = '';
 const category = tab==='lines' ? lines : regionGroups;
 for (const g of category) {
  const isParent = g.name==='England' && tab==='regions';
  const matches = !filter || (g.displayName+' '+g.network+' '+(g.parent||'')).toLowerCase().includes(filter);
  if (!matches && !(isParent && category.some(child=>child.parent===g.name && child.name.toLowerCase().includes(filter)))) continue;
  const parent = containers.get(g.parent)||list;
  if (tab==='lines' && heading!==g.network) {
   heading = g.network;
   const title = document.createElement('h2');
   title.className = 'progress-group-heading';
   title.textContent = heading;
   list.append(title);
  }
  parent.append(progressRow(g));
  if (isParent) {
   const details = document.createElement('details');
   details.className = 'region-children';
   details.open = !!filter || openRegions.has(g.name);
   details.addEventListener('toggle',()=>{
    if (!filter && details.isConnected) {
     if(details.open) openRegions.add(g.name);
     else openRegions.delete(g.name);
    }
   });
   const summary = document.createElement('summary');
   summary.textContent = 'English regions';
   details.append(summary);
   containers.set(g.name,details);
   parent.append(details);
  }
 }
 if (!list.childElementCount) {
  const p = document.createElement('p');
  p.className = 'empty-state';
  p.textContent = 'No matching '+(tab==='lines'?'lines':'regions')+'.';
  list.append(p);
 }
 $('progress-list').replaceChildren(list);
}
function setTab(next){tab=next;setSelection(null);for(const type of ['lines','regions']){const b=$(type+'-tab');b.setAttribute('aria-selected',String(type===next));b.tabIndex=type===next?0:-1;}$('progress-list').setAttribute('aria-labelledby',next+'-tab');$('progress-filter').placeholder=next==='lines'?'Find a line.':'Find a region.';$('progress-filter').value='';renderList();}
function toggleSidebar(open){$('sidebar').classList.toggle('is-open',open);$('toggle-progress').setAttribute('aria-expanded',String(open));}
function accept(ids,kind){const all=ids.map(id=>byId.get(id)),fresh=all.filter(s=>!found.has(s.id));$('station-input').value='';$('station-input').focus({preventScroll:true});if(!fresh.length){notify(`${all.map(s=>s.name).join(', ')} — already found.`);return;}
 const touched=new Set(fresh.flatMap(s=>s.lines));
 for(const s of fresh)found.add(s.id);
 save();updateProgress(fresh.map(s=>s.id));
 const won=[...touched].map(id=>byLine.get(id)).filter(l=>l.id!=='unassigned'&&l.count===l.stationIds.length);
 const names=fresh.map(s=>s.name).join(', ');notify(`${names}${kind==='fuzzy'?' — typo accepted':''}. ${fresh.length>1?fresh.length+' stations found.':'Found!'}`,'success');
 if(won.length)completed(`${won.map(l=>routeTitle(l,found)).join(' · ')} complete! All stations in the loaded line inventory found.`);
 if(found.size===stations.length)completed('Every station in this dataset found. A remarkable railway memory!');
 const s=fresh[0];stopArrival();map.stop();armArrival(s);map.flyTo([s.lat,s.lon],Math.max(12,Math.min(map.getZoom(),15)),{duration:reducedMotion.matches?0:.55,animate:!reducedMotion.matches});
}
let arrivalHandler,arrivalMarker,arrivalTimer;
function stopArrival(){
 if(arrivalHandler)map.off('moveend',arrivalHandler);
 arrivalHandler=null;clearTimeout(arrivalTimer);arrivalMarker?.remove();arrivalMarker=null;
}
function armArrival(s){
 if(reducedMotion.matches)return;
 arrivalHandler=()=>{
  if(!map.getBounds().contains([s.lat,s.lon]))return;
  stopArrival();
  arrivalMarker=L.marker([s.lat,s.lon],{interactive:false,keyboard:false,icon:L.divIcon({className:'arrival-marker',html:'<i></i>',iconSize:[32,32],iconAnchor:[16,16]})}).addTo(map);
  arrivalTimer=setTimeout(stopArrival,480);
 };
 map.on('moveend',arrivalHandler);
 arrivalTimer=setTimeout(arrivalHandler,650);
}
function clearChallenge(){
 challenge=null;$('cancel-location').hidden=true;const field=$('station-input');field.placeholder='Name a station.';field.setAttribute('aria-label','Station name');
 $('input-hint').textContent='';$('input-hint').hidden=true;
}
// Districts distinguish the remaining identical names within a single region.
const districtByStation={
 'osm:node:308477670':'Manchester','osm:node:5398592880':'Westmorland and Furness',
 'osm:node:9561021168':'East Devon','osm:node:12920314580':'Mid Devon',
 'osm:node:11037354553':'Dorset','osm:node:13568075899':'Swindon'
};
const questions={
 region:['Which region is this station in?','Enter the region.'],
 name:['What is the full station name, including its qualifier?','Enter the full station name.'],
 district:['Which local authority district is this station in?','Enter the district.']
};
function ask(candidates,stage,kind){
 challenge={candidates,stage,kind};$('cancel-location').hidden=false;
 const [prompt,placeholder]=questions[stage];
 const field=$('station-input');field.value='';field.placeholder=placeholder;
 $('input-hint').hidden=false;field.setAttribute('aria-label',prompt);$('input-hint').textContent=prompt+' · Esc to cancel';
 $('notification').hidden=true;
}
function guess(event){
 event.preventDefault();if(!matcher)return;
 const field=$('station-input'),input=field.value;
 if(challenge){
  const {stage,candidates,kind}=challenge;
  const answer=normalise(input);
  const matches=candidates.filter(s=>{
    if(stage==='region')return regionMatches(s.region,input);
    if(stage==='district')return normalise(districtByStation[s.id]||'')===answer&&answer.length>0;
    return normalise(s.name)===answer;
  });
  if(!matches.length){notify('That answer does not match. Try again.');field.select();return;}
  if(matches.length>1){
    const sameName=matches.every(s=>normalise(s.name)===normalise(matches[0].name));
    ask(matches,sameName?'district':'name',kind);return;
  }
  clearChallenge();accept([matches[0].id],kind);return;
 }
 const result=matcher(input);if(result.kind==='empty')return;
 if(!result.ids.length){notify('No match yet. Try a station name.');field.select();return;}
 if(result.ids.length>1){ask(result.ids.map(id=>byId.get(id)),'region',result.kind);return;}
 accept(result.ids,result.kind);
}
async function getJSON(url){const r=await fetch(url);if(!r.ok)throw Error(`Could not load ${url} (${r.status})`);return r.json();}
function showCoverage(orr) {
 $('coverage-summary').textContent=`${number(stations.length)} stations in this snapshot. All ${number(orr.expected)} stations in the ORR ${orr.asOf} inventory are represented. Full UK coverage, heritage coverage and service assignments remain under audit. See the detailed report for missing or unverified records.`;
}
async function start(){try{
 if(!window.L)throw Error('The map library could not load.');
 map=L.map('map',{maxBounds:[[46,-15],[64,9]],maxBoundsViscosity:1,zoomControl:true,minZoom:4,maxZoom:18,zoomSnap:.25,preferCanvas:true,zoomAnimation:!reducedMotion.matches,fadeAnimation:!reducedMotion.matches,attributionControl:true});map.fitBounds([[49.85,-8.25],[59.5,1.8]],{padding:[20,25]});
 map.createPane('regionShade').style.cssText='z-index:455;pointer-events:none';shadeRenderer=L.svg({pane:'regionShade'});
 map.createPane('geography');map.getPane('geography').style.zIndex=150;
 map.attributionControl.addAttribution('Railway data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>');
 getJSON('data/basemap.json').then(base=>L.geoJSON(base,{pane:'geography',renderer:L.canvas({pane:'geography'}),interactive:false,attribution:'Geography: <a href="https://www.naturalearthdata.com/">Natural Earth</a>',style:f=>f.properties.kind==='land'?{color:'#c4d1e7',weight:.7,fillColor:'#dce5f5',fillOpacity:1}:f.properties.kind==='river'?{color:'#b3c7e7',weight:1,opacity:.8}:{color:'#bdcee8',weight:.5,fillColor:'#c3d3ec',fillOpacity:1}}).addTo(map)).catch(()=>{});
 
const CARTO_KEY = 'cb1_59o7_1_3b3169b0f692de61e95efeb4';

const tiles = L.tileLayer(
  `https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}.png?key=${CARTO_KEY}`,
  {
    noWrap:true,
    subdomains: 'abcd',
    maxZoom: 19,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · ' +
      '© <a href="https://carto.com/attributions">CARTO</a>'
  }
).addTo(map);

 let tileErrors = 0;
 tiles.on('tileerror',()=>{
  if (++tileErrors !== 4) return;
  map.removeLayer(tiles);
  // A slow tile request must not overwrite a save warning or guess result.
  if ($('notification').hidden) notify('Using the local coastline map. Railway data and guesses still work.', 'info',8000);
 });
 const requested = $('network-preload').href;
 data = await getJSON(requested).catch(error=>{
  if (!requested.endsWith('/play.json')) throw error;
  return getJSON('data/network.json');
 });
 stations = data.stations;
 lines = data.lines.sort((a,b)=>a.network==='Transport for London'&&b.network!=='Transport for London'?-1:b.network==='Transport for London'&&a.network!=='Transport for London'?1:a.network.localeCompare(b.network)||a.name.localeCompare(b.name));
 regions = buildRegions(stations);
 for (const s of stations) byId.set(s.id,s);
 for (const line of lines) {
  byLine.set(line.id,line);
  line.members = new Set(line.stationIds);
 }
 if (!data.boundaries) prepareRouteNames(stations,lines);
 indexProgress();
 let restored;
 try { restored = parseSave(localStorage.getItem(SAVE_KEY),byId); }
 catch { restored = {found:[],rejected:false}; saveAvailable = false; }
 $('save-status').hidden = saveAvailable;
 found = new Set(restored.found);
 if (restored.rejected) notify('Saved progress could not be read. Your old save has not been overwritten.', 'info',10000);
 overlay = createRailLayer(map,stations,byLine,()=>({found,selected}));
 const tracks = overlay.loadTracks(!!data.boundaries);
 matcher = createMatcher(stations);
 updateProgress();
 $('station-input').disabled = false;
 $('guess-submit').disabled = false;
 // Station guessing is ready while the worker draws the initial track tiles.
 await tracks;
 $('map-loading').hidden = true;
 document.documentElement.dataset.railReady = 'true';
 if (data.orr) showCoverage(data.orr);
 }catch(error){console.error(error);$('map-loading').hidden=true;const box=$('map-error');box.hidden=false;box.textContent='The railway map could not finish loading. ';const retry=document.createElement('button');retry.textContent='Try again';retry.addEventListener('click',()=>location.reload());box.append(retry);}}

$('cancel-location').onclick=()=>{clearChallenge();$('station-input').value='';$('notification').hidden=true;$('station-input').focus();};
$('guess-form').addEventListener('submit',guess);
$('progress-filter').addEventListener('input',renderList);
for(const t of ['lines','regions']){$(t+'-tab').addEventListener('click',()=>setTab(t));$(t+'-tab').addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?'lines':e.key==='End'?'regions':tab==='lines'?'regions':'lines';setTab(next);$(next+'-tab').focus();}});}
$('toggle-progress').addEventListener('click',()=>toggleSidebar(!$('sidebar').classList.contains('is-open')));
$('fit-map').addEventListener('click',()=>{setSelection(null);map?.flyToBounds([[49.85,-8.25],[59.5,1.8]],{padding:[20,25],animate:!reducedMotion.matches});toggleSidebar(false);});
$('help-button').addEventListener('click',()=>{
 $('help-dialog').showModal();
 if (data && !data.orr) getJSON('data/coverage.json').then(report=>{
  data.orr=report.checks.orr;
  showCoverage(data.orr);
 }).catch(()=>{});
});
$('reset-button').addEventListener('click',()=>$('reset-dialog').showModal());
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
$('confirm-reset').addEventListener('click',()=>{if(!data)return;stopArrival();clearChallenge();found.clear();save();updateProgress();$('reset-dialog').close();$('completion-message').hidden=true;notify('Progress reset. A fresh railway awaits.');$('station-input').focus();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(challenge){clearChallenge();$('station-input').value='';$('notification').hidden=true;return;}toggleSidebar(false);setSelection(null);}if(e.key==='/'&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)&&!document.querySelector('dialog[open]')){e.preventDefault();$('station-input').focus();}});
window.addEventListener('storage',e=>{if(e.key!==SAVE_KEY||!data)return;const state=parseSave(e.newValue,byId);if(!state.rejected){found=new Set(state.found);updateProgress();}});
start();
