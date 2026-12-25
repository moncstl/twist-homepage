/* Public entity names link to their exact, existing detail routes. */
(function (root) {
  'use strict';
  const plain = /^[\p{L}\p{N}][\p{L}\p{N}\p{M} .·&+()/-]*$/u;
  const generic = new Set(['기타', '기타 서비스', '서비스', '일반', '기타금융', '산업', '은행', '보험', '증권', '금융', '건설', '유통', '전기', '운송', '에너지', '소재', '테마', '시장', '전체']);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const char = '[\\p{L}\\p{N}\\p{M}_]';
  const particles = '(?:에서|에게|으로|과|와|은|는|이|가|을|를|의|도|만|에|로)';
  // Validate the complete, typed identifier: never infer a symbol from an arbitrary number or label.
  const detailIds = Object.freeze({
    stock: /^[A-Z0-9]{6}$/,
    etf: /^[A-Z0-9]{6}$/,
    index: /^(?:[A-Za-z0-9_.-]{1,32}|\^[A-Z][A-Z0-9.]{0,15}|[A-Z][A-Z0-9]{0,15}=F)$/,
    sector: /^[0-9]{1,6}$/,
    theme: /^[0-9]{1,12}$/
  });
  function detailHref(kind, id) {
    if (!Object.hasOwn(detailIds, kind) || typeof id !== 'string' || !detailIds[kind].test(id)) return null;
    return '#detail/' + kind + '/' + encodeURIComponent(id);
  }
  function makeIndex(rows, sectors) {
    const entries = new Map();
    function add(name, kind, code) {
      name = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
      const safe2 = new Set(['SK', 'KT', 'GS', 'LG', 'CJ']);
      if ((name.length < 3 && !safe2.has(name)) || name.length > 100 || !plain.test(name) || generic.has(name)) return;
      const key = name.toLocaleLowerCase('ko');
      const href = detailHref(kind, code);
      if (!href) return;
      const route = href.slice('#detail/'.length);
      if (!entries.has(key)) entries.set(key, { name, route });
      else if (entries.get(key)?.route !== route) entries.set(key, null);
    }
    for (const row of rows || []) {
      if (!row?.nd && /^(KOSPI|KOSDAQ|ETF)$/.test(row?.m) && /^[A-Z0-9]{6}$/.test(row?.t)) {
        add(row.n, row.m === 'ETF' ? 'etf' : 'stock', row.t);
      }
    }
    for (const [id, row] of Object.entries(sectors || {})) {
      if (/^[0-9]{1,6}$/.test(id)) add(row?.n, 'sector', id);
    }
    // Common market index aliases for consistent cross-page linking
    const indexAliases = [
      ['코스피', 'KOSPI'], ['KOSPI', 'KOSPI'],
      ['코스닥', 'KOSDAQ'], ['KOSDAQ', 'KOSDAQ'],
      ['나스닥', 'IXIC'], ['NASDAQ', 'IXIC'],
      ['S&P 500', 'GSPC'], ['S&P500', 'GSPC'],
      ['다우존스', 'DJI']
    ];
    for (const [label, code] of indexAliases) {
      add(label, 'index', code);
    }
    const names = [...entries.values()].filter(Boolean).map(x => x.name).sort((a,b) => b.length - a.length);
    if (!names.length) return () => [];
    const pattern = new RegExp('(?<!' + char + ')(' + names.map(s => esc(s).replace(/ /g, '[\\s\\u00a0]+')).join('|') +
      ')(?:(?!' + char + ')|(?=' + particles + '(?!' + char + ')))', 'giu');
    return text => Array.from(text.matchAll(pattern)).map(m => {
      const key = m[0].replace(/\s+/g, ' ').toLocaleLowerCase('ko');
      return { start: m.index, label: m[0], route: entries.get(key)?.route };
    }).filter(m => m.route);
  }
  if (typeof module === 'object' && module.exports) module.exports = { makeIndex, detailHref };
  if (!root.document) return;
  root.RadarEntityLinks = Object.freeze({ detailHref });
  const doc = root.document;
  const script = doc.currentScript;
  if (!script) return;
  const base = new URL('.', script.src);
  const prose = 'p, article li, main li, .wrap li, td, .ui158-story-copy, .td-story-details dd, .td-story-details dt';
  const protectedNode = 'a,button,label,input,select,textarea,summary,h1,h2,h3,h4,h5,h6,script,style,pre,code,kbd,samp,nav,header,footer,dialog,template,svg,[hidden],[inert],[role="button"],[role="option"],[contenteditable],[data-no-entity-link]';
  const get = async filename => {
    const r = await fetch(new URL('data/' + filename, base));
    if (!r.ok) throw new Error('Entity index unavailable');
    return r.json();
  };
  Promise.allSettled([get('search.json'), get('master.json')]).then(([search, master]) => {
    const index = makeIndex(search.value?.search_index, master.value?.sectors);
    const seen = new WeakSet();
    function run(node) {
      if (seen.has(node)) return;
      const parent = node.parentElement;
      if (!parent?.closest(prose) || parent.closest(protectedNode) || !node.data.trim()) return;
      seen.add(node);
      const text = node.data;
      const hits = index(text);
      if (!hits.length) return;
      const fragment = doc.createDocumentFragment();
      let start = 0;
      for (const hit of hits) {
        if (start < hit.start) fragment.append(text.slice(start, hit.start));
        const a = doc.createElement('a');
        a.href = new URL('market-detail.html#detail/' + hit.route, base).href;
        a.className = 'ui158-entity-link';
        const parts = hit.route.split('/');
        if (parts.length >= 2) {
          a.dataset.entityType = parts[0];
          a.dataset.entityKey = decodeURIComponent(parts.slice(1).join('/'));
          a.dataset.entityName = hit.label;
        }
        a.textContent = hit.label;
        fragment.append(a);
        start = hit.start + hit.label.length;
      }
      if (start < text.length) fragment.append(text.slice(start));
      node.replaceWith(fragment);
    }
    function visit(target) {
      if (target.nodeType === 3) return run(target);
      if (target.nodeType !== 1 || target.closest(protectedNode)) return;
      const walker = doc.createTreeWalker(target, NodeFilter.SHOW_TEXT);
      const matches = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) matches.push(node);
      matches.forEach(run);
    }
    visit(doc.body);
    const observer = new MutationObserver(records => {
      records.forEach(change => {
        if (change.type === 'characterData') {
          seen.delete(change.target);
          visit(change.target);
        } else if (change.type === 'attributes') {
          // Existing SPA panels are revealed by toggling hidden/inert rather than inserting their DOM.
          if (!change.target.closest('[hidden],[inert]')) visit(change.target);
        } else change.addedNodes.forEach(visit);
      });
    });
    observer.observe(doc.body, { subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ['hidden','inert'] });
  });
})(globalThis);
