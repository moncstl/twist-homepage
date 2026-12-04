(function(){
'use strict';
// 연구용 ToDo는 공개 이벤트 키에 사용자가 적은 관찰 항목만 결합한다.
// 운영관제 항목과 분리하며 브라우저 밖으로 전송하지 않는다.
const storage='mr:calendar-research-v1';
let items=[];
try {
  const saved=JSON.parse(localStorage.getItem(storage)||'[]');
  if(Array.isArray(saved))items=saved.filter(x=>x&&typeof x.id==='string'&&x.id.startsWith('#event/')&&typeof x.name==='string'&&typeof x.note==='string'&&typeof x.done==='boolean').slice(0,50);
} catch {}
function node(tag,value,parent){
  const el=document.createElement(tag);
  if(value)el.textContent=value;
  parent.append(el);return el;
}
function list(){
  const region=document.getElementById('calendarResearchList');
  if(!region)return;
  region.replaceChildren();
  if(!items.length){node('p','아직 저장된 관찰 항목이 없습니다.',region);return;}
  const ul=node('ul','',region);
  for(const x of items){
    const li=node('li','',ul);
    const link=node('a',x.name,li);link.href=x.id;
    node('span',' · '+x.note+(x.done?' · 완료':''),li);
    const btn=node('button',x.done?'다시 열기':'완료',li);btn.type='button';btn.className='btn';
    const remove=node('button','삭제',li);remove.type='button';remove.className='btn';
    btn.addEventListener('click',()=>persist(items.map(y=>y.id===x.id?{...y,done:!y.done}:y)));
    remove.addEventListener('click',()=>persist(items.filter(y=>y.id!==x.id)));
  }
}
function persist(cols){
  try { localStorage.setItem(storage,JSON.stringify(cols)); items=cols; list();return true; }
  catch { return false; }
}
function mount(parent,entry){
  if(!parent||!entry||!entry.announce_at)return;
  const id='#event/'+encodeURIComponent(entry.announce_at)+'/'+encodeURIComponent(entry.name);
  const region=node('section','',parent);region.id='calendarResearchAdd';region.className='d-card wide';
  node('h3','이 발표에서 확인할 일',region);
  const form=node('form','',region);
  const label=node('label','관찰 메모 ',form);
  const input=node('input','',label);input.required=true;input.maxLength=160;
  input.placeholder='예: 발표 뒤 국채금리·달러 변화 확인';
  const prior=items.find(x=>x.id===id);
  if(prior)input.value=prior.note;
  const b=node('button','내 기록에 저장',form);b.className='btn';b.type='submit';
  const out=node('p','',region);out.setAttribute('role','status');
  const a=node('a','내 기록에서 보기',region);a.href='#view/my/watch';
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const note=input.value.trim();
    if(!note)return;
    if(items.length>=50&&!items.some(x=>x.id===id)){out.textContent='50개까지 저장할 수 있습니다. 기존 항목을 정리해 주세요.';return;}
    const row={id,name:String(entry.name).slice(0,120),note,done:false};
    out.textContent=persist([row,...items.filter(x=>x.id!==id)])?'이 브라우저에 저장했습니다.':'이 브라우저에 저장할 수 없습니다.';
  });
}
document.addEventListener('DOMContentLoaded',list,{once:true});
window.RadarCalendarResearch={mount};
})();
