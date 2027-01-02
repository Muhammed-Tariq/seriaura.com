// Generate local, double-clickable previews without a server. Browsers
// restrict fetch() and reading adjacent PNG pixels under the file: scheme.
// Keep each year's canvas inputs in its own lazy local script instead.
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('esbuild');
const { reviewYears, lensMasks } = require('./review-tiles.cjs');

const output = path.resolve(__dirname, '../.preview-refresh/year-in-review');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const local = `
  const start = document.documentElement.dataset.year;
  const years = window.reviewArchive;
  export function raster(url) {
    const [year, name] = url.split('/').slice(-2);
    return years[year].images[name] || url;
  }
  export async function scoreFor(folder) {
    return years[folder.split('/').at(-2)].score;
  }
  export async function photoMap(folder) {
    return years[folder.split('/').at(-2)].photos;
  }
  export async function pageFor(link) {
    const year = link.textContent;
    if (!years[year]) {
      await new Promise((resolve,reject) => {
        const script = document.createElement('script');
        script.src = year + '-art.js';
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    }
    // file: URLs allow same-document changes only to query and fragment.
    const url = new URL(location.href);
    url.search = start === year ? '' : '?year=' + year;
    return { html: years[year].html, url: url.href };
  }
`;

async function preview() {
  const bundle = await build({
    entryPoints: [path.join(__dirname, '../assets/reviews/viewer.js')],
    bundle: true, format: 'iife', write: false, minify: true, charset: 'utf8',
    define: { LENS_MASKS: JSON.stringify(await lensMasks(path.resolve(__dirname, '..'))) },
    plugins: [{
      name: 'local-review-art',
      setup(builder) {
        builder.onLoad({ filter: /[\\/]reviews[\\/]sources\.js$/ }, () => ({ contents: local }));
      },
    }],
  });
  const js = bundle.outputFiles[0].text;
  if (!js.includes('reviewArchive')) throw Error('Missing file preview loader');
  const css = ['layout-choices.css','typography.css','assets/reviews/gallery.css']
    .map(read).join('\n').replaceAll('url(../fonts/', 'url(../../assets/fonts/');
  fs.mkdirSync(output, { recursive: true });
  for (const year of reviewYears) {
    const base = 'assets/reviews/' + year + '/';
    const names = ['wordmark.webp','hearts.webp','sky.webp','cuts.webp','overview.webp'];
    if (year === 2026) names.push('lights.webp','quiet.webp','objectives.webp','ink.webp','window.webp',
      'albums.webp','emblem.webp','outlines.webp','ribbons.webp','ribbons-hd.webp','orbit.webp','impact.webp','meteor.webp','inlays.webp');
    const images = Object.fromEntries(names.map(name => {
      const bytes = fs.readFileSync(path.resolve(__dirname, '..', base + name));
      return [name, 'data:image/' + name.split('.').pop() + ';base64,' + bytes.toString('base64')];
    }));
    const html = read(year + '/index.html')
      .replace(/<link rel="(?:preload|stylesheet)"[^>]*>/g, '')
      .replace(/<script type="module"[^<]+<\/script>/, '')
      .replace(/href="\/(\d{4})"/g, 'href="$1.html"')
      .replace('href="/home"', 'href="https://www.seriaura.com/home"')
      .replaceAll('"/assets/', '"../../assets/');
    const score = JSON.parse(read(base + 'motion.json'));
    const photos = JSON.parse(read(base + 'photos.json'));
    const data = 'window.reviewArchive[' + year + ']=' +
      JSON.stringify({ html, score, photos, images }).replaceAll('<', '\\u003c') + ';';
    fs.writeFileSync(path.join(output, year + '-art.js'), data);
    // Reuse the year file for both a direct open and year switching. Keep
    // the HTML small enough to parse while the artwork loads from disk.
    const preview = html.replace('</head>', () => `<style>${css}</style>
        <script>window.reviewArchive = {};</script>
        <script defer src="${year}-art.js"></script>
      </head>`)
      .replace('</body>', () => `<script>
        const requested = new URL(location.href).searchParams.get('year');
        if (${JSON.stringify(reviewYears.map(String))}.includes(requested) && requested !== document.documentElement.dataset.year) {
          location.replace(requested + '.html');
        } else {
          document.addEventListener('DOMContentLoaded', () => {
            if (!window.reviewArchive[${year}]) {
              document.documentElement.classList.remove('pending');
              return;
            }
            ${js}
          }, { once: true });
        }
      </script></body>`);
    fs.writeFileSync(path.join(output, year + '.html'), preview);
  }
  console.log('Open ' + path.join(output, '2026.html'));
}
preview().catch(err => { console.error(err); process.exitCode = 1; });
