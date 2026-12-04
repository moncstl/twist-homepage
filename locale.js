(function(){
'use strict';
const en={
'차트만':'Chart only','시장 미확인':'Market unverified',
"시장 판단 · 사전 시나리오":"Market judgment and scenarios","규칙 기반 · 검증 준비":"Rule-based · Not yet validated","판단 보류":"Judgment withheld","상방 지속 가설을 우선 확인":"Watch for upside continuation","하방 지속 가설을 우선 확인":"Watch for downside continuation","엇갈림 · 방향 확인 대기":"Mixed signals · Await confirmation","판단에 쓴 근거와 조건":"Evidence and conditions","데이터 기준을 확인하기 전에는 의견을 표시하지 않습니다.":"No judgment is shown until the data basis is checked.","지수 수치 또는 기준 시각 미확인":"Index value or timestamp missing","오늘 기준으로 사용할 수 없는 지수 자료":"Index snapshot is not current for today","지수 종가 미확정":"Index close is unconfirmed","지수와 수급의 거래일 불일치":"Index and flow dates do not match","수급 수치 또는 집계 시각 미확인":"Flow value or collection time missing","수급 집계와 지수 종가의 기준 불일치":"Flow and closing index values do not align","같은 거래일의 확정 종가 방향과 외국인·기관 합산 수급을 대조했습니다.":"Compared confirmed closes with combined foreign and institutional flows for the same session.","외국인·기관 합산":"Combined foreign and institutional flows","억원":"KRW 100m","수급 원본 열기":"Open flow data","수급 집계일":"Flows as of","다음 확인":"Next to check","다음 발표 시각 미확인":"Next release time unconfirmed","다음 거래일의 확인 조건":"Conditions to check in the next session","보류 이유":"Reasons to withhold judgment","배경 맥락 · 방향 판정에 미반영":"Background only · Not used to determine direction","세계시황":"Global markets","섹터 이동":"Sector rotation","상방: 두 지수 종가가 각각 기준 종가를 웃돌고, 두 시장 모두 외국인·기관 합산 순매수일 때 확인.":"Upside: both indices close above their reference levels and both markets record positive combined foreign and institutional flows.","하방: 두 지수 종가가 각각 기준 종가를 밑돌고, 두 시장 모두 외국인·기관 합산 순매도일 때 확인.":"Downside: both indices close below their reference levels and both markets record negative combined foreign and institutional flows.","어느 한 조건이라도 어긋나면 해당 가설은 무효입니다. 지표 발표 자체는 방향 근거에 넣지 않습니다.":"Failure of either condition invalidates the scenario. A scheduled release alone is not a directional signal.","기존 전략 결과이며 이 규칙의 성적은 아닙니다.":"These are existing strategy results, not performance for this rule.",
"브리핑":"Briefing","근거·다음 일정":"Evidence and next releases","시장·일정":"Markets & calendar","지수·일정·자금 흐름":"Indices, releases and flows","종목·ETF":"Stocks & ETFs","찾기·비교·관찰":"Find, compare and follow","가설 검증":"Validate","결과·방법·연구":"Results, method and research","내 기록":"My records","관심종목·개인 예측":"Watchlist and forecasts","업종 자금 흐름":"Sector flows","종목·ETF 찾기":"Find a stock or ETF","테마·소속 종목":"Themes and constituents","ETF 비교":"Compare ETFs","방법과 한계":"Method and limitations","리서치 자료실":"Research library","← 리서치 자료실":"Back to the research library","영상·리포트":"Videos and reports","데이터 연결 사례":"Linked-data examples","종목명, 티커 또는 초성으로 검색할 수 있습니다.":"Search by name, ticker or Korean initials.","종목·ETF 검색 열기":"Search stocks and ETFs","어떤 종목이 같은 테마에 속하는지 확인":"Find stocks in the same theme","업종 구성과 비교 조건을 나란히 확인":"Compare sector weights and conditions","거래일별 보유 종목과 비중 비교":"Compare daily holdings and weights","가격 조건과 무효 기준을 함께 확인":"Review price conditions and invalidation levels","설명 자료와 비교 예시입니다. 검증된 전략 성과와 구분합니다.":"Educational and comparison material, separate from verified strategy results.","시장 이슈를 해설한 자료":"Market commentary","뉴스·수급·차트 연결을 보여주는 예시":"Examples that connect news, flows and price charts","비교 방식과 모의 결과를 보여주는 자료":"Comparison methods and simulated outcomes",
'세상을비틀다 · 시장 레이더':'Twist the World · Market radar','시장 브리핑':'Market briefing','시장을 움직인 근거를 보고, 다음 일정과 지난 판단의 결과를 확인합니다.':'See what moved markets, what comes next and how earlier calls compare.',
'코스피 요약':'KOSPI snapshot','지수 기준':'Index as of','정규장 장중':'Regular session · intraday','무엇이 움직였나요?':'What moved the market?','스토리 기준':'Story as of','근거 보기':'See evidence','브리핑 다음 단계':'Briefing next steps','다음 발표 일정':'Upcoming releases','무엇을 기다릴까':'What to watch','지난 판단은 어땠나':'How earlier calls did','다른 스토리 2개':'Two more stories','시장 흐름':'Market conditions','다음에 확인할 것':'Next things to check',
'공개 데이터 스냅샷 · 실시간 시세 아님':'Public data snapshot · Not live quotes','구현 현황':'Implementation status',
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
let language='ko';
try{
 const saved=localStorage.getItem('radar:locale'), explicit=new URL(location.href).searchParams.get('lang');
 language=['en','ko'].includes(explicit)?explicit:(saved||((navigator.language||'ko').startsWith('ko')?'ko':'en'));
}catch(e){}
if(!['en','ko'].includes(language))language='ko';
document.documentElement.lang=language;
function init(){
 const box=document.getElementById('localeSwitch'),notice=document.getElementById('localeNotice');
 if(box){
 box.value=language;box.addEventListener('change',()=>{
  const url=new URL(location.href);url.searchParams.set('lang',box.value);
  try{localStorage.setItem('radar:locale',box.value);}catch(e){}
  location.replace(url.href);
 });
 }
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
window.RadarLocale={language,text,formatDate:value=>{
 const d=/^\d{4}-\d{2}-\d{2}$/.test(value||'')?new Date(value+'T00:00:00Z'):null;
 return d&&Number.isFinite(+d)?new Intl.DateTimeFormat(language==='ko'?'ko-KR':'en',{dateStyle:'medium',timeZone:'UTC'}).format(d):value;
}};
})();
