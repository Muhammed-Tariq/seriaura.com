// Generate lossless, independently decodable regions for the large reviews.
// Keep the original PNGs unchanged for downloads and script-free viewing.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const reviewYears = [2024, 2025, 2026];
const tileSize = 960;
const bleed = 2;

async function tileReviews(output) {
  for (const year of reviewYears.map(String)) {
    const dir = path.join(output, 'assets', 'reviews', year);
    const { data, info: { width, height, channels } } = await sharp(path.join(dir, 'review.png'))
      .raw().toBuffer({ resolveWithObject: true });
    const raw = { width, height, channels };
    fs.mkdirSync(path.join(dir, 'tiles'), { recursive: true });
    await sharp(data, { raw }).resize(3840).webp({ lossless: true }).toFile(path.join(dir, 'large.webp'));
    for (let y = 0; y < height; y += tileSize) {
      const row = [];
      for (let x = 0; x < width; x += tileSize) {
        const left = Math.max(0, x - bleed), top = Math.max(0, y - bleed);
        const file = path.join(dir, 'tiles', `${x / tileSize}-${y / tileSize}.png`);
        row.push(sharp(data, { raw }).extract({
          left, top,
          width: Math.min(x + tileSize + bleed, width) - left,
          height: Math.min(y + tileSize + bleed, height) - top,
        }).png({ compressionLevel: 6, adaptiveFiltering: true }).toFile(file));
      }
      await Promise.all(row);
    }
    const html = path.join(output, year, 'index.html');
    fs.writeFileSync(html, fs.readFileSync(html, 'utf8').replace('<html ', `<html data-tiles="${tileSize}" `));
  }
}
module.exports = { reviewYears, tileReviews };

