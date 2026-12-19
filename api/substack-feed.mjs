// Serve only the site's public publication. Never forward visitor headers or cookies.
export async function GET() {
  try {
    const feed = await fetch('https://muhammedtariq.substack.com/feed', {
      headers: {
        'User-Agent': 'SeriauraRSS/1.0 (+https://www.seriaura.com/writings)',
        Accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8'
      },
      redirect: 'error',
      signal: AbortSignal.timeout(10000)
    });
    if (!feed.ok) throw new Error(`Substack returned HTTP ${feed.status}`);
    const xml = await feed.text();
    if (!/<rss\b/i.test(xml) || !/<item\b/i.test(xml)) throw new Error('Missing RSS items');
    return new Response(xml, {headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'X-Content-Type-Options': 'nosniff',
      'Vercel-CDN-Cache-Control': 'public, max-age=600'
    }});
  } catch (error) {
    console.error(error.message);
    return new Response('Public feed unavailable', {status:502, headers:{'Cache-Control':'no-store'}});
  }
}
