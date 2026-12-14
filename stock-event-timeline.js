(function(){
'use strict';
// 검토된 원문 표본. date는 KRX 달력 일자에 대응하는 발표일/보고서 공개일,
// period는 보유의 스냅샷 기준일이다. 거래일/당일 가격 영향·최초 보유 공개시각은 아님.
const holdings='https://www.nbim.no/no/beholdningene/';
const report='https://www.nbim.no/en/news-and-insights/reports/2026/half-year-report-2026/';
const institution=(pct)=>({
  id:'nbim-2026-h1',category:'holdings',kind:'기관 보유',date:'2026-08-12',dateLabel:'반기보고서 공개일',
  title:'노르웨이 국부펀드 · 공시상 보유 '+pct+'%',period:'2026-06-30',
  source:holdings, dateSource:report, sourceLabel:'보유 원문', relation:'회사 단위 보유 · 거래일과 보통주 종류별 수량 미확인'
});
const ivvDividend=Object.freeze({id:'ivv-2026-q3-ex',category:'dividends',kind:'배당락',date:'2026-09-15',
  dateLabel:'배당락일',title:'IVV 분기 분배금 배당락',source:'https://www.ishares.com/us/products/239726/ishares-core-sp-500-etf',
  sourceLabel:'iShares 분배금 공식 내역',relation:'운용사가 Ex-Date로 직접 공시한 날짜'});
const examples=Object.freeze({
  'etf-IVV':[ivvDividend],
  'stock-IVV':[ivvDividend],

  'stock-005930':[
    {id:'samsung-q3-26',category:'news',kind:'공식 뉴스',date:'2026-10-29',dateLabel:'발표일',
      title:'삼성전자 3분기 실적 발표',source:'https://news.samsung.com/global/samsung-electronics-announces-third-quarter-2026-results',
      sourceLabel:'뉴스룸 원문',relation:'해당 기업 직접 발표 · 정확한 시각 미확인'},
    institution('1.88')
  ],
  'stock-000660':[
    {id:'skhynix-q3-26',category:'news',kind:'공식 뉴스',date:'2026-10-28',dateLabel:'발표일',
      title:'SK하이닉스 3분기 실적 발표',source:'https://news.skhynix.com/en/q3-2026-business-results-1/',
      sourceLabel:'뉴스룸 원문',relation:'해당 기업 직접 발표 · 정확한 시각 미확인'},
    institution('1.44')
  ]
});
function list(key){
  return Object.hasOwn(examples,key)?examples[key].map((e,i)=>({...e, number:i+1})):[];
}
function combineOfficial(existing, official){
  // Only a reviewed regular-session trading date anchors a candle.
  // A date inferred from an RSS/acceptance timestamp alone is not evidence.
  const seen=new Set(existing.map(row=>row.id));
  const additions=[];
  for(const row of official){
    if(row.time_kind!=='issuer_rss'||typeof row.id!=='string'||seen.has(row.id)||
       typeof row.trading_day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(row.trading_day)||
       !Number.isFinite(Date.parse(row.trading_day))||
       new Date(row.trading_day).toISOString().slice(0,10)!==row.trading_day)continue;
    seen.add(row.id);
    additions.push({id:row.id,category:'news',date:row.trading_day,source:row.url,
      ko:row.ko,en:row.en,utc:row.utc,number:existing.length+additions.length+1});
  }
  return [...existing,...additions];
}
function matches(items,bars,period){
  // 같은 날짜 일봉이 없으면 앞으로 또는 뒤로 밀어서 붙이지 않는다.
  // 시각 검증을 하지 않은 일자 정보는 장중 봉에 표시하지 않는다.
  const days=new Map(period==='daily'?bars.map((r,i)=>[r[0],i]):[]);
  return items.map(row=>({...row,index:days.get(row.date)??null}));
}
// Observations only: a cross above the prior twenty daily highs, using no future price.
function observations(bars, period){
  if(period!=='daily'||!Array.isArray(bars))return [];
  const out=[];
  const valid=(row)=>row&&/^\d{4}-\d{2}-\d{2}$/.test(row[0])&&
    [row[1],row[2],row[3],row[4]].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>0)&&
    row[2]>=Math.max(row[1],row[4])&&row[3]<=Math.min(row[1],row[4]);
  for(let i=21;i<bars.length;i++){
    const run=bars.slice(i-21,i+1);
    if(run.length!==22||!run.every(valid)||run.some((x,j)=>j&&x[0]<=run[j-1][0]))continue;
    const priorHigh=Math.max(...run.slice(1,21).map(row=>row[2]));
    const olderHigh=Math.max(...run.slice(0,20).map(row=>row[2]));
    if(run[21][4]>priorHigh&&run[20][4]<=olderHigh)out.push({date:run[21][0],index:i,category:'strategy'});
  }
  return out;
}
window.RadarStockEventTimeline={list,matches,observations,combineOfficial};
})();
