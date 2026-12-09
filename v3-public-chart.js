/* Public-only chart provider for the existing index card. Do not load on owner-only pages. */
(() => {
  'use strict';
  const providers = Object.freeze(["https://www.tradingview-widget.com/embed-widget/ticker-tape/?locale=kr#%7B%22width%22%3A%22100%25%22%2C%22height%22%3A58%2C%22colorTheme%22%3A%22light%22%2C%22locale%22%3A%22kr%22%2C%22isTransparent%22%3Afalse%2C%22symbols%22%3A%5B%7B%22proName%22%3A%22FOREXCOM%3ASPXUSD%22%2C%22title%22%3A%22%EB%AF%B8%EA%B5%AD%20%EB%8C%80%ED%98%95%EC%A3%BC%20%EC%A7%80%EC%88%98%20CFD%22%7D%2C%7B%22proName%22%3A%22FX%3AUSDJPY%22%2C%22title%22%3A%22%EB%8B%AC%EB%9F%AC%C2%B7%EC%97%94%22%7D%5D%2C%22showSymbolLogo%22%3Afalse%2C%22displayMode%22%3A%22adaptive%22%7D", "https://www.tradingview-widget.com/embed-widget/symbol-overview/?locale=kr#%7B%22width%22%3A%22100%25%22%2C%22height%22%3A%22100%25%22%2C%22colorTheme%22%3A%22light%22%2C%22locale%22%3A%22kr%22%2C%22isTransparent%22%3Afalse%2C%22symbols%22%3A%5B%5B%22%EB%AF%B8%EA%B5%AD%20%EB%8C%80%ED%98%95%EC%A3%BC%20%EC%A7%80%EC%88%98%20CFD%22%2C%22FOREXCOM%3ASPXUSD%7C1D%22%5D%2C%5B%22%EB%8B%AC%EB%9F%AC%C2%B7%EC%97%94%22%2C%22FX%3AUSDJPY%7C1D%22%5D%5D%2C%22chartType%22%3A%22area%22%2C%22dateRanges%22%3A%5B%221d%7C1%22%2C%221m%7C30%22%2C%223m%7C60%22%2C%2212m%7C1D%22%5D%7D"]);
  const marketRefs = [['나스닥100 선물', 'CME_MINI:NQ1!'], ['VIX', 'CBOE:VIX']];
  const encodedProviders = providers.map((url, index) => {
    const split = url.indexOf('#');
    const config = JSON.parse(decodeURIComponent(url.slice(split + 1)));
    config.symbols.push(...marketRefs.map(([name, symbol]) => index === 0
      ? {proName: symbol, title: name} : [name, symbol+'|1D']));
    return url.slice(0, split + 1) + encodeURIComponent(JSON.stringify(config));
  });
  const title = 'TradingView 시장 시세 · 나스닥100 선물·VIX';
  const frame = (url, label, height) => {
    const f = document.createElement('iframe');
    f.title = label;
    f.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
    f.referrerPolicy = 'no-referrer'; f.loading = 'lazy';
    f.style.cssText = 'box-sizing:border-box;display:block;width:100%;height:'+height+'px;border:0';
    f.src = url;
    return f;
  };
  window.V3MountPublicMarketChart = node => {
    if (!node || node.childElementCount) return;
    const disclosure=document.createElement('details');
    const titleBar=document.createElement('summary');
    titleBar.textContent='외부 위젯 열기 · TradingView';
    disclosure.append(titleBar);
    disclosure.addEventListener('toggle',()=>{
      if(disclosure.open && disclosure.childElementCount===1){
        disclosure.append(frame(encodedProviders[0], 'TradingView 시세 티커', 58),frame(encodedProviders[1], title, 310));
      }else if(!disclosure.open){
        for(const child of [...disclosure.children].slice(1))child.remove();
      }
    });
    node.append(disclosure);
  };
  window.V3PublicStockLinks = (code, market) => {
    if (typeof code !== 'string' || !/^[0-9]{6}$/.test(code)) return [];
    const suffix = market === 'KOSPI' ? '.KS' : market === 'KOSDAQ' ? '.KQ' : '';
    if (!suffix) return [];
    return [
      {id:'naver',name:'네이버 증권',url:'https://finance.naver.com/item/main.naver?code='+code},
      {id:'yahoo',name:'Yahoo Finance',url:'https://finance.yahoo.com/quote/'+code+suffix+'/'},
      {id:'tradingview',name:'TradingView',url:'https://www.tradingview.com/symbols/KRX-'+code+'/'}
    ];
  };
  window.V3PublicIndexLinks = symbol => {
    const key = symbol === 'KOSDAQ' ? 'KOSDAQ' : 'KOSPI';
    const yahoo = key === 'KOSDAQ' ? 'KQ11' : 'KS11';
    return [
      ['네이버 증권','https://stock.naver.com/domestic/index/'+key+'/price'],
      ['야후 파이낸스','https://finance.yahoo.com/quote/%5E'+yahoo+'/'],
      ['TradingView','https://www.tradingview.com/symbols/KRX-'+key+'/']
    ];
  };
})();
