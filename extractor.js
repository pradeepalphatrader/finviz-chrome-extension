// Shared by automatic loading and fresh popup injection. Safe to inject repeatedly.
(() => {
  const valid = value => typeof value === 'string' && /^[A-Z][A-Z0-9.\-^/]{0,19}$/.test(value);
  const unique = values => [...new Set(values.map(v => typeof v === 'string' ? v.trim().toUpperCase() : '').filter(valid))];
  const isScreener = url => /^\/screener(?:\.ashx|\/|$)/i.test(url.pathname);
  const canonical = href => {
    const url = new URL(href);
    if (/^\/screener(?:\.ashx)?\/?$/i.test(url.pathname)) url.pathname = '/screener/stocks';
    url.searchParams.delete('r');
    const offset = new URL(href).searchParams.get('r') || '1';
    url.searchParams.set('r', offset);
    url.searchParams.sort();
    url.hash = '';
    return url.href;
  };
  const textOf = doc => {
    const copy = doc.body?.cloneNode(true);
    copy?.querySelectorAll('script,style').forEach(el => el.remove());
    return copy?.textContent || '';
  };
  function hydration(doc, href) {
    for (const script of doc.querySelectorAll('script[type="application/json"][data-ssr-props]')) {
      try {
        const props = JSON.parse(script.textContent);
        if (!props.screenerType || !props.url || canonical(new URL(props.url, href).href) !== canonical(href)) continue;
        if (props.map?.children) {
          const leaves = [];
          const visit = node => {
            if (Array.isArray(node.children)) node.children.forEach(visit);
            else if (valid(node.name) && typeof node.value === 'number') leaves.push(node.name);
          };
          visit(props.map);
          const tickers = unique(leaves);
          return { tickers, total: tickers.length, size: tickers.length, start: 1 };
        }
        const data = props.data || props.charts;
        if (!data || !Array.isArray(data.rows || data.charts)) continue;
        const tickers = unique((data.rows || data.charts).map(row => row.text?.ticker || row.ticker));
        return { tickers, total: data.totalCount, size: data.pageSize,
          start: Number.isInteger(data.firstRow) ? data.firstRow + 1 : ((data.page || 1) - 1) * data.pageSize + 1 };
      } catch { /* A stale or unrelated JSON island is not screener data. */ }
    }
    return null;
  }
  function quoteTicker(link, href) {
    try {
      const url = new URL(link.getAttribute('href'), href);
      if (url.origin !== new URL(href).origin || !/^\/quote(?:\.ashx)?\/?$/i.test(url.pathname)) return null;
      return url.searchParams.get('t');
    } catch { return null; }
  }
  function inspect(doc, href) {
    const url = new URL(href);
    if (!isScreener(url)) throw new Error('Open a Finviz screener results page first.');
    const roots = [...doc.querySelectorAll('[data-testid="screener-results"], [role="grid"][aria-label="Screener results"], [data-testid="screener-charts"], [data-testid="screener-tickers-grid"], [data-testid="screener-basic"], [data-testid="screener-ta"], [data-testid="screener-news"], [data-testid="screener-snapshot"]')];
    // Older Finviz/Elite versions use actual tables. Ignore outer layout tables.
    const tables = roots.length ? [] : [...doc.querySelectorAll('table')].filter(table =>
      /screener results/i.test(table.getAttribute('aria-label') || '') ||
      [...table.querySelectorAll('tr')].some(row => row.closest('table') === table &&
        [...row.children].some(cell => /^ticker$/i.test(cell.textContent.trim())) &&
        (row.children.length === 1 || [...row.children].some(cell => /^(?:Company|Name|Price|No\.?|Sector|Industry|Country)$/i.test(cell.textContent.trim()))))); 
    roots.push(...tables);
    const values = [];
    for (const root of roots) {
      const keys = [...root.querySelectorAll('[role="row"][data-row-key]')].map(row => row.getAttribute('data-row-key'));
      if (keys.length) { values.push(...keys); continue; }
      if (root.matches('[role="grid"]') || root.querySelector('[role="grid"]')) continue;
      for (const link of root.querySelectorAll('a[href]')) {
        const ticker = quoteTicker(link, href);
        // Basic/news cards may contain other companies in headlines. Read only
        // ticker labels or the chart itself, never arbitrary headline links.
        if (ticker && (link.textContent.trim().toUpperCase() === ticker.toUpperCase() ||
            link.matches('[data-testid="screener-chart-link"]') || link.querySelector('img.charts-gal'))) values.push(ticker);
      }
      if (root.tagName === 'TABLE') {
        const rows = [...root.querySelectorAll('tr')].filter(row => row.closest('table') === root);
        const index = rows.findIndex(row => [...row.children].some(cell => /^ticker$/i.test(cell.textContent.trim())));
        if (index >= 0) {
          const col = [...rows[index].children].findIndex(cell => /^ticker$/i.test(cell.textContent.trim()));
          for (const row of rows.slice(index + 1)) {
            const cell = row.children[col];
            const link = cell?.querySelector('a[href]');
            values.push((link && quoteTicker(link, href)) || cell?.textContent || '');
          }
        }
      }
    }
    let tickers = unique(values);
    const state = hydration(doc, href);
    // Initial JSON includes rows outside a virtual grid's viewport. Use it only
    // for the exact current URL and when rendered rows agree with that page.
    const agrees = state && tickers.every(t => state.tickers.includes(t));
    if (agrees && (!tickers.length || state.tickers.length > tickers.length)) tickers = state.tickers;
    const countText = doc.querySelector('.fv-table_toolbar-count')?.textContent ||
      (agrees ? '' : textOf(doc));
    const totalMatch = countText.match(/(?:Total\s*:|#\s*[\d,]+\s*\/)\s*([\d,]+)/i) || countText.match(/([\d,]+)\s+Total/i);
    const total = totalMatch ? Number(totalMatch[1].replace(/,/g, '')) : (agrees ? state.total : null);
    const pageSize = doc.querySelector('[data-testid="table-pager-size"], [data-testid="screener-charts-page-size"], [data-testid="screener-basic-page-size"], [aria-label="Rows per page"], [aria-label="Charts per page"]');
    const size = Number(pageSize?.getAttribute('data-value') || pageSize?.value) || (agrees ? state.size : null);
    const start = Number(url.searchParams.get('r') || 1);
    const expected = Number.isInteger(total) && size ? Math.min(size, Math.max(0, total - start + 1)) : null;
    if (expected !== null && tickers.length !== expected) throw new Error(`Results are updating or incomplete (${tickers.length}/${expected}). Wait for loading to finish and try Copy again.`);
    if (!tickers.length) throw new Error('No screener tickers found. Wait for results to load, or switch to Overview / Tickers view.');
    return { tickers, total, size, start };
  }
  async function collect({ allPages = false } = {}) {
    const href = location.href;
    // Briefly retry while Finviz is replacing its results after a filter/view change.
    let current;
    for (let attempt = 0; attempt < 8; attempt++) {
      try { current = inspect(document, href); break; }
      catch (error) {
        if (attempt === 7 || location.href !== href) throw error;
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    }
    if (location.href !== href) throw new Error('Screener changed during copying. Try Copy again.');
    if (!allPages) return { tickers: current.tickers };
    // Start from row one, including when Copy is clicked on the final short page.
    if (!current.size || !Number.isInteger(current.total)) throw new Error('Cannot verify pagination for this view. Use This page only.');
    const all = [];
    const seen = new Set();
    for (let start = 1; start <= current.total; start += current.size) {
      let page = current;
      if (start !== current.start) {
        if (location.href !== href) throw new Error('Screener changed. Try Copy again.');
        const url = new URL(href); url.searchParams.set('r', String(start));
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 20000);
        try {
          const response = await fetch(url.href, { credentials: 'same-origin', signal: controller.signal });
          if (!response.ok) throw new Error(`Finviz returned ${response.status}. Open the screener and retry.`);
          const html = await response.text();
          page = inspect(new DOMParser().parseFromString(html, 'text/html'), url.href);
        } finally { clearTimeout(timer); }
        if (page.total !== current.total) throw new Error('Screener results changed during collection. Try again.');
      }
      for (const ticker of page.tickers) {
        if (seen.has(ticker)) throw new Error('Pages overlap or results changed. Retry to get an accurate list.');
        seen.add(ticker); all.push(ticker);
      }
      if (start + current.size <= current.total) await new Promise(resolve => setTimeout(resolve, 400));
    }
    if (all.length !== current.total || location.href !== href) throw new Error('Could not verify the complete list. Try again.');
    return { tickers: all };
  }
  globalThis.finvizExporter = { inspect, collect };
  globalThis.finvizExtractTickers = doc => inspect(doc, location.href).tickers;
})();
