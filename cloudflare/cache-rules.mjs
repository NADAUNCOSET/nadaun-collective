// Release guard: every image the compiled site references must be covered by a browser-cache rule.
// CLI: node cloudflare/cache-rules.mjs <candidate-folder> [--write]
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { imageRefs, textFiles } from './image-budget.mjs';

const YEAR = 'public, max-age=31536000, immutable';
// These names never change, so a replaced logo or icon must reach visitors within a day.
const DAY = 'public, max-age=86400';
// Cloudflare joins the same header from overlapping rules, so fixed names are listed exactly instead of using /*.png.
const FIXED = ['/nadaun_logo.png', '/apple-touch-icon.png', '/favicon.ico', ...[16, 32, 48, 64, 96, 128, 192, 512].map(n => `/favicon-${n}.png`)];
export const headersFile = [
  '/*', '  X-Content-Type-Options: nosniff', '  X-Frame-Options: DENY', '  Strict-Transport-Security: max-age=31536000',
  '/assets/*', `  Cache-Control: ${YEAR}`,
  '/*.webp', `  Cache-Control: ${YEAR}`,
  ...FIXED.flatMap(name => [name, `  Cache-Control: ${DAY}`]), '',
].join('\n');

export function cacheControl(headers, pathname) {
  let rule = null;
  const found = [];
  for (const line of headers.split(/\r?\n/)) {
    if (/^\S/.test(line)) rule = new RegExp('^' + line.trim().split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    else if (rule?.test(pathname) && /^\s+cache-control:/i.test(line)) found.push(line.slice(line.indexOf(':') + 1).trim());
  }
  return found.join(', ');
}

export async function checkImageCache(output) {
  const headers = await fs.readFile(path.join(output, '_headers'), 'utf8');
  const refs = new Set();
  for (const file of await textFiles(output)) imageRefs(await fs.readFile(file, 'utf8')).local.forEach(x => refs.add(x));
  const errors = [...refs].filter(ref => {
    const value = cacheControl(headers, ref);
    return !(Number(value.match(/\bmax-age=(\d+)/)?.[1]) > 0) || /no-store|no-cache/.test(value);
  }).sort();
  if (errors.length) throw new Error('Image cache failed. Use a new WebP filename, or add the fixed name to FIXED in cache-rules.mjs:\n' + errors.join('\n'));
  return { images: refs.size };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const output = process.argv[2];
  if (process.argv.includes('--write')) await fs.writeFile(path.join(output, '_headers'), headersFile);
  await checkImageCache(output).then(x => console.log(JSON.stringify(x)), e => { console.error(e.message); process.exitCode = 1; });
}
