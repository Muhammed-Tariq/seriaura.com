// Local cold loads with a repeatable Vibes shuffle. Resource timing excludes
// the document and any work still in flight at the end of the sample.
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');
const { createServer } = require('./serve.cjs');

async function measure(browser, base, route) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 930 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (r) => {
    if (r.url().startsWith(base) && r.status() >= 400) errors.push(r.url() + ' ' + r.status());
  });
  try {
    await page.addInitScript(() => {
      let seed = 10;
      Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      performance.setResourceTimingBufferSize(500);
    });
    await page.goto(base + route, { waitUntil: 'domcontentloaded' });
    await page.locator('html.entrance-complete').waitFor();
    await page.waitForTimeout(150);
    if (errors.length) throw new Error(route + '\n' + errors.join('\n'));
    return await page.evaluate(() => {
      const resources = performance.getEntriesByType('resource');
      return {
        page: location.pathname,
        requests: resources.length,
        bytes: resources.reduce((sum, r) => sum + r.encodedBodySize, 0),
      };
    });
  } finally {
    await page.close();
  }
}

async function main() {
  const directory = process.argv.includes('--source') ? '.' : '_site';
  if (!existsSync(directory + '/index.html')) throw new Error('Run npm run build first.');
  const server = createServer(directory);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge' });
    const rows = [];
    for (const route of [
      '/',
      '/vibes/',
      '/writings/excellence-born-of-insecurity/',
      '/credits/',
      '/brand-guidelines/',
    ]) {
      rows.push(await measure(browser, base, route));
    }
    console.table(rows);
  } finally {
    await browser?.close();
    server.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
