const $ = s => document.querySelector(s);

const formatText = (tickers, mode) => {
  switch (mode) {
    case "twitter":
      // Prefix each with $ and join by single spaces
      return tickers.map(t => `$${t}`).join(" ");
    case "newline":
      return tickers.join("\n");
    case "comma":
    default:
      return tickers.join(",");
  }
};

// Parse whatever's currently in the textarea back to a clean ticker list
const parseText = (text) => {
  return text
    .replace(/\$/g, "")                  // strip $ if pasted from Twitter
    .split(/[\s,\n]+/)                   // split on spaces, commas, or newlines
    .map(s => s.trim().toUpperCase())
    .filter(Boolean);
};

function updateTweetMeter() {
  const isTwitter = $("#format").value === "twitter";
  const meter = $("#tweet-meter");
  if (!isTwitter) {
    meter.style.display = "none";
    return;
  }
  meter.style.display = "block";
  const len = $("#output").value.length;
  $("#tweet-chars").textContent = len;
  $("#tweet-chars").style.color = len <= 280 ? "#2b7a0b" : "#c00";
}

async function sendGetTickers({ allPages }) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("No active tab.");
  const url = new URL(tab.url || 'https://invalid.local');
  if (url.hostname !== 'finviz.com' && !url.hostname.endsWith('.finviz.com')) {
    throw new Error("Open a Finviz screener page first.");
  }
  // Inject the current extractor so an already-open tab never uses stale code.
  if (!/^\/screener(?:\.ashx|\/|$)/i.test(url.pathname)) {
    throw new Error('Open a Finviz screener results page first.');
  }
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['extractor.js'] });
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: async options => {
      try { return await globalThis.finvizExporter.collect(options); }
      catch (error) { return { error: error.message }; }
    },
    args: [{ allPages }]
  });
  if (!result?.result) throw new Error('Could not read screener. Refresh the page and retry.');
  return result.result;
}

async function fetchTickers() {
  const response = await sendGetTickers({ allPages: $("#scope").value === 'all' });
  if (response.error) throw new Error(response.error);
  if (!response.tickers?.length) throw new Error('No tickers found. Open a Finviz results page and wait for it to load.');
  $("#output").value = formatText(response.tickers, $("#format").value);
  updateTweetMeter();
  return response.tickers.length;
}

async function runAction(copy) {
  const buttons = ['#fetch', '#copy', '#download', '#scope', '#format'].map(selector => $(selector));
  buttons.forEach(button => button.disabled = true);
  $("#status").textContent = $("#scope").value === 'all' ? 'Collecting all pages… Keep this popup open.' : 'Reading current page…';
  $("#output").value = '';
  try {
    const count = await fetchTickers();
    if (copy) {
      try {
        await navigator.clipboard.writeText($("#output").value);
      } catch {
        $("#output").focus();
        $("#output").select();
        if (!document.execCommand('copy')) throw new Error('Copy failed. Select the tickers and copy manually.');
      }
    }
    $("#status").textContent = copy ? `Copied ${count} tickers to clipboard.` : `Found ${count} tickers.`;
  } catch (error) {
    $("#status").textContent = error.message || 'Unable to read tickers.';
  } finally {
    buttons.forEach(button => button.disabled = false);
  }
}

$("#fetch").addEventListener('click', () => runAction(false));
$("#copy").addEventListener('click', () => runAction(true));

$("#format").addEventListener("change", () => {
  // Reformat current output without re-fetching
  const current = $("#output").value.trim();
  if (!current) {
    updateTweetMeter();
    return;
  }
  const tickers = parseText(current);
  $("#output").value = formatText(tickers, $("#format").value);
  updateTweetMeter();
});

$("#output").addEventListener("input", updateTweetMeter);

$("#download").addEventListener("click", () => {
  const text = $("#output").value.trim();
  if (!text) return;
  const blob = new Blob([text + "\n"], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename: "finviz_tickers.txt", saveAs: true });
});
