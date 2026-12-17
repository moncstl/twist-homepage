const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const code=fs.readFileSync(path.join(__dirname,'..','chart.js'),'utf8');
function element(){
  return {hidden:true,disabled:false,attrs:{},events:{},dataset:{},textContent:'',setAttribute(k,v){this.attrs[k]=v},
    addEventListener(k,f){this.events[k]=f},replaceChildren(){},append(){},insertAdjacentHTML() {},
    click(){assert(!this.disabled);this.events.click?.()}};
}
function view(key){
  const parts=new Map();
  const node=s=>{if(!parts.has(s))parts.set(s,element());return parts.get(s)};
  const buttons=['daily','5','10','15','30','60'].map(k=>Object.assign(element(),{dataset:{period:k}}));
  const root={isConnected:true,dataset:{chart:key},querySelector:s=>s==='.candle-issuer-disclosures'?null:node(s),addEventListener(){},querySelectorAll:s=>s==='[data-period]'?buttons:[]};
  node('.candle-plot').clientWidth=390;
  node('.candle-plot').parentElement={querySelector:node};
  return {scope:{querySelector:()=>root},node,buttons};
}
const bars=Array.from({length:1432},(_,i)=>[new Date(Date.UTC(2026,0,1)+(i*3600000)).toISOString().slice(0,16),10,13,9,11,100]);
const daily=[['2026-01-01',10,12,9,11,100],['2026-12-03',11,13,10,12,200]];
const fallback=[['2026-12-01',null,null,null,8,null]];
let attempt=0, requests=[];
const context={window:{},document:{documentElement:{lang:'en'},createTextNode:String,createElement:element},
  fetch:async url=>{requests.push(url);if(url.includes('stock-610064'))return {ok:true,json:async()=>({daily:[daily[0],['2026-12-04',0,12,0,10,0]],minute:{}})}; if(url.includes('stock-005930')&&++attempt===1)return {ok:false,status:503};
    if(url.includes('etf-MISSING'))return {ok:false,status:404};
    return {ok:true,json:async()=>({daily,minute:{'60':bars},zone:'KST'})};}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','technical.js'),'utf8'),context);
const originalAnalyze=context.window.RadarTechnical.analyze, indicatorInputs=[];
context.window.RadarTechnical.analyze=input=>{
  indicatorInputs.push({count:input.length,last:input.at(-1)?.[0]});
  return originalAnalyze(input);
};
vm.runInNewContext(code,context);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 const a=view('stock-005930'); context.window.RadarChart.mount(a.scope,{daily:fallback}); await tick();
 assert.match(a.node('.candle-meta').textContent,/2026-12-01/);
 assert.equal(a.node('.candle-load-state').hidden,false);
 assert.equal(a.node('.candle-retry').hidden,false);
 a.node('.candle-retry').click(); await tick();
 assert.match(a.node('.candle-meta').textContent,/2026-12-03/);
 assert.equal(a.node('.candle-load-state').hidden,true);
 assert.equal(a.node('.candle-top .candle-periods').hidden,false);
 assert(a.buttons.slice(1,-1).every(b=>b.disabled&&b.hidden));
 assert(!a.buttons.at(-1).disabled&&!a.buttons.at(-1).hidden);
 assert.equal(attempt,2);
 a.buttons.at(-1).click();
 assert.match(a.node('.candle-history-meta').textContent,/Window 1 of 6.*1,432/);
 assert.match(a.node('.candle-meta').textContent,/240개/);
 assert.deepEqual(indicatorInputs.at(-1),{count:1432,last:bars.at(-1)[0]});
 for(let i=0;i<5;i++)a.node('[data-history="older"]').click();
 assert.match(a.node('.candle-meta').textContent,/2026-01-01 00:00.*232개/);
 assert.equal(a.node('[data-history="older"]').disabled,true);
 assert.deepEqual(indicatorInputs.at(-1),{count:232,last:bars[231][0]});
 a.node('[data-history="newer"]').click();
 assert.match(a.node('.candle-history-meta').textContent,/Window 5 of 6/);
 assert.deepEqual(indicatorInputs.at(-1),{count:472,last:bars[471][0]});
 a.buttons[0].click();assert.equal(a.node('.candle-history').hidden,true);
 a.buttons.at(-1).click();assert.match(a.node('.candle-history-meta').textContent,/Window 1 of 6/);
 const noZero=view('stock-610064'); context.window.RadarChart.mount(noZero.scope);await tick();
 assert.match(noZero.node('.candle-meta').textContent,/2026-01-01/);
 assert.doesNotMatch(noZero.node('.candle-meta').textContent,/2026-12-04/);
 assert.equal(context.window.RadarChart.rows([['2020-04-20',-30,-20,-40,-37,1]],false).length,1);
 const c=view('etf-MISSING'); context.window.RadarChart.mount(c.scope); await tick();
 assert.match(c.node('.candle-load-note').textContent,/daily source for this instrument is not connected yet/);
 assert(c.node('.candle-top .candle-periods').hidden && c.node('.tech-controls').hidden);
 assert(c.node('.candle-plot').hidden && c.node('.candle-empty').hidden);
 assert(c.node('.candle-retry').hidden && c.node('.candle-retry').disabled);
 const b=view('etf-MISSING'); context.window.RadarChart.mount(b.scope,{daily:fallback});await tick();
 assert.match(b.node('.candle-load-note').textContent,/No full chart/);
 assert.match(b.node('.candle-meta').textContent,/2026-12-01/);
 assert(b.buttons.at(-1).disabled && b.buttons.at(-1).hidden);
 assert.equal(b.node('.candle-top .candle-periods').hidden,true);
 assert(!requests.some(u=>!u.startsWith('data/charts/')));
 // 공개 빌드: 없는 차트는 '공개 가격 원본 미제공' 안내이고, 지수 포인트 원본(data/private)은 요청하지 않는다
 const pubRequests=[];
 const pubContext={window:{},document:{documentElement:{lang:'en',getAttribute:k=>k==='data-build'?'public':null},createTextNode:String,createElement:element},
   fetch:async url=>{pubRequests.push(url);return {ok:false,status:404};}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','technical.js'),'utf8'),pubContext);
 vm.runInNewContext(code,pubContext);
 const pc=view('etf-MISSING'); pubContext.window.RadarChart.mount(pc.scope); await tick();
 assert.match(pc.node('.candle-load-note').textContent,/Public price files are not provided/);
 const pi=view('index-KOSPI'); pubContext.window.RadarChart.mount(pi.scope); await tick();
 assert.match(pi.node('.candle-load-note').textContent,/Public price files are not provided/);
 assert(!pubRequests.some(u=>u.includes('data/private/')));
 console.log('chart history: 503 + same-page retry, 1432 across six windows, daily reset, 404 fallback passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
