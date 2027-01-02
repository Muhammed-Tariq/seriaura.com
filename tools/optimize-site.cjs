// Production-only optimisations. The checkout works without a build or native modules.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { buildSync, transformSync } = require('esbuild');
const { load } = require('cheerio');
const { reviewYears, lensMasks } = require('./review-tiles.cjs');
const sharp = require('sharp');

// Only generate a second file when it actually saves bytes. Leave the original
// at its public URL for high-density displays, zoom and full-screen previews.
async function photos(output, directory, entry, targetWidth) {
  const folder = path.join(output, 'assets', directory);
  const variants = {};
  for (const name of fs.readdirSync(folder)) {
    if (!/\.(?:jpe?g|png|webp)$/i.test(name)) continue;
    const file = path.join(folder, name);
    const bytes = fs.statSync(file).size;
    if (bytes < 45000) continue;
    const image = sharp(file);
    const meta = await image.metadata();
    const sourceWidth = meta.autoOrient.width;
    const width = directory === 'photos' && /\.jpe?g$/i.test(name) ? 800 : targetWidth;
    if (sourceWidth <= width || meta.pages > 1) continue;
    const buffer = await image.autoOrient().resize({ width }).webp({ quality: 88 }).toBuffer();
    if (buffer.length > bytes * 0.75) continue;
    fs.mkdirSync(path.join(folder, 'small'), { recursive: true });
    fs.writeFileSync(path.join(folder, 'small', name.replace(/\.webp$/i, '') + '.webp'), buffer);
    variants[name] = [width, sourceWidth];
  }
  const file = path.join(output, entry);
  fs.writeFileSync(
    file,
    'window.photoVariants=' + JSON.stringify(variants) + ';\n' + fs.readFileSync(file, 'utf8')
  );
}

// Leave the large social image and full-screen countdown assets intact.
async function thumbnails(output) {
  const assets = path.join(output, 'assets');
  await sharp(path.join(assets, 'favicon.png'))
    .resize(128, 128, { fit: 'contain', background: '#00000000' })
    .png()
    .toFile(path.join(assets, 'tab-icon.png'));
  const page = path.join(output, 'credits', 'index.html');
  let html = fs.readFileSync(page, 'utf8');
  for (const [, name] of html.matchAll(/data-poster="\.\.\/assets\/events\/([\w-]+-poster\.webp)"/g)) {
    const file = path.join(assets, 'events', name);
    const bytes = await sharp(file)
      .resize({ width: 960, withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
    if (bytes.length > fs.statSync(file).size * 0.75) continue;
    fs.writeFileSync(path.join(assets, 'events', 'small-' + name), bytes);
    html = html.replaceAll('events/' + name, 'events/small-' + name);
  }
  fs.writeFileSync(page, html);
}

// Keep each classic script's scope and original directory. Only coalesce
// consecutive styles or deferred scripts with simple local URLs. In particular
// inline scripts, modules, data attributes, and third-party libraries stay put.
async function optimize(output) {
  const read = (name) => fs.readFileSync(path.join(output, name), 'utf8');
  const files = fs.readdirSync(output, { recursive: true });
  const bundles = new Map();
  const articleSources = new Map();
  // Include only the fields replaced during a year switch. This keeps the
  // authored pages authoritative and removes a round trip before the next
  // image can start loading. Never copy analytics or page scripts here.
  const pages = {};
  for (const year of reviewYears) {
    const $ = load(read(year + '/index.html'));
    $('head').children().not('title,link[rel="canonical"],meta[name="description"],meta[name="robots"]').remove();
    const nodes = $('h1,.download,#print');
    if (nodes.length !== 3 || +$('html').attr('data-year') !== year) throw Error('Invalid review page ' + year);
    $('body').empty().append(nodes);
    pages[year] = $.html().replace(/>\s+</g, '><');
  }
  // All three review pages share this entry point. Resolve its static
  // imports at build time so a cold visit needs just one module request.
  const viewer = path.join('assets', 'reviews', 'viewer.js');
  const entry = path.join(output, viewer);
  const review = buildSync({
    entryPoints: [entry], bundle: true, write: false, minify: true,
    format: 'esm', charset: 'utf8',
    define: {
      REVIEW_PAGES: JSON.stringify(pages),
      LENS_MASKS: JSON.stringify(await lensMasks(output)),
    },
  });
  fs.writeFileSync(entry, review.outputFiles[0].contents);
  function bundle(sources, extension, article) {
    const key = (article ? 'article:' : '') + sources.join('|');
    if (bundles.has(key)) return bundles.get(key);
    if (article) {
      if (articleSources.has(extension)) {
        throw new Error(
          'Conflicting article templates for ' + extension + '. Sync the archive before building.'
        );
      }
      articleSources.set(extension, sources);
    }
    const body = sources.map(read).join(extension === 'css' ? '\n' : '\n;\n');
    const hash = createHash('sha256').update(body).digest('hex').slice(0, 12);
    const name = (article ? 'article-page' : 'site-' + hash) + '.' + extension;
    fs.writeFileSync(path.join(output, path.dirname(sources[0]), name), body);
    bundles.set(key, name);
    return name;
  }
  // Inline same-directory CSS imports before joining stylesheets.
  for (const file of files) {
    if (file === viewer || !/\.(m?js|css)$/.test(file) || /(^|[\\/])vendor[\\/]/.test(file)) continue;
    let source = read(file);
    const loader = file.endsWith('.css') ? 'css' : 'js';
    if (loader === 'css')
      source = source.replace(/@import url\('([\w-]+\.css)'\);/g, (_, name) =>
        read(path.join(path.dirname(file), name))
      );
    const { code } = transformSync(source, { loader, minify: true, charset: 'utf8', sourcefile: file });
    fs.writeFileSync(path.join(output, file), code);
  }
  for (const file of files) {
    if (!file.endsWith('.html')) continue;
    let html = read(file).replace(/(<link rel="icon"[^>]*?assets\/)favicon\.png/g, '$1tab-icon.png');
    if (file.startsWith('nationalrail')) {
      fs.writeFileSync(path.join(output, file), html);
      continue;
    }
    const article = /^writings[\\/][\w-]+[\\/]index\.html$/.test(file);
    for (const [type, pattern] of [
      ['css', /<link rel="stylesheet" href="([.\w/-]+\.css)">/g],
      ['js', /<script src="([.\w/-]+\.js)" defer><\/script>/g],
    ]) {
      const changes = [];
      let group;
      for (const match of html.matchAll(pattern)) {
        const url = match[1],
          base = url.slice(0, url.lastIndexOf('/') + 1);
        const source = path.normalize(
          url.startsWith('/') ? url.slice(1) : path.join(path.dirname(file), url)
        );
        if (
          !group ||
          base !== group.base ||
          (type === 'js' && /<script\b/.test(html.slice(group.end, match.index)))
        ) {
          group = { base, files: [], tags: [] };
          changes.push(group);
        }
        group.tags.push(match);
        group.files.push(source);
        group.end = match.index + match[0].length;
      }
      // Live articles use fixed filenames, so fail a build if the template
      // ever needs several separate bundles or starts loading nested assets.
      if (article && (changes.length !== 1 || changes[0].base !== '../../' || changes[0].tags.length < 2)) {
        throw new Error('Unexpected article asset layout in ' + file);
      }
      for (const { base, files: groupFiles, tags } of changes) {
        if (tags.length < 2) continue;
        const url = base + bundle(groupFiles, type, article);
        for (const [i, tag] of tags.entries())
          html = html.replace(tag[0], i ? '' : tag[0].replace(tag[1], url));
      }
    }
    fs.writeFileSync(path.join(output, file), html);
  }
}

async function optimizeSite(output) {
  await Promise.all([
    thumbnails(output),
    photos(output, 'photos', 'script.js', 480),
    photos(output, 'vibes', 'vibes/vibes.js', 800),
  ]);
  await optimize(output);
}
module.exports = { optimizeSite };
