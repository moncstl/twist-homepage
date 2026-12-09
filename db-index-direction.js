(()=>{
'use strict';
const title={KOSPI:'코스피',KOSDAQ:'코스닥'},glyph={상승:'▲',하락:'▼',보합:'━'},iso=/^\d{4}-\d{2}-\d{2}$/;
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;return n;};
let pending;
const read=()=>pending??=(fetch('data/index-direction.json',{cache:'no-cache',credentials:'omit'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(x=>{
 const o=x.market_days,valid=a=>Array.isArray(a)&&a.length===10&&a.every((v,i)=>Array.isArray(v)&&v.length===2&&iso.test(v[0])&&Object.hasOwn(glyph,v[1])&&(!i||a[i-1][0]<v[0]));
 if(x.schema!=='index_direction/v1'||!valid(o?.KOSPI)||!valid(o?.KOSDAQ)||!o.KOSPI.every((v,i)=>v[0]===o.KOSDAQ[i][0]))throw Error();
 return o;
}));
window.V3MountIndexDirection=host=>{
 if(!host||host.dataset.indexMounted)return;
 host.dataset.indexMounted='yes';
 read().then(o=>{
  const last=o.KOSPI.at(-1)[0];
  host.replaceChildren(el('h3','코스피·코스닥 · 최근 10거래일 등락 방향'),el('p','확정 일봉 기준 '+last+' · ▲ 상승 / ▼ 하락 / ━ 보합 · 지수 포인트는 표시하지 않습니다.','db-index-note'));
  for(const key of ['KOSPI','KOSDAQ']){
   const row=el('section',null,'db-index-row');row.append(el('strong',title[key]));
   const ol=el('ol');
   for(const [d,k] of o[key]){
    const li=el('li',null,k==='상승'?'up':k==='하락'?'down':'flat'),t=el('time',d.slice(5).replace('-','/')),a=el('b',glyph[k]);t.dateTime=d;a.setAttribute('aria-label',k);li.title=d+' '+k;li.append(a,t);ol.append(li);
   }
   row.append(ol);host.append(row);
  }
  host.dataset.indexAsOf=last;
 }).catch(()=>host.replaceChildren(el('p','확인된 지수 자료를 표시할 수 없습니다. 위젯으로 대체하지 않습니다.')));
};
document.querySelectorAll('[data-public-db-index]').forEach(window.V3MountIndexDirection);
})();
