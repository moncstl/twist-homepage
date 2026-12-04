const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const app=fs.readFileSync(path.resolve(__dirname,'../app.js'),'utf8');
const unit=app.split('// BEGIN market judgment v1:')[1].split('// END market judgment v1.')[0].split('\n').slice(1).join('\n');
const evalRule=vm.runInNewContext(unit+'\nevaluateMarketJudgment');
const time=Date.parse('2026-12-04T18:05:00+09:00');
function same(sign=1) {
  let d='2026-12-04';
  return {market:{kr:{KOSPI:{state:'마감',close:5500,pct:1.1*sign,as_of:d+'T15:30:00+09:00'},KOSDAQ:{state:'확정',close:740,pct:0.8*sign,as_of:d+'T15:30:00+09:00'}}},
  flow:{as_of:d,markets:[
    {market:'KOSPI',status:'live',close:5500,f_net:600*sign,i_net:-120*sign,asof:d+' 17:40'},
    {market:'KOSDAQ',status:'live',close:740,f_net:90*sign,i_net:190*sign,asof:d+' 17:40'}
  ]},schedule:[
    {name:'Later release',announce_at:'2026-12-05T00:00+09:00'},
    {name:'Already elapsed',announce_at:d+'T16:00+09:00'},
    {name:'Unknown hour',announce_at:d},
    {name:'Next release',announce_at:d+'T22:30+09:00'},
    {name:'Unknown timezone',announce_at:d+'T18:10'},
    {name:'Invalid day',announce_at:'2027-02-30T18:10+09:00'}
  ]};
}
const cases=[
 ['long agreement',same(),'up_watch'],
 ['short agreement',same(-1),'down_watch'],
 ['missing source',{},'hold','price_missing'],
 ['price not final',(()=>{let d=same();d.market.kr.KOSDAQ.state='장중';return d;})(),'hold','price_open'],
 ['different trading dates',(()=>{let d=same();d.flow.as_of='2026-12-03';return d;})(),'hold','date_mismatch'],
 ['flow timestamp on a different day',(()=>{let d=same();d.flow.markets[0].asof='2026-12-03 17:40';return d;})(),'hold','date_mismatch'],
 ['flow from the future',(()=>{let d=same();d.flow.markets[0].asof='2026-12-04 19:40';return d;})(),'hold','flow_unconfirmed'],
 ['flow source not live',(()=>{let d=same();d.flow.markets[0].status='stale';return d;})(),'hold','flow_unconfirmed'],
 ['close mismatch',(()=>{let d=same();d.flow.markets[0].close=5400;return d;})(),'hold','flow_price_mismatch'],
 ['no consistency of direction',(()=>{let d=same();d.market.kr.KOSDAQ.pct=-3;return d;})(),'mixed'],
 ['duplicate market flow',(()=>{let d=same();d.flow.markets.push(d.flow.markets[0]);return d;})(),'hold','flow_unconfirmed'],
 ['stale but internally aligned',(()=>{let d=same();return JSON.parse(JSON.stringify(d).replaceAll('2026-12-04','2026-12-03'));})(),'hold','price_stale']
];
for(const [name,data,state,reason] of cases) {
 const r=evalRule(data,time);
 assert.equal(r.stance,state,name);
 assert.equal(r.scenarios.length,state==='hold'?0:2,name);
 if(reason)assert.ok(r.caveats.includes(reason),name);
}
assert.equal(evalRule(same(),time).upcomingRelease.name,'Next release');
const contextProof = same();
contextProof.market.cards=[{key:'NQ',label:'NASDAQ futures',pct:-40,as_of:'2026-12-03 20:00 KST'}];
contextProof.sectors={as_of:'2026-12-03',inflow:[{name:'Test industry',chg:-30}]};
assert.equal(evalRule(contextProof,time).context.world.role,'context_only');
assert.equal(evalRule(contextProof,time).context.sector.role,'context_only');
assert.equal(evalRule(contextProof,time).stance,'up_watch');
assert.equal(evalRule(same(),time).priceBasis[0].combinedNetEok,480);
assert.ok(evalRule(same(),time+864e5).caveats.includes('price_stale'));
assert.equal(evalRule({schedule:same().schedule.slice(-2)},time).upcomingRelease,null);
console.log(cases.length+' market rule cases, event order, timestamp gating, flow sign and conditions passed');
