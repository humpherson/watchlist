import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { validateEntries, renderPage, MONTHS } from '../../src/watchlist.mjs';

const productionBooks = validateEntries(JSON.parse(await readFile(new URL('../../data/readinglist.json', import.meta.url), 'utf8')), 'readinglist').sort((a, b) => a.month - b.month);
const books = validateEntries([
  { title: 'Later book', author: 'Writer Twelve', status: 'toread', month: 12 },
  { title: 'First book', author: 'Ursula Le Guin', status: 'reading', month: 1, rating: 4.5 },
  { title: 'Second book', author: 'Claire Keegan', status: 'read', month: 2, rating: 5 },
  { title: 'Third book', author: 'Susanna Clarke', status: 'toread', month: 3 },
  { title: 'Another January book', status: 'read', month: 1, rating: 0 },
  { title: 'A long title that wraps over multiple lines at mobile widths without moving its month or rating', author: 'A writer with a long name', status: 'reading', month: 5, rating: 0.5 },
  { title: 'No author book', author: null, status: 'toread', month: 6, rating: null },
  { title: 'Last book', author: 'Writer Eight', status: 'read', month: 8, rating: 3 },
], 'readinglist');
const sortedBooks = [books[1], books[4], books[2], books[3], books[5], books[6], books[7], books[0]];
const visible = (page) => page.locator('.entry:visible');
const nav = (page) => page.getByRole('navigation', { name: 'Collections' });

async function openBooks(page, entries = books) {
  await page.route('**/watchlist/readinglist/', (route) => route.fulfill({ contentType: 'text/html', body: renderPage(entries, 'readinglist') }));
  await page.goto('readinglist/');
}

test('direct readinglist links, redirects and refreshes load generated books and all nested assets', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => { if (response.status() >= 400) errors.push(response.url()); });
  const response = await page.goto('readinglist');
  expect(response.status()).toBe(200);
  await expect(page).toHaveURL(/\/watchlist\/readinglist\/$/);
  await expect(page).toHaveTitle('Readinglist — Books');
  await expect(page.getByRole('heading', { name: 'readinglist', level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-collection', 'readinglist');
  await expect(nav(page).getByRole('link', { name: 'readinglist', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(nav(page).locator('[aria-current="page"]')).toHaveCount(1);
  await expect(visible(page).getByRole('heading')).toHaveText(productionBooks.map((book) => book.title));
  for (const [index, book] of productionBooks.entries()) {
    const row = page.locator('.entry').nth(index);
    await expect(row.getByRole('img', { name: 'Book', exact: true })).toBeVisible();
    await expect(row.locator('.entry-month')).toHaveText(`Month: ${MONTHS[book.month - 1]}`);
    if (book.author) await expect(row.locator('.entry-author')).toHaveText(book.author);
    else await expect(row.locator('.entry-author')).toHaveCount(0);
    if (book.rating === null) await expect(row.locator('.entry-rating')).toBeEmpty();
    else await expect(row.getByRole('img', { name: `${book.rating} out of 5 stars`, exact: true })).toBeVisible();
  }
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute('href', /\.\.\/readinglist-favicon\.svg\?v=[a-f0-9]{12}$/);
  await expect(page.getByRole('status')).toHaveText(`Showing ${productionBooks.length} of ${productionBooks.length} books`);
  await page.reload();
  await expect(visible(page)).toHaveCount(productionBooks.length);
  await expect(page.getByLabel('Search titles and authors')).toBeVisible();
  expect(errors).toEqual([]);
});

test('tabs navigate between real routes with matching branding and reset filters', async ({ page }) => {
  await page.goto('./');
  const watchAccent = await page.locator('.play-disc').evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(watchAccent).toBe('rgb(216, 239, 120)');
  await page.getByLabel('Search titles').fill('no matching title');
  await page.getByRole('button', { name: /^Watched:/ }).click();
  await nav(page).getByRole('link', { name: 'readinglist', exact: true }).click();
  await expect(page).toHaveURL(/\/watchlist\/readinglist\/$/);
  await expect(page.locator('.play-disc')).toHaveCSS('background-color', 'rgb(245, 179, 169)');
  await expect(page.locator('.play-disc svg')).toHaveAttribute('viewBox', '0 0 24 24');
  await expect(page.getByRole('button', { name: /^In the collection:/ })).toHaveCSS('background-color', 'rgb(245, 179, 169)');
  await expect(page.getByLabel('Search titles and authors')).toHaveValue('');
  await expect(page.getByRole('button', { name: /^In the collection:/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Search titles and authors').fill('no matching author');
  await page.getByRole('button', { name: /^Read:/ }).click();
  await nav(page).getByRole('link', { name: 'watchlist', exact: true }).click();
  await expect(page).toHaveURL(/\/watchlist\/$/);
  await expect(page.getByRole('heading', { name: 'watchlist', level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-collection', 'watchlist');
  await expect(nav(page).getByRole('link', { name: 'watchlist', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.play-disc')).toHaveCSS('background-color', watchAccent);
  await expect(page.getByLabel('Search titles')).toHaveValue('');
  await expect(page.getByRole('button', { name: /^In the collection:/ })).toHaveAttribute('aria-pressed', 'true');
});

test('book search matches titles and authors and combines with each reading status', async ({ page }) => {
  await openBooks(page);
  const search = page.getByLabel('Search titles and authors');
  await search.fill('  sUsAnNa cLaRkE  ');
  await expect(visible(page).getByRole('heading')).toHaveText(['Third book']);
  await page.getByRole('button', { name: /^To read:/ }).click();
  await expect(visible(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(search).toBeFocused();
  await expect(page.getByRole('button', { name: /^To read:/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(visible(page).getByRole('heading')).toHaveText(['Third book', 'No author book', 'Later book']);
  for (const [status, label] of [['reading', 'Reading'], ['read', 'Read'], ['toread', 'To read']]) {
    const card = page.getByRole('button', { name: new RegExp(`^${label}:`) });
    await card.click();
    await expect(visible(page).getByRole('heading')).toHaveText(sortedBooks.filter((book) => book.status === status).map((book) => book.title));
    await expect(page.getByRole('status')).toHaveText(`Showing ${sortedBooks.filter((book) => book.status === status).length} of ${books.length} books`);
    await expect(card).toHaveAttribute('aria-pressed', 'true');
  }
  await page.getByRole('button', { name: /^In the collection:/ }).click();
  await search.fill('no author');
  await expect(visible(page).getByRole('heading')).toHaveText(['No author book']);
  await search.fill('missing book');
  await expect(visible(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'No matches this time.' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(visible(page).getByRole('heading')).toHaveText(sortedBooks.map((book) => book.title));
});

test('book titles and authors render safely, optional authors leave no blank line, and zero ratings stay visible', async ({ page }) => {
  const author = '<script>window.injected = true</script> & "Writer"';
  const title = '<img src=x onerror="window.injected = true">';
  const entries = validateEntries([
    { title, author, status: 'read', month: 1, rating: 0 },
    { title: 'Half star book', status: 'reading', month: 2, rating: 0.5 },
    { title: 'No rating', author: null, status: 'toread', month: 3, rating: null },
  ], 'readinglist');
  await openBooks(page, entries);
  await expect(page.locator('.entry').first().getByRole('heading')).toHaveText(title);
  await expect(page.locator('.entry-author')).toHaveText(author);
  await expect(page.locator('.entry').nth(1).locator('.entry-author')).toHaveCount(0);
  await expect(page.locator('.entry').nth(2).locator('.entry-author')).toHaveCount(0);
  await expect(page.locator('.entry').nth(2).locator('.entry-rating')).toBeEmpty();
  await expect(page.getByText('Unrated', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('img', { name: '0 out of 5 stars', exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: '0.5 out of 5 stars', exact: true })).toBeVisible();
  await expect(page.locator('.stars-filled').first()).toHaveCSS('color', 'rgb(174, 73, 64)');
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
  await page.getByLabel('Search titles and authors').fill('"Writer"');
  await expect(visible(page)).toHaveCount(1);
});

test('readinglist works with keyboard navigation and a red focus indicator', async ({ page }) => {
  await page.goto('./');
  const link = nav(page).getByRole('link', { name: 'readinglist', exact: true });
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/readinglist\/$/);
  const search = page.getByLabel('Search titles and authors');
  await search.focus();
  await search.fill('a book');
  await page.keyboard.press('Tab');
  const clear = page.getByRole('button', { name: 'Clear search' });
  await expect(clear).toBeFocused();
  await expect(clear).toHaveCSS('outline-color', 'rgb(156, 48, 40)');
  await page.keyboard.press('Enter');
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  const read = page.getByRole('button', { name: /^Read:/ });
  await read.focus();
  await page.keyboard.press('Space');
  await expect(read).toHaveAttribute('aria-pressed', 'true');
});

test('book layout keeps metadata aligned and bottom navigation clear at mobile and tablet widths', async ({ page }) => {
  await openBooks(page);
  const overview = page.getByRole('region', { name: 'Collection overview' });
  for (const width of [320, 390, 700, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(nav(page).getByRole('link', { name: 'readinglist', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width <= 1024) {
      await expect(overview).toHaveCSS('position', 'fixed');
      const rows = await page.locator('.entry').evaluateAll((elements) => elements.map((element) => ['.entry-month', '.status', '.rating'].map((selector) => {
        const box = (element.querySelector(selector) ?? element.querySelector('.entry-rating')).getBoundingClientRect();
        return { x: box.x, centerY: box.y + box.height / 2 };
      })));
      for (const row of rows) {
        for (const [column, cell] of row.entries()) {
          expect(Math.abs(cell.centerY - row[0].centerY)).toBeLessThanOrEqual(0.5);
          expect(Math.abs(cell.x - rows[0][column].x)).toBeLessThanOrEqual(0.5);
        }
      }
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const bar = await overview.boundingBox();
      const last = await visible(page).last().boundingBox();
      expect(bar.y + bar.height).toBeCloseTo(800, 0);
      expect(last.y + last.height).toBeLessThanOrEqual(bar.y);
      await overview.getByRole('button', { name: /^Reading:/ }).click();
      await expect(visible(page)).toHaveCount(2);
      await overview.getByRole('button', { name: /^In the collection:/ }).click();
    } else {
      await expect(overview).toHaveCSS('position', 'static');
    }
  }
});

test('an empty readinglist keeps its route and shows the empty collection state', async ({ page }) => {
  await openBooks(page, []);
  await expect(page.getByRole('heading', { name: 'A good story starts here.' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Showing 0 of 0 books');
  await page.getByRole('button', { name: /^To read:/ }).click();
  await expect(page.getByRole('heading', { name: 'A good story starts here.' })).toBeVisible();
});

test('both routes and tabs work without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(new URL('readinglist/', baseURL).href);
    await expect(page).toHaveTitle('Readinglist — Books');
    await expect(visible(page).getByRole('heading')).toHaveText(productionBooks.map((book) => book.title));
    await expect(page.locator('.no-script')).toBeVisible();
    await expect(page.getByRole('search')).toBeHidden();
    for (const button of await page.locator('.overview .stat').all()) await expect(button).toBeDisabled();
    await nav(page).getByRole('link', { name: 'watchlist', exact: true }).click();
    await expect(page).toHaveURL(baseURL);
    await expect(page.getByRole('heading', { name: 'watchlist', level: 1 })).toBeVisible();
    await nav(page).getByRole('link', { name: 'readinglist', exact: true }).click();
    await expect(page).toHaveURL(new URL('readinglist/', baseURL).href);
    await expect(visible(page)).toHaveCount(productionBooks.length);
  } finally {
    await context.close();
  }
});
