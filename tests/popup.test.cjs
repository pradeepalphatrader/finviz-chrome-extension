const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../popup.js'), 'utf8');
function popup({ tickers = ['NVDL','NVDS'], error, clipboardFails = false, fallback = true, scope = 'page', format = 'comma' } = {}) {
  const elements = new Map();
  for (const id of ['scope','format','fetch','copy','download','status','tweet-meter','tweet-chars','output']) {
    elements.set('#' + id, { value: '', style: {}, addEventListener() {}, focus() {}, select() {}, disabled: false });
  }
  elements.get('#scope').value = scope; elements.get('#format').value = format;
  const calls = [], copied = [];
  let usedFallback = false;
  const context = { URL, Blob, document: { querySelector: s => elements.get(s), execCommand(command) { assert.equal(command,'copy'); usedFallback = true; return fallback; } },
    navigator: { clipboard: { async writeText(text) { if (clipboardFails) throw new Error('Denied'); copied.push(text); } } },
    chrome: { tabs: { query: async () => [{ id: 4, url: 'https://finviz.com/screener/etf?v=111' }] }, scripting: { async executeScript(options) {
      calls.push(options); return options.files ? [] : [{ result: error ? { error } : { tickers } }];
    } } } };
  vm.createContext(context); vm.runInContext(source, context);
  return { context, elements, calls, copied, fallbackUsed: () => usedFallback };
}
test('Copy injects fresh code and requests only current page by default', async () => {
  const p = popup(); await p.context.runAction(true);
  assert.equal(p.calls.length, 2); assert.equal(p.calls[0].files[0], 'extractor.js');
  assert.equal(p.calls[1].args[0].allPages, false);
  assert.deepEqual(p.copied, ['NVDL,NVDS']);
  assert.equal(p.elements.get('#status').textContent, 'Copied 2 tickers to clipboard.');
});
test('newline output copies the same accurate list', async () => {
  const p = popup({ format: 'newline' }); await p.context.runAction(true);
  assert.deepEqual(p.copied, ['NVDL\nNVDS']);
});
test('X output preserves tickers and prefixes dollar signs', async () => {
  const p = popup({ format: 'twitter' }); await p.context.runAction(true);
  assert.deepEqual(p.copied, ['$NVDL $NVDS']);
});
test('clipboard failure uses selected-text copy fallback', async () => {
  const p = popup({ clipboardFails: true }); await p.context.runAction(true);
  assert.equal(p.fallbackUsed(), true);
  assert.equal(p.elements.get('#status').textContent, 'Copied 2 tickers to clipboard.');
});
test('incomplete results never touch clipboard or report success', async () => {
  const p = popup({ error: 'Results incomplete' }); await p.context.runAction(true);
  assert.deepEqual(p.copied, []); assert.equal(p.elements.get('#output').value, '');
  assert.equal(p.elements.get('#status').textContent, 'Results incomplete');
  assert.equal(p.elements.get('#copy').disabled, false);
});
test('a complete copy failure preserves selectable output and reports the failure', async () => {
  const p = popup({ clipboardFails: true, fallback: false }); await p.context.runAction(true);
  assert.match(p.elements.get('#status').textContent, /Copy failed/);
  assert.equal(p.elements.get('#output').value, 'NVDL,NVDS');
});
