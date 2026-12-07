'use strict';
const assert = require('node:assert/strict');
global.window = {};
global.document = {documentElement:{lang:'ko'}};
require('../chart.js');
const chart = window.RadarChart;
for (const [index,yahoo] of Object.entries({KOSPI:'KS11',KOSDAQ:'KQ11'})) {
  const links = [
    'https://stock.naver.com/domestic/index/'+index+'/price',
    'https://finance.yahoo.com/quote/%5E'+yahoo+'/',
    'https://www.tradingview.com/symbols/KRX-'+index+'/'
  ];
  assert.deepEqual(chart.quoteLinks('index',index).map(([,url])=>url),links);
  for (const lang of ['ko','en']) {
    document.documentElement.lang = lang;
    const html = chart.html('index',index);
    const nav = html.match(/<nav class="candle-quote-links[^>]*>.*?<\/nav>/)?.[0];
    assert.ok(nav);
    for (const url of links) {
      assert.ok(nav.includes('href="'+url+'" target="_blank" rel="noopener noreferrer"'));
      assert.equal(html.split('href="'+url+'"').length,2);
    }
  }
}
assert.deepEqual(chart.quoteLinks('index','UNKNOWN'),[]);
assert.deepEqual(chart.quoteLinks('index','__proto__'),[]);
assert.equal(chart.quoteLinks('stock','005930','KOSPI').length,3);
console.log('Index quote links, localized panel, safe target and stock fallback passed.');
