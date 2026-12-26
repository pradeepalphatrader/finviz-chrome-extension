# Icon update — 1.1.1

Adds an original dark/green chart-and-copy icon for the toolbar, extension manager and popup. Reload the extension in each browser to apply.

# Finviz Copy reliability fix — 1.1.0

Updated the existing `finviz-chrome-extension` folder loaded by Comet.

## Activate in Comet

1. Open `comet://extensions` (or `chrome://extensions`).
2. Find **Finviz Ticker Exporter** and click **Reload**.
3. Refresh your Finviz screener tab once.
4. Leave **Scope: This page only**, then click **Copy**.

No reinstall or new folder is required. The user confirmed the updated extension is working in Comet. Automated checks below use captured HTML and mocked extension APIs.

## Changes

- Supports Finviz's new div-based results grid and canonical `/screener/stocks` and `/screener/etf` routes, as well as legacy screener tables.
- Extracts symbols from the results area, excluding sidebar/navigation symbols and snapshot field labels such as Company/Country.
- Handles Charts with image-only quote links, Basic, TA, News, Snapshot, Tickers and available Maps company data.
- Current-page copying does not fetch another results page. Includes the off-screen rows of a virtualized current-page grid when matching page data verifies them.
- Checks the matching URL and available result counts; refuses incomplete lists instead of reporting success.
- Injects fresh shared extraction code for every Copy, avoiding stale content-script message handlers.
- All pages starts at row one even when launched from the final short page, preserves URL parameters and rejects failed/inconsistent pagination.
- Keeps clipboard fallback and comma/newline/X output formats.

## Scope and honest limits

This is tested compatibility, not a guarantee under every future site change or browser condition. Loading, access-denied/challenge pages, incomplete results or inaccessible clipboard can still require a retry or browser action.

Bubbles and Stats can render only a visualization or a subscription screen without accessible ticker rows. Such pages deliberately report that no verified ticker list is available; use Overview or Tickers instead. The extension does not substitute a different view's page size or silently guess a list. Map data is available from the matching initial page data; later client-side updates without matching accessible data may require refreshing the screener.

Keep the popup open during multi-page collection. All pages can fail if live screener membership changes while the pages are being fetched.

## Verification

Run `npm ci` then `npm test`. Fixtures are reduced captures of public Finviz stock and ETF screener HTML fetched on 2026-12-26. Tests cover 15 stock view samples, Maps, nine ETF view samples, legacy tables, partial/final pages, virtual scrolling, stale filters, duplicate injection, pagination, output formats and clipboard/error handling. These are DOM and mocked extension API tests, not a live Comet end-to-end test.

Use Git history for tracked source changes. Obsolete standalone local copies and pre-fix backups can be removed after verifying the working extension.
