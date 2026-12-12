(function(){
'use strict';
const en={
"오늘":"Today",
"투명 성적표":"Transparent scorecard",
"글로벌 시장 릴레이":"Global market relay",
"2주 시나리오 일정표":"2-week scenario calendar",
"코스피100 다음 거래일 대비":"KOSPI100 next-day setup",
"섹터 자금 이동":"Sector money flow",
"외국인·기관 수급":"Foreign & institutional flows",
"ETF 양방향 선택":"ETF two-way pick",
"테마 레이더":"Theme radar",
"영상·분석 허브":"Video & analysis hub",
"내 관심종목과 계획":"My watchlist & plan",
"지수 흐름 비교":"Index comparison",
"방향":"Direction",
"지수":"Indices",
"위험 지표":"Risk gauges",
"오늘 확인할 것":"Check today",
"오늘의 한 표":"One call today",
"내 방향 기록":"My direction log",
"보는 법":"How to read",
"계산 방법 보기":"Show how it is calculated",
"정렬: 거래대금 배수 순":"Sorted by turnover multiple",
"다시 보지 않기":"Don’t show again",
"공지 닫기":"Dismiss notice",
"이 종목에서 이어 보기":"Continue from this stock",
"주요 메뉴":"Main navigation",
"하단 메뉴":"Bottom navigation",
"검색 열기":"Open search",
"검색 닫기":"Close search",
"검색":"Search",
"데이터 기준 시점과 점검 항목 보기":"View source timestamps and data checks",
"데이터 기준 시점과 점검 항목":"Source timestamps and data checks",
"행 간격":"Row density",
"기본":"Standard",
"촘촘":"Compact",
"라이트":"Light",
"그레이":"Gray",
"다크":"Dark",
"라이트 테마":"Light theme",
"그레이 테마":"Gray theme",
"다크 테마":"Dark theme",
"오늘의 결론":"Today’s conclusions",
"오늘의 결론 · 누르면 근거로 이동":"Today’s conclusions · Open supporting evidence",
"주요 시세":"Market quotes",
"지수 · 2주 흐름":"Indices · Two-week trend",
"차트에서 날짜 고르기":"Select a date on the chart",
"이전 거래일":"Previous trading day",
"다음 거래일":"Next trading day",
"원 데이터 점검":"Source data checks",
"점검 항목 닫기":"Close data checks",
"정렬":"Sort",
"섹터 보기":"Sector view",
"성적표 종류":"Scorecard category",
"내 보드 닫기":"Close my board",
"국면을 만든 지표":"Indicators behind the market view",
"종목·업종·일정 검색":"Search stocks, sectors and events",
"세상을비틀다 홈":"Market Radar home",
"확인된 공개 자료가 없습니다.":"No verified public data available.",
'2주 통합 롱숏 일정표':'Two-week long/short calendar',
'🇺🇸 미국 거시지표 — 예상 vs 실제':'🇺🇸 U.S. economic releases: forecast vs. actual',
'미국 거시지표 — 예상 범위 vs 실제':'U.S. economic releases: forecast range vs. actual',
'ETF 일일 원장':'ETF ledger','공시·공식 뉴스':'Filings & official news','공시 원문·자료':'Filings and sources','홈':'Home','시장':'Markets','종목 탐색':'Explore','검증':'Validation','내 보드':'My board',
'시장 한눈에':'Market overview','지수·일정·업종':'Indices, calendar, sectors','종목·수급·ETF·테마':'Stocks, flows, ETFs, themes','성과·방법·기록':'Performance, methods, records','관심종목·투자계획':'Watchlist & plans','오늘 상황판':'Market dashboard','글로벌 릴레이·유동성':'Global markets & liquidity','경제 일정(2주)':'Economic calendar · 2 weeks','업종 자금이동':'Sector flows','관찰 구간 TOP 5':'Top 5 setups','수급·공매도':'Flows & short interest','ETF 2안':'ETF ideas','테마 레이더':'Themes','전략 성적표':'Strategy results','영상 허브':'Video hub','보는 법·방법론':'Methodology','관심종목·계획':'Watchlist & plans','연결 데이터 예시':'Linked-data example','기관 비교 예시':'Institutional example','개인 예측 기록':'Personal forecast log',
'시장 레이더 메뉴':'Market navigation','메뉴':'Menu','메뉴 닫기':'Close menu','주 메뉴':'Main menu','현재 위치':'Current location','이 메뉴의 하위 화면':'Subpages','언어':'Language','통합 검색':'Search','본문으로 건너뛰기':'Skip to content','상위 메뉴와 하위 메뉴':'Site navigation','내 보유':'Portfolio','공개 시장 데이터':'Public market data','⚙ 표시 설정':'Display settings','? 도움말 센터':'Help center','대상에서 시작하세요':'Start with an instrument','상세에서 소속 업종, ETF 편입과 관계 근거를 이어 봅니다.':'Open an instrument to see sector links, ETF holdings and their sources.','연결 탐색 시작':'Explore connections',
'연결 관계':'Connected data','시장과 함께 볼 일정 · 영향 미검증':'Calendar context · Impact unverified','시장 동행성 · 인과관계 아님':'Market correlations · Not causal','소속 업종':'Sector classification','소속 종목':'Sector constituents','편입 종목':'Fund holdings','이 종목을 담은 ETF':'ETFs holding this stock','관련 ETF':'Related ETFs','연결 테마':'Related themes','연결 업종':'Related sectors','테마 상위 종목':'Top theme constituents','같은 종목의 데이터':'More for this instrument','같은 거래일':'Same trading date','같은 거래일의 다른 발표':'Other releases for this trading date','현재 종목 유지':'Same instrument','종목 안':'Instrument detail','종목':'Stock','지수':'Index','업종':'Sector','테마':'Theme','시장 참고 지표':'Market reference','발표':'Release','거래일':'Trading day','업종 분류':'Sector classification','종목 상세':'Instrument detail','테마 수급 자료':'Theme flow data','ETF 보유 내역':'ETF holdings','업종·테마 ETF 매핑':'Sector/theme ETF mapping','종가 상관 자료':'Closing price correlation data','한국장 반영일 기준':'Mapped to the Korean trading date','분류 매핑':'Classification mapping','주 분류':'Primary classification','보조 분류':'Secondary classification','편입 확인 · 비중 미제공':'Holding confirmed · Weight unavailable','구성 상위 3종':'Top three constituents',
'분류, 편입 비중, 상관을 구분했습니다. 항목을 누르면 해당 상세 화면으로 이동합니다.':'Classification, ETF weight and correlation are labeled separately. Select any card to see its details.','일정 연결':'Connected releases','같은 한국장 반영일로 연결합니다. 발표 간 인과를 뜻하지 않습니다.':'Linked by Korean trading date, not by causality.','경제 일정':'Economic calendar','글로벌 시장':'Global markets','삼성전자':'Samsung Electronics','LG유플러스':'LG Uplus','코스피':'KOSPI','코스닥':'KOSDAQ','반도체와반도체장비':'Semiconductors & equipment','서비스 구매관리자지수':'Services PMI','시장 시나리오':'Market scenarios','일정 저장':'Save to calendar','전체 일정':'All events','다시 시도':'Retry','← 돌아가기':'Back','가격 차트':'Price chart','일봉 · 1년':'Daily · 1 year','5분':'5 min','10분':'10 min','15분':'15 min','30분':'30 min','60분':'60 min','거래량':'Volume','기술분석 오버레이':'Technical overlays','공개 참고 가격선':'Published reference levels','MA5/20 교차':'MA5/20 crossovers','원본 데이터 부족':'Not enough data','내 시세 CSV 불러오기':'Import pricing CSV','CSV 파일 선택':'Choose CSV','기본 데이터로 되돌리기':'Restore default data','봉 선택':'Select candle','최근 관측값':'Latest observation','내 보유 종합 평가':'Portfolio review','섹터별 비중':'Sector allocation','종목 검색':'Find a symbol','수량':'Quantity','평균 매입가':'Average entry price','입력 비중 (%)':'Manual weight (%)','메모':'Note','저장':'Save','닫기':'Close','전체 삭제':'Clear all','자동 점검 · 규칙 기반':'Portfolio checks · Rules based','공개 시세 보기':'Open external quotes','시세 출처':'Quote source','같은 종목':'Same instrument','장중':'Intraday','확정':'Confirmed','지연':'Delayed','자료 없음':'No data','채점 대기':'Awaiting scoring','시장 흐름을 비교하고, 지표나 일정에서 관련 화면으로 이어 보세요.':'Compare markets and open connected instruments or releases.','종목·업종·ETF를 누르면 편입 비중과 연결 근거를 확인할 수 있습니다.':'Select a stock, sector or ETF to see why it is connected.','전략 성적, 사례, 개인 기록을 구분해 확인합니다.':'Explore strategy results, examples and personal records separately.','이 기기에 저장된 관심종목과 계획입니다.':'Watchlist and plans stored on this device.'
};
function text(s){
 if(language!=='en'||typeof s!=='string')return s;
 if(Object.hasOwn(en,s))return en[s];
 return s.replace(/^ETF 편입 비중 (.+)$/, 'ETF weight $1').replace(/^상관계수 (.+?)(?: · (\d+)개 관측)?$/,(_,r,n)=>'Correlation '+r+(n?' · '+n+' observations':'')).replace(/^(\d{4}-\d{2}-\d{2}) 거래일( 보기)?$/,'Trading day $1');
}
const reactHome=!!document.getElementById('v3-root');
 let language='ko';
try{
 const saved=localStorage.getItem('radar:locale'), explicit=new URL(location.href).searchParams.get('lang');
 /* 2026-12-12 UI·UX 2단계 #14: 기본 언어는 한국어로 고정한다. 저장된 선택(?lang 또는 설정)만 우선한다. */
 language=['en','ko'].includes(explicit)?explicit:(saved||'ko');
}catch(e){}
if(!['en','ko'].includes(language))language='ko';
document.documentElement.lang=language;
function switchTo(next){
 if(!['ko','en'].includes(next))return;
 const url=new URL(location.href);url.searchParams.set('lang',next);
 try{localStorage.setItem('radar:locale',next);}catch(e){}
 location.replace(url.href);
}
function init(){
 const box=document.getElementById('localeSwitch'),notice=document.getElementById('localeNotice');
 if(box){
 box.value=language;box.addEventListener('change',()=>switchTo(box.value));
 }
 if(reactHome)return; // React owns these nodes; translate at render time.
 if(notice)notice.hidden=language!=='en';
 if(language!=='en')return;
 const seen=new WeakSet();
 function apply(node){
  if(!node||node.nodeType!==1||node.closest('script,style,[data-locale-skip]'))return;
  const walk=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
  let t;
  while((t=walk.nextNode())){
   if(seen.has(t)||t.parentElement.closest('script,style,[data-locale-skip]'))continue;
   seen.add(t);
   const val=t.nodeValue.trim().replace(/[\u200b-\u200d]/g,'');
   const out=text(val);
   if(out!==val)t.nodeValue=t.nodeValue.replace(t.nodeValue.trim(),out);
  }
  [node,...node.querySelectorAll('[aria-label],[placeholder],[title]')].forEach(el=>['aria-label','placeholder','title'].forEach(k=>{const v=el.getAttribute(k);if(v&&text(v)!==v)el.setAttribute(k,text(v));}));
 }
 apply(document.body);
 new MutationObserver(entries=>entries.forEach(e=>e.addedNodes.forEach(n=>{
  if(n.nodeType===1)apply(n);
  if(n.nodeType===3&&n.parentElement)apply(n.parentElement);
 }))).observe(document.body,{childList:true,subtree:true});
}
document.addEventListener('DOMContentLoaded',init);
window.RadarLocale={language,text,switchTo,formatDate:value=>{
 const d=/^\d{4}-\d{2}-\d{2}$/.test(value||'')?new Date(value+'T00:00:00Z'):null;
 return d&&Number.isFinite(+d)?new Intl.DateTimeFormat(language==='ko'?'ko-KR':'en',{dateStyle:'medium',timeZone:'UTC'}).format(d):value;
}};
})();
