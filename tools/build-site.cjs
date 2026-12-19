const fs = require('node:fs');
const path = require('node:path');
const {stampSite} = require('./stamp-site.cjs');

// The same static files serve every route; RSS and GitHub access are unnecessary at build time.
const output = '_site';
fs.mkdirSync(output,{recursive:true});
const directories = ['assets','brand-guidelines','countdowns','credits','home','musings','nationalrail','thousings','vibes','vibing','writings'];
for (const name of directories) fs.cpSync(name,path.join(output,name),{recursive:true});
for (const name of fs.readdirSync('.')) {
  if (/\.(html|css|js)$/.test(name) || name === 'now-archive.json' || name === 'CNAME') {
    fs.copyFileSync(name,path.join(output,name));
  }
}

// Skip redirect pages so only their destinations count as page views.
if (process.env.VERCEL_ENV === 'production') {
  const beacon = `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"541eead2a71e4750abd88ffa8cd8dc01"}'></script>`;
  for (const name of fs.readdirSync(output, {recursive:true})) {
    if (!name.endsWith('.html')) continue;
    const file = path.join(output, name);
    const html = fs.readFileSync(file, 'utf8');
    if (/<meta\b[^>]*http-equiv=["']refresh["']/i.test(html) || html.includes('data-cf-beacon')) continue;
    fs.writeFileSync(file, html.replace(/<\/body>/i, `${beacon}\n$&`));
  }
}
stampSite(output);
