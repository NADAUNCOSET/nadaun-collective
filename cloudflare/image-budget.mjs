// Release guard: every image the compiled site references must stay within the byte budget.
// CLI: node cloudflare/image-budget.mjs <candidate-folder>
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const IMAGE_BUDGET_BYTES = 500_000;
// Only *.webp gets the one-year browser cache, so page images must use it. Icons and the search logo stay PNG.
const PNG_ALLOWED = /^\/(?:favicon-\d+|apple-touch-icon|nadaun_logo)\.png$/;
const OWN = new Set(['collective.nadaun.co', 'nadaun.co']);
const REMOTE = new Set(['media.nadaun.co']);
const REF = /(?:https?:)?\/{1,2}[^\s"'`()<>\\,]+?\.(?:jpe?g|png|webp|avif|gif)(?![\w.])/gi;

export function imageRefs(text) {
  const local = new Set(), remote = new Set();
  for (const [raw] of text.matchAll(REF)) {
    let url;
    try { url = new URL(raw, 'https://collective.nadaun.co/'); } catch { continue; }
    if (OWN.has(url.hostname)) local.add(decodeURIComponent(url.pathname));
    else if (REMOTE.has(url.hostname)) remote.add(url.origin + url.pathname);
  }
  return { local, remote };
}

export async function textFiles(dir) {
  const found = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await textFiles(file));
    else if (/\.(?:html|js|css)$/.test(entry.name)) found.push(file);
  }
  return found;
}

export async function checkImageBudget(output, { limit = IMAGE_BUDGET_BYTES, fetcher = fetch } = {}) {
  const local = new Set(), remote = new Set();
  for (const file of await textFiles(output)) {
    const refs = imageRefs(await fs.readFile(file, 'utf8'));
    refs.local.forEach(x => local.add(x));
    refs.remote.forEach(x => remote.add(x));
  }
  const errors = [], sizes = [];
  const judge = (ref, bytes) => {
    sizes.push({ ref, bytes });
    if (bytes > limit) errors.push(`${ref} is ${bytes} bytes (limit ${limit})`);
  };
  for (const ref of local) {
    if (!ref.endsWith('.webp') && !PNG_ALLOWED.test(ref)) errors.push(`${ref} is not WebP, so browsers download it again on every visit`);
    const stat = await fs.stat(path.join(output, ref)).catch(() => null);
    if (stat) judge(ref, stat.size); else errors.push(`${ref} is missing from the build`);
  }
  await Promise.all([...remote].map(async ref => {
    try {
      const response = await fetcher(ref, { method: 'HEAD', signal: AbortSignal.timeout(15_000) });
      const bytes = Number(response.headers.get('content-length'));
      const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!response.ok || !Number.isSafeInteger(bytes) || bytes <= 0) errors.push(`${ref} size could not be read (HTTP ${response.status})`);
      else if (response.status !== 200 || !/^image\/(?:webp|jpeg|png|gif|avif)$/.test(type))
        errors.push(`${ref} unexpected media response (HTTP ${response.status}, ${type || 'missing content-type'})`);
      else judge(ref, bytes);
    } catch (error) { errors.push(`${ref} size could not be read (${error.name})`); }
  }));
  if (errors.length) throw new Error('Image budget failed. Check file availability, response type and size:\n' + errors.sort().join('\n'));
  sizes.sort((a, b) => b.bytes - a.bytes);
  return { images: sizes.length, limit, largest: sizes[0] ?? null };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  checkImageBudget(process.argv[2]).then(x => console.log(JSON.stringify(x)), e => { console.error(e.message); process.exitCode = 1; });
