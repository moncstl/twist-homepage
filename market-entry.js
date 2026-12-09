(() => {
  const hash=location.hash;
  const mode=new URLSearchParams(location.search).get('view');
  const entity=/^#(?:view|detail|stock|story|e|day|event|metric|filings|search)\//.test(hash);
  // Keep bookmarks for the previous summary and all instrument permalinks.
  const to=entity?'market-detail.html'+hash:
    (mode==='mobile'||hash&&hash!=='#home' ? 'market-summary.html'+hash : 'market-detail.html#view/home');
  location.replace('./'+to);
})();
