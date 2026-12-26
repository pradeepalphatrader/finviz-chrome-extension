# Finviz Ticker Exporter 1.1.1

Copy ticker symbols from Finviz **stock and ETF screeners** in Comet or Chrome.
The default **This page only** scope reads the current results page. Choose comma,
newline or X/cashtag format, or download the output as a text file.

## Install or update

1. Download or clone this repository.
2. Open `comet://extensions` or `chrome://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select the folder containing `manifest.json`.
4. Open a Finviz stock or ETF screener and click **Copy**.

If this folder is already installed, update its files, click **Reload** on the
extension card, then refresh your Finviz tab. Keep one installed source folder.

## Supported results

Supports the current grid layout, legacy tables, Charts, Tickers, Basic, TA,
News, Snapshot, and available Maps company data. Filters and sorting stay intact.
Virtualized grids include verified off-screen rows belonging to the same page;
sidebar symbols and duplicate symbols are excluded.

**All pages** starts at row one even when launched from a later page. Keep the
popup open until collection finishes. Incomplete or inconsistent results produce
an error rather than a successful partial copy.

Bubbles and Stats may expose no ticker list or show a subscription screen. Use
Overview or Tickers in that case. Loading, access restrictions and future Finviz
changes can require a retry or compatibility update.

## Permissions and privacy

Uses `activeTab`, `scripting`, `clipboardWrite`, `downloads` and Finviz host access.
Processing is local; all-page collection requests additional Finviz result pages.
See [PRIVACY.md](PRIVACY.md) for details.

## Development

Run `npm ci` and `npm test`. The 45 regression tests use reduced public Finviz HTML
captures and mocked extension APIs. See [FIX-NOTES.md](FIX-NOTES.md) for details.
