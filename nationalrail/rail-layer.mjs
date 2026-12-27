// Each railway tile uses the same origin, size and animated Leaflet grid as the basemap.
const NS = 'http://www.w3.org/2000/svg';
const cells = 256;
function index(items) {
  const buckets = new Map();
  for (const item of items) {
    for (let y = Math.floor(item.bounds[1]*cells); y <= Math.floor(item.bounds[3]*cells); y++) {
      for (let x = Math.floor(item.bounds[0]*cells); x <= Math.floor(item.bounds[2]*cells); x++) {
        const key = y*cells+x;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(item);
      }
    }
  }
  return (left, top, right, bottom) => {
    const visible = new Set();
    for (let y=Math.floor(top*cells); y<=Math.floor(bottom*cells); y++) {
      for (let x=Math.floor(left*cells); x<=Math.floor(right*cells); x++) {
        for(const item of buckets.get(y*cells+x)||[]) {
          const [w,n,e,s]=item.bounds;
          if(e>=left && w<=right && s>=top && n<=bottom) visible.add(item);
        }
      }
    }
    return visible;
  };
}
function svg(tag, attrs) {
  const node=document.createElementNS(NS,tag);
  for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
  return node;
}
// Keep projection and path formatting out of input and zoom handlers. If a
// browser blocks workers, use the same renderer on the page.
async function trackSource(init) {
  let worker, local, next = 0;
  const pending = new Map();
  const fallback = () => local ??= import('./tracks.mjs').then(m => m.loadRenderer(init));
  function request(message) {
    return new Promise((resolve, reject) => {
      const id = ++next;
      pending.set(id, {resolve, reject});
      worker.postMessage({id, ...message});
    });
  }
  try {
    worker = new Worker(new URL('./track-worker.mjs', import.meta.url), {type:'module'});
    worker.onmessage = ({data:{id, batches, error}}) => {
      const job = pending.get(id);
      pending.delete(id);
      if (error) job.reject(Error(error));
      else job.resolve(batches);
    };
    worker.onerror = event => {
      event.preventDefault();
      worker.terminate();
      worker = null;
      for (const job of pending.values()) job.reject(Error(event.message));
      pending.clear();
    };
    await request({init});
  } catch (error) {
    if (worker) {
      worker.terminate();
      throw error;
    }
    return fallback();
  }
  return async tile => {
    if (worker) {
      try { return await request({tile}); }
      catch (error) { if (worker) throw error; }
    }
    return (await fallback())(tile);
  };
}

export function createRailLayer(map, stations, byLine, state) {
  const positions = new Map();
  const stops = index(stations.map(s => {
    const p = map.project([s.lat,s.lon],0).divideBy(256);
    positions.set(s.id, p);
    return {s,p,bounds:[p.x,p.y,p.x,p.y]};
  }));
  const layer = L.gridLayer({noWrap:true,updateWhenZooming:true,updateWhenIdle:true,
    keepBuffer:2,pane:'overlayPane',bounds:[[49,-9],[61,3]],className:'rail-grid'});
  const tileCoords = new WeakMap(), cache = new Map();
  let render, cacheSize = 0;
  function activeLine() {
    const {selected} = state();
    return selected && !selected.id.startsWith('region:') ? selected : null;
  }
  async function paintTracks(tile, coords) {
    const {x,y,z} = coords, selected = activeLine();
    const line = selected && {id:selected.id, color:selected.color};
    const key = z + '/' + x + '/' + y + '/' + (line?.id ?? '');
    coords.key = key;
    const cached = cache.get(key);
    if (cached) {
      cache.delete(key);
      cache.set(key, cached);
      tile.firstChild.replaceWith(cached.group.cloneNode(true));
      return;
    }
    const batches = await render({x,y,z,line});
    // The player may already have zoomed or switched lines during this job.
    if (!tile.isConnected || coords.key !== key) return;
    const group = svg('g',{});
    let size = 0;
    for (const {colour,opacity,width,d} of batches) {
      size += d.length;
      group.append(svg('path',{d,fill:'none',stroke:colour,'stroke-opacity':opacity,'stroke-width':width,
        'stroke-linejoin':'round','stroke-linecap':'round','vector-effect':'non-scaling-stroke'}));
    }
    tile.firstChild.replaceWith(group);
    if (!cache.has(key) && size <= 4000000) {
      cache.set(key,{group:group.cloneNode(true),size});
      cacheSize += size;
      while (cacheSize > 4000000 || cache.size > 128) {
        const oldest = cache.keys().next().value;
        cacheSize -= cache.get(oldest).size;
        cache.delete(oldest);
      }
    }
  }
  layer.createTile = ({x,y,z}, done) => {
    const tile = svg('svg',{width:256,height:256,viewBox:'0 0 256 256','aria-hidden':'true'});
    const coords = {x,y,z};
    tileCoords.set(tile,coords);
    tile.append(svg('g',{}));
    paintStops(tile,coords);
    const job = render ? paintTracks(tile,coords) : Promise.resolve();
    job.then(() => { if (tile.isConnected) done(null,tile); }, error => done(error,tile));
    return tile;
  };
  function paintStops(tile,{x,y,z}){
    const {found,selected}=state();
    const group=svg('g',{class:'station-layer'});
    const scale=256*2**z,left=x*256,top=y*256;
    const pad=z>=11?256:12;
    const candidates=stops((left-pad)/scale,(top-pad)/scale,(left+256+pad)/scale,(top+256+pad)/scale);
    const dots=new Map(),labels=[];
    for(const {s,p} of candidates){
      const px=p.x*scale-left,py=p.y*scale-top,known=found.has(s.id);
      if(known&&z>=11)labels.push({s,px,py});
      if(px < -12 || px>268 || py < -12 || py>268)continue;
      const key=(known?'found':'unknown')+(selected&&!selected.members.has(s.id)?' dim':'');
      if(!dots.has(key))dots.set(key,[]);
      dots.get(key).push('M'+px.toFixed(2)+' '+py.toFixed(2)+'h.001');
    }
    // Each tile level supplies its inverse scale to keep these diameters in screen pixels.
    for(const [cls,paths] of dots){
      const diameter=cls.startsWith('found')?7:5;
      const marks=svg('g',{class:'rail-stop '+cls});
      const common={d:paths.join(''),fill:'none','stroke-linecap':'round'};
      marks.append(svg('path',{...common,class:'rim',style:'stroke-width:calc('+ (diameter+1) +'px * var(--rail-inverse,1))'}));
      marks.append(svg('path',{...common,class:'centre',style:'stroke-width:calc('+ (diameter-1) +'px * var(--rail-inverse,1))'}));
      group.append(marks);
    }
    const occupied=[];
    const isOtherLine=s=>!!selected&&!selected.id.startsWith('region:')&&!selected.members.has(s.id);
    labels.sort((a,b)=>Number(isOtherLine(a.s))-Number(isOtherLine(b.s))||a.s.id.localeCompare(b.s.id));
    for(const {s,px,py} of labels){
      const width=s.name.length*7.5+4;
      const positions=[[8,4],[-width-8,4],[8,-10],[8,19]];
      let box,position;
      for(const [dx,dy] of positions){
        const candidate=[px+dx,py+dy-13,px+dx+width,py+dy+4];
        if(occupied.some(b=>b[0]<candidate[2]&&b[2]>candidate[0]&&b[1]<candidate[3]&&b[3]>candidate[1]))continue;
        box=candidate;position=[dx,dy];break;
      }
      if(!box)continue;
      occupied.push(box);
      if(box[2]<0||box[0]>256||box[3]<0||box[1]>256)continue;
      const anchor=svg('g',{transform:'translate('+px+' '+py+')'});
      const label=svg('text',{x:position[0],y:position[1],class:isOtherLine(s)?'rail-label is-muted':'rail-label'});label.textContent=s.name;anchor.append(label);group.append(anchor);
    }
    const old=tile.querySelector('.station-layer');
    if(old)old.replaceWith(group);else tile.append(group);
  }
  const tiles = () => layer.getContainer().querySelectorAll('svg.leaflet-tile');
  layer.loadTracks = async packed => {
    const colors = new Map(Array.from(byLine, ([id, line]) => [id, line.color]));
    render = await trackSource({packed, colors});
    await Promise.all(Array.from(tiles(), tile => paintTracks(tile, tileCoords.get(tile))));
  };
  let frame = 0, lastLine = null, allStops = false;
  const changed = new Set();
  layer.schedule = ids => {
    if (!ids) allStops = true;
    else for (const id of ids) changed.add(positions.get(id));
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const line = activeLine();
      const current = tiles();
      // Leaflet rounds tile zoom during a flight. Once a line is selected or
      // cleared at rest, use the exact fractional zoom for offsets and labels.
      if (line !== lastLine && !zooming && current.length && tileCoords.get(current[0]).z !== map.getZoom()) {
        layer.redraw();
      } else for (const tile of current) {
        const coords = tileCoords.get(tile);
        if (render && lastLine !== line) paintTracks(tile,coords).catch(error => layer.fire('tileerror',{tile,error}));
        if (allStops) paintStops(tile,coords);
        else {
          const {x,y,z} = coords, scale = 256 * 2 ** z, pad = z >= 11 ? 256 : 12;
          for (const p of changed) {
            if (Math.abs(p.x * scale - x * 256 - 128) > 128 + pad ||
                Math.abs(p.y * scale - y * 256 - 128) > 128 + pad) continue;
            paintStops(tile,coords);
            break;
          }
        }
      }
      changed.clear();
      allStops = false;
      lastLine = line;
    });
  };
  // Tile levels overlap during zoom. Measure each level's actual on-screen scale
  // so both generations of station marks and type have the same pixel size.
  let sizingFrame=0,zooming=false;
  function sizeMarks(){
    sizingFrame=0;
    const levels = layer.getContainer()?.children || [];
    const styles = [];
    for (const level of levels) {
      const width = level.firstElementChild?.getBoundingClientRect().width;
      if (width) styles.push([level, (256 / width).toFixed(5)]);
    }
    for (const [level, inverse] of styles) {
      if (level.style.getPropertyValue('--rail-inverse') !== inverse) level.style.setProperty('--rail-inverse',inverse);
    }
    if(zooming)sizingFrame=requestAnimationFrame(sizeMarks);
  }
  function queueSizing(){if(!sizingFrame)sizingFrame=requestAnimationFrame(sizeMarks);}
  map.on('zoomstart',()=>{zooming=true;queueSizing();});
  map.on('zoomend',()=>{zooming=false;queueSizing();});
  layer.on('tileload',queueSizing);
  layer.addTo(map);
  // Matching the previous redraw at fractional fit zooms keeps the original
  // path simplification, widths and positions at the whole-country scale.
  if (!Number.isInteger(map.getZoom())) layer.redraw();
  return layer;
}
