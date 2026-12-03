const assert = require('node:assert/strict');
const fs = require('node:fs');
global.window={};
require('../dist/chart.js');
const c=window.RadarChart;
const a=Array.from({length:12},(_,i)=>'2026-12-02 09:'+String(i*5).padStart(2,'0')+','+[i+1,i+3,i,i+2,10].join(','));
const raw='date,open,high,low,close,volume\n2026-12-02,1,3,0,2,10\n'+a.join('\n');
const {daily,min5}=c.parse(raw);
assert.equal(daily.length,1);
assert.deepEqual([5,10,15,30,60].map(k=>c.aggregate(min5,k).length),[12,6,4,2,1]);
assert.deepEqual(c.aggregate(min5,60)[0],['2026-12-02T09:00',1,14,0,13,120]);
assert.equal(c.aggregate(min5.filter((_,i)=>i!==1),10).length,5);
assert.throws(()=>c.parse('date,close\n2026-02-30,1'));
assert.throws(()=>c.parse('date,close\n2026-01-01,1\n2026-01-01,2'));
assert.throws(()=>c.parse('date,open,high,low,close\n2026-01-01 09:03,10,11,9,10'));
assert.throws(()=>c.parse('date,open,high,low,close\n2026-01-01,10,11,9,19'));
assert.equal(c.year([['2025-12-01'],['2025-12-02'],['2026-12-02']]).length,2);
for(const id of ['BTC','VIX']){
 const a=JSON.parse(fs.readFileSync('dist/data/charts/metric-'+id+'.json'));
 assert.equal(c.rows(a.daily,false).length,a.daily.length);
 assert.ok(a.daily.length>=245);
 for(const [period,bars] of Object.entries(a.minute)) {
   assert.ok(['5','10','15','30','60'].includes(period));
   assert.equal(c.rows(bars,true).length,200);
 }
}
console.log('Chart data, CSV validation, interval aggregation and incomplete buckets passed.');
