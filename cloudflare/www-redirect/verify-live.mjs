// Live check: node verify-live.mjs  (exit 0 = www works and nadaun.co / collective are unaffected)
const rows = [];
async function hit(url) {
  try { const r = await fetch(url, { redirect: 'manual' }); await r.body?.cancel(); return { status: r.status, location: r.headers.get('location') }; }
  catch (e) { return { status: 0, error: e.cause?.code || e.message }; }
}
for (const p of ['/', '/contact?from=www', '/services-guide', '/no-such-page-xyz']) {
  const r = await hit('https://www.nadaun.co' + p);
  rows.push({ url: 'https://www.nadaun.co' + p, ...r, ok: r.status === 308 && r.location === 'https://nadaun.co' + p });
}
for (const h of ['nadaun.co', 'collective.nadaun.co'])
  for (const [p, want] of [['/', 200], ['/contact', 200], ['/services-guide', 200], ['/robots.txt', 200], ['/sitemap.xml', 200], ['/no-such-page-xyz', 404]]) {
    const r = await hit(`https://${h}${p}`);
    rows.push({ url: `https://${h}${p}`, ...r, ok: r.status === want });
  }
const failed = rows.filter(r => !r.ok).length;
console.log(JSON.stringify({ at: new Date().toISOString(), total: rows.length, failed, rows }, null, 1));
process.exitCode = failed ? 1 : 0;
