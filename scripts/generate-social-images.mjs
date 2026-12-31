import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { COLLECTIONS, SITE_URL, escapeHtml } from '../src/watchlist.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const destination = resolve(root, 'src/social');
const styles = await readFile(resolve(root, 'src/styles.css'), 'utf8');
await mkdir(destination, { recursive: true });

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });
  for (const [name, config] of Object.entries(COLLECTIONS)) {
    const isReading = name === 'readinglist';
    const logo = await readFile(resolve(root, 'src', isReading ? 'readinglist-favicon.svg' : 'favicon.svg'), 'utf8');
    const url = new URL(isReading ? 'readinglist/' : '', SITE_URL);
    await page.setContent(`<!doctype html>
<html lang="en" data-collection="${name}">
<head><meta charset="utf-8"><style>${styles}</style><style>
  body { width: 1200px; height: 630px; margin: 0; padding: 0; overflow: hidden; background: var(--page-bg); }
  .share-layout { display: flex; align-items: center; gap: 48px; height: 100%; padding: 0 96px 30px; }
  .share-logo { width: 244px; height: 244px; flex-shrink: 0; }
  .share-logo svg { display: block; width: 100%; height: 100%; }
  .share-title { margin: 0; color: var(--ink); font-size: 92px; font-weight: 750; letter-spacing: -5px; line-height: 1.08; }
  .share-subtitle { margin: 24px 0 0; color: var(--muted); font-size: 28px; line-height: 1.4; }
  .share-footer { position: absolute; left: 96px; right: 96px; bottom: 48px; display: flex; align-items: center; justify-content: space-between; padding-top: 20px; border-top: 1px solid var(--line); color: var(--muted); font-size: 18px; letter-spacing: .2px; }
  .share-accent { width: 56px; height: 6px; border-radius: 3px; background: var(--accent); }
</style></head>
<body><main class="share-layout"><div class="share-logo">${logo}</div><div><h1 class="share-title">${name}</h1><p class="share-subtitle">${escapeHtml(config.socialSubtitle)}</p></div></main><footer class="share-footer"><span>${escapeHtml(url.host + (isReading ? url.pathname : ''))}</span><span class="share-accent"></span></footer></body>
</html>`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: resolve(destination, `${name}.png`), type: 'png', animations: 'disabled' });
    console.log(`Generated src/social/${name}.png (1200×630)`);
  }
} finally {
  await browser.close();
}
