// Run with --built to check the actual shipping tiles as well as the viewer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { chromium, webkit } = require('playwright');
const { createServer } = require('./serve.cjs');
const built = process.argv.includes('--built');
const directory = built ? '_site' : '.';
const server = createServer(directory);
const { reviewYears: years } = require('./review-tiles.cjs');
const {step: lensStep, overlap, magnify, protectedAreas} = require('./review-magnify.cjs');

async function checkLens(year, folder, width, height) {
  const lens = path.join(folder, 'lens');
  let count = 0;
  for (let y = 0; y < height; y += lensStep) for (let x = 0; x < width; x += lensStep) {
    const left = Math.max(x - overlap, 0), top = Math.max(y - overlap, 0);
    const right = Math.min(x + lensStep + overlap, width), bottom = Math.min(y + lensStep + overlap, height);
    const name = (x / lensStep) + '-' + (y / lensStep) + '.webp';
    const tile = sharp(path.join(lens, name));
    const meta = await tile.metadata();
    assert.equal(meta.width, (right - left) * 2);
    assert.equal(meta.height, (bottom - top) * 2);
    assert(!meta.exif && !meta.icc && !meta.xmp && !meta.iptc);
    if (year === 2026) {
      // Sample both tiles across the desk photo and the area above its tilted edge.
      for (const [px,py,expected] of [[5503,3352,0], [5567,3402,0], [5650,3350,255]]) {
        if (px < left || px >= right || py < top || py >= bottom) continue;
        const sample = await tile.clone().extract({left:(px-left)*2, top:(py-top)*2,
          width:1, height:1}).extractChannel(3).raw().toBuffer();
        assert.equal(sample[0], expected, 'Keep the desk photo at print resolution');
      }
    }
    for (const [l,t,r,b] of protectedAreas[year]) {
      if (l >= right || r <= left || t >= bottom || b <= top) continue;
      const alpha = await tile.clone().extract({
        left: Math.max(l-left, 0)*2, top: Math.max(t-top, 0)*2,
        width: (Math.min(r, right) - Math.max(l, left))*2,
        height: (Math.min(b, bottom) - Math.max(t, top))*2
      }).extractChannel(3).raw().toBuffer();
      assert(alpha.every(a => !a), year + ' magnified detail must leave the mosaic untouched');
    }
    count++;
  }
  assert.equal(fs.readdirSync(lens).length, count);
}

async function checkIntersections(folder, paths, crossings) {
  const data = await sharp(path.join(folder, 'ink.webp')).ensureAlpha().raw().toBuffer();
  const patches = Object.entries(crossings).flatMap(([id, rows]) => {
    assert(paths[id]);
    return rows;
  });
  assert.equal(patches.length, 9);
  assert.equal(crossings[440].length, 3);
  assert.equal(crossings[536].length, 3);
  for (const [x,y,w,h,u,v] of patches) {
    assert(x >= 0 && x+w <= 1920 && y >= 0 && y+h <= 1080);
    assert(u >= 0 && v >= 0 && u+w*2 <= 3840 && v+h*2 <= 237);
  }
  // Each pair contains a point on the first stroke and one on the second.
  // A light on one stroke must never catch the other at a junction.
  const alpha = (id, X, Y) => {
    const [x,y,,,u,v] = crossings[id].find(([x,y,w,h]) =>
      x*4 <= X && X < (x+w)*4 && y*4 <= Y && Y < (y+h)*4);
    return data[4 * ((v + Y/2 - y*2)*3840 + u + X/2 - x*2) + 3];
  };
  for (const [a,b,p,q] of [[440,536,[2636,2902],[2590,2806]], [440,544,[4466,3020],[4454,2974]],
    [485,536,[1616,3552],[1676,3590]], [491,536,[2088,2794],[2022,2776]]]) {
    assert(alpha(a, ...p) > 240 && alpha(b, ...q) > 240);
    assert.equal(alpha(a, ...q) + alpha(b, ...p), 0);
  }
}

function checkUnfurl() {
  const html = fs.readFileSync(path.join(directory, '2026', 'index.html'), 'utf8');
  assert(!/<meta[^>]+(?:property|name)=["'](?:og:|twitter:|description)/i.test(html));
  assert(html.includes('nosnippet, max-image-preview:none'));
  const route = require('../vercel.json').routes.find(r => r.status === 204 && new RegExp(r.src).test('/2026'));
  assert(route && route.has.length === 1 && route.has[0].key === 'user-agent');
  const pattern = new RegExp(route.src);
  const agent = new RegExp(route.has[0].value);
  for (const url of ['/2026', '/2026/', '/2026/index.html']) assert(pattern.test(url));
  for (const url of ['/2024', '/2025', '/20260', '/assets/reviews/2026/review.png']) assert(!pattern.test(url));
  for (const name of ['Mozilla/5.0 (compatible; Discordbot/2.0)', 'Twitterbot/1.0', 'WhatsApp/2.24']) {
    assert(agent.test(name));
  }
  assert(!agent.test('Mozilla/5.0 AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'));
  assert.equal(route.headers.Vary, 'User-Agent');
  assert(route.headers['Cache-Control'].includes('no-store'));
}

async function checkPhotos(year, folder) {
  const map = JSON.parse(fs.readFileSync(path.join(folder, 'photos.json')));
  const names = new Set();
  let train = false;
  let lastDensity = 1;
  for (const [name, low, high, a, b, c, d, e, f, native] of map) {
    assert(/^[a-z0-9-]+$/.test(name) && !names.has(name));
    names.add(name);
    assert(low >= lastDensity && (!high || high > low), 'Draw sharper versions over earlier ones');
    lastDensity = low;
    assert([a,b,c,d,e,f].every(Number.isFinite) && Math.abs(a*d - b*c) > 0);
    const im = sharp(path.join(folder, 'photos', name + '.webp'));
    const { width, height, exif, icc, xmp, iptc } = await im.metadata();
    const density = Math.sqrt(width * height / Math.abs(a*d - b*c));
    if (!high && density > 12) assert.equal(native, Math.ceil(density * 10) / 10);
    assert(low < (native || 12), 'The final zoom must reach every level');
    assert(!exif && !icc && !xmp && !iptc, 'Photo tiles must be free of source metadata');
    const x1 = Math.min(e,e+a,e+c,e+a+c), x2 = Math.max(e,e+a,e+c,e+a+c);
    const y1 = Math.min(f,f+b,f+d,f+b+d), y2 = Math.max(f,f+b,f+d,f+b+d);
    if (year === 2026 && x1 < 1220 && x2 > 1220 && y1 < 3200 && y2 > 3200 && !high && width > 5*Math.hypot(a,b)) {
      const u = ((1220-e)*d - (3200-f)*c) / (a*d-b*c);
      const v = ((3200-f)*a - (1220-e)*b) / (a*d-b*c);
      if (u > 0 && v > 0 && u < 1 && v < 1) {
        const sample = await im.clone().extract({left:Math.floor(u*width), top:Math.floor(v*height),
          width:1, height:1}).ensureAlpha().raw().toBuffer();
        if (sample[3] > 240) train = true;
      }
    }
    const mosaics = protectedAreas[year];
    if (!mosaics.some(([l,t,r,b]) => x1 < r && x2 > l && y1 < b && y2 > t)) continue;
    const rgba = await im.ensureAlpha().raw().toBuffer();
    for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
      const x = e + a*(i+.5)/width + c*(j+.5)/height;
      const y = f + b*(i+.5)/width + d*(j+.5)/height;
      if (mosaics.some(([l,t,r,b]) => x >= l && x < r && y >= t && y < b)) {
        assert.equal(rgba[4*(j*width+i)+3], 0, 'Keep the protected areas clear at every zoom level');
      }
    }
  }
  assert(names.size > 0 && fs.readdirSync(path.join(folder, 'photos')).length === names.size);
  if (year === 2026) {
    assert(train, 'Full-size Class 390 detail is present over the cab');
    assert(!map.some(([key]) => key.startsWith('iod7-')), 'No higher-resolution desk photo');
    // Each source is split into zoom levels and tiles. Require final detail,
    // not just its small intermediate preview.
    for (const id of [4342, 4343, 347, 551, 554, 555]) {
      const prefix = 'p' + id.toString(36) + '-';
      assert(map.some(([key,, high]) => !high && key.startsWith(prefix)),
        'Missing Anki, Jet Lag or letter source ' + id);
    }
    assert(!map.some(([key]) => /^(pc0|txc9)-/.test(key)), 'Superseded artwork must stay out of the zoom layer');
  }
}

async function verifyArt(year) {
  const folder = path.join(directory, 'assets', 'reviews', String(year));
  const file = path.join(folder, 'review.png');
  const meta = await sharp(file).metadata();
  const {width, height} = meta;
  assert(!meta.exif && !meta.icc && !meta.xmp && !meta.iptc && !meta.comments?.length,
    year + ' download must not include embedded source metadata');
  assert.equal(width * 9, height * 16);
  if (built) {
    assert(fs.readFileSync(file).equals(fs.readFileSync(path.join('assets', 'reviews', String(year), 'review.png'))));
  }
  if (width > 1920) {
    for (const [name, size] of [['overview.webp',1920], ['large.webp',3840]]) {
      if (!built && size === 3840) continue;
      const expected = await sharp(file).resize(size).raw().toBuffer();
      const actual = await sharp(path.join(folder,name)).raw().toBuffer();
      assert(actual.equals(expected), year + ' lossless overview at ' + size);
    }
  }
  await checkPhotos(year, folder);
  await checkLens(year, folder, width, height);
  assert.equal((await sharp(path.join(folder, 'focus.webp')).metadata()).width, 3840);
  const { pieces, duration, fills, logo, paths, crossings, cards, outlines, impact, spiral } =
    JSON.parse(fs.readFileSync(path.join(folder, 'motion.json')));
  assert.equal(pieces.filter(p => p[6] === 'word').length, 1);
  const signature = pieces.findIndex(p => p[6] === 'word');
  assert(pieces.slice(signature + 1, signature + 8).every(p => p[6] === 'beat'));
  const {data: hearts, info: strip} = await sharp(path.join(folder, 'hearts.webp'))
    .raw().toBuffer({resolveWithObject:true});
  assert(strip.width === 448 && strip.height === 128 && strip.channels === 4);
  for (let i = 0; i < 7; i++) {
    const shades = new Set();
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const color = 4 * (y * strip.width + i * 64 + x);
      const mono = color + 4 * strip.width * 64;
      assert.equal(hearts[color+3], hearts[mono+3], 'Both sprite rows must preserve the printed silhouette');
      if (!hearts[mono+3]) continue;
      assert(hearts[mono] === hearts[mono+1] && hearts[mono] === hearts[mono+2]);
      shades.add(hearts[mono]);
    }
    assert.deepEqual([...shades].sort((a,b) => a-b), i % 2 ? [36,142,255] : [36,157,247],
      'White heart, grey rim and a deep notch');
  }
  assert.deepEqual(logo.strokes.map(s => s.length), [328,144,204,300,312,256,144]);
  const frame = pieces.filter(p => p[6].startsWith('frame'));
  assert.equal(frame.length, 4);
  assert(frame.every(p => p[4] + p[5] < 3400), year + ' early border');
  if (year === 2026) {
    // Protect the mosaic against accidentally exporting an older print.
    const sample = await sharp(file).extract({ left:2207, top:3084, width:19, height:19 })
      .removeAlpha().raw().toBuffer();
    const colors = new Set();
    for (let i = 0; i < sample.length; i += 3) colors.add(sample.readUIntBE(i, 3));
    assert(colors.size <= 20, 'Check the redaction on the Seven Sisters photo');
    const profile = await sharp(file).extract({left:4105, top:3580, width:28, height:30})
      .removeAlpha().raw().toBuffer();
    const blocks = new Set();
    for (let i = 0; i < profile.length; i += 3) blocks.add(profile.readUIntBE(i, 3));
    assert(blocks.size <= 20, 'Check the second mosaic on the 2026 print');
    // The three standalone Seri icons retain the original warm colours and fine detail.
    for (const [x, y] of [[3508,907], [6545,2248], [6805,1438]]) {
      const pixels = await sharp(file).extract({left:x-9, top:y-9, width:18, height:18})
        .removeAlpha().raw().toBuffer();
      const shades = new Set();
      for (let i = 0; i < pixels.length; i += 3) {
        if (pixels[i] - pixels[i+2] > 20) shades.add(pixels.readUIntBE(i, 3));
      }
      assert(shades.size > 250, 'Standalone Seri icon lost its original colour or detail');
    }
    // Keep both sizes of the four avatars inside Collage-ception greyscale.
    for (const [x, y, r] of [[2592,3055,6], [3022,3049,6], [3049,3028,4], [3469,4142,6],
                             [2898,3228,3], [3078,3233,3], [3089,3224,2], [3475,4008,3]]) {
      const pixels = await sharp(file).extract({left:x-r, top:y-r, width:r*2, height:r*2})
        .removeAlpha().raw().toBuffer();
      for (let i = 0; i < pixels.length; i += 3) {
        const rgb = pixels.subarray(i, i + 3);
        assert(Math.max(...rgb) - Math.min(...rgb) <= 1, 'Collage-ception icon lost its greyscale treatment');
      }
    }
    assert.equal(pieces.filter(p => p[6] === 'flight').length, 1);
    assert(pieces.some(p => p[0] === 395 && p[1] === 1035 && p[6] === 'write'),
      'Letterkenny marker is part of the opening');
    const lenses = pieces.filter(p => p[6] === 'lens');
    assert.equal(lenses.length, 20);
    assert(lenses.every(([, , , , , , ,x,y]) => x >= 620 && x <= 921 && y >= 801 && y <= 1015));
    assert.equal(pieces.filter(p => p[6] === 'mini').length, 41);
    assert(Object.values(paths).every(path => path.length >= 8 && path.length % 2 === 0));
    await checkIntersections(folder, paths, crossings);
    assert.deepEqual(paths[536].slice(-2), [7258,1965], 'Arrow stops before the Vitality label');
    assert.deepEqual(paths[440].slice(0,2), [6283,3476], 'Light starts at the revision timetable');
    assert.deepEqual(paths[440].slice(-2), [2557,1452], 'The same light reaches the Gap Year arrowhead');
    assert(!paths[356] && !paths[384], 'No independent return charge at the fork');
    for (let k = 2; k < paths[440].length; k += 2) {
      const p = paths[440];
      assert(Math.hypot(Math.abs(p[k])-Math.abs(p[k-2]), p[k+1]-p[k-1]) < 22,
        'No jumps in the timetable path');
    }
    assert.equal(pieces.filter(p => p[6] === 'train').length, 1);
    assert.equal(impact.length, 152);
    for (const [u,v,w,h,x,y] of impact) {
      assert(w > 0 && h > 0 && u >= 0 && u + w <= 2304 && v >= 1010 && v + h <= 1744);
      assert(x >= 0 && x <= 2279 && y >= 0 && y <= 746);
    }
    assert([...spiral.lines].every(c => c === ' ' || spiral.alphabet.includes(c)));
    assert.equal(cards.length, 52);
    assert.deepEqual([0,1,2].map(depth => cards.filter(c => c[6] === depth).length), [16,25,11]);
    const cardSheets = new Map();
    for (const [x,y,w,h,u,v,,index,left,top] of cards) {
      if (!cardSheets.has(index)) {
        const sheet = await sharp(path.join(folder, 'cards', index + '.webp')).metadata();
        cardSheets.set(index, sheet);
      }
      const sheet = cardSheets.get(index);
      assert(left >= 0 && top >= 0 && left+w*4 <= sheet.width && top+h*4 <= sheet.height);
      assert(x >= 2240 && y >= 1072 && x+w <= 3200 && y+h <= 1960);
      assert(u >= 0 && v >= 2*888 && u+w <= 960 && v+h <= 2901);
    }
    assert.equal(outlines.length, 3);
    for (const {u,v,w,h,start,stroke,coords} of outlines) {
      assert(u >= 0 && v >= 0 && u+w/2 <= 1190 && v+h/2 <= 1392);
      assert(start > 0 && start < duration && coords.length > 10);
      assert.equal(coords.length % (stroke ? 6 : 2), 0);
    }
    for (const [name,w,h] of [['quiet.webp',400,408],['lights.webp',1760,724],
      ['outlines.webp',1190,1392],['ribbons.webp',832,640],['ribbons-hd.webp',1664,640],
      ['albums.webp',1024,2304],['emblem.webp',612,285],
      ['cards/heading.webp',2180,1460],['objectives.webp',960,2901],['ink.webp',3840,2160],
      ['window.webp',430,526],['orbit.webp',1200,2120],
      ['impact.webp',2304,1744],['meteor.webp',1536,960],['inlays.webp',1552,1776]]) {
      const im = await sharp(path.join(folder,name)).metadata();
      assert.equal(im.width, w);
      assert.equal(im.height, h);
    }
  }
  const labels = await sharp(path.join(folder, 'cuts.webp')).raw().toBuffer();
  const counts = new Uint32Array(pieces.length + 1);
  for (let i = 0; i < labels.length; i += 3) {
    const k = labels[i] + labels[i+1] * 256;
    if (!k) continue;
    const [x,y,w,h,start,ms] = pieces[k - 1];
    const col = i / 3 % 1920, row = Math.floor(i / 3 / 1920);
    if (col < x || col >= x+w || row < y || row >= y+h || labels[i+2] > fills.length)
      throw Error(year + ': invalid piece ' + k);
    counts[k]++;
    if (start + ms > duration) throw Error(year + ': clipped animation ' + k);
  }
  assert(counts.subarray(1).every(n => n > 0));
  if (width > 1920) {
    const {data,info} = await sharp(file).raw().toBuffer({resolveWithObject:true});
    const step = 960;
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const name = (x/step) + '-' + (y/step) + '.png';
        const left = Math.max(0,x-2), top = Math.max(0,y-2);
        const quick = await sharp(path.join(folder,'tiles',name.replace('.png','.webp'))).metadata();
        assert.equal(quick.width, Math.min(width,x+step+2)-left);
        assert.equal(quick.height, Math.min(height,y+step+2)-top);
        if (!built) continue;
        const tile = await sharp(path.join(folder,'tiles',name)).raw().toBuffer({resolveWithObject:true});
        assert.equal(tile.info.width, Math.min(width,x+step+2)-left);
        assert.equal(tile.info.height, Math.min(height,y+step+2)-top);
        const stride = tile.info.width * info.channels;
        for (let row=0; row<tile.info.height; row++) {
          const begin = ((top+row)*width+left)*info.channels;
          if (!data.subarray(begin,begin+stride).equals(tile.data.subarray(row*stride,row*stride+stride)))
            throw Error(year + ': mismatch in ' + name);
        }
      }
    }
  }
  console.log(year, width + '×' + height, pieces.length + ' animated pieces checked');
}

// Sample the logo on its own clock so a slow device cannot skip the
// first few pixels of a flight while the rest of the collage decodes.
async function checkHeartFlight(page) {
  await page.evaluate(async years => {
    const { signature, reveal, flyHearts } = await import('/assets/reviews/logo.js');
    const { load } = await import('/assets/reviews/motion.js');
    const { canvas } = await import('/assets/reviews/drawing.js');
    for (const year of years) {
      const folder = '/assets/reviews/' + year + '/';
      const [score, image, row] = await Promise.all([
        fetch(folder + 'motion.json').then(r => r.json()),
        load(folder + 'wordmark.webp'), load(folder + 'hearts.webp'),
      ]);
      const pieces = score.pieces.map(([x,y,w,h,start,duration,kind], i) =>
        ({ id: i + 1, x,y,w,h,start,duration,kind }));
      const logo = signature(score, image, pieces, row);
      const c = canvas().getContext('2d', {willReadFrequently:true});
      for (const t of [170, 485, 825, 930, 1330, 1610, 1820, 2019]) {
        c.clearRect(0, 0, 1920, 1080);
        reveal(c, logo, year, t);
        flyHearts(c, logo, t);
        const above = c.getImageData(630, 0, 660, 430).data;
        for (let i = 3; i < above.length; i += 4) {
          if (above[i] > 100) throw Error(year + ' heart visible during teaser at ' + t);
        }
      }
      // Follow the centre of each sprite through its rotations and scaling.
      const tracks = logo.hearts.map(() => []);
      const draw = c.drawImage.bind(c);
      c.drawImage = (src, ...args) => {
        if (src === row && c.globalAlpha > .1) {
          const [sx, , , , x,y,w,h] = args;
          const centre = new DOMPoint(x + w/2, y + h/2).matrixTransform(c.getTransform());
          tracks[sx / 64].push(centre.y);
        }
        draw(src, ...args);
      };
      for (let t = 2020; t <= 3380; t += 20) flyHearts(c, logo, t);
      c.clearRect(0, 0, 1920, 1080);
      flyHearts(c, logo, 3400);
      const expected = canvas().getContext('2d');
      logo.hearts.forEach(({ x,y,w,h }, i) => {
        const path = tracks[i];
        const top = path.findIndex(v => v >= 0 && v < 90);
        if (top < 0 || !path.slice(top).some(v => v > 130 && v < 300))
          throw Error(year + ' heart ' + i + ' did not descend from the top');
        expected.drawImage(row, 64*i, 0, w, h, x, y, w, h);
      });
      const target = expected.getImageData(700, 360, 520, 80).data;
      const landed = c.getImageData(700, 360, 520, 80).data;
      if (!landed.every((v,i) => v === target[i])) throw Error(year + ' hearts did not land on the artwork');
    }
  }, years);
}

async function test(engine, base) {
  const browser = await engine.launch(engine === chromium ? {channel:'msedge'} : {});
  const errors = [];
  async function pageWith(options = {}) {
    const page = await browser.newPage({ viewport:{width:1366,height:768}, ...options });
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
    page.setDefaultTimeout(16000);
    return page;
  }
  try {
    const page = await pageWith();
    const extraPages = [];
    page.on('request', request => {
      if (request.resourceType() === 'fetch' && /^\/20\d\d\/?$/.test(new URL(request.url()).pathname)) {
        extraPages.push(request.url());
      }
    });
    const image = page.locator('.surface');
    const ready = () => page.waitForSelector('html.ready:not(.playing)');
    const zoomed = () => page.locator('html').evaluate(el => el.classList.contains('magnified'));
    for (const year of years) {
      if (year === years[0]) await page.goto(base + '/' + year);
      else await page.locator('nav a', {hasText:String(year)}).click();
      await page.waitForSelector('html[data-year="' + year + '"].playing:not(.ready)');
      assert.equal(await page.locator('html.changing').count(), year === years[0] ? 0 : 1);
      assert.equal(new URL(page.url()).pathname.replace(/\/$/, ''), '/' + year);
      assert.equal(await page.title(), year + ' Year in Review — Seriaura');
      assert.equal(await page.locator('meta[name="description"]').count(), year === 2026 ? 0 : 1);
      assert.equal(await page.locator('meta[name="robots"]').count(), year === 2026 ? 1 : 0);
      const heading = page.getByRole('heading', {name:'Year Review ' + year, exact:true});
      await heading.locator('img').evaluate(img => img.decode());
      assert.equal(await heading.locator('img').getAttribute('src'), '/assets/reviews/' + year + '/title.svg');
      assert.equal(await page.locator('.download').getAttribute('download'), 'Seriaura-' + year + '.png');
      assert.equal(await page.locator('nav [aria-current]').innerText(), String(year));
      assert.deepEqual(await page.locator('nav a').allTextContents(), years.map(String));
      assert(await page.locator('.more').isDisabled());
      const note = page.locator('#review-note');
      const made = {2024:'2025-01-01T04:01:42Z', 2025:'2026-01-03T19:41:07Z', 2026:'2027-01-02T16:02:58Z'};
      await page.getByRole('button', {name:'About this collage'}).hover();
      await note.waitFor();
      assert.equal(await note.locator('time').getAttribute('datetime'), made[year]);
      for (const key of ['time', '.age-now']) assert.match(await note.locator(key).innerText(), /^\d+\.\d{7}$/);
      assert((await note.innerText()).includes('experienced ' + year));
      assert.equal(await note.locator('em').count(), year === 2025 ? 1 : 0);
      await page.keyboard.press('Escape');
      await page.mouse.move(0, 0);
      assert(await note.isHidden());
      assert(await page.locator('html.playing').count(), 'Dismissing the note must not skip the opening');
      await image.click();
      await page.keyboard.press('+');
      assert(!await zoomed(), 'early interactions are locked');
      await page.waitForFunction(() => {
        const bar = document.querySelector('.playback');
        return parseFloat(bar.style.getPropertyValue('--progress')) >= 25;
      });
      assert(await image.locator('canvas:visible').count() === 1);
      if (year !== 2026 && !process.argv.includes('--full')) await page.locator('.playback').click();
      else {
        await page.waitForFunction(() => parseFloat(document.querySelector('.playback')
          .style.getPropertyValue('--progress')) >= 91);
        assert(await page.evaluate(() => {
          const surface = document.querySelector('.surface');
          surface.dispatchEvent(new WheelEvent('wheel', { deltaY: -420 }));
          window.dispatchEvent(new KeyboardEvent('keydown', { key: '+' }));
          return document.documentElement.matches('.playing:not(.ready,.magnified)') &&
            document.querySelector('.more').disabled && document.querySelector('.expand').disabled;
        }), 'locked to the last frame');
      }
      await ready();
      assert(await page.locator('#print').isVisible());
      assert.equal(await image.locator('canvas.opening').count(), 0);
      await page.waitForSelector('canvas.ambient');
      assert.equal(await image.locator('canvas.ambient').count(), 1);
      assert.equal(await image.locator('.oxford-window').count(), year === 2026 ? 1 : 0);
      assert.equal(await image.locator('.mockfish-window').count(), year === 2026 ? 1 : 0);
      assert(await page.locator('.more').isEnabled());
    }
    if (built) assert.deepEqual(extraPages, [], 'A built year switch should not fetch another HTML page');
    if (process.argv.includes('--full')) {
      // The blink layers cover the relevant ink when it is off. Check the
      // live alpha range, including the persistent lighting after the intro.
      await page.waitForFunction(() => {
        const film = document.querySelector('.ambient');
        const c = film.getContext('2d');
        const k = film.width / 1920;
        const alpha = (x,y,w,h) => {
          const values = c.getImageData(x*k,y*k,w*k,h*k).data;
          let peak = 0;
          for (let i = 3; i < values.length; i += 4) peak = Math.max(peak,values[i]);
          return peak;
        };
        const points = [alpha(927,270,7,7),alpha(1555,946,10,9),alpha(1645,946,10,9),
          alpha(1054,52,48,43),alpha(1570,177,112,76),
          alpha(1513,377,31,14),alpha(1383,751,11,15),
          alpha(490,800,56,91),alpha(1055,880,20,40),
          alpha(803,157,7,6),alpha(1780,402,13,6),
          alpha(1763,491,10,5),alpha(1823,495,10,6)];
        if (points[1] !== points[2] || Math.abs(points[1] - points[9]) > 1)
          throw Error('The label and stars should pulse together');
        const ranges = window.lightingRanges ??= points.map(() => [255,0]);
        return points.map((v,i) => {
          ranges[i][0] = Math.min(ranges[i][0],v);
          ranges[i][1] = Math.max(ranges[i][1],v);
          return ranges[i][1] - ranges[i][0] > (i < 3 || i === 9 ? 240 : 6);
        }).every(Boolean);
      }, null, {polling: 120});
    }
    const clock = page.frameLocator('.oxford-window iframe');
    await clock.locator('.is-next[data-event="oxford"] .countdown-number').waitFor();
    assert(await clock.locator('video').evaluate(v => v.muted && v.loop));
    assert.equal(await clock.locator('.is-next').evaluate(el => getComputedStyle(el).maskImage), 'none');
    assert(await image.locator('.oxford-window').evaluate(el =>
      el.inert && getComputedStyle(el).pointerEvents === 'none'));
    await clock.locator('.event-logo img').evaluate(img => img.decode());
    assert(await clock.locator('.event-logo img').evaluate(img => {
      const { x, width } = img.getBoundingClientRect();
      return width > 0 && Math.abs(x + width / 2 - innerWidth / 2) < 1.3;
    }), 'Oxford centred within the inset');
    await page.waitForFunction(() => {
      const game = document.querySelector('video.mockfish-window.loaded');
      return game && game.muted && game.loop && game.playsInline && game.inert &&
        !game.paused && game.currentTime > .1 && game.videoWidth === 900 &&
        getComputedStyle(game).pointerEvents === 'none';
    });
    // Sample the top and bottom of the belt. A flattened projection can move
    // at the top and leave a second, static image visible at the bottom.
    await page.waitForFunction(() => {
      const overlay = document.querySelector('.ambient');
      const c = overlay.getContext('2d');
      const k = overlay.width / 1920;
      const sample = (x,y) => c.getImageData(x*k, y*k, 15*k, 10*k).data;
      const samples = [sample(207,7), sample(242,93), sample(275,108)];
      const last = window.sleevesAtRest ??= samples;
      return samples.every((patch,i) => {
        let changes = 0;
        for (let j = 0; j < patch.length; j += 4) {
          if (patch[j+3] !== 255) throw Error('Gap in the projected cover strip');
          if (Math.abs(patch[j] - last[i][j]) > 7) changes++;
        }
        return changes > patch.length / 24;
      });
    });
    await page.locator('.download').hover();
    assert.deepEqual(await page.locator('.download svg path').evaluateAll(nodes =>
      nodes.map(n => getComputedStyle(n).animationName)), ['download-insert','download-catch']);
    await page.locator('.lighting').click();
    assert.equal(await image.locator('canvas.ambient').count(), 0);
    assert.equal(await image.locator('.oxford-window,.mockfish-window').count(), 0);
    await page.keyboard.press('p');
    await page.waitForSelector('canvas.ambient');
    const loaded = () => page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name));
    assert(!(await loaded()).some(url => url.includes('/tiles/') || url.endsWith('2026/review.png')));
    await page.locator('.playback').click();
    await page.waitForSelector('html.playing:not(.ready)');
    assert.equal(await page.locator('.changing').count(), 0);
    if (process.argv.includes('--full')) {
      await page.waitForFunction(() => {
        const c = document.querySelector('.opening')?.getContext('2d');
        if (!c) return false;
        const time = parseFloat(document.querySelector('.playback').style.getPropertyValue('--progress'));
        if (time > 11) throw Error('No white wordmark flash in teaser');
        const hearts = c.getImageData(715,375,490,52).data;
        let caught = 0;
        for (let i = 0; i < hearts.length; i += 4) {
          if (Math.max(hearts[i],hearts[i+1],hearts[i+2]) > 145) caught++;
        }
        if (caught) throw Error('Heart visible in the opening flash');
        const data = c.getImageData(300,450,1320,250).data;
        let white = 0, lit = 0;
        for (let i = 0; i < data.length; i += 24) {
          if (Math.min(data[i],data[i+1],data[i+2]) > 198) white++;
          if (data[i] > 55) lit++;
        }
        return white > 400 && lit < 7500;
      });
      await page.waitForFunction(() => {
        const c = document.querySelector('.opening')?.getContext('2d');
        if (!c) return false;
        const time = parseFloat(document.querySelector('.playback').style.getPropertyValue('--progress'));
        if (time < 35) return false;
        if (time > 40) throw Error('Missing hearts after the flight');
        return [743,815,888,960,1032,1104,1177].every(x => {
          const [r,,b] = c.getImageData(x,400,1,1).data;
          return r > 200 && r - b > 110;
        });
      });
      await checkHeartFlight(page);
    }
    await page.keyboard.press('Escape');
    await ready();
    await image.dblclick({position:{x:220,y:160}});
    assert(await zoomed());
    assert(await page.locator('.zoom .lighting').isVisible());
    await page.waitForFunction(() => parseFloat(document.querySelector('.scale').textContent) > 2);
    await page.waitForFunction(() => performance.getEntriesByType('resource')
      .some(r => r.name.endsWith('/2026/focus.webp')));
    // The initial tap gets the single tile at the pointer. Keep moving
    // while the next zoom brings in the rest of the viewport.
    assert(await page.evaluate(async () => {
      const surface = document.querySelector('.surface');
      const start = performance.now();
      document.querySelector('.more').click();
      do {
        surface.dispatchEvent(new WheelEvent('wheel', {deltaX: 1, deltaY: 0}));
        await new Promise(resolve => requestAnimationFrame(resolve));
        const received = performance.getEntriesByType('resource').filter(r =>
          r.name.includes('/tiles/') && r.name.endsWith('.webp'));
        if (new Set(received.map(r => r.name)).size > 1) return true;
      } while (performance.now() - start < 3500);
      return false;
    }), 'Load tiles before the pan ends');
    assert(!(await loaded()).some(url => url.endsWith('2026/review.png')));
    await page.waitForTimeout(450);
    const location = () => page.locator('.map div').getAttribute('style');
    const before = await location();
    await page.mouse.move(750,360);
    await page.mouse.down();
    await page.mouse.move(400,130,{steps:10});
    await page.mouse.up();
    await page.waitForTimeout(80);
    assert.notEqual(await location(), before);
    await page.locator('.map').click({position:{x:8,y:9}});
    await page.waitForTimeout(90);
    assert(await page.locator('.map div').evaluate(m => parseFloat(m.style.left) < 1));
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(230);
    assert(await page.locator('.map div').evaluate(m => parseFloat(m.style.left) > 1));
    await page.keyboard.press('0');
    assert(await page.evaluate(() => {
      const surface = document.querySelector('.surface');
      for (let i = 0; i < 15; i++) surface.dispatchEvent(new WheelEvent('wheel', { deltaY: 550 }));
      return !document.documentElement.classList.contains('magnified') ||
        [...surface.querySelectorAll('img')].every(im => getComputedStyle(im).visibility === 'hidden');
    }), 'no underlying second border while zooming out');
    await page.waitForSelector('html:not(.magnified)');
    await page.waitForFunction(() => ['header','.shelf'].every(selector => {
      const opacity = Number(getComputedStyle(document.querySelector(selector)).opacity);
      return opacity > 0 && opacity < 1;
    }));
    if (process.argv.includes('--full')) {
      // Visit the train at native photo density. Verify both the original
      // resolution crop and reuse of the same tiles on a second visit.
      const visit = async () => {
        await page.evaluate(() => {
          const surface = document.querySelector('.surface');
          const r = surface.getBoundingClientRect();
          surface.dispatchEvent(new WheelEvent('wheel', {
            clientX: r.left + r.width * 1220 / 7680, clientY: r.top + r.height * 3200 / 4320,
            deltaY: -280, cancelable: true,
          }));
          for (let i = 0; i < 7; i++) document.querySelector('.more').click();
        });
        const navigator = page.locator('.map');
        const r = await navigator.boundingBox();
        await navigator.click({position:{x:r.width*1220/7680,y:r.height*3200/4320}});
        await page.waitForFunction(() => performance.getEntriesByType('resource').some(r =>
          /\/photos\/p3cg-\d+\.webp$/.test(r.name)));
        await page.waitForTimeout(450);
        await page.keyboard.press('0');
        await page.waitForSelector('html:not(.magnified)');
      };
      const trainRequests = async () => (await loaded()).filter(url => /\/photos\/p3cg-\d+\.webp$/.test(url));
      await visit();
      const first = await trainRequests();
      await visit();
      assert.deepEqual(await trainRequests(), first, 'Reopening the train reuses the warm photo cache');
      assert(!(await loaded()).some(url => url.endsWith('2026/review.png')));
    }
    await page.mouse.move(610,355);
    await page.mouse.wheel(0,-330);
    await page.waitForSelector('html.magnified');
    await page.keyboard.press('Escape');
    await page.waitForSelector('html:not(.magnified)');
    await page.locator('.expand').click();
    await page.waitForSelector('html.expanded');
    await page.locator('.close-view').click();
    await page.waitForSelector('html:not(.expanded)');
    await page.goBack();
    await page.waitForSelector('html.changing[data-year="2025"]');
    await page.goForward();
    await page.waitForSelector('html.changing[data-year="2026"]');
    await page.keyboard.press('Escape');
    await ready();
    await page.close();

    const phone = await pageWith({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
      deviceScaleFactor:2,reducedMotion:'reduce'});
    await phone.goto(base + '/2026');
    await phone.waitForSelector('html.ready:not(.playing)');
    const about = phone.getByRole('button', {name:'About this collage'});
    await about.tap();
    await phone.locator('#review-note').waitFor();
    await about.tap();
    assert(await phone.locator('#review-note').isHidden());
    assert(!(await phone.evaluate(() => performance.getEntriesByType('resource')
      .some(r => r.name.includes('letter-light.webp')))));
    assert(!await phone.locator('canvas:visible').count());
    assert(!(await phone.evaluate(() => performance.getEntriesByType('resource')
      .some(r => /hearts\.webp|cuts\.webp|sky\.webp|quiet\.webp|lights\.webp|ink\.webp|objectives\.webp|albums\.webp|emblem\.webp|ribbons(?:-hd)?\.webp|outlines\.webp|orbit\.webp|impact\.webp|meteor\.webp|inlays\.webp|mockfish\.mp4|oxford\.html|motion\.json|\/(?:photos|lens|cards)\//.test(r.name)))));
    await phone.locator('.surface').tap();
    await phone.waitForSelector('html.magnified');
    await phone.locator('.more').tap();
    assert(await phone.locator('.scale').evaluate(el => parseFloat(el.textContent) > 5));
    await phone.setViewportSize({ width:844, height:390 });
    await phone.waitForFunction(() => innerWidth === 844);
    await phone.locator('.scale').tap();
    await phone.waitForSelector('html:not(.magnified)');
    await phone.emulateMedia({reducedMotion:'no-preference'});
    await phone.waitForSelector('.ambient');
    for (const [width,height] of [[320,320],[320,568],[370,320],[390,844],[410,375],[480,360],[490,550],[568,320],[768,1024],[820,620],[820,700],[912,800],[1024,768]]) {
      await phone.setViewportSize({width,height});
      await phone.waitForFunction(w => innerWidth === w, width);
      assert(await phone.evaluate(() => {
        const rect = sel => document.querySelector(sel).getBoundingClientRect();
        const surface = rect('.surface'), nav = rect('nav'), tools = rect('.zoom');
        const heading = rect('h1'), actions = rect('.actions');
        return document.documentElement.scrollWidth <= innerWidth+1 &&
          document.documentElement.scrollHeight <= innerHeight+1 &&
          Math.abs(surface.width - surface.height*16/9) <= 1 &&
          (heading.right <= actions.left + 1 || heading.top >= actions.bottom) &&
          nav.top >= surface.bottom-1 && tools.top >= surface.bottom-1 &&
          tools.left > 0 && tools.right <= innerWidth+1 &&
          (nav.left >= tools.right || nav.right <= tools.left || nav.top >= tools.bottom);
      }), 'controls at ' + width);
    }
    await phone.emulateMedia({reducedMotion:'reduce'});
    await phone.waitForSelector('.ambient', {state:'detached'});
    if (engine === chromium) {
      await phone.setViewportSize({width:390,height:844});
      const dev = await phone.context().newCDPSession(phone);
      const {x,y,width,height} = await phone.locator('.surface').boundingBox();
      const pinch = (type, d) => dev.send('Input.dispatchTouchEvent', {
        type, touchPoints: d ? [-1,1].map((v,id) => ({x:x+width/2+v*d, y:y+height/2, id})) : [],
      });
      await pinch('touchStart', 28);
      for (const d of [40,60,85,110]) await pinch('touchMove', d);
      await pinch('touchEnd');
      await phone.waitForSelector('html.magnified');
      assert(await phone.locator('.scale').evaluate(el => parseFloat(el.textContent) > 3));
      await phone.locator('.close-view').tap();
      await phone.waitForSelector('html:not(.magnified)');
    }
    // A direct 2026 entry has no description. Leaving it must keep the
    // same document and replace both the metadata and the download.
    await phone.evaluate(() => { window.reviewEntry = document.documentElement; });
    await phone.locator('nav a[href="/2025"]').tap();
    await phone.waitForSelector('html[data-year="2025"].ready');
    assert(await phone.evaluate(() => window.reviewEntry === document.documentElement));
    assert.equal(await phone.locator('.download').getAttribute('download'), 'Seriaura-2025.png');
    assert.equal(await phone.locator('meta[name="description"]').count(), 1);
    assert.equal(await phone.locator('meta[name="robots"]').count(), 0);
    if (process.argv.includes('--full')) {
      await phone.setViewportSize({width:390,height:844});
      await phone.waitForFunction(() => innerWidth === 390);
      await phone.locator('#print').evaluate(im => im.decode());
      const surface = phone.locator('.surface');
      const rect = await surface.boundingBox();
      // This tiny image sits too close to the top to centre on a first
      // phone tap. Keep that point through subsequent zoom increments.
      await surface.tap({position:{x: rect.width * 6268 / 7680, y: rect.height * 1127 / 4320}});
      await phone.waitForFunction(() => {
        const more = document.querySelector('.more');
        if (!more.disabled) more.click();
        return performance.getEntriesByType('resource').some(r => /\/photos\/p41-\d+\.webp$/.test(r.name));
      });
      assert(await phone.locator('.map div').evaluate(marker => {
        const { left, top, width, height } = marker.style;
        const x = (parseFloat(left) + parseFloat(width)/2) * 76.8;
        const y = (parseFloat(top) + parseFloat(height)/2) * 43.2;
        return Math.abs(x-6268) < 32 && Math.abs(y-1127) < 32 && parseFloat(width) < .6;
      }), 'Stay on the tapped original at deep zoom');
    }
    await phone.close();
    if (engine === chromium && process.argv.includes('--full')) {
      // Losing an optional texture should only leave its own still visible.
      // Exercise a missing file in each batch, including the early plate.
      const partial = await pageWith();
      const blocked = new Set();
      await partial.route(/\/(?:quiet|window|albums|objectives|meteor)\.webp$/, route => {
        blocked.add(route.request().url());
        return route.abort();
      });
      await partial.goto(base + '/2026/');
      await partial.waitForFunction(() =>
        parseInt(document.querySelector('.playback').style.getPropertyValue('--progress')) >= 92);
      assert.equal(blocked.size, 5);
      await partial.waitForSelector('html.ready:not(.playing)');
      assert(await partial.locator('#print').isVisible());
      assert(await partial.locator('.ambient').isVisible());
      assert(await partial.locator('.more').isEnabled());
      await partial.close();
    }
    const noScript = await pageWith({javaScriptEnabled:false});
    await noScript.goto(base + '/2024/');
    assert(await noScript.locator('#print').isVisible());
    assert(await noScript.locator('noscript a.open').isVisible());
    await noScript.locator('noscript a.open').click();
    await noScript.waitForURL('**/assets/reviews/2024/review.png');
    await noScript.goBack();
    assert.equal(await noScript.locator('nav a').count(), years.length);
    assert.deepEqual(errors,[]);
    console.log(engine.name() + ' desktop, touch, orientation, motion preferences and static fallback passed');
  } finally { await browser.close(); }
}
server.listen(0,'127.0.0.1',async () => {
  try {
    checkUnfurl();
    assert(magnify(Buffer.alloc(3*5*4, 147), 5, 4).every(value => value === 147));
    for (const year of years) await verifyArt(year);
    const base = 'http://127.0.0.1:' + server.address().port;
    for (const year of [2022, 2023]) {
      for (const route of ['/' + year, '/assets/reviews/' + year + '/review.png', '/assets/reviews/' + year + '/thumb.webp']) {
        assert.equal((await fetch(base + route, {method:'HEAD'})).status, 404, route);
      }
    }
    for (const engine of [chromium,webkit]) await test(engine,base);
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally { server.close(); }
});

