# Watchlist & Readinglist

Two linked collections for films, TV, and books, generated from separate JSON files and hosted on GitHub Pages. Plain HTML, CSS and JavaScript; no database, account, external API, or runtime dependencies. Search and filters run in the browser. Both routes and their navigation links also work without JavaScript.

## Run locally

Use Node.js 22 or newer (deployment uses Node.js 24).

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:4173/watchlist/> for watchlist or <http://127.0.0.1:4173/watchlist/readinglist/> for readinglist. After editing content or source files, stop the server and run `npm run dev` again to rebuild. To build without starting a server, run `npm run build`. The generated site is in `dist/`; `npm run preview` serves an existing build. Set `PORT` to choose another local port.

## Edit the collection

The checked-in `data/watchlist.json` contains **sample content**. Replace it with your own entries. Entries display in month order, January through December, preserving file order within each month. Search and status filters retain this ordering. The file can also be an empty array (`[]`).

```json
[
  {
    "title": "Example Show S1",
    "type": "tv",
    "status": "watching",
    "month": 1,
    "rating": 3.5
  },
  {
    "title": "Example Film",
    "type": "film",
    "status": "towatch",
    "month": 12
  }
]
```

| Field | Accepted values |
| --- | --- |
| `title` | Required non-empty text. Add season labels such as `S1` or `S2` directly to TV titles. |
| `type` | `film` or `tv` |
| `status` | `towatch`, `watching`, or `watched`; displayed as To watch, Watching, or Watched. |
| `month` | Required integer from `1` to `12`; displayed as Jan, Feb, Mar, Apr, May, Jun, Jul, Aug, Sep, Oct, Nov, Dec. |
| `rating` | Optional number from `0` to `5` in steps of `0.5`. Omit it or use `null` to leave the rating blank. A rating of `0` is a real zero-star rating and is displayed. |

Statuses and ratings are maintained in this file, including ratings for in-progress titles if desired. Editing the JSON and redeploying updates the shared collection; the page does not save edits in the browser. Search matches titles case-insensitively and combines with the status selected using the overview cards. “In the collection” selects all statuses, preserving the search text. The cross inside the search input appears when it contains text; it clears only the search and returns focus to the input, preserving the selected status. Both films and TV programmes are always included. Counts at the top describe the full collection; the count below the list describes filtered results.

At tablet and mobile widths (1024px and below), the overview becomes a fixed bottom navigation with All, To watch, Watching, and Watched buttons. The list reserves space for the navigation and device safe area so its last entries remain accessible. On larger screens, the overview stays above the collection.

The build validates all entries and stops with an entry number if content is invalid. JSON does not support comments or trailing commas. All published titles and ratings are public site content.

## Books and the readinglist route

The **readinglist** tab links to its own page at `/readinglist/` beneath the application root. It uses red branding, a book-and-orbits logo, and its own book counts. The **watchlist** tab returns to the existing root page and green branding. Navigating between tabs starts with an empty search and all statuses selected; there is no saved browser state.

Edit `data/readinglist.json` to maintain books. This file also starts with **sample content** and accepts an empty array. Both JSON files are validated before the build replaces any generated pages.

```json
[
  {
    "title": "Example Book",
    "author": "Example Author",
    "status": "reading",
    "month": 1,
    "rating": 4.5
  },
  {
    "title": "Another Book",
    "status": "toread",
    "month": 3
  }
]
```

Books require a non-empty `title`, a `month` from 1 to 12, and one of these statuses:

| JSON status | Display label |
| --- | --- |
| `toread` | To read |
| `reading` | Reading |
| `read` | Read |

There is no `type` field for books. The optional `author` must contain non-empty text when supplied; omit it or use `null` to leave it out. Authors appear beneath titles, and readinglist search matches either title or author. The optional `rating` follows the same 0–5 half-star rules as watchlist; absent or `null` ratings stay blank, while zero is displayed. Books sort January–December, preserving file order within a month. The overview offers All, To read, Reading, and Read, and stays fixed at the bottom on tablet and mobile.

## GitHub Pages

1. Push this project to the repository's `main` branch.
2. In **Settings → Pages → Build and deployment → Source**, choose **GitHub Actions**.
3. The **Validate and deploy Watchlist** workflow validates the data, runs unit and browser tests, builds the site, and deploys `dist/` through the `github-pages` environment. If the first run happened before configuring Pages, rerun it from the Actions tab.

The live addresses are [watchlist](https://whatson.objetd.co.uk/) and [readinglist](https://whatson.objetd.co.uk/readinglist/). The build emits `dist/index.html` and `dist/readinglist/index.html`, so nested routes load and refresh without a client-side routing fallback. Relative assets and navigation also support a GitHub Pages project subpath. The deployment job reports the actual URL. Pushes to `main` and manual runs on `main` deploy automatically; pull requests are checked without deploying. No personal access token is needed.

## Social share images

Each route includes static Open Graph and large-image social card metadata pointing to its own 1200×630 PNG:

- `src/social/watchlist.png`: green play-and-orbits logo, watchlist wordmark, and Films & TV.
- `src/social/readinglist.png`: red book-and-orbits logo, readinglist wordmark, and Books.

The build copies these checked-in images to `dist/social/`. Canonical page and image URLs use `https://whatson.objetd.co.uk/`, configured through `SITE_URL` in `src/watchlist.mjs`. Both routes expose the metadata without JavaScript. Social image URLs carry the collection's brand asset version.

To regenerate the cards after editing the logos or branding:

```sh
npx playwright install chromium
npm run generate:social
npm run build
```

The generator renders the existing SVG logos with the app's CSS palette and system font. Commit the regenerated PNGs along with any source changes. Normal builds copy the images without launching a browser.

## App icons and home-screen branding

Each list has a matching icon set generated from its SVG logo in `src/icons/watchlist/` or `src/icons/readinglist/`:

| Platform or use | Assets |
| --- | --- |
| Browser favicons | SVG plus 16, 24, 32, 48 and 64px PNGs, and a multi-resolution ICO containing all five sizes. |
| Apple home screen | Opaque square PNGs at 152, 167 and 180px, with explicit size links. |
| Android and other manifest users | Opaque 192 and 512px app icons, plus separate padded maskable icons at both sizes. |
| Safari pinned tabs | A transparent, black-only SVG with a 16×16 viewBox and a brand-specific tint. |
| Windows tiles | Opaque 70, 144, 150 and 310px square tiles, plus a 310×150px wide tile. |

Both page heads include application names, Apple launch metadata, tile metadata, and links to their own `site.webmanifest` and `browserconfig.xml`. The build also places `favicon.ico` and `apple-touch-icon.png` beside each page as conventional fallback assets.

The manifests use distinct, stable app identities (`/watchlist/` and `/readinglist/`, resolved from the site origin). Watchlist launches at the app root and readinglist at `/readinglist/` beneath it. Both scopes include the whole application so the collection tabs remain available. Launch URLs, manifests and icon paths work on the custom domain and under a GitHub Pages project subpath.

To regenerate all brand images after changing the SVG logos or palette:

```sh
npx playwright install chromium
npm run generate:icons
npm run generate:social
npm run build
```

Commit the generated assets. The build computes a separate 12-character content hash for each collection's icon set, SVG logo, social image, manifest, tile configuration and brand metadata. It exposes that value as `brand-asset-version` and adds it to favicon, touch-icon, pinned-tab, manifest, tile and social image URLs. Manifest IDs and start URLs stay stable across artwork updates. Ordinary builds require no image generation or browser launch.

## Checks

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

Browser tests build and serve both routes and run with desktop and mobile Chromium profiles. They cover direct readinglist links and refreshes, tab navigation with and without JavaScript, branding, author search, status filters, empty results, keyboard access, narrow screens, bottom navigation, metadata alignment, month sorting, blank/zero/half-star ratings, safe titles and authors, and asset loading. App-icon checks verify root and project-subpath URLs, metadata versions, manifest launch identities and scopes, image dimensions, opaque install icons, Android maskable safe areas, ICO frames, monochrome Safari icons, and Windows tile resources. On Linux, use `npx playwright install --with-deps chromium` if system libraries are missing. `npm run check` runs all checks once browsers are installed. If another preview is using the default port, run `PORT=4174 npm run test:e2e`.
