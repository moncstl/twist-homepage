(() => {
 "use strict";
 const markets={KOSPI:"코스피",KOSDAQ:"코스닥"}, roles={foreign:"외국인",institution:"기관",individual:"개인"};
 const ids=["won-usd","us-ten-year","nasdaq-mini-position"], date=/^\d{4}-\d{2}-\d{2}$/;
 const same=(x,k)=>x&&Object.keys(x).length===k.length&&k.every(n=>Object.hasOwn(x,n));
 const readQuote=x=>same(x,["value","previous","previous_date"])&&Number.isFinite(x.value)&&Number.isFinite(x.previous)&&date.test(x.previous_date);
 const short=d=>d.slice(5).replace("-","/");
 /* 세션일과 조회 시각이 다를 수 있다(장 마감 뒤 다음 날 조립). 두 날짜를 섞지 않고 따로 적는다. */
 const seen=x=>x.kr_observed_at.slice(0,10)===x.kr_session
  ?x.kr_observed_at.slice(0,16).replace("T"," ")+" KST 기준"
  :x.kr_session+" 종가 · "+x.kr_observed_at.slice(5,16).replace("T"," ")+" KST 조회";
 const word=n=>n<0?"순매도":n>0?"순매수":"중립";
 const node=(tag,css,value)=>{const z=document.createElement(tag);if(css)z.className=css;if(value)z.textContent=value;return z;};
 function valid(x){
  return same(x,["schema","kr_session","us_reference_session","kr_observed_at","source_id","flow_bands","macro"])&&
   x.schema==="home_market_snapshot/v1"&&x.source_id==="krx-investor-market"&&date.test(x.kr_session)&&
   (x.us_reference_session===null||date.test(x.us_reference_session))&&
   typeof x.kr_observed_at==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/.test(x.kr_observed_at)&&x.kr_observed_at.slice(0,10)>=x.kr_session&&
   Date.parse(x.kr_observed_at)<Date.now()+120000&&
   same(x.flow_bands,Object.keys(markets))&&Object.values(x.flow_bands).every(o=>
    same(o,Object.keys(roles))&&Object.values(o).every(n=>Number.isInteger(n)&&Math.abs(n)<=3))&&
   same(x.macro,ids)&&Object.values(x.macro).every(o=>(same(o,["from","as_of","points","zero"]) || same(o,["from","as_of","points","zero","quote"]) && readQuote(o.quote) && o.quote.previous_date>=o.from && o.quote.previous_date<o.as_of)&&date.test(o.from)&&date.test(o.as_of)&&
    o.from<=o.as_of&&o.as_of<=x.kr_session&&Array.isArray(o.points)&&o.points.length>=6&&o.points.length<=42&&
    o.points.every(n=>Number.isInteger(n)&&n>=0&&n<=100)&&(o.zero===null||Number.isInteger(o.zero)&&o.zero>=0&&o.zero<=100));
 }
 function flow(x){
  const root=document.querySelector(".kr-flow"), d=root.querySelector("time");
  d.dateTime=x.kr_session;d.textContent=seen(x);
  const cards=Object.entries(markets).map(([m,label])=>{
   const card=node("section","kr-flow-card");card.append(node("h3","",label));
   for(const [k,name] of Object.entries(roles)){
    const grade=x.flow_bands[m][k], line=node("div","flow-line"), track=node("span","flow-track");
    const bar=node("i",grade<0?"sell":"buy");track.setAttribute("aria-hidden","true");bar.style.setProperty("--length",Math.abs(grade)*15+"%");track.append(bar);
    line.append(node("span","",name),track,node("b",grade<0?"sell-text":grade>0?"buy-text":"",word(grade)));card.append(line);
   }return card;
  });
  root.querySelector(".flow-chart").replaceChildren(...cards);
  root.querySelector(".flow-source-time").textContent=x.kr_observed_at.slice(5,16).replace("T"," ")+" KST 조회";
  root.hidden=false;
  const kd=document.querySelector("#home-kr-close-date");kd.dateTime=x.kr_session;kd.textContent=seen(x);
  const a=x.flow_bands.KOSPI,b=x.flow_bands.KOSDAQ;
  const f=a.foreign&&Math.sign(a.foreign)===Math.sign(b.foreign)?"외국인은 두 시장에서 "+word(a.foreign)+"했습니다.":"외국인은 코스피 "+word(a.foreign)+"·코스닥 "+word(b.foreign)+"였습니다.";
  document.querySelector("#home-kr-close-note").textContent=f+" 기관은 코스피 "+word(a.institution)+"·코스닥 "+word(b.institution)+"였습니다.";
  document.querySelector("#home-us-close").textContent=x.us_reference_session?"미국 마지막 마감 · 현지 "+x.us_reference_session+" 기준":"미국 거래일 확인 중";
 }
 function macro(x){
  const ns="http://www.w3.org/2000/svg";
  for(const [id,d] of Object.entries(x.macro)){
   const old=document.querySelector('[data-db-chart="'+id+'"]'),t=document.querySelector('[data-db-date="'+id+'"]');
   if(!old||!t)continue;
   const svg=document.createElementNS(ns,"svg");
   svg.setAttribute("viewBox","0 0 320 102");svg.setAttribute("role","img");svg.setAttribute("aria-label",old.alt+" · "+d.from+"~"+d.as_of);
   svg.setAttribute("class","db-plot");svg.dataset.dbChart=id;
   const make=(kind,attrs)=>{const p=document.createElementNS(ns,kind);for(const [k,v] of Object.entries(attrs))p.setAttribute(k,String(v));svg.append(p);return p;};
   const y=v=>76-v*.64;
   for(const mark of d.zero===null?[18,50,82]:[18,50,82,d.zero])make("path",{d:"M 13 "+y(mark)+" H 307",stroke:"#cbdadf",fill:"none"});
   make("polyline",{points:d.points.map((v,i)=>(13+294*i/(d.points.length-1)).toFixed(2)+","+y(v).toFixed(2)).join(" "),fill:"none",stroke:"#006459","stroke-width":3});
   make("circle",{cx:307,cy:y(d.points.at(-1)),r:3.5,fill:"#006459"});
   for(const [when,px,anchor] of [[d.from,13,"start"],[d.as_of,307,"end"]])
    make("text",{x:px,y:96,"text-anchor":anchor,"font-family":"system-ui","font-size":"13",fill:"#4a6074"}).textContent=short(when);
   old.replaceWith(svg);t.dateTime=d.as_of;t.textContent=d.as_of+" 기준";
   const caption=document.querySelector('[data-db-quote="'+id+'"]');
   if(!caption)continue;
   const q=d.quote;
   if(!q){caption.textContent="수치 미확인 · 이 차트의 원천 관측값이 연결되지 않았습니다.";continue;}
   const fmt=(n,p)=>n.toLocaleString("ko-KR",{minimumFractionDigits:p,maximumFractionDigits:p});
   const signed=(n,p)=>(n>0?"+":n<0?"−":"")+fmt(Math.abs(n),p);
   const labels={"won-usd":["원","직전 관측 대비"],"us-ten-year":["%","직전 관측 대비"],"nasdaq-mini-position":["계약","전주 대비"]}[id];
   const digits=id==="nasdaq-mini-position"?0:2;
   const diff=q.value-q.previous;
   const comparable=q.previous!==0 && (id!=="nasdaq-mini-position" || Math.sign(q.value)===Math.sign(q.previous));
   // A signed weekly position is not a price return; label the absolute basis explicitly.
   const rate=comparable?signed((id==="nasdaq-mini-position"?Math.abs(q.value)-Math.abs(q.previous):diff)/Math.abs(q.previous)*100,2)+"%":"등락률 해당 없음";
   const display=labels[0]==="%"?fmt(q.value,digits)+"%":fmt(q.value,digits)+" "+labels[0];
   const change=id==="us-ten-year"?signed(diff,2)+"%p · "+rate:id==="nasdaq-mini-position"?signed(diff,0)+"계약 · 규모 "+rate:rate;
   caption.replaceChildren(node("strong","",display),node("small","",labels[1]+" "+change+" · 비교일 "+q.previous_date));
  }
 }
 fetch("data/home-market-snapshot.json",{cache:"no-cache",credentials:"omit"})
  .then(r=>{if(!r.ok)throw Error();return r.json()})
  .then(x=>{if(!valid(x))throw Error();flow(x);macro(x);document.documentElement.dataset.marketSnapshot=x.kr_session;})
  .catch(()=>{const n=document.querySelector("#home-kr-close-note");if(n)n.textContent="집계를 확인하지 못했습니다. 이전 수치를 오늘 자료로 표시하지 않습니다.";
   document.querySelectorAll("[data-db-quote]").forEach(c=>{c.textContent="수치 미확인 · 자료를 불러오지 못했습니다.";});});
})();
