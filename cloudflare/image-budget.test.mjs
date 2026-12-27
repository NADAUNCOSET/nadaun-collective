import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkImageBudget, imageRefs } from './image-budget.mjs';

const site = async (t, files) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'image-budget-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const [name, body] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await writeFile(path.join(dir, name), body);
  }
  return dir;
};
const head = (bytes, status = 200) => async () => new Response(null, { status, headers: bytes ? { 'content-length': String(bytes), 'content-type': 'image/jpeg; charset=binary' } : {} });

test('references are read from compiled code, own absolute URLs and CSS', () => {
  const { local, remote } = imageRefs('["/earth.webp","/a.png"];url(/bg.jpg) "https://collective.nadaun.co/og.webp?v=1" "https://media.nadaun.co/w/27.jpg" "https://example.com/x.jpg"');
  assert.deepEqual([...local].sort(), ['/a.png', '/bg.jpg', '/earth.webp', '/og.webp']);
  assert.deepEqual([...remote], ['https://media.nadaun.co/w/27.jpg']);
});
test('the limit itself passes and one byte more is rejected', async t => {
  const ok = await site(t, { 'index.html': '<img src="/a.webp">', 'a.webp': Buffer.alloc(500_000) });
  assert.equal((await checkImageBudget(ok)).images, 1);
  const big = await site(t, { 'assets/app.js': '"/a.webp"', 'a.webp': Buffer.alloc(500_001) });
  await assert.rejects(checkImageBudget(big), /a\.webp is 500001 bytes/);
});
test('large unreferenced originals do not block a release', async t => {
  const dir = await site(t, { 'index.html': '<img src="/a.webp">', 'a.webp': 'x', 'original.jpg': Buffer.alloc(600_000) });
  assert.equal((await checkImageBudget(dir)).images, 1);
});
test('page images must be WebP while icons and the search logo may stay PNG', async t => {
  const icons = await site(t, { 'index.html': '"/favicon-32.png" "/apple-touch-icon.png" "https://collective.nadaun.co/nadaun_logo.png"', 'favicon-32.png': 'x', 'apple-touch-icon.png': 'x', 'nadaun_logo.png': 'x' });
  assert.equal((await checkImageBudget(icons)).images, 3);
  await assert.rejects(checkImageBudget(await site(t, { 'assets/app.js': '"/starlogin/ive.jpg"', 'starlogin/ive.jpg': 'x' })), /ive\.jpg is not WebP/);
});
test('missing local files and oversized, failed or unmeasured media images are rejected', async t => {
  await assert.rejects(checkImageBudget(await site(t, { 'index.html': '"/gone.webp"' })), /missing from the build/);
  const dir = await site(t, { 'index.html': '"https://media.nadaun.co/w/27.jpg"' });
  await assert.rejects(checkImageBudget(dir, { fetcher: head(629_253) }), /629253 bytes/);
  await assert.rejects(checkImageBudget(dir, { fetcher: head(10, 404) }), /HTTP 404/);
  await assert.rejects(checkImageBudget(dir, { fetcher: head(0) }), /could not be read/);
  await assert.rejects(checkImageBudget(dir, { fetcher: async () => { throw new Error('offline'); } }), /could not be read/);
  assert.equal((await checkImageBudget(dir, { fetcher: head(286_130) })).images, 1);
});

for (const [status, type] of [[200, 'text/html'], [200, 'application/json'], [206, 'image/webp']]) {
  test(`rejects a misleading small media response (${status} ${type})`, async t => {
    const dir = await site(t, { 'index.html': '"https://media.nadaun.co/a.webp"' });
    const fetcher = async () => new Response(null, { status, headers: {
      'content-length': '120', 'content-type': type,
    } });
    await assert.rejects(checkImageBudget(dir, { fetcher }), /unexpected media response/);
  });
}
