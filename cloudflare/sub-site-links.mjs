// Release guard: the hub must keep a working link to every live NADAUN sub-site.
// nadaun.co is the front door, so a sub-site that disappears from the page (or a
// mistyped host that nobody notices) leaves that business with no way in.
// CLI: node cloudflare/sub-site-links.mjs <candidate-folder>
//      node cloudflare/sub-site-links.mjs --live [--site https://nadaun.co/]
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// Sub-sites the front page must offer a way into. Each one is a separately
// deployed public site, so dropping its link hides a whole business.
export const REQUIRED_SITES = [
  ['photo.nadaun.co', '사진 포트폴리오'],
  ['video.nadaun.co', '영상 포트폴리오'],
  ['signage.nadaun.co', '사이니지 포트폴리오'],
  ['shop.nadaun.co', '나다운 스페이스 자사몰'],
  ['wedding.nadaun.co', '나다운 웨딩'],
];
// Own addresses and the media bucket are allowed but are not sub-site entrances.
export const SUPPORT_HOSTS = new Set(['collective.nadaun.co', 'nadaun.co', 'www.nadaun.co', 'media.nadaun.co']);
const KNOWN = new Set([...REQUIRED_SITES.map(([host]) => host), ...SUPPORT_HOSTS]);
// Cloudflare's own challenge/beacon path is injected at the edge, not by us.
const EDGE_PATHS = /^\/cdn-cgi\//;
const LINK = /https?:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.nadaun\.(?:co|com|kr|net)[^\s"'`()<>\\,]*/gi;

export function siteLinks(text) {
  const links = new Map();
  for (const [raw] of text.matchAll(LINK)) {
    let url;
    try { url = new URL(raw.replace(/[.,;)]+$/, '')); } catch { continue; }
    if (EDGE_PATHS.test(url.pathname)) continue;
    if (!links.has(url.hostname)) links.set(url.hostname, new Set());
    links.get(url.hostname).add(url.origin + url.pathname);
  }
  return links;
}

export async function textFiles(dir) {
  const found = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await textFiles(file));
    else if (/\.(?:html|js|css|json|xml|txt)$/.test(entry.name)) found.push(file);
  }
  return found;
}

function judge(links) {
  const errors = [];
  for (const [host, label] of REQUIRED_SITES)
    if (!links.has(host)) errors.push(`${host} (${label}) has no link on the hub, so visitors cannot reach it`);
  for (const host of links.keys())
    if (!KNOWN.has(host)) errors.push(`${host} is not a known NADAUN address — check the spelling`);
  return errors;
}

/** Offline check over a built folder: every required sub-site is linked, no unknown host. */
export async function checkSubSiteLinks(output) {
  const links = new Map();
  for (const file of await textFiles(output))
    for (const [host, urls] of siteLinks(await fs.readFile(file, 'utf8'))) {
      if (!links.has(host)) links.set(host, new Set());
      urls.forEach(url => links.get(host).add(url));
    }
  const errors = judge(links);
  if (errors.length) throw new Error('Sub-site links failed:\n' + errors.sort().join('\n'));
  return { hosts: [...links.keys()].sort(), required: REQUIRED_SITES.length, addresses: [...links.values()].reduce((n, x) => n + x.size, 0) };
}

const read = async (url, fetcher, asset = false) => {
  const response = await fetcher(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (asset && /^text\/html\b/i.test(response.headers?.get('content-type') || ''))
    throw new Error('unexpected HTML');
  const text = await response.text();
  if (!text.trim()) throw new Error('empty response');
  return text;
};

/** Live check: read the published hub, then confirm every linked address answers. */
export async function checkLiveSubSiteLinks({ site = 'https://nadaun.co/', fetcher = fetch, extraPages = ['/services-guide'] } = {}) {
  const origin = new URL(site).origin;
  const shell = await read(site, fetcher);
  const assets = [...shell.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map(m => origin + m[1]);
  const pages = extraPages.map(page => origin + page);
  const failures = [];
  const sources = [...new Set([...assets, ...pages])];
  const texts = [shell, ...await Promise.all(sources.map(async url => {
    try {
      return await read(url, fetcher, assets.includes(url));
    } catch (error) {
      failures.push(url + ': ' + (error.name === 'Error' ? error.message : error.name));
      return '';
    }
  }))];
  const links = new Map();
  for (const text of texts)
    for (const [host, urls] of siteLinks(text)) {
      if (!links.has(host)) links.set(host, new Set());
      urls.forEach(url => links.get(host).add(url));
    }
  const errors = [...failures, ...judge(links)];
  const addresses = [...links.values()].flatMap(urls => [...urls]).sort();
  const checked = await Promise.all(addresses.map(async url => {
    try {
      const response = await fetcher(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000) });
      if (!response.ok) errors.push(`${url} answers HTTP ${response.status}`);
      return { url, status: response.status };
    } catch (error) { errors.push(`${url} could not be read (${error.name})`); return { url, status: 0 }; }
  }));
  return { site, assets: assets.length, pages: pages.length, hosts: [...links.keys()].sort(), missing: REQUIRED_SITES.filter(([host]) => !links.has(host)).map(([host]) => host), addresses: checked, problems: errors.sort() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--live')) {
    const siteArg = process.argv.indexOf('--site');
    const report = await checkLiveSubSiteLinks(siteArg > -1 ? { site: process.argv[siteArg + 1] } : {});
    console.log(JSON.stringify(report, null, 2));
    if (report.problems.length) process.exitCode = 1;
  } else {
    await checkSubSiteLinks(process.argv[2]).then(x => console.log(JSON.stringify(x)), e => { console.error(e.message); process.exitCode = 1; });
  }
}
