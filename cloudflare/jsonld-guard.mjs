import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function checkHomeJsonLd(html) {
  const blocks = [...html.matchAll(/<script\b[^>]*\stype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  if (!blocks.length) throw new Error('Missing home JSON-LD');
  for (const [, raw] of blocks) {
    JSON.parse(raw, (key, value) => {
      if (typeof value !== 'string') return value;
      if (/^(?:https?:|\/|\.{1,2}\/)/i.test(value.trim()) ||
          ['url', '@id'].includes(key)) {
        const url = new URL(value, 'https://collective.nadaun.co/');
        if (['collective.nadaun.co', 'nadaun.co'].includes(url.hostname) && /\.html$/i.test(url.pathname))
          throw new Error('Use the canonical home JSON-LD link for ' + url.pathname);
      }
      return value;
    });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  checkHomeJsonLd(await readFile(process.argv[2], 'utf8'));
