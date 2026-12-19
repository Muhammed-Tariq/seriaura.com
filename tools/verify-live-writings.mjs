import assert from 'node:assert/strict';
import test from 'node:test';
import {GET} from '../api/writings.mjs';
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
