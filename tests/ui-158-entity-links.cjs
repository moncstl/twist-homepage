const assert = require('node:assert/strict');
const { makeIndex } = require('../ui-158-entity-links.js');
const find = makeIndex([
  {n:'삼성전자',t:'005930',m:'KOSPI'}, {n:'삼성전자우',t:'005935',m:'KOSPI'},
  {n:'KODEX 200',t:'069500',m:'ETF'}, {n:'LG',t:'003550',m:'KOSPI'},
  {n:'미확인종목',t:'0162D0',m:'KOSDAQ',nd:1},
  {n:'중복이름',t:'000001',m:'KOSPI'}, {n:'중복이름',t:'000002',m:'KOSDAQ'},
], {'104':{n:'전기전자'}, '105':{n:'기타'}});
const hits = s => find(s).map(x => [x.label,x.route]);
assert.deepEqual(hits('삼성전자는 오르고 삼성전자우도 올랐다. KODEX  200, 전기전자.'), [
  ['삼성전자','stock/005930'],['삼성전자우','stock/005935'],['KODEX  200','etf/069500'],['전기전자','sector/104'],
]);
assert.deepEqual(hits('비삼성전자 삼성전자부품 중복이름 미확인종목 LG 기타'), []);
assert.deepEqual(hits('삼성전자 / 삼성전자'), [['삼성전자','stock/005930'],['삼성전자','stock/005930']]);
assert.deepEqual(makeIndex([], {})('어떤 글'), []);
console.log('ui-158-entity-links: 4 passed');
