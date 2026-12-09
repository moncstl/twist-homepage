(()=>{"use strict";
const names=['일','월','화','수','목','금','토'],pad=n=>String(n).padStart(2,'0');
const key=ms=>new Date(ms+9*3600000).toISOString().slice(0,10);
const hhmm=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const node=(tag,value,cls)=>{const e=document.createElement(tag);if(value)e.textContent=value;if(cls)e.className=cls;return e;};
window.RadarPublicCalendarGrid=(panel,events,now)=>{
 if(!panel||panel.querySelector('.public-month'))return;
 const byDay=new Map();
 for(const x of events){const k=key(x.timestamp);const a=byDay.get(k)||[];a.push(x);byDay.set(k,a);}
 let chosen=key(events[0]?.timestamp??now), month=chosen.slice(0,7);
 const root=node('section','','public-month');root.setAttribute('aria-label','월간 경제 일정');
 const h=node('h3'), prev=node('button','이전 달'),next=node('button','다음 달'),today=node('button','이번 달');
 const controls=node('div','','public-month-controls'),grid=node('div','','public-month-grid'),daily=node('section','','public-month-day');
 const previous=panel.querySelector('p'); controls.append(prev,h,next,today);root.append(controls,grid,daily);previous.after(root);
 for(const b of [prev,next,today])b.type='button';
 daily.setAttribute('aria-live','polite');
 const showDay=()=>{
  for(const b of grid.querySelectorAll('button[data-market-day]'))b.setAttribute('aria-pressed',String(b.dataset.marketDay===chosen));
  daily.replaceChildren(node('h4',chosen+' 경제 일정 · 한국시간'));
  const ordered=(byDay.get(chosen)||[]).slice().sort((a,b)=>a.timestamp-b.timestamp);
  if(!ordered.length){daily.append(node('p','확인된 예정 발표가 없습니다. 미국 공식 발표의 일부 범위입니다.'));return;}
  const rows=node('ol');
  for(const {item,timestamp} of ordered){
   const li=node('li'), a=node('a',item.source+' · '+item.title),t=node('time',hhmm.format(timestamp)); t.dateTime=item.scheduled_at_utc;a.href=item.url; li.append(t,' ',a);rows.append(li);
  }
  daily.append(rows);
 };
 function render(){
  const [y,m]=month.split('-').map(Number);
  h.textContent=y+'년 '+m+'월';
  const offset=new Date(Date.UTC(y,m-1,1)).getUTCDay(),len=new Date(Date.UTC(y,m,0)).getUTCDate();
  grid.replaceChildren(...names.map(n=>node('span',n,'public-weekday')));
  for(let i=0;i<offset;i++)grid.append(node('span'));
  for(let d=1;d<=len;d++){
   const k=month+'-'+pad(d),n=byDay.get(k)?.length||0;
   const b=node('button',String(d)+(n?' · '+n+'건':''));b.type='button';b.dataset.marketDay=k;
   b.setAttribute('aria-label',k+' 예정 발표 '+n+'건');
   if(n)b.dataset.hasEvents='true';
   b.onclick=()=>{chosen=k;showDay();};grid.append(b);
  }
  showDay();
 }
 function shift(n){
  const [y,m]=month.split('-').map(Number),dt=new Date(Date.UTC(y,m-1+n,1)), k=dt.toISOString().slice(0,7);
  month=k;chosen=[...byDay.keys()].find(x=>x.startsWith(k))||k+'-01';render();
 }
 prev.onclick=()=>shift(-1);next.onclick=()=>shift(1);today.onclick=()=>{chosen=key(now);month=chosen.slice(0,7);render();};render();
};
})();
