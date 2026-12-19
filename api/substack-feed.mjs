import feed from '../tools/public-feed.cjs';

export async function GET() {
  try {
    const xml = await feed.fetchPublicFeed();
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
