import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { renderPage, validateEntries, MONTHS } from '../../src/watchlist.mjs';

const productionData = validateEntries(JSON.parse(await readFile(new URL('../../data/watchlist.json', import.meta.url), 'utf8'))).sort((a, b) => a.month - b.month);
// Keep interaction checks independent of the collection's editable content.
const data = validateEntries([
  { title: 'Severance S2', type: 'tv', status: 'watching', month: 1, rating: 4.5 },
  { title: 'The Grand Budapest Hotel', type: 'film', status: 'towatch', month: 2 },
  { title: 'The Bear S1', type: 'tv', status: 'watched', month: 1, rating: 4.5 },
  { title: 'Past Lives', type: 'film', status: 'watched', month: 3, rating: 5 },
  { title: 'Slow Horses S1', type: 'tv', status: 'towatch', month: 4 },
  { title: 'The White Lotus S1', type: 'tv', status: 'watching', month: 6, rating: 4 },
  { title: 'The Last of Us S1', type: 'tv', status: 'watched', month: 3, rating: 4 },
  { title: 'In-progress film', type: 'film', status: 'watching', month: 12 },
]);
const sortedData = [data[0], data[2], data[1], data[3], data[6], data[4], data[5], data[7]];
const visibleEntries = (page) => page.locator('.entry:visible');

async function openFixture(page) {
  await page.route('**/watchlist/', (route) => route.fulfill({ contentType: 'text/html', body: renderPage(data) }));
  await page.goto('./');
}

test('renders the collection, ratings, months and assets at the project path', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => { if (response.status() >= 400) errors.push(response.url()); });
  await page.goto('./');
  await expect(page).toHaveTitle('Watchlist — Films & TV');
  await expect(visibleEntries(page)).toHaveCount(productionData.length);
  await expect(page.getByRole('search', { name: 'Filter collection' })).toBeVisible();
  for (const [index, entry] of productionData.entries()) {
    const row = page.locator('.entry').nth(index);
    await expect(row.getByRole('heading')).toHaveText(entry.title);
    await expect(row.getByRole('img', { name: entry.type === 'film' ? 'Film' : 'TV programme', exact: true })).toBeVisible();
    await expect(row.locator('.entry-month')).toHaveText(`Month: ${MONTHS[entry.month - 1]}`);
    if (entry.rating === null) await expect(row.locator('.entry-rating')).toBeEmpty();
    else await expect(row.getByRole('img', { name: `${entry.rating} out of 5 stars`, exact: true })).toBeVisible();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'watchlist', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Watchlist home' }).locator('.intro-art')).toBeVisible();
  await expect(page.locator('.intro, .header-note, .brand-mark')).toHaveCount(0);
  await expect(page.getByLabel('Search titles')).toHaveAttribute('placeholder', 'Search the collection');
  await expect(page.locator('.site-footer, .entry-type')).toHaveCount(0);
  await expect(page.getByRole('contentinfo')).toHaveCount(0);
  await expect(page.getByText('A little something for every mood.', { exact: true })).toHaveCount(0);
  await expect(page.locator('.list-header > span')).toHaveText(['Title', 'Month', 'Status', 'Rating']);
  await expect(page.getByText('Good stories. One list.', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Clear filters' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Clear filters' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Clear search' })).toBeHidden();
  expect(await page.locator('.intro-art').evaluate((el) => getComputedStyle(el).display)).toBe('grid');
  expect(errors).toEqual([]);
});

test('combines search and status cards; the cross clears only the search', async ({ page }) => {
  await openFixture(page);
  const clear = page.getByRole('button', { name: 'Clear search' });
  const watched = page.getByRole('button', { name: /^Watched:/ });
  await expect(clear).toBeHidden();
  await page.getByLabel('Search titles').fill('  S1  ');
  await watched.click();
  const matches = sortedData.filter((entry) => entry.title.toLowerCase().includes('s1') && entry.status === 'watched');
  await expect(visibleEntries(page)).toHaveCount(matches.length);
  await expect(page.getByRole('status')).toHaveText(`Showing ${matches.length} of ${data.length} titles`);
  await expect(visibleEntries(page).getByRole('heading')).toHaveText(matches.map((entry) => entry.title));
  await expect(clear).toBeVisible();
  await clear.click();
  await expect(visibleEntries(page).getByRole('heading')).toHaveText(sortedData.filter((entry) => entry.status === 'watched').map((entry) => entry.title));
  await expect(page.getByLabel('Search titles')).toHaveValue('');
  await expect(page.getByLabel('Search titles')).toBeFocused();
  await expect(clear).toBeHidden();
  await expect(watched).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^In the collection:/ }).click();
  await expect(visibleEntries(page)).toHaveCount(data.length);
});

test('search is case insensitive and shows an empty result state', async ({ page }) => {
  await openFixture(page);
  await page.getByLabel('Search titles').fill('pAsT lIvEs');
  await expect(visibleEntries(page)).toHaveCount(1);
  await expect(visibleEntries(page).getByRole('heading')).toHaveText('Past Lives');
  await page.getByLabel('Search titles').press('Enter');
  await expect(visibleEntries(page)).toHaveCount(1);
  await page.getByLabel('Search titles').fill('no-such-programme-123');
  await expect(visibleEntries(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'No matches this time.' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.locator('.empty-state')).toBeHidden();
  await expect(visibleEntries(page)).toHaveCount(data.length);
});

test('defaults to month order and preserves it after searching and switching statuses', async ({ page }) => {
  await openFixture(page);
  const titles = () => visibleEntries(page).getByRole('heading');
  await expect(titles()).toHaveText(sortedData.map((entry) => entry.title));
  await expect(visibleEntries(page).locator('.entry-month')).toHaveText([
    'Month: Jan', 'Month: Jan', 'Month: Feb', 'Month: Mar',
    'Month: Mar', 'Month: Apr', 'Month: Jun', 'Month: Dec',
  ]);
  await page.getByLabel('Search titles').fill('s1');
  await page.getByRole('button', { name: /^Watched:/ }).click();
  await expect(titles()).toHaveText(['The Bear S1', 'The Last of Us S1']);
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(titles()).toHaveText(['The Bear S1', 'Past Lives', 'The Last of Us S1']);
  await page.getByRole('button', { name: /^In the collection:/ }).click();
  await expect(titles()).toHaveText(sortedData.map((entry) => entry.title));
});

test('search cross follows text changes and clears whitespace', async ({ page }) => {
  await openFixture(page);
  const search = page.getByLabel('Search titles');
  const clear = page.getByRole('button', { name: 'Clear search' });
  await search.fill('Past');
  await expect(clear).toBeVisible();
  await search.fill('');
  await expect(clear).toBeHidden();
  await expect(visibleEntries(page)).toHaveCount(data.length);
  await search.fill('   ');
  await expect(clear).toBeVisible();
  await expect(visibleEntries(page)).toHaveCount(data.length);
  await clear.click();
  await expect(search).toHaveValue('');
  await expect(clear).toBeHidden();
});

test('overview cards filter both films and TV and highlight the selected status', async ({ page }) => {
  await openFixture(page);
  const overview = page.getByRole('region', { name: 'Collection overview' });
  const total = overview.getByRole('button', { name: /^In the collection:/ });
  await expect(total).toHaveAttribute('aria-pressed', 'true');
  for (const [status, label] of [['towatch', 'To watch'], ['watching', 'Watching'], ['watched', 'Watched']]) {
    const card = overview.getByRole('button', { name: new RegExp(`^${label}:`) });
    await card.click();
    await expect(visibleEntries(page).getByRole('heading')).toHaveText(sortedData.filter((entry) => entry.status === status).map((entry) => entry.title));
    await expect(card).toHaveAttribute('aria-pressed', 'true');
    await expect(overview.locator('[aria-pressed="true"]')).toHaveCount(1);
    await expect(total).toHaveAttribute('aria-pressed', 'false');
  }
  await total.click();
  await expect(visibleEntries(page)).toHaveCount(data.length);
  await expect(total).toHaveAttribute('aria-pressed', 'true');

  await expect(overview.locator('[aria-pressed="true"]')).toHaveCount(1);
});

test('overview cards support keyboard activation and preserve search', async ({ page }) => {
  await openFixture(page);
  const overview = page.getByRole('region', { name: 'Collection overview' });
  const watched = overview.getByRole('button', { name: /^Watched:/ });
  await page.getByLabel('Search titles').fill('s1');
  await watched.focus();
  await page.keyboard.press('Enter');
  await expect(watched).toBeFocused();
  await expect(watched).toHaveAttribute('aria-pressed', 'true');
  await expect(visibleEntries(page).getByRole('heading')).toHaveText(sortedData.filter((entry) => entry.status === 'watched' && entry.title.toLowerCase().includes('s1')).map((entry) => entry.title));
  await watched.press('Space');
  await expect(watched).toHaveAttribute('aria-pressed', 'true');
  await overview.getByRole('button', { name: /^In the collection:/ }).click();
  await expect(page.getByLabel('Search titles')).toHaveValue('s1');
  await expect(visibleEntries(page).getByRole('heading')).toHaveText(sortedData.filter((entry) => entry.title.toLowerCase().includes('s1')).map((entry) => entry.title));
  await page.getByLabel('Search titles').fill('no-match');
  await watched.click();
  await expect(visibleEntries(page)).toHaveCount(0);
  await expect(page.locator('.empty-state')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText(`Showing 0 of ${data.length} titles`);
  await expect(watched).toHaveAccessibleName(`Watched: ${data.filter((entry) => entry.status === 'watched').length} titles`);
});

test('overview stays fixed at the bottom on mobile and tablet without covering the list', async ({ page }) => {
  await openFixture(page);
  const overview = page.getByRole('region', { name: 'Collection overview' });
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 700 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(overview).toHaveCSS('position', 'fixed');
    const bar = await overview.boundingBox();
    expect(bar.y + bar.height).toBeCloseTo(700, 0);
    expect(bar.x).toBe(0);
    expect(bar.width).toBe(width);
    const buttons = overview.getByRole('button');
    for (const button of await buttons.all()) {
      const box = await button.boundingBox();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.y).toBeGreaterThanOrEqual(bar.y);
      expect(box.y + box.height).toBeLessThanOrEqual(700);
    }
    await expect(overview.locator('.stat-label-short')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const afterScroll = await overview.boundingBox();
    expect(afterScroll.y).toBeCloseTo(bar.y, 0);
    const lastRow = await visibleEntries(page).last().boundingBox();
    const count = await page.getByRole('status').boundingBox();
    expect(lastRow.y).toBeGreaterThanOrEqual(0);
    expect(lastRow.y + lastRow.height).toBeLessThanOrEqual(afterScroll.y);
    expect(count.y + count.height).toBeLessThanOrEqual(afterScroll.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const watched = overview.getByRole('button', { name: /^Watched:/ });
    await watched.click();
    await expect(watched).toHaveAttribute('aria-pressed', 'true');
    await expect(visibleEntries(page).getByRole('heading')).toHaveText(sortedData.filter((entry) => entry.status === 'watched').map((entry) => entry.title));
    await overview.getByRole('button', { name: /^In the collection:/ }).click();
  }
  for (const width of [1025, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(overview).toHaveCSS('position', 'static');
    await expect(overview.locator('.stat-label-full')).toBeVisible();
    const bar = await overview.boundingBox();
    const collection = await page.locator('#collection').boundingBox();
    expect(bar.y + bar.height).toBeLessThanOrEqual(collection.y);
    expect(await page.locator('body').evaluate((element) => getComputedStyle(element).paddingBottom)).toBe('0px');
  }
});

test('supports keyboard navigation and fits narrow screens', async ({ page }) => {
  await openFixture(page);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to collection' })).toBeFocused();
  await page.getByLabel('Search titles').focus();
  await page.getByLabel('Search titles').fill('Past');
  await page.keyboard.press('Tab');
  const clear = page.getByRole('button', { name: 'Clear search' });
  await expect(clear).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Search titles')).toBeFocused();
  await expect(page.getByLabel('Search titles')).toHaveValue('');
  await expect(clear).toBeHidden();
  await expect(visibleEntries(page)).toHaveCount(data.length);
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByRole('link', { name: 'Watchlist home' }).locator('.intro-art')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Film', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('img', { name: 'TV programme', exact: true }).first()).toBeVisible();
    const row = visibleEntries(page).first();
    const monthBox = await row.locator('.entry-month').boundingBox();
    const statusBox = await row.locator('.status-cell').boundingBox();
    expect(monthBox.x + monthBox.width).toBeLessThanOrEqual(statusBox.x);
    await page.getByLabel('Search titles').fill('Past');
    const inputBox = await page.getByLabel('Search titles').boundingBox();
    const clearBox = await clear.boundingBox();
    expect(clearBox.width).toBeGreaterThanOrEqual(44);
    expect(clearBox.height).toBeGreaterThanOrEqual(44);
    expect(clearBox.x + clearBox.width).toBeLessThanOrEqual(inputBox.x + inputBox.width);
    expect(clearBox.y + clearBox.height).toBeLessThanOrEqual(inputBox.y + inputBox.height);
    await clear.click();
  }
});

test('month, status and ratings align within each row and across rows on mobile and tablet', async ({ page }) => {
  const entries = validateEntries([
    ...data,
    { title: 'Zero-star film', type: 'film', status: 'watched', month: 5, rating: 0 },
    { title: 'A long programme title that wraps over multiple lines on a narrow screen S1', type: 'tv', status: 'watching', month: 7, rating: 0.5 },
  ]);
  await page.route('**/watchlist/', (route) => route.fulfill({ contentType: 'text/html', body: renderPage(entries) }));
  await page.goto('./');
  for (const width of [320, 390, 700, 701, 768, 1024]) {
    await page.setViewportSize({ width, height: 850 });
    const rows = await page.locator('.entry').evaluateAll((elements) => elements.map((element) => {
      const boxes = ['.entry-month', '.status', '.rating'].map((selector) => {
        const box = (element.querySelector(selector) ?? element.querySelector('.entry-rating')).getBoundingClientRect();
        return { x: box.x, right: box.right, centerY: box.y + box.height / 2 };
      });
      return boxes;
    }));
    for (const row of rows) {
      for (const [column, cell] of row.entries()) {
        expect(Math.abs(cell.centerY - row[0].centerY)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(cell.x - rows[0][column].x)).toBeLessThanOrEqual(0.5);
      }
      expect(row[0].right).toBeLessThanOrEqual(row[1].x);
      expect(row[1].right).toBeLessThanOrEqual(row[2].x);
      expect(row[2].right).toBeLessThanOrEqual(width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('zero, half-star and unrated values remain distinct; special characters are safe', async ({ page }) => {
  const entries = validateEntries([
    { title: '<script>window.injected = true</script> & "Film"', type: 'film', status: 'watched', month: 12, rating: 0 },
    { title: 'Half star', type: 'tv', status: 'watching', month: 1, rating: 0.5 },
    { title: 'Unrated title', type: 'film', status: 'towatch', month: 6 },
    { title: 'No rating yet', type: 'tv', status: 'towatch', month: 8, rating: null },
  ]);
  await page.route('**/watchlist/', (route) => route.fulfill({ contentType: 'text/html', body: renderPage(entries) }));
  await page.goto('./');
  await expect(page.getByRole('img', { name: '0 out of 5 stars', exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: '0.5 out of 5 stars', exact: true })).toBeVisible();
  expect(await page.getByRole('img', { name: '0.5 out of 5 stars', exact: true }).locator('.stars-filled').evaluate((el) => el.style.width)).toBe('10%');
  await expect(page.getByText('Unrated', { exact: true })).toHaveCount(0);
  for (const title of ['Unrated title', 'No rating yet']) {
    const row = page.locator('.entry').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
    await expect(row).toBeVisible();
    await expect(row.locator('.entry-rating')).toBeEmpty();
    await expect(row.locator('.rating')).toHaveCount(0);
  }
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
  await page.getByLabel('Search titles').fill('"Film"');
  await expect(visibleEntries(page)).toHaveCount(1);
  await expect(visibleEntries(page).getByRole('heading')).toHaveText(entries[0].title);
  await expect(visibleEntries(page).locator('.entry-month')).toHaveText('Month: Dec');
});

test('an empty data file shows an empty collection', async ({ page }) => {
  await page.route('**/watchlist/', (route) => route.fulfill({ contentType: 'text/html', body: renderPage([]) }));
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'A good story starts here.' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Showing 0 of 0 titles');
});

test('the generated list is readable with JavaScript disabled', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(baseURL);
  await expect(visibleEntries(page)).toHaveCount(productionData.length);
  await expect(page.locator('.no-script')).toBeVisible();
  await expect(visibleEntries(page).getByRole('heading')).toHaveText(productionData.map((entry) => entry.title));
  await expect(page.locator('.no-script')).toContainText('The full collection is below.');
  await expect(page.getByRole('search')).toBeHidden();
  for (const stat of await page.locator('.overview .stat').all()) await expect(stat).toBeDisabled();
  await context.close();
});
