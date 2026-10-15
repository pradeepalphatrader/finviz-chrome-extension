# Finviz Ticker Exporter (Chrome MV3)

Extracts tickers from the Finviz Screener (all pages optional) and lets you copy
as comma-,newline-, or X format separated text, or download a .txt.

## Install (Load Unpacked)

1. Download or clone this GitHub repository.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select this repository folder.
4. Open a Finviz screener page, click the extension, choose **This page** or **All pages**, and select **Fetch**.

## Permissions
- activeTab, scripting, clipboardWrite, downloads
- host_permissions: https://*.finviz.com/*
(No data leaves your browser.)

See [PRIVACY.md](PRIVACY.md) for the full local-data policy.

## Notes
- “All pages” iterates results via the `r=` query param and aggregates unique tickers.
- Works on standard and Elite pages you can access in your session.
