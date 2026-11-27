// Record the first publish run for each revision of the files served by the site.
const fs = require('node:fs');
const revision = process.argv[2];
if (!revision) throw new Error('No revision found for the public site files');
const file = 'site-version.json';
if (revision !== JSON.parse(fs.readFileSync(file, 'utf8')).revision) {
  const version = {revision, updatedAt:new Date().toISOString()};
  fs.writeFileSync(file, JSON.stringify(version, null, 2) + '\n');
}
