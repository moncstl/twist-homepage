const assert=require('node:assert/strict');
const {action}=require('../market-entity.js');
for(const [kind, code, name] of [
  ['stock','005930','삼성전자'],['etf','0182R0','ETF'],['sector','330','생명보험'],['index','KOSPI','코스피']
]){
 const a=action(kind,code,name);
 assert.equal(a.href,'market-detail.html#detail/'+kind+'/'+code);
 assert.equal(a.text,'상세 보기');
 assert.equal(a.aria,name+' 상세 보기');
 assert.equal(action(kind,code,name,'').href,'#detail/'+kind+'/'+code);
}
for(const row of [['stock',5930],['stock','005930?x=y'],['stock','삼성전자'],['sector','생명보험'],['etf','javascript:'],['index','VIX'],['__proto__','330']])assert.equal(action(...row),null);
console.log('Canonical routes for stock, ETF, sector and index passed.');
