import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkSubSiteLinks, checkLiveSubSiteLinks, siteLinks, REQUIRED_SITES } from './sub-site-links.mjs';

const ALL = REQUIRED_SITES.map(([host]) => `https://${host}/`).join(' ');
const site = async (t, files) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'sub-site-links-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const [name, body] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await writeFile(path.join(dir, name), body);
  }
  return dir;
};

test('links are read from markup, compiled code and JSON-LD, ignoring edge paths', () => {
  const links = siteLinks('<a href="https://photo.nadaun.co/">P</a> "url":"https://shop.nadaun.co/gifts.html" '
    + 'https://nadaun.co/cdn-cgi/content?id=abc "https://media.nadaun.co/a.webp" "https://example.com/x"');
  assert.deepEqual([...links.keys()].sort(), ['media.nadaun.co', 'photo.nadaun.co', 'shop.nadaun.co']);
  assert.deepEqual([...links.get('shop.nadaun.co')], ['https://shop.nadaun.co/gifts.html']);
});

test('a built site linking every sub-site passes', async t => {
  const dir = await site(t, { 'index.html': `<a href="https://photo.nadaun.co/">P</a>`, 'assets/app.js': ALL });
  const report = await checkSubSiteLinks(dir);
  assert.equal(report.required, REQUIRED_SITES.length);
  assert.ok(report.hosts.includes('signage.nadaun.co'));
});

test('dropping a sub-site link fails the release', async t => {
  const without = ALL.replace('https://signage.nadaun.co/ ', '');
  await assert.rejects(checkSubSiteLinks(await site(t, { 'assets/app.js': without })),
    /signage\.nadaun\.co .* has no link on the hub/);
});

test('a mistyped NADAUN address is rejected instead of silently 404ing', async t => {
  await assert.rejects(checkSubSiteLinks(await site(t, { 'assets/app.js': ALL + ' https://vidoe.nadaun.co/' })),
    /vidoe\.nadaun\.co is not a known NADAUN address/);
  await assert.rejects(checkSubSiteLinks(await site(t, { 'assets/app.js': ALL.replace('.co/', '.com/') })),
    /is not a known NADAUN address/);
});

test('the live check reads the shell, its assets and the guide, then calls every address', async t => {
  const requested = [];
  const fetcher = async url => {
    requested.push(url);
    if (url === 'https://nadaun.co/') return new Response('<script src="/assets/app.js"></script>');
    if (url === 'https://nadaun.co/assets/app.js') return new Response(ALL);
    if (url === 'https://nadaun.co/services-guide') return new Response('<a href="https://signage.nadaun.co/">S</a>');
    return new Response('ok');
  };
  const report = await checkLiveSubSiteLinks({ site: 'https://nadaun.co/', fetcher });
  assert.deepEqual(report.problems, []);
  assert.deepEqual(report.missing, []);
  assert.equal(report.assets, 1);
  assert.ok(requested.includes('https://nadaun.co/assets/app.js'));
  assert.ok(report.addresses.every(x => x.status === 200));
});

test('the live check reports a sub-site whose own address stops answering', async () => {
  const fetcher = async url => {
    if (url === 'https://nadaun.co/') return new Response(ALL);
    if (url === 'https://signage.nadaun.co/') return new Response('gone', { status: 522 });
    return new Response('ok');
  };
  const report = await checkLiveSubSiteLinks({ site: 'https://nadaun.co/', fetcher, extraPages: [] });
  assert.deepEqual(report.problems, ['https://signage.nadaun.co/ answers HTTP 522']);
});

test('other links cannot hide a failed script, HTML fallback or missing guide', async () => {
  const fetcher = async url => {
    const path = new URL(url).pathname;
    if (url === 'https://nadaun.co/') return new Response(
      ALL + '<script src="/assets/app.js"></script><link href="/assets/app.css">');
    if (path === '/assets/app.js') return new Response('gone', { status: 404 });
    if (path === '/assets/app.css') return new Response('<html></html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    if (path === '/services-guide') throw new DOMException('timeout', 'TimeoutError');
    return new Response('ok');
  };
  const result = await checkLiveSubSiteLinks({ fetcher });
  assert.deepEqual(result.problems, [
    'https://nadaun.co/assets/app.css: unexpected HTML',
    'https://nadaun.co/assets/app.js: HTTP 404',
    'https://nadaun.co/services-guide: TimeoutError',
  ]);
  assert.equal(result.addresses.length, REQUIRED_SITES.length);
});
