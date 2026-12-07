'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
global.window = {};
require('../v3-public-chart.js');
const links = window.V3PublicStockLinks;
for (const code of ['267250','034730','402340','000270','003670']) {
  assert.deepEqual(links(code,'KOSPI').map(({id,url})=>[id,url]),[
    ['naver','https://finance.naver.com/item/main.naver?code='+code],
    ['yahoo','https://finance.yahoo.com/quote/'+code+'.KS/'],
    ['tradingview','https://www.tradingview.com/symbols/KRX-'+code+'/']
  ]);
}
assert.equal(links('247540','KOSDAQ')[1].url,'https://finance.yahoo.com/quote/247540.KQ/');
for (const value of ['ETF','XKRX','NYSE','',null,undefined]) assert.deepEqual(links('005930',value),[]);
for (const value of ['005930/','javascript:alert(1)',5930,'AAPL','1234567',null]) assert.deepEqual(links(value,'KOSPI'),[]);
for (const page of ['desk','mobile']) {
  const file=fs.readFileSync(require.resolve('../v3-'+page+'.template.html'),'utf8');
  const panel=file.match(/<nav class="v3-public-stock-links"[^>]*>.*?<\/nav>/)?.[0];
  assert.ok(panel, page);
  assert.match(panel,/list="{{r\.stockLinks}}"/);
  assert.match(panel,/href="{{source\.url}}" target="_blank" rel="noopener noreferrer"/);
}
console.log('TOP5 public destinations, venue validation, safe templates passed.');
