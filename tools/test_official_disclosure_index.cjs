const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const scope={window:{},document:{documentElement:{lang:'ko'}}};
vm.runInNewContext(fs.readFileSync(path.join(root,'chart.js'),'utf8'),scope);
const pub=JSON.parse(fs.readFileSync(path.join(root,'data/official-disclosures.json'),'utf8'));
assert.equal(pub.schema,'official_disclosures/v1');
const counts={krStock:0,usStock:0,etf:0};
for(const f of fs.readdirSync(path.join(root,'data/charts'))){
 const m=/^(stock|etf)-([A-Za-z0-9]+)\.json$/.exec(f);if(!m)continue;
 const [_,kind,code]=m;
 assert(scope.window.RadarChart.html(kind,code).includes('candle-issuer-disclosures'),f);
 counts[kind==='etf'?'etf':/^[0-9][A-Z0-9]{5}$/i.test(code)?'krStock':'usStock']++;
}
for(const [key, rows] of Object.entries(pub.by_security)){
 assert(/^stock-[A-Za-z0-9]+$/.test(key));
 assert(rows.length<=120);
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
 for(const r of rows){
  assert(r.utc.endsWith('Z')&&Number.isFinite(Date.parse(r.utc)));
  assert(['issuer_rss','dart_rss','edgar_accepted'].includes(r.time_kind));
  if(r.time_kind!=='issuer_rss')assert.equal(r.trading_day,null);
  assert(!Object.hasOwn(r,'first_published_at')||r.first_published_at===null);
 }
}
console.log(JSON.stringify({templates:counts,verifiedIssuers:Object.keys(pub.by_security).length,records:Object.values(pub.by_security).reduce((n,v)=>n+v.length,0)}))
