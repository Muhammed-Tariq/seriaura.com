import archive from '../writings/posts.json' with {type:'json'};
import feed from '../tools/public-feed.cjs';
import writings from '../tools/sync-substack.cjs';

// Share one short-lived request across the list and article visits on a warm instance.
let pending, refreshedAt = 0;
let latest = archive;
async function readPosts(slug) {
  // A reader may have seen a newer list on another server.
  if (Date.now() - refreshedAt < 10000 && (!slug || latest.some(post => post.slug === slug))) return latest;
  if (!pending) {
    pending = feed.fetchPublicFeed(7000).then(xml => {
      latest = writings.mergeFeed(xml, archive, {onlyNew:true}).posts;
      refreshedAt = Date.now();
      return latest;
    }).finally(() => { pending = null; });
  }
  return pending;
}

export async function GET(request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get('slug');
  if (slug !== null && !/^[a-z0-9-]+$/.test(slug)) return new Response('Not found', {status:404});
  let posts;
  try {
    posts = await readPosts(slug);
  } catch (error) {
    console.error(error.message);
    // Keep the last good list. A link seen on another instance can still open on Substack.
    posts = latest;
    if (slug && !posts.some(post => post.slug === slug)) {
      return Response.redirect(feed.source + '/p/' + slug, 307);
    }
  }
  const headers = {'Vercel-CDN-Cache-Control':'public, max-age=10', 'Cache-Control':'max-age=0, must-revalidate'};
  if (!slug) return Response.json({html:writings.renderHomeWritings(posts)}, {headers});

  const index = posts.findIndex(post => post.slug === slug);
  if (index === -1) return new Response('Not found', {status:404, headers:{'Cache-Control':'no-store'}});
  let html = writings.renderArticle(posts, index);
  // Relative links between posts must also work for a shared URL without a trailing slash.
  html = html.replace('<head>', `<head>\n  <base href="/writings/${slug}/">`);
  if (process.env.VERCEL_ENV === 'production') {
    html = html.replace('</body>', '<script defer src="/analytics.js"></script>\n</body>');
  }
  return new Response(html, {headers:{...headers, 'Content-Type':'text/html; charset=utf-8'}});
}
