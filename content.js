// Compatibility for callers that still use the extension's message API.
// The popup injects extractor.js directly, so already-open tabs also get fixes.
if (globalThis.finvizMessageListener) chrome.runtime.onMessage.removeListener(globalThis.finvizMessageListener);
globalThis.finvizMessageListener = (message, _sender, sendResponse) => {
  if (message?.type !== 'GET_TICKERS') return;
  globalThis.finvizExporter.collect({ allPages: !!message.allPages })
    .then(sendResponse, error => sendResponse({ error: error.message }));
  return true;
};
chrome.runtime.onMessage.addListener(globalThis.finvizMessageListener);
