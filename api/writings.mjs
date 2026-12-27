import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import feed from '../tools/public-feed.cjs';

// Share one short-lived request across the list and article visits on a warm instance.
let archive, writings, latest, pending, refreshedAt = 0;
async function readPosts(slug) {
  // A reader may have seen a newer list on another server.
  if (Date.now() - refreshedAt < 10000 && (!slug || latest.some(post => post.slug === slug))) return latest;
  if (!pending) {
    pending = feed.fetchPublicFeed(7000).then(xml => {
      latest = writings.mergeFeed(xml, archive).posts;
      refreshedAt = Date.now();
      return latest;
    }).finally(() => { pending = null; });
  }
  return pending;
}

export async function GET(request) {
  const url = new URL(request.url, 'https://www.seriaura.com');
  const slug = url.searchParams.get('slug');
  if (slug !== null && !/^[a-z0-9-]+$/.test(slug)) return new Response('Not found', {status:404});
  try {
    archive ??= JSON.parse(readFileSync(new URL('../writings/posts.json', import.meta.url), 'utf8'));
    latest ??= archive;
    writings ??= (await import('../tools/sync-substack.cjs')).default;
  } catch (error) {
    console.error(error);
    const reason = !archive ? 'archive' : error.code === 'ENOENT' ? 'assets'
      : error.code === 'ERR_REQUIRE_ESM' ? 'module-format'
      : ['MODULE_NOT_FOUND', 'ERR_MODULE_NOT_FOUND'].includes(error.code) ? 'dependencies' : 'renderer';
    return new Response('Writings temporarily unavailable', {status:503, headers:{'Cache-Control':'no-store', 'X-Writings-Error':reason}});
  }
  let posts;
  const headers = {'Vercel-CDN-Cache-Control':'public, max-age=10', 'Cache-Control':'max-age=0, must-revalidate'};
  try {
    posts = await readPosts(slug);
    headers['X-Writings-Source'] = 'feed';
  } catch (error) {
    console.error(error.message);
    // Keep the last good list. A link seen on another instance can still open on Substack.
    posts = latest;
    headers['X-Writings-Source'] = 'backup';
    if (slug && !posts.some(post => post.slug === slug)) {
      return Response.redirect(feed.source + '/p/' + slug, 307);
    }
  }
  if (!slug) return Response.json({html:writings.renderHomeWritings(posts)}, {headers});

  const index = posts.findIndex(post => post.slug === slug);
  if (index === -1) return new Response('Not found', {status:404, headers:{'Cache-Control':'no-store'}});
  // A Substack edit may change only the body, leaving both URL and date intact.
  const revision = createHash('sha256').update(JSON.stringify(posts[index])).digest('hex');
  headers['X-Article-Revision'] = revision;
  headers['X-Writings-Checked'] = String(refreshedAt);
  headers['Content-Type'] = 'text/html; charset=utf-8';
  if (request.method === 'HEAD') return new Response(null, {headers});
  // The production build generates this same pair for every archived post.
  // A local function can still serve the unbuilt checkout.
  let html = writings.renderArticle(posts, index, {bundled:process.env.VERCEL_ENV === 'production'});
  // Relative links between posts must also work for a shared URL without a trailing slash.
  html = html.replace('<head>', `<head>\n  <base href="/writings/${slug}/">`);
  if (process.env.VERCEL_ENV === 'production') {
    html = html.replace('</body>', `<script defer src="/live-article.js" data-revision="${revision}" data-checked="${refreshedAt}"></script>
<script defer src="/analytics.js"></script>
</body>`);
  }
  return new Response(html, {headers});
}

export const HEAD = GET;
