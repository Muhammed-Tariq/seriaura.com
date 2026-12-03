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
stampSite(output);
