import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { publicAdsResponse } from './worker.mjs';
test('private implementation paths and API routes are never SPA fallback', async () => {
  const env = { ASSETS: { fetch() { assert.fail('assets requested'); } } };
  for (const path of ['/.env', '/.git/config', '/api/unknown']) assert.equal((await worker.fetch(new Request(`https://example.test${path}`), env)).status, 404);
});
test('write requests are refused by the public portfolio', async () => {
  assert.equal((await worker.fetch(new Request('https://example.test/', { method: 'POST' }), {})).status, 405);
});
test('compiled assets retain public cache and security headers', async () => {
  const response = await worker.fetch(new Request('https://example.test/assets/app.js'), { ASSETS: { fetch: async () => new Response('public') } });
  assert.equal(await response.text(), 'public');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('cache-control'), 'public, max-age=31536000, immutable');
});
test('named detail addresses serve the compiled index, unknown addresses and missing files are 404', async () => {
  const visited = [];
  const env = { ASSETS: { fetch: async request => {
    const path = new URL(request.url).pathname;
    visited.push(path);
    // Static Assets normalizes /index.html to /; fetching / internally avoids
    // redirecting the visitor away from their original application route.
    if (path === '/index.html') return new Response(null, { status: 307, headers: { Location: '/' } });
    if (path === '/404') return new Response('not found page', { status: 200 });
    return new Response(path === '/' ? 'current SPA' : 'missing', { status: path === '/' ? 200 : 404 });
  } } };
  const response = await worker.fetch(new Request('https://example.test/about'), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'current SPA');
  assert.deepEqual(visited, ['/']);
  assert.equal((await worker.fetch(new Request('https://example.test/missing.js'), env)).status, 404);
  const unknown = await worker.fetch(new Request('https://example.test/no-such-page-xyz'), env);
  assert.equal(unknown.status, 404);
  assert.equal(await unknown.text(), 'not found page');
});
test('plain HTTP moves to HTTPS with 308 and HTTPS responses carry HSTS', async () => {
  for (const p of ['/', '/contact', '/services-guide?x=1']) {
    const r = await worker.fetch(new Request('http://collective.nadaun.co' + p), {});
    assert.equal(r.status, 308); assert.equal(r.headers.get('Location'), 'https://collective.nadaun.co' + p);
  }
  const r = await worker.fetch(new Request('https://collective.nadaun.co/assets/a.js'), { ASSETS: { fetch: async () => new Response('x') } });
  assert.equal(r.headers.get('Strict-Transport-Security'), 'max-age=31536000');
});
test('detail addresses get their own title, description and canonical', async () => {
  const shell = '<html><head><title>나다운 컬렉티브 | NADAUN COLLECTIVE</title><meta name="description" content="home" /><link rel="canonical" href="https://collective.nadaun.co/" /><meta property="og:url" content="https://collective.nadaun.co/" /></head><body></body></html>';
  const env = { ASSETS: { fetch: async () => new Response(shell, { headers: { 'Content-Type': 'text/html' } }) } };
  const r = await worker.fetch(new Request('https://collective.nadaun.co/contact'), env);
  const html = await r.text();
  assert.equal(r.status, 200);
  assert.match(html, /<title>프로젝트 문의 \| NADAUN COLLECTIVE<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/collective\.nadaun\.co\/contact"/);
  assert.match(html, /og:url" content="https:\/\/collective\.nadaun\.co\/contact"/);
  assert.doesNotMatch(html, /adsbygoogle/);
  const slash = await worker.fetch(new Request('https://collective.nadaun.co/contact/'), env);
  assert.equal(slash.status, 308); assert.equal(slash.headers.get('Location'), 'https://collective.nadaun.co/contact');
});

test('approved public hosts receive one async loader and account meta without changing content', async () => {
  const original = '<html><head><title>Approved</title></head><body><main>Original motion and media</main></body></html>';
  for (const host of ['collective.nadaun.co', 'nadaun.co']) for (const path of ['/', '/index.html', '/services-guide', '/services-guide.html']) {
    const response = await publicAdsResponse(new Response(original, { headers: { 'Content-Type': 'text/html', 'ETag': 'old', 'Content-Encoding': 'gzip' } }), new Request('https://' + host + path));
    const html = await response.text();
    assert.equal((html.match(/pagead\/js\/adsbygoogle\.js/g) || []).length, 1);
    assert.equal((html.match(/name="google-adsense-account"/g) || []).length, 1);
    assert.match(html, /<script async src="https:\/\/pagead2\.googlesyndication\.com/);
    assert.match(html, /<main>Original motion and media<\/main>/);
    assert.equal(response.status, 200); assert.equal(response.headers.get('ETag'), null); assert.equal(response.headers.get('Content-Encoding'), null);
  }
});
test('unapproved hosts, sensitive paths, redirects and assets remain byte-identical', async () => {
  const original = '<html><head></head><body>Unchanged</body></html>';
  for (const url of ['https://collective.nadaun.co/login', 'https://collective.nadaun.co/account', 'https://collective.nadaun.co/checkout', 'https://collective.nadaun.co/about', 'https://unapproved.invalid/']) {
    const response = await publicAdsResponse(new Response(original, { headers: { 'Content-Type': 'text/html' } }), new Request(url));
    assert.equal(await response.text(), original);
  }
  for (const [status,type] of [[404,'text/html'],[200,'application/json']]) {
    const response = await publicAdsResponse(new Response(original,{status,headers:{'Content-Type':type}}),new Request('https://collective.nadaun.co/'));
    assert.equal(await response.text(),original);assert.equal(response.status,status);
  }
});
test('existing valid AdSense tags are never duplicated', async () => {
  const once = await publicAdsResponse(new Response('<html><head></head><body>content</body></html>', { headers: { 'Content-Type': 'text/html' } }), new Request('https://collective.nadaun.co/'));
  const html = await once.text();
  const twice = await publicAdsResponse(new Response(html, { headers: { 'Content-Type': 'text/html' } }), new Request('https://collective.nadaun.co/'));
  assert.equal(await twice.text(),html);
});

import { readFileSync } from 'node:fs';
import { checkHomeJsonLd } from './jsonld-guard.mjs';
test('home structured data links directly to Collective pages', () => {
  checkHomeJsonLd(readFileSync(new URL('../index.html', import.meta.url), 'utf8'));
});
test('JSON-LD guard catches nested redirects and preserves other services', () => {
  const block = url => '<script type="application/ld+json">' + JSON.stringify({'@graph': [{url}]}) + '</script>';
  const good = block('https://photo.nadaun.co/services-guide.html') + block('/services-guide#starlogin');
  checkHomeJsonLd(good);
  for (const url of ['https://collective.nadaun.co/services-guide.html', '/services-guide.html?x=1#faq', 'https://nadaun.co/contact.html'])
    assert.throws(() => checkHomeJsonLd(good + block(url)), /canonical/);
  assert.throws(() => checkHomeJsonLd(''), /Missing/);
});
test('a missing image or script is never cached, while a real one keeps the one-year cache', async () => {
  const env = { ASSETS: { fetch: async request => {
    const { pathname } = new URL(request.url);
    if (pathname === '/404') return new Response('missing', { headers: { 'Content-Type': 'text/html' } });
    return new Response('x', { status: pathname.includes('gone') ? 404 : 200 });
  } } };
  const cache = async p => { const r = await worker.fetch(new Request('https://collective.nadaun.co' + p), env); return [r.status, r.headers.get('Cache-Control')]; };
  for (const p of ['/starlogin/gone.webp', '/assets/gone.js']) assert.deepEqual(await cache(p), [404, 'no-store']);
  for (const p of ['/starlogin/ive.webp', '/assets/app.js']) assert.deepEqual(await cache(p), [200, 'public, max-age=31536000, immutable']);
});
