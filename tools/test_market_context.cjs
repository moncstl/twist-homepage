'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ctx=require('../market-context.js');
const root=path.dirname(__dirname);
const html=fs.readFileSync(path.join(root,'market-detail.html'),'utf8');
const core=JSON.parse(/<script type="application\/json" id="site-data">([\s\S]*?)<\/script>/.exec(html)[1]);
const live=ctx.model(core);
assert.equal(live.status,'different_days');
assert.equal(live.rows[0].date,null);
assert.equal(live.rows[0].time.utc,null);
assert(live.rows[1].time.utc&&live.rows[1].time.kst);
assert.equal(live.rows[3].time,null);
assert.equal(ctx.model({}).status,'unknown_days');
assert.equal(ctx.model({sectors:{as_of:'2026-12-02'},flow:{as_of:'2026-12-02'},relay:{market_date:'2026-12-02'}}).status,'same_day_only');
assert.equal(ctx.day('2026-02-30'),null);
assert.equal(ctx.stamp('2026-12-07 00:05 KST').utc,'2026-12-06 15:05:00');
assert.equal(ctx.stamp('2026-12-07 00:05').kst,null);
assert.equal(ctx.stamp('2026-12-07T15:59:59Z').kst,'2026-12-08 00:59:59');
assert.equal(ctx.stamp('2026-12-07 24:00 KST'),null);
assert.equal(ctx.stamp('<script>oops</script>'),null);
console.log(JSON.stringify({actual:live.status, rows:live.rows.map(({id,date,time})=>({id,date,time})), tests:'passed'}));
const fakeDoc={createElement(tag){
  return {tag, dataset:{},children:[],append(...nodes){this.children.push(...nodes);},replaceChildren(...nodes){this.children=nodes;}};
}};
for(const en of [true,false]){
 const host=fakeDoc.createElement('aside');host.hidden=true;
 ctx.mount(host,core,en,fakeDoc);
 assert.equal(host.hidden,false);
 assert.equal(host.dataset.marketContextState,'different_days');
 assert.match(host.children[1].textContent,en?/Trading dates differ/:/기준 거래일이 달라/);
 const rows=host.children[3].children;
 assert.equal(rows.length,4);
 assert.deepEqual(rows.map(r=>r.children[0].href),['#view/market/calendar','#view/market/global','#view/explore/flow','#view/market/sectors']);
 assert.match(rows[1].children[2].textContent,/KST.*UTC/);
 assert.match(rows[2].children[2].textContent,en?/timezone not specified/:/시간대 미기록/);
}
