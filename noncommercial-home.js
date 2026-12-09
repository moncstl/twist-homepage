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
 window.addEventListener('hashchange',screen);q.addEventListener('input',()=>{lookup();load()});screen();
})();
