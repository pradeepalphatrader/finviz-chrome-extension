const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { parseHTML, DOMParser } = require('linkedom');
const source = fs.readFileSync(path.join(__dirname, '../extractor.js'), 'utf8');
const fixture = name => parseHTML(fs.readFileSync(path.join(__dirname, 'fixtures', name + '.html'), 'utf8')).document;
const props = doc => JSON.parse(doc.querySelector('script[data-ssr-props]').textContent);
const hrefOf = doc => new URL(props(doc).url, 'https://finviz.com').href;
function runtime(doc, href = hrefOf(doc), fetch = async () => { throw new Error('Unexpected network request'); }) {
  const context = { document: doc, location: { href }, URL, DOMParser, AbortController, fetch,
    setTimeout(fn, ms) { return setTimeout(fn, ms === 20000 ? ms : 0); }, clearTimeout };
  vm.createContext(context); vm.runInContext(source, context);
  return context;
}
const inspect = (doc, href = hrefOf(doc)) => runtime(doc, href).finvizExporter.inspect(doc, href);
const plain = value => JSON.parse(JSON.stringify(value));
for (const view of [111,121,131,141,151,161,171,181,191,211,311,411,351,321,341]) {
  test('captured Finviz view ' + view + ' returns only its three result tickers', () => {
    const doc = fixture(view);
    doc.body.insertAdjacentHTML('afterbegin', '<aside><a href="/quote?t=SPY">SPY</a><a href="/quote?t=TSLA">TSLA</a></aside>');
    assert.deepEqual(plain(inspect(doc).tickers), ['AAPL','MSFT','NVDA']);
  });
}
test('Maps returns company leaves without sector/group names', () => {
  const result = inspect(fixture(711));
  assert.deepEqual([...result.tickers].sort(), ['AAPL','MSFT','NVDA']);
});
test('old screener.ashx URL matches new canonical screener/stocks state', () => {
  const doc = fixture(111);
  assert.deepEqual(plain(inspect(doc, hrefOf(doc).replace('/screener/stocks', '/screener.ashx')).tickers), ['AAPL','MSFT','NVDA']);
});
test('a final short page copies only its five tickers', () => {
  assert.deepEqual(plain(inspect(fixture('last')).tickers), ['PLTR','QCOM','TSLA','UNH','V']);
});
test('20-row page does not leak the other 483 screener results', () => {
  const result = inspect(fixture('many'));
  assert.equal(result.tickers.length, 20);
  assert.equal(result.total, 503);
});
test('virtual scrolling includes the off-screen rows of this page', () => {
  const doc = fixture('many');
  [...doc.querySelectorAll('[role="row"][data-row-key]')].slice(3).forEach(row => row.remove());
  assert.equal(inspect(doc).tickers.length, 20);
});
test('legacy tables preserve order and dotted/dashed tickers, deduplicating symbols', () => {
  const { document } = parseHTML('<html><body><aside><a href="/quote.ashx?t=SPY">SPY</a></aside><table><tr><td><table><tr><th>No.</th><th>Ticker</th><th>Company</th></tr><tr><td>1</td><td><a href="/quote.ashx?t=BRK-B">BRK-B</a></td><td>Berkshire</td></tr><tr><td>2</td><td>BF.B</td><td>Brown</td></tr><tr><td>3</td><td>BRK-B</td><td>Duplicate</td></tr></table></td></tr></table></body></html>');
  assert.deepEqual(plain(inspect(document, 'https://elite.finviz.com/screener.ashx?v=111').tickers), ['BRK-B','BF.B']);
});
test('changed filters cannot reuse stale initial page JSON', () => {
  const doc = fixture(111);
  doc.querySelectorAll('[data-row-key]').forEach(row => row.remove());
  assert.throws(() => inspect(doc, hrefOf(doc).replace('AAPL,MSFT,NVDA', 'TSLA')), /incomplete|No screener/);
});
test('incomplete DOM without matching page state is rejected', () => {
  const doc = fixture(111);
  doc.querySelector('script[data-ssr-props]').remove();
  doc.querySelector('[data-row-key="MSFT"]').remove();
  assert.throws(() => inspect(doc, 'https://finviz.com/screener/stocks?v=111'), /incomplete/);
});
test('unrelated JSON cannot invent ticker results', () => {
  const { document } = parseHTML('<html><body><script type="application/json">{"ticker":"FAKE"}</script><a href="/quote?t=SPY">SPY</a></body></html>');
  assert.throws(() => inspect(document, 'https://finviz.com/screener/stocks'), /No screener/);
});
test('non screener pages are rejected', () => {
  assert.throws(() => inspect(fixture(111), 'https://finviz.com/quote?t=AAPL'), /screener results page/);
});
test('zero results are reported, never copied as a successful list', () => {
  assert.throws(() => inspect(fixture('empty')), /No screener/);
});
test('current-page collection performs no other-page requests', async () => {
  const doc = fixture('last');
  const result = await runtime(doc).finvizExporter.collect({ allPages: false });
  assert.deepEqual(plain(result.tickers), ['PLTR','QCOM','TSLA','UNH','V']);
});
test('all pages from final page includes row one and preserves filters/sort/view', async () => {
  const doc = fixture('last'); const requests = [];
  const href = hrefOf(doc);
  const context = runtime(doc, href, async url => {
    requests.push(url);
    const actual = new URL(url), expected = new URL(href);
    actual.searchParams.delete('r'); expected.searchParams.delete('r');
    assert.equal(actual.href, expected.href);
    return { ok: true, text: async () => fixture('first').documentElement.outerHTML };
  });
  const result = await context.finvizExporter.collect({ allPages: true });
  const expected = [...inspect(fixture('first')).tickers, ...inspect(doc).tickers];
  assert.deepEqual(plain(result.tickers), expected);
  assert.equal(result.tickers.length, 25);
  assert.equal(requests.length, 1);
  assert.equal(new URL(requests[0]).searchParams.get('r'), '1');
});
test('blocked/failed pagination never returns a successful partial list', async () => {
  const doc = fixture('last');
  const context = runtime(doc, hrefOf(doc), async () => ({ ok: false, status: 403 }));
  await assert.rejects(context.finvizExporter.collect({ allPages: true }), /403/);
});
test('duplicate injection replaces helpers without redeclaration errors', () => {
  const context = runtime(fixture(111)); vm.runInContext(source, context);
  assert.equal(context.finvizExporter.inspect(context.document, context.location.href).tickers.length, 3);
});
for (const view of [111,121,211,411,311,321,341,351,711]) {
  test('captured ETF screener view ' + view + ' copies only its ETF results', () => {
    const doc = fixture('etf-' + view);
    doc.body.insertAdjacentHTML('afterbegin', '<aside><a href="/quote?t=NVDA">NVDA</a></aside>');
    assert.deepEqual([...inspect(doc).tickers].sort(), ['IWM','QQQ','SPY']);
  });
}
