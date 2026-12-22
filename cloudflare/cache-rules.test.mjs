import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { cacheControl, checkImageCache, headersFile } from './cache-rules.mjs';

const YEAR = 'public, max-age=31536000, immutable', DAY = 'public, max-age=86400';
const OLD = `/assets/*\n  Cache-Control: ${YEAR}\n/*.webp\n  Cache-Control: ${YEAR}\n`;
const site = async (t, html, headers = headersFile) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'cache-rules-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(path.join(dir, 'index.html'), html);
  await writeFile(path.join(dir, '_headers'), headers);
  return dir;
};

test('content images keep one year, fixed names get one day, pages get no image rule', () => {
  for (const p of ['/starlogin/ive.webp', '/assets/app.js', '/assets/a.png']) assert.equal(cacheControl(headersFile, p), YEAR);
  for (const p of ['/nadaun_logo.png', '/favicon.ico', '/favicon-32.png', '/apple-touch-icon.png']) assert.equal(cacheControl(headersFile, p), DAY);
  for (const p of ['/', '/about', '/video-portfolio.json', '/other/nadaun_logo.png']) assert.equal(cacheControl(headersFile, p), '');
});
test('the previous rules are rejected for the search logo and the current rules pass', async t => {
  const html = '"/a.webp" "https://collective.nadaun.co/nadaun_logo.png"';
  await assert.rejects(checkImageCache(await site(t, html, OLD)), /nadaun_logo\.png/);
  assert.deepEqual(await checkImageCache(await site(t, html)), { images: 2 });
});
test('an image without a rule and a zero lifetime are rejected', async t => {
  await assert.rejects(checkImageCache(await site(t, '"/new-photo.jpg"')), /new-photo\.jpg/);
  await assert.rejects(checkImageCache(await site(t, '"/a.png"', '/a.png\n  Cache-Control: public, max-age=0, must-revalidate\n')), /a\.png/);
});
