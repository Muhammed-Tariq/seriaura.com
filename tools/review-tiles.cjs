// Keep the downloadable PNG intact. Both sets of viewing tiles use the
// same two-pixel overlap, including at the right and bottom edges.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const { writeLens } = require('./review-magnify.cjs');
const reviewYears = [2024, 2025, 2026];
const tileSize = 960;
const bleed = 2;

// Most deep-zoom tiles replace everything underneath. Keep the original
// print under transparent tiles (including mosaics). Read the actual
// exports when bundling, so edits to the artwork cannot stale this list.
async function lensMasks(root) {
  const masks = {};
  for (const year of reviewYears) {
    const dir = path.join(root, 'assets', 'reviews', String(year), 'lens');
    const names = fs.readdirSync(dir).filter(name => name.endsWith('.webp')).sort();
    const meta = await Promise.all(names.map(name => sharp(path.join(dir, name)).metadata()));
    masks[year] = names.filter((_, i) => meta[i].hasAlpha !== false);
  }
  return masks;
}

async function writeTiles(dir, lossless) {
  const { data, info: { width, height, channels } } = await sharp(path.join(dir, 'review.png'))
    .raw().toBuffer({ resolveWithObject: true });
  const raw = { width, height, channels };
  const overview = sharp(data, { raw }).resize(3840);
  if (lossless) await overview.webp({ lossless: true }).toFile(path.join(dir, 'large.webp'));
  else await overview.webp({ quality: 86, smartSubsample: true }).toFile(path.join(dir, 'focus.webp'));

  fs.mkdirSync(path.join(dir, 'tiles'), { recursive: true });
  for (let y = 0; y < height; y += tileSize) {
    const row = [];
    for (let x = 0; x < width; x += tileSize) {
      const left = Math.max(0, x - bleed), top = Math.max(0, y - bleed);
      const file = path.join(dir, 'tiles', (x / tileSize) + '-' + (y / tileSize));
      const region = sharp(data, { raw }).extract({
        left, top,
        width: Math.min(x + tileSize + bleed, width) - left,
        height: Math.min(y + tileSize + bleed, height) - top,
      });
      row.push(lossless
        ? region.png({ compressionLevel: 6, adaptiveFiltering: true }).toFile(file + '.png')
        : region.webp({ quality: 94, smartSubsample: true }).toFile(file + '.webp'));
    }
    await Promise.all(row);
  }
}

// Both rows share the print's exact silhouette. Give the white mark a
// stronger stepped rim so its two lobes stay distinct at phone sizes.
async function writeHearts(dir) {
  const { pieces } = JSON.parse(fs.readFileSync(path.join(dir, 'motion.json')));
  const first = pieces.findIndex(p => p[6] === 'word') + 1;
  const row = Buffer.alloc(448 * 128 * 4);
  const brand = await sharp(path.join(dir, '../../brand/logo.png'))
    .extract({ left: 595, top: 0, width: 696, height: 72 }).ensureAlpha().raw().toBuffer();
  const [print, cuts] = await Promise.all(['overview', 'cuts'].map(name =>
    sharp(path.join(dir, name + '.webp')).removeAlpha().raw().toBuffer()));
  for (let i = 0; i < 7; i++) {
    const [x, y, w, h, , , kind] = pieces[first + i];
    if (!first || kind !== 'beat' || w > 64 || h > 64) throw Error('Check the seven hearts in ' + dir);
    for (let j = 0; j < h; j++) {
      for (let k = 0; k < w; k++) {
        const src = 3 * ((y + j) * 1920 + x + k);
        if (cuts[src] + 256 * cuts[src + 1] !== first + i + 1) continue;
        const dest = 4 * (j * 448 + i * 64 + k);
        print.copy(row, dest, src, src + 3);
        row[dest + 3] = 255;
        const dx = Math.abs(72 * (k + .5) / w - 36);
        const u = i * 104 + Math.floor(72 * (k + .5) / w);
        const v = Math.floor(72 * (j + .5) / h);
        const sample = 4 * (v * 696 + u);
        const rim = 4 * (i * 104 + 20);
        const face = brand[sample + 3] && brand[sample] > brand[rim];
        const notch = (dx < 5 && v < 17) || (dx < 10 && v < 8);
        const shade = notch ? 36 : face ? (i % 2 ? 255 : 247) : (i % 2 ? 142 : 157);
        const mono = dest + 448 * 64 * 4;
        row.fill(shade, mono, mono + 3);
        row[mono + 3] = 255;
      }
    }
  }
  await sharp(row, { raw: { width: 448, height: 128, channels: 4 } })
    .webp({ lossless: true, effort: 6 }).toFile(path.join(dir, 'hearts.webp'));
}

// Regenerate the checked-in assets after changing a print or its cutouts.
if (require.main === module) {
  const year = Number(process.argv[2]);
  if (process.argv[2] && !reviewYears.includes(year)) throw Error('Unknown year');
  (async () => {
    for (const y of year ? [year] : reviewYears) {
      const dir = path.resolve(__dirname, '../assets/reviews', String(y));
      await writeHearts(dir);
      await writeTiles(dir, false);
      await writeLens(dir);
    }
  })().catch(error => { console.error(error); process.exitCode = 1; });
}

async function tileReviews(output) {
  for (const year of reviewYears.map(String)) {
    await writeTiles(path.join(output, 'assets', 'reviews', year), true);
    const html = path.join(output, year, 'index.html');
    fs.writeFileSync(html, fs.readFileSync(html, 'utf8').replace('<html ', `<html data-tiles="${tileSize}" `));
  }
}
module.exports = { reviewYears, tileReviews, lensMasks };
