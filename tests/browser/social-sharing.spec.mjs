import { test, expect } from '@playwright/test';

for (const { collection, path, title } of [
  { collection: 'watchlist', path: '', title: 'Watchlist — Films & TV' },
  { collection: 'readinglist', path: 'readinglist/', title: 'Readinglist — Books' },
]) {
  test(`${collection} has static share metadata and serves its PNG image`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    try {
      const page = await context.newPage();
      await page.goto(new URL(path, baseURL).href);
      const canonical = `https://whatson.objetd.co.uk/${path}`;
      const version = await page.locator('meta[name="brand-asset-version"]').getAttribute('content');
      expect(version).toMatch(/^[a-f0-9]{12}$/);
      const image = `https://whatson.objetd.co.uk/social/${collection}.png?v=${version}`;
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical);
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', canonical);
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', image);
      await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', image);
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
      await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute('content', '1200');
      await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute('content', '630');
      const response = await context.request.get(new URL(`social/${collection}.png`, baseURL).href);
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toBe('image/png');
      const png = await response.body();
      expect(png.readUInt32BE(16)).toBe(1200);
      expect(png.readUInt32BE(20)).toBe(630);
    } finally {
      await context.close();
    }
  });
}
