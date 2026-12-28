# Contributing

There is no build step: the repository folder is the extension. Load it in Chrome with **Load unpacked**, and press the reload icon (↻) on its card after each change.

## Reporting a bug

Open an issue with the extension version, your LinkedIn language, and what you saw compared to what you expected. For a scan that stops or misses applications, add the last status line from the panel. Remove company names and other personal details from screenshots and reports first.

## Sending a change

1. Run the tests: `node --test tests/*.test.js`
2. If you changed an extension file, rebuild the console version: `node install/build-console.mjs`
3. Open a pull request that says what changed and how you checked it.

Please keep to these rules:

- No data leaves the browser. No analytics, no remote code, no new permissions without a good reason.
- No runtime dependencies.
- The scanner must never press a button that changes an application, such as Delete, Archive, or the Yes and No answers.
- Use made-up companies in tests and pictures.

## Where things are

| Path | What it does |
| --- | --- |
| `scrape.js`, `scrape-panel-ui.js` | The scan and its panel |
| `tracker-*.js` | Reading the list: page data, rows on the screen, page buttons |
| `status.js` | Application statuses and dates. LinkedIn text in other languages is turned into English here |
| `job-marks.js`, `badges*.js`, `float-badge.js` | Labels and warnings on job posts |
| `results.*`, `export-html.js` | The results screen and the HTML report |
| `install/` | Install scripts, ZIP packaging, console version |
| `site/` | The install page, published by GitHub Actions on every push to `main` |

To support another LinkedIn language, start with `canonicalText` in `status.js` and the button labels in `tracker-paginate.js`, and add tests.
