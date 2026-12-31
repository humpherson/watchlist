import { test, expect } from '@playwright/test';

for (const { collection, path, color } of [
  { collection: 'watchlist', path: '', color: '#f7f8f2' },
  { collection: 'readinglist', path: 'readinglist/', color: '#fcf6f4' },
]) {
  test(`${collection} serves complete versioned app metadata at root and project paths`, async ({ page, request, baseURL }) => {
    for (const mount of [baseURL, new URL('/', baseURL).href]) {
      const url = new URL(path, mount).href;
      await page.goto(url);
      const version = await page.locator('meta[name="brand-asset-version"]').getAttribute('content');
      expect(version).toMatch(/^[a-f0-9]{12}$/);
      await expect(page.locator('meta[name="application-name"]')).toHaveAttribute('content', collection);
      await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', collection);
      await expect(page.locator('meta[name="msapplication-TileColor"]')).toHaveAttribute('content', color);
      await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_GB');
      const links = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="mask-icon"], link[rel="manifest"]').evaluateAll((elements) => elements.map((element) => ({ rel: element.rel, href: element.href })));
      for (const link of links) {
        expect(new URL(link.href).searchParams.get('v')).toBe(version);
        const response = await request.get(link.href);
        expect(response.status(), link.href).toBe(200);
      }
      const manifestUrl = await page.locator('link[rel="manifest"]').getAttribute('href');
      const absoluteManifest = new URL(manifestUrl, url).href;
      const response = await request.get(absoluteManifest);
      expect(response.headers()['content-type']).toContain('application/manifest+json');
      const manifest = await response.json();
      expect(manifest.name).toBe(collection);
      const startUrl = new URL(manifest.start_url, absoluteManifest);
      expect(new URL(manifest.id, startUrl.origin).href).toBe(`${startUrl.origin}/${collection}/`);
      expect(new URL(manifest.start_url, absoluteManifest).href).toBe(url);
      expect(new URL(manifest.scope, absoluteManifest).href).toBe(mount);
      expect(manifest.display).toBe('standalone');
      expect(manifest.theme_color).toBe(color);
      expect(manifest.background_color).toBe(color);
      const session = await page.context().newCDPSession(page);
      const nativeManifest = await session.send('Page.getAppManifest');
      expect(nativeManifest.errors.filter((error) => error.critical)).toEqual([]);
      await session.detach();
      expect(manifest.icons).toHaveLength(4);
      for (const icon of manifest.icons) {
        const iconUrl = new URL(icon.src, absoluteManifest);
        expect(iconUrl.searchParams.get('v')).toBe(version);
        const response = await request.get(iconUrl.href);
        expect(response.status()).toBe(200);
        expect(response.headers()['content-type']).toBe('image/png');
        const buffer = await response.body();
        const [width, height] = icon.sizes.split('x').map(Number);
        expect(buffer.readUInt32BE(16)).toBe(width);
        expect(buffer.readUInt32BE(20)).toBe(height);
      }
      const configPath = await page.locator('meta[name="msapplication-config"]').getAttribute('content');
      const configUrl = new URL(configPath, url).href;
      const configResponse = await request.get(configUrl);
      expect(configResponse.headers()['content-type']).toContain('application/xml');
      const xml = await configResponse.text();
      const parsed = await page.evaluate((text) => {
        const document = new DOMParser().parseFromString(text, 'application/xml');
        return { error: document.querySelector('parsererror')?.textContent, tiles: [...document.querySelectorAll('tile > [src]')].map((node) => node.getAttribute('src')), color: document.querySelector('TileColor')?.textContent };
      }, xml);
      expect(parsed.error).toBeUndefined();
      expect(parsed.color).toBe(color);
      expect(parsed.tiles).toHaveLength(4);
      for (const tile of parsed.tiles) {
        const tileUrl = new URL(tile, configUrl);
        expect(tileUrl.searchParams.get('v')).toBe(version);
        expect((await request.get(tileUrl.href)).status()).toBe(200);
      }
      const maskUrl = await page.locator('link[rel="mask-icon"]').getAttribute('href');
      const mask = await (await request.get(new URL(maskUrl, url).href)).text();
      expect(mask).toContain('viewBox="0 0 16 16"');
      expect(mask.match(/#[a-fA-F0-9]+/g).every((value) => value === '#000')).toBe(true);
    }
  });

  test(`${collection} ICO includes all resolutions and Apple icons have the advertised sizes`, async ({ request, baseURL }) => {
    const response = await request.get(new URL(`${path}favicon.ico`, baseURL).href);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('image/x-icon');
    const ico = await response.body();
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(5);
    for (const [index, size] of [16, 24, 32, 48, 64].entries()) {
      const entry = 6 + index * 16;
      expect(ico[entry]).toBe(size);
      expect(ico[entry + 1]).toBe(size);
      const length = ico.readUInt32LE(entry + 8);
      const offset = ico.readUInt32LE(entry + 12);
      expect(offset + length).toBeLessThanOrEqual(ico.length);
      const png = ico.subarray(offset, offset + length);
      expect(png.readUInt32BE(16)).toBe(size);
      expect(png.readUInt32BE(20)).toBe(size);
    }
    for (const [name, size] of [['apple-touch-icon.png', 180], ['apple-touch-icon-167x167.png', 167], ['apple-touch-icon-152x152.png', 152]]) {
      const png = await (await request.get(new URL(`icons/${collection}/${name}`, baseURL).href)).body();
      expect(png.readUInt32BE(16)).toBe(size);
      expect(png.readUInt32BE(20)).toBe(size);
    }
  });

  test(`${collection} install icons are opaque and maskable artwork stays inside the safe area`, async ({ page, baseURL }) => {
    await page.goto(new URL(path, baseURL).href);
    for (const name of ['apple-touch-icon.png', 'android-chrome-192x192.png', 'android-chrome-512x512.png', 'maskable-192x192.png', 'maskable-512x512.png']) {
      const iconUrl = new URL(`icons/${collection}/${name}`, baseURL).href;
      const stats = await page.evaluate(async ({ url, color, maskable }) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0);
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        const background = [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16));
        let transparent = 0;
        let outsideSafeArea = 0;
        for (let index = 0; index < data.length; index += 4) {
          if (data[index + 3] !== 255) transparent += 1;
          if (maskable) {
            const pixel = index / 4;
            const x = pixel % canvas.width + .5 - canvas.width / 2;
            const y = Math.floor(pixel / canvas.width) + .5 - canvas.height / 2;
            if (Math.hypot(x, y) > canvas.width * .4 && background.some((value, channel) => data[index + channel] !== value)) outsideSafeArea += 1;
          }
        }
        return { transparent, outsideSafeArea, corner: [...data.slice(0, 3)] };
      }, { url: iconUrl, color, maskable: name.startsWith('maskable') });
      expect(stats.transparent, name).toBe(0);
      expect(stats.outsideSafeArea, name).toBe(0);
      expect(stats.corner).toEqual([1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16)));
    }
  });
}
