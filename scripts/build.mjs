import { readFile, mkdir, rm, writeFile, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { validateEntries, renderPage } from '../src/watchlist.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

async function readCollection(dataPath, collection) {
  let data;
  try {
    data = JSON.parse(await readFile(dataPath, 'utf8'));
  } catch (error) {
    throw new Error(`Cannot read ${collection} JSON (${dataPath}): ${error.message}`);
  }
  return validateEntries(data, collection);
}

export async function build({
  dataPath = resolve(root, 'data/watchlist.json'),
  readingDataPath = resolve(root, 'data/readinglist.json'),
  outDir = resolve(root, 'dist'),
} = {}) {
  const [entries, books] = await Promise.all([
    readCollection(dataPath, 'watchlist'),
    readCollection(readingDataPath, 'readinglist'),
  ]);
  const html = renderPage(entries);
  const readingHtml = renderPage(books, 'readinglist');
  await rm(outDir, { recursive: true, force: true });
  await mkdir(resolve(outDir, 'readinglist'), { recursive: true });
  await writeFile(resolve(outDir, 'index.html'), html);
  await writeFile(resolve(outDir, 'readinglist/index.html'), readingHtml);
  for (const name of ['styles.css', 'app.js', 'favicon.svg', 'readinglist-favicon.svg']) {
    await copyFile(resolve(root, 'src', name), resolve(outDir, name));
  }
  await writeFile(resolve(outDir, '.nojekyll'), '');
  return { watchlist: entries.length, readinglist: books.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const counts = await build();
    console.log(`Built ${counts.watchlist} watchlist titles and ${counts.readinglist} books → dist/`);
  } catch (error) {
    console.error(`Build failed: ${error.message}`);
    process.exitCode = 1;
  }
}
