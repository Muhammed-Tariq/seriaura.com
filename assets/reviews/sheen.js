import { canvas, ease, glow } from './drawing.js';

const ice = ['#40a5ff00', '#62caffde', '#efffff', '#52baff'];
const amber = ['#ff840000', '#ffb22ade', '#fff6ba', '#ffa52b'];
const mint = ['#28faba00', '#5dffbbde', '#effff6', '#30fbb4'];

// Position on the 1920 × 1080 stage, source coordinates, position in the
// shared light mask, entrance, pass length, direction and colour.
const figures = [
  [1040, 38, 205, 76, 80, 16, 604, 0, 4260, 3140, 1, ice],
  [1000, 153, 269, 77, 0, 246, 604, 156, 4660, 3660, -1, amber],
  [1040, 268, 212, 77, 80, 476, 0, 324, 5020, 3370, 1, ice],
  [1498, 363, 143, 42, 0, 640, 0, 482, 5590, 3020, -1, amber],
  [1373, 741, 56, 42, 286, 640, 0, 570, 8040, 2380, 1, mint],
  [1776, 392, 44, 21, 420, 640, 116, 570, 6770, 2430, 1, ice],
  [1754, 479, 65, 22, 516, 640, 208, 570, 6976, 2810, -1, ice],
  [1815, 485, 47, 20, 656, 640, 116, 618, 7022, 2610, 1, ice],
];

// The three lighter reflections use print coordinates and their own
// entrance, duration, opacity and slope. The grade mask omits the stars.
const glints = [
  [5240, 3736, 1472, 264, 0, 506, 428, 324, 8150, 4560, .45, .19],
  [368, 2976, 268, 274, 0, 780, 428, 464, 7560, 3460, .41, .42],
  [288, 3832, 540, 196, 0, 1072, 700, 464, 7960, 4030, .38, -.27],
];

function beam(c, x, y, scale, radius, [edge, middle, core]) {
  const r = scale * radius;
  const wash = c.createLinearGradient(x - 122 * r, y, x + 148 * r, y + 46 * r);
  wash.addColorStop(0, edge);
  wash.addColorStop(.32, middle);
  wash.addColorStop(.5, core);
  wash.addColorStop(.68, middle);
  wash.addColorStop(1, edge);
  return wash;
}

function reflection(c, x, y, width, height, lean) {
  const half = Math.min(192, width * .37), slope = half * lean;
  const bright = c.createLinearGradient(x - half, y + height / 2 - slope, x + half, y + height / 2 + slope);
  bright.addColorStop(0, '#ffba6100');
  bright.addColorStop(.28, '#ffe29577');
  bright.addColorStop(.44, '#fff9dacc');
  bright.addColorStop(.50, '#ffffff');
  bright.addColorStop(.56, '#fff9dacc');
  bright.addColorStop(.72, '#ffe29577');
  bright.addColorStop(1, '#ffba6100');
  return bright;
}

function rays(c, age) {
  const wash = c.createRadialGradient(336, 247, 0, 336, 247, 370);
  for (let i = 0; i <= 32; i++) {
    const light = .5 + .5 * Math.cos(i * .34 - age * .0022);
    wash.addColorStop(i / 32, 'rgba(255,220,162,' + (.055 + .32 * light * light) + ')');
  }
  return wash;
}

// The masks never change. Register all twelve once, then composite their
// moving gradients together, including the rays under the Strava routes.
export function illuminationSheet(lights, accents, folder, mark) {
  const mask = canvas(1240, 738), sheet = canvas(mask.width, mask.height);
  const m = mask.getContext('2d'), c = sheet.getContext('2d');
  const parts = [];
  for (const [x,y,w,h,u,v,col,row,start,travel,dir,colors] of figures) {
    const width = w * 2, height = h * 2;
    m.drawImage(lights, u,v,width,height, col,row,width,height);
    parts.push({ x,y,w,h, col,row,width,height, start,travel,dir,colors,
      size: Math.min(1, w / 184, h / 67), fine: v === 640, u });
  }
  for (const [x,y,w,h,u,v,col,row,start,travel,alpha,lean] of glints) {
    const scale = Math.min(1, 760 / w);
    const width = Math.round(w * scale), height = Math.round(h * scale);
    m.drawImage(accents, u,v,w,h, col,row,width,height);
    parts.push({ x:x/4,y:y/4,w:w/4,h:h/4, col,row,width,height, start,travel,alpha,lean });
  }
  m.drawImage(lights, 560,0,1200,640, 0,0,600,320);
  parts.push({ x:1280, y:30, w:600, h:320, col:0, row:0, width:600, height:320, start:5070 });
  // The soft light around a large number can enter the viewport before
  // the number itself. Use identical bounds for scheduling and painting.
  for (const p of parts) {
    const halo = p.colors && p.w > 100 ? 51 * p.size : 0;
    const dx = Math.max(0, halo - .03 * p.w);
    const dy = Math.max(0, halo - p.h / 2);
    p.bounds = [p.x - dx, p.y - dy, p.w + 2*dx, p.h + 2*dy];
    mark(...p.bounds);
  }
  const visible = [];
  let fine, detail, loading;
  function prepare() {
    if (loading || navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType)) return;
    loading = true;
    const image = new Image();
    image.decoding = 'async';
    image.fetchPriority = 'low';
    image.src = folder + 'letter-light.webp';
    image.decode().then(() => { fine = image; }).catch(() => {});
  }

  // Use the registered Photoshop glyphs for smaller type at reading
  // distance. Only shade the part of the lettering under the moving beam.
  function precise(ctx, {x,y,w,h,u,center,size,colors}) {
    const left = Math.max(0, Math.floor(center - 170 * size));
    const right = Math.min(2*w, Math.ceil(center + 164 * size));
    const sw = (right - left) * 8, sh = h * 16;
    if (!detail || detail.width < sw || detail.height < sh) {
      detail = canvas(Math.max(detail?.width || 0, Math.ceil(sw / 128) * 128), Math.max(sh, detail?.height || 0));
    }
    const pen = detail.getContext('2d');
    pen.globalCompositeOperation = 'copy';
    const col = u >= 420 ? u - 420 : u;
    pen.drawImage(fine, (col + left) * 8, u >= 420 ? 688 : 0, sw,sh, 0,0,sw,sh);
    pen.globalCompositeOperation = 'source-in';
    pen.fillStyle = beam(pen, (center - left) * 8, 0, 8, size, colors);
    pen.fillRect(0,0,sw,sh);
    ctx.drawImage(detail, 0,0,sw,sh, x + left / 2, y, (right - left) / 2, h);
  }

  return function illuminate(ctx, t, inView, zoom, moving) {
    visible.length = 0;
    let left = sheet.width, top = sheet.height, right = 0, bottom = 0;
    for (const p of parts) {
      const { col,row,width,height,start,travel,colors } = p;
      if (t <= start || !inView(...p.bounds)) continue;
      visible.push(p);
      const age = t - start;
      if (colors) {
        p.center = width * (.5 - p.dir * .47 * Math.cos(Math.PI * age / travel));
        p.energy = ease(age / 460);
        p.light = .79 * p.energy;
        if (p.fine && zoom > 4 && !moving && !fine) prepare();
        p.hd = p.fine && zoom > 4 && fine;
        if (p.hd) continue;
        c.fillStyle = beam(c, col + p.center, row, 1, p.size, colors);
      } else if (travel) {
        const center = width * (.5 - .61 * Math.cos(Math.PI * age / travel));
        c.fillStyle = reflection(c, col + center, row, width, height, p.lean);
        p.light = p.alpha * ease(age / 710);
      } else {
        c.fillStyle = rays(c, age);
        p.light = ease(age / 1100);
      }
      left = Math.min(left, col);
      top = Math.min(top, row);
      right = Math.max(right, col + width);
      bottom = Math.max(bottom, row + height);
      c.clearRect(col,row,width,height);
      c.fillRect(col,row,width,height);
    }
    if (right > left) {
      c.save();
      if (zoom) {
        c.beginPath();
        c.rect(left, top, right - left, bottom - top);
        c.clip();
      }
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(mask, 0, 0);
      c.restore();
    }
    for (const p of visible) {
      const { x,y,w,h,col,row,width,height,colors } = p;
      if (colors && w > 100) glow(ctx, x + p.center / 2, y + h / 2, 51 * p.size, colors[3], p.energy * .26, 'source-over');
      ctx.globalAlpha = p.light;
      if (p.hd) precise(ctx, p);
      else ctx.drawImage(sheet, col,row,width,height, x,y,w,h);
      ctx.globalAlpha = 1;
      if (!p.travel) {
        const level = .09 + .16 * (.5 + .5 * Math.cos((t - p.start) * .0022));
        glow(ctx, 1616, 277, 54, '#ffcc82', p.light * level, 'source-over');
      }
    }
  };
}
