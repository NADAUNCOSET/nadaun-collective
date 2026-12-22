import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
const go = url => worker.fetch(new Request(url, { redirect: 'manual' }));
test('www keeps path and query and moves to nadaun.co in one step', () => {
  for (const [from, to] of [
    ['https://www.nadaun.co/', 'https://nadaun.co/'],
    ['http://www.nadaun.co/contact?x=1&y=%ED%95%9C', 'https://nadaun.co/contact?x=1&y=%ED%95%9C'],
    ['https://www.nadaun.co/no-such-page', 'https://nadaun.co/no-such-page'],
  ]) {
    const r = go(from);
    assert.equal(r.status, 308);
    assert.equal(r.headers.get('Location'), to);
  }
});
test('crafted paths cannot leave nadaun.co', () => {
  for (const p of ['//evil.test/', '/\\evil.test', '/@evil.test', '/https://evil.test'])
    assert.equal(new URL(go('https://www.nadaun.co' + p).headers.get('Location')).hostname, 'nadaun.co');
});
