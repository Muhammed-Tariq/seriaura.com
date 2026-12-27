const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

function siteVersion() {
  const git = args => execFileSync('git', args, {encoding:'utf8', stdio:['ignore','pipe','pipe']}).trim();
  const revision = process.env.VERCEL_GIT_COMMIT_SHA || git(['rev-parse','HEAD']);
  try {
    const date = git(['show','-s','--format=%cI',revision]);
    return {revision, updatedAt:new Date(date).toISOString()};
  } catch (error) {
    // Source archives can carry the deployment SHA without the Git objects.
    if (!process.env.VERCEL_GIT_COMMIT_SHA) throw error;
    const saved = JSON.parse(fs.readFileSync('site-version.json','utf8'));
    if (saved.revision === revision && Number.isFinite(Date.parse(saved.updatedAt))) return saved;
    return {revision, updatedAt:new Date().toISOString()};
  }
}

function stampSite(directory = '.', {embedFooter = false} = {}) {
  const version = siteVersion();
  fs.writeFileSync(path.join(directory,'site-version.json'), JSON.stringify(version,null,2)+'\n');
  if (embedFooter) {
    const file = path.join(directory, 'footer.js');
    const source = fs.readFileSync(file, 'utf8');
    const stamped = source.replace(/\/\/ updated-at:start[\s\S]*?\/\/ updated-at:end/,
      `showUpdated(${JSON.stringify(version.updatedAt)});`);
    if (stamped === source) throw new Error('Missing footer deployment timestamp markers');
    fs.writeFileSync(file, stamped);
  }
}
if (require.main === module) stampSite();
module.exports = {stampSite};
