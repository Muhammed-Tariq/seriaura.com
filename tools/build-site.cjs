const fs = require('node:fs');
const path = require('node:path');
const { stampSite } = require('./stamp-site.cjs');
const { packRail } = require('./pack-rail.cjs');
const { optimizeSite } = require('./optimize-site.cjs');
const { reviewYears, tileReviews } = require('./review-tiles.cjs');

// The same static files serve every route; RSS and GitHub access are unnecessary at build time.
const output = path.resolve(__dirname, '..', '_site');
// Rebuild only this generated directory. Stale posts and old bundles must
// never be published by a subsequent local build.
if (fs.existsSync(output)) {
  if (fs.lstatSync(output).isSymbolicLink()) throw Error('Unexpected link at _site');
  fs.rmSync(output, { recursive: true });
}
fs.mkdirSync(output, { recursive: true });
const directories = [
  ...reviewYears.map(String),
  'assets',
  'brand-guidelines',
  'countdowns',
  'credits',
  'home',
  'musings',
  'nationalrail',
  'thousings',
  'vibes',
  'vibing',
  'writings',
];
for (const name of directories) fs.cpSync(name, path.join(output, name), { recursive: true });
packRail(path.join(output, 'nationalrail'));
for (const name of fs.readdirSync('.')) {
  if (/\.(html|css|js)$/.test(name) || name === 'now-archive.json' || name === 'CNAME') {
    fs.copyFileSync(name, path.join(output, name));
  }
}

// Skip redirect pages so only their destinations count as page views.
if (process.env.VERCEL_ENV === 'production') {
  const analytics = '<script defer src="/analytics.js"></script>';
  for (const name of fs.readdirSync(output, { recursive: true })) {
    if (!name.endsWith('.html') || name === path.join('assets', 'reviews', '2026', 'oxford.html')) continue;
    const file = path.join(output, name);
    const html = fs.readFileSync(file, 'utf8');
    if (/<meta\b[^>]*http-equiv=["']refresh["']/i.test(html) || html.includes('src="/analytics.js"'))
      continue;
    fs.writeFileSync(file, html.replace(/<\/body>/i, `${analytics}\n$&`));
  }
}
stampSite(output, { embedFooter: true });
tileReviews(output).then(() => optimizeSite(output)).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
