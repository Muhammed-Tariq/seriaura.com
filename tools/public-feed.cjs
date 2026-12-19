// Only fetch the public publication, without forwarding visitor headers or cookies.
const source = 'https://muhammedtariq.substack.com';
async function fetchPublicFeed(timeout = 10000) {
  const feed = await fetch(source + '/feed', {
    headers: {
      'User-Agent': 'SeriauraRSS/1.0 (+https://www.seriaura.com/writings)',
      Accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8'
    },
    redirect: 'error',
    signal: AbortSignal.timeout(timeout)
  });
  if (!feed.ok) throw new Error(`Substack returned HTTP ${feed.status}`);
  const xml = await feed.text();
  if (!/<rss\b/i.test(xml) || !/<item\b/i.test(xml)) throw new Error('Missing RSS items');
  return xml;
}
module.exports = {source, fetchPublicFeed};
