(function(){
'use strict';
const key='mr:decision:v1';
const tr=(ko,en)=>window.RadarLocale?.language==='en'?en:ko;
const node=(tag,label)=>{const n=document.createElement(tag);if(label!=null)n.textContent=label;return n;};
function safeRead(){
 try{return JSON.parse(localStorage.getItem(key)||'[]').filter(x=>x&&typeof x.text==='string'&&typeof x.id==='string').slice(0,60);}
 catch(e){return [];}
}
function capture(kind,code,box,data){
 if(!box||!['stock','index','etf'].includes(kind)||!Number.isFinite(box.px)||!/^\d{4}-\d{2}-\d{2}$/.test(box.d||''))return null;
 const j=(data.market?.cards||[]).find(x=>x.key==='KOSPI'&&Number.isFinite(x.value)&&x.as_of);
 return {kind,code,name:box.n||code,price:box.px,priceAsOf:box.d,index:j?{price:j.value,asOf:j.as_of,state:j.state}:null};
}
function mount(host,snap){
 if(!host||!snap)return;
 const section=node('details');section.className='card d-card decision-journal';
 section.append(node('summary',tr('판단 메모 · 이 브라우저에만 저장','Decision journal · This browser only')),
  node('p',tr('작성 시각과 화면의 시세 기준일을 따로 기록합니다. 오늘 가격이나 실제 체결가로 간주하지 않습니다.','Saves the note time separately from the quote timestamp. This is not a live quote or an execution.')));
 const label=node('label',tr('내 메모','My note')), input=node('textarea');input.maxLength=240;input.rows=3;label.append(input);
 const btn=node('button',tr('이 시세로 메모 저장','Save with this quote'));btn.className='btn';btn.type='button';
 const status=node('p');status.setAttribute('role','status');
 const list=node('ul');
 function paint(){
  list.replaceChildren();
  for(const row of safeRead().filter(x=>x.code===snap.code&&x.kind===snap.kind)){
   const li=node('li'), b=node('button',tr('삭제','Delete'));b.type='button';b.className='btn';
   const q=Number.isFinite(row.price)?new Intl.NumberFormat().format(row.price):'—';
   li.append(node('p',row.text),node('small',tr('기록 ','Saved ')+new Date(row.recordedAt).toLocaleString()+' · '+tr('저장된 시세 ','Quote ')+q+' ('+row.priceAsOf+')'+
       (row.index?(' · KOSPI '+row.index.price+' ('+row.index.asOf+' '+(row.index.state||'')+')'):'')+' '),b);
   b.addEventListener('click',()=>{try{localStorage.setItem(key,JSON.stringify(safeRead().filter(x=>x.id!==row.id)));paint();}catch(e){status.textContent=tr('저장 실패','Could not save');}});
   list.append(li);
  }
 }
 btn.addEventListener('click',()=>{
  const value=input.value.trim();if(!value)return;
  const r={...snap,id:crypto.randomUUID(),text:value,recordedAt:new Date().toISOString()};
  try{localStorage.setItem(key,JSON.stringify([r,...safeRead()].slice(0,60)));input.value='';status.textContent=tr('이 브라우저에 저장했습니다.','Saved to this browser.');paint();}
  catch(e){status.textContent=tr('저장 실패','Could not save');}
 });
 section.append(label,btn,status,list);host.append(section);paint();
}
window.RadarJournal={mount,capture};
})();
