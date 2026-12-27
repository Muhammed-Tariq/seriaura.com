import assert from 'node:assert/strict';
import test from 'node:test';
import {GET, HEAD} from '../api/writings.mjs';
import archive from '../writings/posts.json' with {type:'json'};
import {load} from 'cheerio';

const read = (query = '') => GET(new Request('https://www.seriaura.com/api/writings' + query));
const published = new Date(Date.parse(archive[0].published) + 60000).toUTCString();
const xml = `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><item>
  <link>https://muhammedtariq.substack.com/p/just-published</link>
  <title><![CDATA[Rock &amp; roll]]></title><pubDate>${published}</pubDate>
  <description>Published a minute later</description>
  <content:encoded><![CDATA[<p onclick="bad()">A short post.</p><script>bad()</script>
    <a href="https://muhammedtariq.substack.com/p/${archive[0].slug}">Earlier</a>]]></content:encoded>
</item></channel></rss>`;

test('a new public RSS post is readable before any GitHub commit', async t => {
  const upstream = t.mock.method(globalThis, 'fetch', async () => new Response(xml));
  const [list, page] = await Promise.all([read(), read('?slug=just-published')]);
  assert.equal(upstream.mock.callCount(), 1);
  const home = load((await list.json()).html);
  assert.equal(home('.post-link').length, 4);
  assert.equal(home('.post-link').first().find('.post-pin').length, 1);
  assert.equal(home('.post-link').eq(1).attr('href'), 'writings/just-published/');
  assert.equal(page.status, 200);
  const article = load(await page.text());
  assert.equal(article('h1').text(), 'Rock & roll');
  assert.equal(article('.post-body p').text(), 'A short post.');
  assert.equal(article('.post-body script, [onclick]').length, 0);
  assert.equal(article('.post-body a').attr('href'), `../${archive[0].slug}/`);
  assert.equal(article('link[rel=canonical]').attr('href'), 'https://muhammedtariq.substack.com/p/just-published');
  assert.equal(article('script[src="/analytics.js"]').length, process.env.VERCEL_ENV === 'production' ? 1 : 0);
  const bundled = process.env.VERCEL_ENV === 'production';
  assert.equal(article('script[src$="article-page.js"]').length, bundled ? 1 : 0);
  assert.equal(article('link[href$="article-page.css"]').length, bundled ? 1 : 0);
  assert.equal((await read('?slug=unknown-article')).status, 404);
  assert.equal((await read('?slug=../other')).status, 404);

  // Simulate a failure after the short cache expires.
  const later = Date.now() + 30000;
  t.mock.method(Date, 'now', () => later);
  upstream.mock.mockImplementation(async () => new Response('Unavailable', {status:403}));
  t.mock.method(console, 'error', () => {});
  const failed = await read('?slug=another-post');
  assert.equal(failed.status, 307);
  assert.equal(failed.headers.get('location'), 'https://muhammedtariq.substack.com/p/another-post');
  assert.match((await (await read()).json()).html, /writings\/just-published\//);
});

test('archived articles pick up edits without changing their URL or publication date', async t => {
  const post = archive.find(post => post.slug === 'excellence-born-of-insecurity');
  const query = '?slug=' + post.slug;
  const head = () => HEAD(new Request('https://www.seriaura.com/api/writings' + query, {method:'HEAD'}));
  let now = Date.now() + 60000;
  t.mock.method(Date, 'now', () => now);
  let content = xml.replace('/p/just-published', '/p/' + post.slug)
    .replace(published, new Date(post.published).toUTCString())
    .replace('Rock &amp; roll', 'Updated title').replace('Published a minute later', 'Edited summary');
  t.mock.method(globalThis, 'fetch', async () => new Response(content));

  const first = await read(query);
  const revision = first.headers.get('X-Article-Revision');
  assert.ok(revision);
  const article = load(await first.text());
  assert.equal(article('h1').text(), 'Updated title');
  assert.equal(article('.post-body p').text(), 'A short post.');
  assert.equal(article('time').attr('datetime'), post.published);
  assert.equal(article('script[src="/live-article.js"]').attr('data-revision'), process.env.VERCEL_ENV === 'production' ? revision : undefined);
  const list = load((await (await read()).json()).html);
  assert.equal(list('.post-link').first().attr('href'), 'writings/' + post.slug + '/');
  assert.equal(list('.post-link').first().find('.post-pin').length, 1);
  assert.equal(list('.post-summary > p').first().text(), 'Edited summary');

  now += 30000;
  assert.equal((await head()).headers.get('X-Article-Revision'), revision);
  content = content.replace('A short post.', 'An edited paragraph.');
  now += 30000;
  const changed = await head();
  assert.equal(changed.status, 200);
  assert.equal(await changed.text(), '');
  assert.notEqual(changed.headers.get('X-Article-Revision'), revision);
  assert.equal(changed.headers.get('X-Writings-Source'), 'feed');
  assert.equal(changed.headers.get('X-Writings-Checked'), String(now));
  const edited = await read(query);
  assert.equal(edited.headers.get('X-Article-Revision'), changed.headers.get('X-Article-Revision'));
  assert.equal(load(await edited.text())('.post-body p').text(), 'An edited paragraph.');

  now += 30000;
  content = 'Not a feed';
  t.mock.method(console, 'error', () => {});
  const fallback = await read(query);
  assert.equal(fallback.headers.get('X-Writings-Source'), 'backup');
  assert.equal(fallback.headers.get('X-Article-Revision'), changed.headers.get('X-Article-Revision'));
});
