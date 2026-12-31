import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateEntries, renderPage, renderRating, MONTHS } from '../src/watchlist.mjs';
import { build } from '../scripts/build.mjs';

const entry = (overrides = {}) => ({ title: 'Example S1', type: 'tv', status: 'towatch', month: 1, ...overrides });
const book = (overrides = {}) => ({ title: 'Example book', status: 'toread', month: 1, ...overrides });

test('accepts all statuses, both types, and all half-star ratings', () => {
  for (const status of ['towatch', 'watching', 'watched']) {
    for (const type of ['film', 'tv']) {
      for (let rating = 0; rating <= 5; rating += 0.5) {
        assert.equal(validateEntries([entry({ status, type, rating })])[0].rating, rating);
      }
    }
  }
});

test('omitted and null ratings render blank, distinct from zero', () => {
  const results = validateEntries([entry(), entry({ rating: null }), entry({ rating: 0 })]);
  assert.deepEqual(results.map((item) => item.rating), [null, null, 0]);
  for (const item of results.slice(0, 2)) assert.equal(renderRating(item.rating), '');
  assert.match(renderRating(0), /aria-label="0 out of 5 stars"/);
  assert.match(renderRating(0), /width:0%/);
  assert.match(renderRating(3.5), /width:70%/);
});

test('rejects malformed data and identifies the invalid entry', () => {
  for (const input of [null, {}, 'list']) assert.throws(() => validateEntries(input), /JSON array/);
  for (const input of [null, [], 3, {}, entry({ title: '  ' }), entry({ title: 3 }), entry({ type: 'movie' }), entry({ type: '__proto__' }), entry({ type: ['film'] }), entry({ status: ['watched'] }), entry({ status: 'to-watch' }), entry({ status: 'unknown' })]) {
    assert.throws(() => validateEntries([entry(), input]), /Entry 2:/);
  }
  for (const rating of [-1, 6, 0.25, '4', NaN, Infinity, true]) {
    assert.throws(() => validateEntries([entry({ rating })]), /rating must be/);
  }
});

test('requires a numeric integer month from 1 to 12', () => {
  for (let month = 1; month <= 12; month += 1) {
    const entries = validateEntries([entry({ month })]);
    assert.equal(entries[0].month, month);
    assert.match(renderPage(entries), new RegExp(`Month: </span>${MONTHS[month - 1]}`));
  }
  for (const month of [undefined, null, 0, 13, 1.5, '1', true]) {
    assert.throws(() => validateEntries([entry({ month })]), /month must be an integer from 1 to 12/);
  }
});

test('sorts by numeric month, keeps ties in file order, and leaves the source unchanged', () => {
  const entries = validateEntries([
    entry({ title: 'December', month: 12 }),
    entry({ title: 'February first', month: 2 }),
    entry({ title: 'January', month: 1 }),
    entry({ title: 'February second', month: 2 }),
    entry({ title: 'October', month: 10 }),
  ]);
  const original = structuredClone(entries);
  const html = renderPage(entries);
  const list = html.slice(html.indexOf('<ul class="entries"'), html.indexOf('</ul>'));
  assert.deepEqual([...list.matchAll(/<h3>(.*?)<\/h3>/g)].map((match) => match[1]), [
    'January', 'February first', 'February second', 'October', 'December',
  ]);
  assert.deepEqual(entries, original);
});

test('escapes titles in HTML and attributes, preserving order within a month', () => {
  const dangerous = `<script>alert("x")</script> & 'title'`;
  const html = renderPage(validateEntries([entry({ title: dangerous }), entry({ title: 'Second' })]));
  assert.ok(!html.includes(dangerous));
  assert.ok(html.includes('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;title&#39;'));
  assert.ok(html.indexOf('&lt;script&gt;') < html.indexOf('<h3>Second</h3>'));
  assert.match(html, /data-status="towatch"/);
  assert.match(html, />To watch</);
});

test('supports an empty collection without hiding its empty state', () => {
  const html = renderPage(validateEntries([]));
  assert.match(html, /Showing 0 of 0 titles/);
  assert.match(html, /class="empty-state">/);
  assert.match(html, /The collection is empty/);
});

test('books accept reading statuses, optional authors, all months and half-star ratings without a type', () => {
  for (const status of ['toread', 'reading', 'read']) {
    for (let month = 1; month <= 12; month += 1) {
      for (let rating = 0; rating <= 5; rating += 0.5) {
        const result = validateEntries([book({ status, month, rating, author: '  An Author  ' })], 'readinglist')[0];
        assert.equal(result.author, 'An Author');
        assert.equal(result.month, month);
        assert.equal(result.rating, rating);
        assert.ok(!Object.hasOwn(result, 'type'));
      }
    }
  }
  assert.equal(validateEntries([book()], 'readinglist')[0].author, null);
  assert.equal(validateEntries([book({ author: null })], 'readinglist')[0].author, null);
});

test('book validation identifies its collection and rejects invalid fields and watchlist statuses', () => {
  for (const value of [null, {}, 'books']) assert.throws(() => validateEntries(value, 'readinglist'), /Readinglist must be a JSON array/);
  for (const overrides of [
    { title: ' ' }, { author: '' }, { author: '  ' }, { author: 5 }, { author: ['Writer'] },
    { status: 'to read' }, { status: 'towatch' }, { status: 'watching' }, { status: 'watched' },
    { status: ['read'] }, { month: 0 }, { month: 13 }, { month: '1' }, { month: 1.5 },
    { rating: -1 }, { rating: 6 }, { rating: 1.1 }, { rating: '4' },
  ]) {
    assert.throws(() => validateEntries([book(), book(overrides)], 'readinglist'), /Readinglist Entry 2:/);
  }
  for (const status of ['toread', 'reading', 'read']) {
    assert.throws(() => validateEntries([entry({ status })]), /Watchlist Entry 1: status/);
  }
});

test('readinglist sorts books, safely renders authors, and emits route-specific metadata and assets', () => {
  const author = '<script>alert("author")</script> & Writer';
  const books = validateEntries([
    book({ title: 'Later', month: 12, author, rating: 0 }),
    book({ title: 'First', month: 1, status: 'reading' }),
    book({ title: 'Second', month: 1, status: 'read', author: 'Another Writer', rating: 4.5 }),
  ], 'readinglist');
  const html = renderPage(books, 'readinglist');
  assert.ok(html.indexOf('<h3>First</h3>') < html.indexOf('<h3>Second</h3>'));
  assert.ok(html.indexOf('<h3>Second</h3>') < html.indexOf('<h3>Later</h3>'));
  assert.ok(!html.includes(author));
  assert.match(html, /&lt;script&gt;alert\(&quot;author&quot;\)&lt;\/script&gt; &amp; Writer/);
  assert.match(html, /data-collection="readinglist"/);
  assert.match(html, /<title>Readinglist — Books<\/title>/);
  assert.match(html, /href="\.\.\/styles.css"/);
  assert.match(html, /src="\.\.\/app.js"/);
  assert.match(html, /href="\.\.\/readinglist-favicon.svg"/);
  assert.match(html, /href="\.\.\/">watchlist<\/a>/);
  assert.match(html, /href="\.\.\/readinglist\/" aria-current="page">readinglist<\/a>/);
  assert.match(html, /Showing 3 of 3 books/);
  assert.match(html, /aria-label="Book"/);
  assert.equal((html.match(/class="entry-author"/g) ?? []).length, 2);
  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
  const empty = renderPage([], 'readinglist');
  assert.match(empty, /Showing 0 of 0 books/);
  assert.match(empty, /class="empty-state">/);
});

test('build creates both static routes and preserves existing output when either file is invalid', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'watchlist-'));
  try {
    const dataPath = join(temp, 'data.json');
    const readingDataPath = join(temp, 'books.json');
    const outDir = join(temp, 'site');
    const options = { dataPath, readingDataPath, outDir };
    await writeFile(dataPath, JSON.stringify([entry({ title: 'Build fixture', rating: 0, month: 12 })]));
    await writeFile(readingDataPath, JSON.stringify([book({ title: 'Book fixture', author: 'A Writer' })]));
    assert.deepEqual(await build(options), { watchlist: 1, readinglist: 1 });
    const html = await readFile(join(outDir, 'index.html'), 'utf8');
    assert.match(html, /<h3>Build fixture<\/h3>/);
    assert.match(html, /Month: <\/span>Dec/);
    for (const asset of ['app.js', 'styles.css', 'favicon.svg']) {
      assert.ok((await readFile(join(outDir, asset))).length > 0);
      assert.ok(html.includes(`./${asset}`));
    }
    const readingHtml = await readFile(join(outDir, 'readinglist/index.html'), 'utf8');
    assert.match(readingHtml, /<h3>Book fixture<\/h3>/);
    assert.match(readingHtml, /<p class="entry-author">A Writer<\/p>/);
    await readFile(join(outDir, 'readinglist-favicon.svg'));
    await readFile(join(outDir, '.nojekyll'));
    await writeFile(dataPath, '{invalid');
    await assert.rejects(build(options), /Cannot read watchlist JSON/);
    await writeFile(dataPath, JSON.stringify([entry({ month: 13 })]));
    await assert.rejects(build(options), /Watchlist Entry 1: month/);
    assert.equal(await readFile(join(outDir, 'index.html'), 'utf8'), html);
    await writeFile(dataPath, JSON.stringify([entry()]));
    await writeFile(readingDataPath, '{invalid');
    await assert.rejects(build(options), /Cannot read readinglist JSON/);
    await writeFile(readingDataPath, JSON.stringify([book({ status: 'watched' })]));
    await assert.rejects(build(options), /Readinglist Entry 1: status/);
    assert.equal(await readFile(join(outDir, 'readinglist/index.html'), 'utf8'), readingHtml);
    assert.equal(await readFile(join(outDir, 'index.html'), 'utf8'), html);
    await writeFile(dataPath, '[]');
    await writeFile(readingDataPath, '[]');
    assert.deepEqual(await build(options), { watchlist: 0, readinglist: 0 });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
