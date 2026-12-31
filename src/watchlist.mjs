export const STATUSES = Object.freeze({
  'towatch': 'To watch',
  watching: 'Watching',
  watched: 'Watched',
});

export const TYPES = Object.freeze({ film: 'Film', tv: 'TV programme' });

export const SITE_URL = 'https://whatson.objetd.co.uk/';

export const COLLECTIONS = Object.freeze({
  watchlist: Object.freeze({
    name: 'watchlist', label: 'Watchlist', statuses: STATUSES,
    captions: { towatch: 'up next', watching: 'in progress', watched: 'all wrapped up' },
    pageTitle: 'Watchlist — Films & TV', listLabel: 'Films and TV programmes',
    socialSubtitle: 'Films & TV', socialImageAlt: 'Green watchlist play-and-orbits logo beside the text watchlist and Films & TV.',
    description: 'A little collection of films and TV. What’s next, what’s on, and what was worth watching.',
    searchLabel: 'Search titles', noun: 'titles', background: '#f7f8f2', iconColor: '#507926',
  }),
  readinglist: Object.freeze({
    name: 'readinglist', label: 'Readinglist',
    statuses: Object.freeze({ toread: 'To read', reading: 'Reading', read: 'Read' }),
    captions: { toread: 'up next', reading: 'in progress', read: 'all wrapped up' },
    pageTitle: 'Readinglist — Books', listLabel: 'Books',
    socialSubtitle: 'Books', socialImageAlt: 'Red readinglist book-and-orbits logo beside the text readinglist and Books.',
    description: 'A little collection of books. What’s next, what’s open, and what was worth reading.',
    searchLabel: 'Search titles and authors', noun: 'books', background: '#fcf6f4', iconColor: '#9c3028',
  }),
});

const BOOK_ICON = '<path d="M12 5c-3-2-6-2-10-1v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1Z"/><path d="M12 5v15"/>';

function getCollection(name) {
  if (typeof name !== 'string' || !Object.hasOwn(COLLECTIONS, name)) throw new Error(`Unknown collection: ${name}`);
  return COLLECTIONS[name];
}

export const MONTHS = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

export function validateEntries(data, collection = 'watchlist') {
  const config = getCollection(collection);
  const isReading = collection === 'readinglist';
  if (!Array.isArray(data)) throw new Error(`${config.label} must be a JSON array.`);

  return data.map((entry, index) => {
    const fail = (message) => {
      throw new Error(`${config.label} Entry ${index + 1}: ${message}`);
    };
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      fail('must be an object.');
    }
    if (typeof entry.title !== 'string' || !entry.title.trim()) {
      fail('title must be non-empty text.');
    }
    if (!isReading && (typeof entry.type !== 'string' || !Object.hasOwn(TYPES, entry.type))) fail('type must be "film" or "tv".');
    if (typeof entry.status !== 'string' || !Object.hasOwn(config.statuses, entry.status)) {
      fail(`status must be one of: ${Object.keys(config.statuses).join(', ')}.`);
    }
    if (isReading && entry.author != null && (typeof entry.author !== 'string' || !entry.author.trim())) {
      fail('author must be non-empty text, null, or omitted.');
    }
    if (!Number.isInteger(entry.month) || entry.month < 1 || entry.month > 12) {
      fail('month must be an integer from 1 to 12.');
    }
    if (entry.rating != null && (
      typeof entry.rating !== 'number' || !Number.isFinite(entry.rating) ||
      entry.rating < 0 || entry.rating > 5 || !Number.isInteger(entry.rating * 2)
    )) {
      fail('rating must be 0–5 in half-star increments, null, or omitted.');
    }
    return {
      title: entry.title.trim(),
      ...(isReading ? { author: entry.author?.trim() ?? null } : { type: entry.type }),
      status: entry.status,
      month: entry.month,
      rating: entry.rating ?? null,
    };
  });
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function renderRating(rating) {
  if (rating === null) return '';
  return `<span class="rating" role="img" aria-label="${rating} out of 5 stars">
    <span class="stars" aria-hidden="true"><span class="stars-empty">★★★★★</span><span class="stars-filled" style="width:${rating * 20}%">★★★★★</span></span>
    <span class="rating-number" aria-hidden="true">${rating.toFixed(1)}</span>
  </span>`;
}

function renderEntry(entry, index, config) {
  const title = escapeHtml(entry.title);
  const isReading = config.name === 'readinglist';
  const type = isReading ? 'book' : entry.type;
  const typeLabel = isReading ? 'Book' : TYPES[type];
  const film = entry.type === 'film';
  const icon = isReading ? BOOK_ICON : film
    ? '<path d="M4 5h16v14H4zM4 9h16M8 5v4m4-4v4m4-4v4"/>'
    : '<rect x="3" y="5" width="18" height="13" rx="2"/><path d="M8 21h8m-4-3v3"/>';
  return `<li class="entry" data-title="${title}"${isReading ? ` data-author="${escapeHtml(entry.author ?? '')}"` : ''} data-type="${type}" data-status="${entry.status}">
    <div class="entry-title">
      <span class="entry-index" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
      <span class="type-icon ${type}" role="img" aria-label="${typeLabel}" title="${typeLabel}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icon}</svg></span>
      <div class="entry-copy"><h3>${title}</h3>${isReading && entry.author ? `<p class="entry-author">${escapeHtml(entry.author)}</p>` : ''}</div>
    </div>
    <span class="entry-month"><span class="sr-only">Month: </span>${MONTHS[entry.month - 1]}</span>
    <span class="status-cell"><span class="status status-${entry.status}"><span class="status-dot" aria-hidden="true"></span>${config.statuses[entry.status]}</span></span>
    <span class="entry-rating">${renderRating(entry.rating)}</span>
  </li>`;
}

export function renderManifest(collection, assetVersion = 'dev') {
  const config = getCollection(collection);
  const prefix = collection === 'readinglist' ? '../' : './';
  const icons = [];
  for (const size of [192, 512]) {
    for (const purpose of ['any', 'maskable']) {
      const name = purpose === 'maskable' ? 'maskable' : 'android-chrome';
      icons.push({
        src: `${prefix}icons/${collection}/${name}-${size}x${size}.png?v=${encodeURIComponent(assetVersion)}`,
        sizes: `${size}x${size}`, type: 'image/png', purpose,
      });
    }
  }
  return JSON.stringify({
    id: `/${collection}/`, name: config.name, short_name: config.name,
    description: config.description, lang: 'en-GB', start_url: './', scope: prefix,
    display: 'standalone', theme_color: config.background, background_color: config.background,
    icons,
  }, null, 2) + '\n';
}

export function renderBrowserConfig(collection, assetVersion = 'dev') {
  const config = getCollection(collection);
  const prefix = collection === 'readinglist' ? '../' : './';
  const image = (size) => `${prefix}icons/${collection}/mstile-${size}.png?v=${encodeURIComponent(assetVersion)}`;
  return `<?xml version="1.0" encoding="utf-8"?>
<browserconfig><msapplication><tile>
  <square70x70logo src="${image('70x70')}"/>
  <square150x150logo src="${image('150x150')}"/>
  <wide310x150logo src="${image('310x150')}"/>
  <square310x310logo src="${image('310x310')}"/>
  <TileColor>${config.background}</TileColor>
</tile></msapplication></browserconfig>\n`;
}

export function renderPage(entries, collection = 'watchlist', assetVersion = 'dev') {
  const config = getCollection(collection);
  const isReading = collection === 'readinglist';
  const assetPrefix = isReading ? '../' : './';
  const versioned = (url) => `${url}?v=${encodeURIComponent(assetVersion)}`;
  const iconPrefix = `${assetPrefix}icons/${collection}`;
  const pageUrl = new URL(isReading ? 'readinglist/' : '', SITE_URL).href;
  const imageUrl = versioned(new URL(`social/${collection}.png`, SITE_URL).href);
  const logoIcon = isReading
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${BOOK_ICON}</svg>`
    : '<svg viewBox="0 0 48 48"><path d="M19 13v22l18-11z" fill="currentColor"/></svg>';
  const sortedEntries = [...entries].sort((a, b) => a.month - b.month);
  const counts = Object.fromEntries(Object.keys(config.statuses).map((status) => [
    status, entries.filter((entry) => entry.status === status).length,
  ]));
  return `<!doctype html>
<html lang="en" data-collection="${collection}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="${config.background}">
  <meta name="application-name" content="${config.name}">
  <meta name="brand-asset-version" content="${escapeHtml(assetVersion)}">
  <meta name="apple-mobile-web-app-title" content="${config.name}">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="msapplication-TileColor" content="${config.background}">
  <meta name="msapplication-TileImage" content="${versioned(`${iconPrefix}/mstile-144x144.png`)}">
  <meta name="msapplication-config" content="${versioned('./browserconfig.xml')}">
  <meta name="description" content="${escapeHtml(config.description)}">
  <title>${escapeHtml(config.pageTitle)}</title>
  <link rel="canonical" href="${pageUrl}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${config.label}">
  <meta property="og:locale" content="en_GB">
  <meta property="og:title" content="${escapeHtml(config.pageTitle)}">
  <meta property="og:description" content="${escapeHtml(config.description)}">
  <meta property="og:url" content="${pageUrl}">
  <meta property="og:image" content="${imageUrl}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${escapeHtml(config.socialImageAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(config.pageTitle)}">
  <meta name="twitter:description" content="${escapeHtml(config.description)}">
  <meta name="twitter:image" content="${imageUrl}">
  <meta name="twitter:image:alt" content="${escapeHtml(config.socialImageAlt)}">
  <link rel="icon" href="${versioned('./favicon.ico')}" sizes="16x16 24x24 32x32 48x48 64x64">
  <link rel="icon" href="${versioned(`${assetPrefix}${isReading ? 'readinglist-favicon.svg' : 'favicon.svg'}`)}" type="image/svg+xml" sizes="any">
  ${[16, 32, 48].map((size) => `<link rel="icon" type="image/png" href="${versioned(`${iconPrefix}/favicon-${size}x${size}.png`)}" sizes="${size}x${size}">`).join('\n  ')}
  ${[152, 167, 180].map((size) => `<link rel="apple-touch-icon" href="${versioned(size === 180 ? './apple-touch-icon.png' : `${iconPrefix}/apple-touch-icon-${size}x${size}.png`)}" sizes="${size}x${size}">`).join('\n  ')}
  <link rel="mask-icon" href="${versioned(`${iconPrefix}/safari-pinned-tab.svg`)}" color="${config.iconColor}">
  <link rel="manifest" href="${versioned('./site.webmanifest')}">
  <link rel="stylesheet" href="${assetPrefix}styles.css">
  <script src="${assetPrefix}app.js" defer></script>
</head>
<body>
  <a class="skip-link" href="#collection">Skip to collection</a>
  <div class="page">
    <header class="site-header">
      <a class="brand" href="./" aria-label="${config.label} home"><span class="intro-art" aria-hidden="true"><span class="orbit orbit-one"></span><span class="orbit orbit-two"></span><span class="play-disc">${logoIcon}</span><span class="art-spark spark-one">✳</span><span class="art-spark spark-two">+</span></span><h1>${config.name}</h1></a>
      <nav class="collection-tabs" aria-label="Collections"><a href="${assetPrefix}"${!isReading ? ' aria-current="page"' : ''}>watchlist</a><a href="${assetPrefix}readinglist/"${isReading ? ' aria-current="page"' : ''}>readinglist</a></nav>
    </header>
    <main>
      <section class="overview" aria-label="Collection overview">
        <button type="button" class="stat stat-total" data-status-filter="all" aria-label="In the collection: ${entries.length} ${config.noun}" aria-pressed="true" disabled><span class="stat-label"><span class="stat-label-full">In the collection</span><span class="stat-label-short" aria-hidden="true">All</span></span><span class="stat-value">${entries.length}<span class="stat-symbol" aria-hidden="true">↗</span></span></button>
        ${Object.entries(config.statuses).map(([status, label]) => `<button type="button" class="stat" data-status-filter="${status}" aria-label="${label}: ${counts[status]} ${config.noun}" aria-pressed="false" disabled><span class="stat-label"><span class="status-dot dot-${status}" aria-hidden="true"></span>${label}</span><span class="stat-value">${counts[status]}<span class="stat-caption">${config.captions[status]}</span></span></button>`).join('')}
      </section>
      <section id="collection" class="collection" aria-labelledby="collection-title">
        <div class="collection-heading"><h2 id="collection-title">The collection <span class="collection-total">${entries.length}</span></h2></div>
        <form class="filters" role="search" aria-label="Filter collection" hidden>
          <div class="search-field"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><label class="sr-only" for="search">${config.searchLabel}</label><input id="search" name="search" type="search" placeholder="Search the collection" autocomplete="off"><button class="clear-search" type="button" aria-label="Clear search" hidden><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
        </form>
        <noscript><p class="no-script">The full collection is below. Enable JavaScript to search and filter.</p></noscript>
        <div class="list-header" aria-hidden="true"><span>Title</span><span>Month</span><span>Status</span><span>Rating</span></div>
        <ul class="entries" aria-label="${config.listLabel}">${sortedEntries.map((entry, index) => renderEntry(entry, index, config)).join('\n')}</ul>
        <div class="empty-state"${entries.length ? ' hidden' : ''}><span aria-hidden="true">○</span><h3>${entries.length ? 'No matches this time.' : 'A good story starts here.'}</h3><p>${entries.length ? 'Try another title, clear your search, or select another status.' : 'The collection is empty. Check back for the next great watch.'}</p></div>
        <div class="list-footer"><p id="result-count" role="status" aria-live="polite" aria-atomic="true" data-noun="${config.noun}">Showing ${entries.length} of ${entries.length} ${config.noun}</p></div>
      </section>
    </main>
  </div>
</body>
</html>`;
}
