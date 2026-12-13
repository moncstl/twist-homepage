(function(){
'use strict';
const nf=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2});
const native=(v)=>Number.isFinite(v);
const format=(v,s='')=>native(v)?nf.format(v)+s:'';
function review(holding,data,uploaded){
 const box=holding.info.detail||{}, code=holding.code, kind=holding.info.kind;
 const source=uploaded?.length?'내 CSV':'사이트 확정 종가';
 const series=uploaded?.length?uploaded:code==='005930'&&data.league?.code===code?
   (data.league.closes||[]).map(r=>[r[0],null,null,null,r[1]]):[];
 const model=window.RadarTechnical.analyze(series);
 const last=series.at(-1), m20=model.averages[20].at(-1),m60=model.averages[60].at(-1),rsi=model.rsi.at(-1);
 const tech=[m20!=null?'MA20 '+format(m20):'',m60!=null?'MA60 '+format(m60):'',rsi!=null?'RSI '+format(rsi):''].filter(Boolean).join(' · ');
 const atr=box.atr?.atr_pct,ratio=box.sh?.ratio??box.sh?.pct??box.sh?.short_ratio;
 const flow=box.fm?.state||box.fm?.label;
 const target=box.fund?.target, adr=box.fund?.date;
 const corr=[...(window.RadarRelations?.groupDetail(kind,code,data).get('시장 동행성 · 인과관계 아님')?.values()||[])].sort((a,b)=>b.rank-a.rank).slice(0,3);
 const axes=[
  ['기술 추세',tech,last?.[0],source],
  ['변동성',native(atr)?'ATR20 '+format(atr,'%'):'',box.atr?.date,'종목 기술 스냅샷'],
  ['수급',typeof flow==='string'?flow:'',box.fm?.date,'공개 수급 자료'],
  ['공매도',format(ratio,'%'),box.sh?.date||box.sh?.as_of,'공개 공매도 자료'],
  ['리서치',native(target)?'컨센서스 목표 '+format(target,'원'):'',adr,'증권사 컨센서스'],
  ['글로벌 동행성',corr.length?corr.map(x=>x.name+' '+x.detail).join(' / '):'',corr[0]?.date,'종가 상관 · 인과 아님']
 ].map(([name,value,date,source])=>({name,value,date,source}));
 return {name:holding.info.name,code,kind,weight:holding.weight,axes,corr};
}
function brief(rows,sectors,warnings){
 return ['공개 시세 기반 포트폴리오 점검. 투자 지시가 아닌 근거와 누락 데이터를 평가해 주세요.',
  '섹터: '+sectors.map(x=>String(x.sector||'미분류')+' '+(x.share/100).toFixed(2)+'%').join(', '),
  ...rows.map(x=>x.name+' ('+x.code+') '+x.weight.toFixed(2)+'%: '+x.axes.map(a=>a.name+'='+ (a.value? a.value+(a.date?' ('+a.date+')':''):'자료 없음')).join(' | ')),
  ...warnings
 ].join('\n');
}
function hedgeCoverage(holdings,master) {
  const source='etf_holdings_daily';
  const date=value=>{
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const parsed=new Date(value+'T00:00:00Z');
    return Number.isFinite(parsed.valueOf())&&parsed.toISOString().slice(0,10)===value?value:null;
  };
  const asOf=date(master?.as_of);
  const byId=new Map(holdings.filter(h=>['stock','etf'].includes(h.info.kind)
    &&Number.isFinite(h.weight)&&h.weight>0&&h.weight<=100).map(h=>[h.info.kind+':'+h.code,h]));
  const stockCount=[...byId.keys()].filter(k=>k.startsWith('stock:')).length;
  const etfCount=byId.size-stockCount;
  const pairs=new Map();
  let excluded=0;
  /* ETF별 '구성 확인' 합계 — 보유 ETF마다 공개 편입 스냅샷에 적힌 비중을 더한다.
     상위 10종목만 공개된 ETF(250종 중 177종)·스왑·현금·이름 없는 행은 여기에 없으므로,
     이 값은 '확인된 몫'이며 100%에 못 미치는 차이는 '안 보이는 몫'이다(0%가 아님).
     레버리지는 적힌 비중 합이 100%를 넘어 '확인된 몫'이 보유 비중의 2배까지 나온다. */
  const fundListed=new Map();
  for (const e of Array.isArray(master?.edges)?master.edges:[]) {
    if(e?.type!=='stock_etf'||!byId.has(e.to)) continue;
    /* 레버리지 ETF는 한 종목이 111%처럼 100%를 넘기도 한다 — 구성 확인 합계에는 그대로 더한다. */
    if(!asOf||e.as_of!==asOf||e.src!==source||e.confidence!=='observed'
        ||!Number.isFinite(e.weight)||e.weight<=0) continue;
    fundListed.set(e.to,(fundListed.get(e.to)||0)+e.weight);
  }
  for (const e of Array.isArray(master?.edges)?master.edges:[]) {
    if(e?.type!=='stock_etf'||!byId.has(e.from)||!byId.has(e.to)) continue;
    const stock=byId.get(e.from),fund=byId.get(e.to);
    if(stock.info.kind!=='stock'||fund.info.kind!=='etf') continue;
    if(!asOf||e.as_of!==asOf||e.src!==source||e.confidence!=='observed'
        ||!Number.isFinite(e.weight)||e.weight<=0||e.weight>100){excluded++;continue;}
    const k=e.from+'|'+e.to, prior=pairs.get(k);
    if(prior && prior.weight!==e.weight) pairs.set(k,{ambiguous:true});
    else if(!prior) pairs.set(k,{stock,fund,weight:e.weight});
  }
  const amounts=new Map(), funds=new Set();
  let observed=0;
  for (const pair of pairs.values()) {
    if(pair.ambiguous){excluded++;continue;}
    const {stock,fund,weight}=pair;
    const row=amounts.get(stock.code)||{name:stock.info.name,direct:stock.weight,indirect:0};
    row.indirect+=fund.weight*weight/100; amounts.set(stock.code,row);
    funds.add(fund.code); observed++;
  }
  /* 포트폴리오 전체의 '구성 확인 / 안 보이는 몫' — 직접 보유 주식은 그 자체가 확인된 몫이다. */
  const coverage={covered:0,unseen:0,funds:0,unlistedFunds:0,leveragedFunds:0};
  for (const holding of byId.values()) {
    if(holding.info.kind==='stock'){coverage.covered+=holding.weight;continue;}
    coverage.funds++;
    const listed=fundListed.get('etf:'+holding.code);
    if(!Number.isFinite(listed)){coverage.unseen+=holding.weight;coverage.unlistedFunds++;continue;}
    const ratio=listed/100;
    coverage.covered+=holding.weight*ratio;
    coverage.unseen+=holding.weight*Math.max(0,1-ratio);
    if(ratio>1.005) coverage.leveragedFunds++;
  }
  const round=v=>Math.round(v*100)/100;
  coverage.covered=round(coverage.covered);
  coverage.unseen=round(coverage.unseen);
  coverage.total=round(coverage.covered+coverage.unseen);
  return {rows:[...amounts.values()].sort((a,b)=>(b.direct+b.indirect)-(a.direct+a.indirect)),
          asOf,source:observed?source:null,observed,potential:stockCount*etfCount,
          coveredFunds:funds.size,etfCount,excluded,coverage,hedgeVerified:false};
}
window.RadarPortfolioReview={review,brief,hedgeCoverage};
})();
