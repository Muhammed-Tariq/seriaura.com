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

function stampSite(directory = '.') {
  fs.writeFileSync(path.join(directory,'site-version.json'), JSON.stringify(siteVersion(),null,2)+'\n');
}
if (require.main === module) stampSite();
module.exports = {stampSite};
