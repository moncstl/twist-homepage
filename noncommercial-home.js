(() => {
 'use strict';
 const ids=['today','market','search','calendar','more'];
 const tabs=[...document.querySelectorAll('nav[aria-label="주 메뉴"] a')];
 const q=document.getElementById('query'),results=document.getElementById('search-results'),count=document.getElementById('search-count');
 let data=null,loading,ever=false;
 function screen(){
  const hash=location.hash.slice(1); const active=ids.includes(hash)?hash:'today';
  for(const id of ids) document.getElementById(id).hidden=id!==active;
  for(const a of tabs){if(a.hash==='#'+active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
  if(ever)window.scrollTo(0,0);
  ever=true;
  if(active==='search')load();
 }
 function clean(x){return x.normalize('NFKC').toLowerCase().replace(/\s+/g,'');}
 function lookup(){
  if(!q.value.trim()){count.textContent='검색할 이름이나 코드를 입력하세요.';results.replaceChildren();return;}
  if(!data){count.textContent='공개 검색 자료를 불러오는 중입니다.';return;}
  const key=clean(q.value);const hit=data.filter(x=>clean(x.n).includes(key)||clean(x.t).includes(key)).slice(0,12);
  results.replaceChildren(...hit.map(x=>{
   const a=document.createElement('a'),b=document.createElement('strong'),s=document.createElement('small');
   const k=(x.m==='ETF'?'etf':x.m==='US'?'stock':'stock');
   a.href='market-detail.html#detail/'+k+'/'+encodeURIComponent(x.t);b.textContent=x.n;s.textContent=x.t+(typeof x.m==='string'?' · '+x.m:'');a.append(b,s);return a;
  }));
  count.textContent=hit.length?'공개 목록에서 '+hit.length+'개 표시':'공개 목록에서 찾지 못했습니다.';
 }
 function load(){
  if(loading)return;
  loading=fetch('data/search.json',{credentials:'omit',cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json()})
  .then(o=>{if(!Array.isArray(o.search_index)||o.search_index.length>50000)throw Error();data=o.search_index.filter(x=>typeof x?.n==='string'&&x.n.length<100&&typeof x.t==='string'&&/^[\w.-]{1,22}$/.test(x.t));lookup()})
  .catch(()=>{count.textContent='공개 검색 자료를 불러오지 못했습니다.';});
 }
 function showNext(){
  const event=window.V3OfficialCalendar;
  const slot=document.getElementById('home-next-release');if(!slot)return;
  const instant=event?.nextAt?new Date(event.nextAt):null;
  if(!(instant&&Number.isFinite(instant.getTime())&&instant.getTime()>=Date.now()&&event.status==='upcoming'&&['Fed','BEA','BLS'].includes(event.nextSource))){
   slot.textContent='일정표에서 공식 발표를 확인하세요.';return;
  }
  const when=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(instant);
  const name=String(event.nextTitle||'').slice(0,100);
  const issuer={Fed:'미 연준',BEA:'미 경제분석국',BLS:'미 노동통계국'}[event.nextSource];
  const details=/press conference/i.test(name)?'기자회견':/minutes/i.test(name)?'의사록':/fomc statement|interest.rate decision/i.test(name)?'금리 결정':/consumer price/i.test(name)?'소비자물가':name;
  slot.textContent=when+' KST · '+issuer+(details?' '+details:'');
 }
 function showCharts(){
  // Date range only; FRED serves the provider image. No prices stored on this site.
  const start=new Date(Date.now()-31*86400000).toISOString().slice(0,10);
  document.querySelectorAll('img[data-fred]').forEach(img=>{
   if(!['DEXKOUS','DGS10'].includes(img.dataset.fred))return;
   const fallback=img.nextElementSibling;
   img.addEventListener('load',()=>{if(img.naturalWidth<100)return;img.hidden=false;fallback.hidden=true;},{once:true});
   const url=new URL('https://fred.stlouisfed.org/graph/fredgraph.png');
   url.search=new URLSearchParams({id:img.dataset.fred,cosd:start,width:'380',height:'165',show_legend:'no'});
   img.src=url.href;
  });
 }
 showCharts();
 document.addEventListener('v3:context',showNext);
 window.setTimeout(()=>{if(!window.V3OfficialCalendar)showNext();},4500);
 window.addEventListener('hashchange',screen);q.addEventListener('input',()=>{lookup();load()});screen();
})();
