import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { COLLECTIONS, renderManifest, renderBrowserConfig } from './watchlist.mjs';

const root = fileURLToPath(new URL('./', import.meta.url));

export async function getBrandVersion(collection) {
  const folder = resolve(root, 'icons', collection);
  const files = (await readdir(folder)).sort().map((file) => `icons/${collection}/${file}`);
  files.push(collection === 'readinglist' ? 'readinglist-favicon.svg' : 'favicon.svg', `social/${collection}.png`);
  const contents = await Promise.all(files.map((file) => readFile(resolve(root, file))));
  const hash = createHash('sha256')
    .update(JSON.stringify(COLLECTIONS[collection]))
    .update(renderManifest(collection))
    .update(renderBrowserConfig(collection));
  for (const [index, content] of contents.entries()) {
    hash.update(files[index]).update('\0').update(content).update('\0');
  }
  return hash.digest('hex').slice(0, 12);
}
