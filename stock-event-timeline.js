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
const examples=Object.freeze({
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
function matches(items,bars,period){
  // 같은 날짜 일봉이 없으면 앞으로 또는 뒤로 밀어서 붙이지 않는다.
  // 시각 검증을 하지 않은 일자 정보는 장중 봉에 표시하지 않는다.
  const days=new Map(period==='daily'?bars.map((r,i)=>[r[0],i]):[]);
  return items.map(row=>({...row,index:days.get(row.date)??null}));
}
window.RadarStockEventTimeline={list,matches};
})();
