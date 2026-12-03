(function(){
'use strict';
const ranges=[['chg','1일','1 day'],['r1w','1주','1 week'],['r1m','1개월','1 month'],['r3m','3개월','3 months'],['r6m','6개월','6 months'],['r1y','1년','1 year'],['r2y','2년','2 years'],['r3y','3년','3 years'],['r5y','5년','5 years'],['r10y','10년','10 years']];
const states=new WeakMap(), en=()=>window.RadarLocale?.language==='en';
const tr=(ko,eng)=>en()?eng:ko;
const nf=new Intl.NumberFormat(en()?'en':'ko-KR',{maximumFractionDigits:2});
const num=(v,s='')=>Number.isFinite(v)?nf.format(v)+s:'—';
const exposureCache=new WeakMap(), groupCache=new WeakMap(), classifications=new WeakMap();
const groupIndex=master=>{
 if(groupCache.has(master))return groupCache.get(master);
 const index=new Map();
 for(const e of master.edges||[]){
  if(e.type!=='sector_etf'||e.role!=='primary'||!e.from?.startsWith('sector:')||!e.src||!e.as_of)continue;
  const rec=master.sectors?.[e.from.slice(7)];
  if(!rec?.n)continue;
  if(!index.has(e.to))index.set(e.to,new Set());
  index.get(e.to).add(rec.n);
 }
 groupCache.set(master,index);
 return index;
};
function classifyInfo(etf,master){
 if(classifications.has(etf)&&classifications.get(etf).master===master)return classifications.get(etf).result;
 const hit=groupIndex(master).get('etf:'+etf.c);
 let result=hit?.size===1?{name:[...hit][0],basis:'mapped'}:null;
 if(!result){
  const weights=new Map(),seen=new Set();
  for(const position of etf.tops||[]){
   if(seen.has(position.c)||!Number.isFinite(position.w)||position.w<=0||position.w>100)continue;
   seen.add(position.c);
   const code=master.instruments?.[position.c]?.[2],name=master.sectors?.[code]?.n;
   if(name)weights.set(name,(weights.get(name)||0)+position.w);
  }
  const ranked=[...weights].filter(([,w])=>w>50&&w<=100);
  if(ranked.length===1)result={name:ranked[0][0],basis:'holdings'};
 }
 classifications.set(etf,{master,result});
 return result;
}
function classify(etf,master){return classifyInfo(etf,master)?.name||null;}
function peerPercentile(etf,period,etfs,master){
 const group=classifyInfo(etf,master), score=etf[period];
 if(!group||!Number.isFinite(score))return null;
 const peers=etfs.filter(x=>{const info=classifyInfo(x,master);return x.d===etf.d&&info?.name===group.name&&info?.basis===group.basis&&Number.isFinite(x[period]);});
 if(peers.length<3)return null;
 const below=peers.filter(x=>x[period]<score).length, equal=peers.filter(x=>x[period]===score).length;
 return {pct:100*(below+(equal-1)/2)/(peers.length-1),n:peers.length,group};
}
function partition(previous,current){
 if(!previous||!current||!previous.is_close||!current.is_close||current.d<=previous.d||previous.c!==current.c||
   !(previous.aum>0)||!(current.aum>0)||!current.officialReturn||current.prevTradeDate!==previous.d||!Number.isFinite(current.totalReturn)) return null;
 const change=current.aum-previous.aum, market=previous.aum*(current.totalReturn/100);
 return {change,market,residual:change-market};
}
function exposures(data){
 const records=data.details?.etfs||{};
 if(exposureCache.has(records))return exposureCache.get(records);
 const m=new Map();
 for(const e of Object.values(records)){
  if(!e.is_close||!(e.aum>0)||!e.d)continue;
  for(const row of e.tops||[]){
   if(!row.c||!(row.w>0)||row.w>100)continue;
   let s=m.get(row.c);if(!s){s=[];m.set(row.c,s);}
   if(!s.some(x=>x.c===e.c)) s.push({c:e.c,n:e.n,d:e.d,w:row.w,value:e.aum*row.w/100});
  }
 }
 exposureCache.set(records,m);
 return m;
}
function passive(data,stock){
 const f=stock?.fund;
 if(!f?.date||!(f.mcap_eok>0))return null;
 const rows=(exposures(data).get(stock.c)||[]).filter(x=>x.d===f.date).sort((a,b)=>b.value-a.value);
 if(!rows.length)return null;
 const amt=rows.reduce((v,x)=>v+x.value,0);
 return {date:f.date,rows,amt,pct:100*amt/f.mcap_eok,short:stock.sh?.date===f.date&&Number.isFinite(stock.sh.ratio)?stock.sh.ratio:null};
}
function node(tag,text,css){
 const x=document.createElement(tag);if(text!=null)x.textContent=text;if(css)x.className=css;return x;
}
function link(href,label){
 const a=node('a',label,'obj-action');a.href=href;return a;
}
function record(e){
 const fund=node('section',null,'card etf-sheet');
 fund.append(node('h3',e.n),node('p',e.c+' · '+e.issuer+' · '+e.d));
 return fund;
}
function hgrid(e,etfs,master){
 const info=node('div',null,'etf-period-grid');
 for(const [key,ko,eng] of ranges){
  const x=node('div',null,'etf-period'),p=peerPercentile(e,key,etfs,master);
  x.append(node('small',tr(ko,eng)),node('strong',num(e[key],'%')));
  if(p)x.append(node('small',tr('백분위 ','Percentile ')+Math.round(p.pct)+' · n='+p.n));
  info.append(x);
 }
 return info;
}
function performance(root,e,data){
 const etfs=Object.values(data.details?.etfs||{}),m=data.master||{};
 const section=node('section',null,'card d-card wide etf-sheet');
 section.append(node('h3',tr('기간 성적 · 동종 ETF 비교','Return history and peers')),hgrid(e,etfs,m));
 const group=classifyInfo(e,m);
 const basis=group?.basis==='holdings'?tr('보유비중 추정 · ETF 비중 50% 초과','Holdings-based estimate · Over 50% of fund weight'):tr('원본 주 분류','Mapped primary group');
 section.append(node('p',group?basis+': '+(window.RadarLocale?.text(group.name)||group.name)+tr(' · 같은 날짜·분류 방식, 3개 이상일 때만 백분위 표시',' · Same date and classification method; percentile needs 3+ peers'):
     tr('공식 분류 연결이 없거나 여러 곳에 속해 백분위를 표시하지 않습니다.','No percentile without a unique source classification.')));
 root.append(section);
}
function passiveCard(root,stock,data){
 const p=passive(data,stock);if(!p)return;
 const section=node('section',null,'card etf-sheet');
 section.append(node('h3',tr('ETF 편입 보유 지도 · 표본 추정','ETF ownership map · Sample estimate')),
    node('p',tr('ETF 상위 보유 내역에서 확인된 합계 ', 'Sum of disclosed top holdings ')+num(p.amt,tr('억원',' × KRW 100m'))+
       tr(' · 종목 시총 대비 ',' · Share of equity market cap ')+num(p.pct,'%')+' · '+p.date),
    node('p',tr('현재 원장의 상위 보유 목록만을 대상으로 하며, 시장 전체 패시브 점유율이 아닙니다.','Uses only the current snapshot’s top holdings and is not a market-wide passive ownership figure.')));
 if(p.short!==null)section.append(node('p',tr('같은 날짜 공매도 비중: ','Same-date short-sale share: ')+num(p.short,'%')));
 const row=node('div',null,'etf-shortcuts');
 for(const x of p.rows.slice(0,6))row.append(link('#detail/etf/'+encodeURIComponent(x.c),x.n+' · '+num(x.w,'%')));
 section.append(row);
 root.append(section);
}
function mount(root,data){
 const etfs=Object.values(data.details?.etfs||{}).filter(e=>e.is_close&&e.c&&e.d);
 if(!etfs.length)return;
 if(states.has(root)&&states.get(root).length===etfs.length&&states.get(root).master===data.master)return;
 const keep=states.get(root), state={length:etfs.length,master:data.master,selected:keep?.selected||new Set(),page:0};
 states.set(root,state);
 const groups=[...new Set(etfs.map(e=>classify(e,data.master||{})).filter(Boolean))].sort();
 const d=[...new Set(etfs.map(e=>e.d))].sort().reverse().join(' · ');
 root.replaceChildren();
 const head=node('div',null,'card etf-summary');
 head.append(node('h2',tr('ETF 일일 원장 · 확보된 원본','ETF snapshot ledger')),node('p',tr('확정 원본 ','Confirmed records: ')+etfs.length+tr('종 · 스냅샷 ',' ETFs · Snapshot ')+d));
 head.append(node('p',tr('KRX 전종목 원장이 아닙니다. 두 날짜의 순자산과 공식 수익률이 없어서 자금 증감을 표시하지 않습니다.',
 'This is not the entire KRX universe. Net-asset attribution needs two dated AUM snapshots and an official return.')));
 const tools=node('div',null,'etf-filter');
 function field(label,el){const l=node('label',label);l.append(el);tools.append(l);}
 const q=node('input');q.type='search';q.placeholder=tr('이름·종목코드·운용사','Name, ticker or issuer');field(tr('검색','Search'),q);
 const category=node('select');for(const g of ['',...groups]){const o=node('option',g||tr('전체 분류','All groups'));o.value=g;category.append(o);}field(tr('분류 (추정 포함)','Group (includes estimates)'),category);
 const order=node('select');for(const [k,ko,eng] of [['aum','순자산','Net assets'],['val','거래대금','Trading value'],['r1m','1개월 수익률','1-month return'],['r1y','1년 수익률','1-year return'],['ter','총보수 낮은 순','Lowest expense ratio']]){const o=node('option',tr(ko,eng));o.value=k;order.append(o);}field(tr('정렬','Sort'),order);
 const count=node('p',null,'muted');count.setAttribute('role','status');
 const listing=node('div',null,'etf-list'), comp=node('div',null,'etf-compare');
 const prev=node('button',tr('이전','Previous'),'btn'),next=node('button',tr('다음','Next'),'btn'),pagi=node('div',null,'etf-shortcuts');
 pagi.append(prev,next);
 function compare(){
  comp.replaceChildren(node('h3',tr('나란히 비교 (최대 4개)','Compare (up to 4)')));
  if(!state.selected.size)comp.append(node('p',tr('아래 목록에서 비교할 ETF를 고르세요.','Pick ETFs below to compare.')));
  for(const e of etfs.filter(e=>state.selected.has(e.c))){
   const card=record(e);
   card.append(hgrid(e,etfs,data.master||{}),node('p',tr('보수 ','Expense ratio ')+num(e.ter,'%')+' · NAV '+num(e.nav)+' · '+tr('상위10 집중도 ','Top 10 concentration ')+num(e.top10,'%')),link('#detail/etf/'+e.c,tr('ETF 상세','ETF details')));
   comp.append(card);
  }
 }
 function paint(){
  const text=q.value.trim().toLocaleLowerCase(),group=category.value,sort=order.value;
  const filtered=etfs.filter(e=>(!group||classify(e,data.master||{})===group)&&(!text||(e.n+' '+e.c+' '+e.issuer).toLowerCase().includes(text)));
  filtered.sort((a,b)=>{
   const f=e=>Number.isFinite(e[sort])?e[sort]:(sort==='ter'?Infinity:-Infinity);
   return (sort==='ter'?f(a)-f(b):f(b)-f(a))||a.c.localeCompare(b.c);
  });
  const size=18,pages=Math.max(1,Math.ceil(filtered.length/size));state.page=Math.min(state.page,pages-1);
  count.textContent=filtered.length+tr('개 · ',' results · ')+(state.page+1)+' / '+pages;
  prev.disabled=state.page===0;next.disabled=state.page+1>=pages;
  listing.replaceChildren();
  for(const e of filtered.slice(state.page*size,(state.page+1)*size)){
   const card=record(e), btn=node('button',state.selected.has(e.c)?tr('비교에서 제거','Remove from comparison'):tr('비교에 추가','Add to comparison'),'btn');
   btn.type='button';btn.setAttribute('aria-pressed',String(state.selected.has(e.c)));btn.disabled=state.selected.size>=4&&!state.selected.has(e.c);
   btn.addEventListener('click',()=>{const selected=state.selected.has(e.c);if(selected)state.selected.delete(e.c);else if(state.selected.size<4)state.selected.add(e.c);btn.setAttribute('aria-pressed',String(!selected));btn.textContent=selected?tr('비교에 추가','Add to comparison'):tr('비교에서 제거','Remove from comparison');listing.querySelectorAll('button').forEach(b=>{b.disabled=state.selected.size>=4&&b.getAttribute('aria-pressed')!=='true';});compare();});
   const info=node('p','NAV '+num(e.nav)+' · '+tr('순자산 ','Assets ')+num(e.aum,tr('억원',' × KRW 100m'))+' · '+tr('1개월 ','1 month ')+num(e.r1m,'%'));
   const row=node('div',null,'etf-shortcuts');row.append(link('#detail/etf/'+e.c,tr('ETF 상세','ETF details')),btn);
   card.append(info,row);listing.append(card);
  }
 }
 [q,category,order].forEach(e=>e.addEventListener(e===q?'input':'change',()=>{state.page=0;paint();}));
 prev.addEventListener('click',()=>{state.page--;paint();});next.addEventListener('click',()=>{state.page++;paint();});
 root.append(head,tools,comp,count,listing,pagi);compare();paint();
}
window.RadarEtf={mount,performance,passiveCard,passive,classify,peerPercentile,partition,ranges};
})();
