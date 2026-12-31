import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { COLLECTIONS } from '../src/watchlist.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const browser = await chromium.launch();

// ICO directory entries can embed PNG payloads at each advertised resolution.
function encodeIco(images) {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  for (const [index, { size, png }] of images.entries()) {
    const position = 6 + index * 16;
    header[position] = size;
    header[position + 1] = size;
    header.writeUInt16LE(1, position + 4);
    header.writeUInt16LE(32, position + 6);
    header.writeUInt32LE(png.length, position + 8);
    header.writeUInt32LE(offset, position + 12);
    offset += png.length;
  }
  return Buffer.concat([header, ...images.map(({ png }) => png)]);
}

try {
  const page = await browser.newPage({ deviceScaleFactor: 1, colorScheme: 'light' });
  for (const [collection, config] of Object.entries(COLLECTIONS)) {
    const folder = resolve(root, 'src/icons', collection);
    await mkdir(folder, { recursive: true });
    const logo = await readFile(resolve(root, 'src', collection === 'readinglist' ? 'readinglist-favicon.svg' : 'favicon.svg'), 'utf8');
    async function render(width, height, scale = 1, opaque = false) {
      await page.setViewportSize({ width, height });
      const size = Math.min(width, height) * scale;
      await page.setContent(`<!doctype html><html><head><style>
        html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; background: ${opaque ? config.background : 'transparent'}; }
        body { display: grid; place-items: center; }
        svg { display: block; width: ${size}px; height: ${size}px; }
      </style></head><body>${logo}</body></html>`);
      return page.screenshot({ type: 'png', omitBackground: !opaque, animations: 'disabled' });
    }
    const icoImages = [];
    for (const size of [16, 24, 32, 48, 64]) {
      const png = await render(size, size);
      icoImages.push({ size, png });
      await writeFile(resolve(folder, `favicon-${size}x${size}.png`), png);
    }
    await writeFile(resolve(folder, 'favicon.ico'), encodeIco(icoImages));
    for (const size of [152, 167, 180]) {
      await writeFile(resolve(folder, size === 180 ? 'apple-touch-icon.png' : `apple-touch-icon-${size}x${size}.png`), await render(size, size, .8, true));
    }
    for (const size of [192, 512]) {
      await writeFile(resolve(folder, `android-chrome-${size}x${size}.png`), await render(size, size, .8, true));
      // A 56% square fits entirely inside Android's circular 40%-radius safe area.
      await writeFile(resolve(folder, `maskable-${size}x${size}.png`), await render(size, size, .56, true));
    }
    for (const [width, height] of [[70, 70], [144, 144], [150, 150], [310, 150], [310, 310]]) {
      await writeFile(resolve(folder, `mstile-${width}x${height}.png`), await render(width, height, .8, true));
    }
    // Keep the orbit and central symbol visible in a single black vector layer.
    const monochrome = logo
      .replace(/<svg[^>]*>|<\/svg>/g, '')
      .replace(/<circle cx="34"[^>]*\/>/g, '')
      .replace(/<circle ([^>]*)fill="[^"]*"\/>/g, '<circle $1fill="none" stroke="#000" stroke-width="1"/>')
      .replace(/(fill|stroke)="#[a-fA-F0-9]+"/g, '$1="#000"');
    await writeFile(resolve(folder, 'safari-pinned-tab.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><g transform="scale(.25)">${monochrome.trim()}</g></svg>\n`);
    console.log(`Generated ${collection} browser, Apple, Android, maskable, Safari and Windows icons.`);
  }
} finally {
  await browser.close();
}
