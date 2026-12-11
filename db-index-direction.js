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
  const heading=el('header',null,'db-index-heading'),t=el('time',last+' 기준');t.dateTime=last;heading.append(el('h3','코스피·코스닥 · 최근 10거래일 등락 방향'),t);
  host.replaceChildren(heading,el('p','▲ 상승 / ▼ 하락 / ━ 보합 · 지수 포인트는 표시하지 않습니다.','db-index-note'));
  for(const key of ['KOSPI','KOSDAQ']){
   const row=el('section',null,'db-index-row');row.append(el('strong',title[key]));
   const bar=el('div',null,'db-index-stack'),labels=el('p',null,'db-index-labels');
   bar.setAttribute('aria-hidden','true');
   for(const name of ['상승','하락','보합']){const count=o[key].filter(r=>r[1]===name).length, proportion=count*10; const kind=name==='상승'?'up':name==='하락'?'down':'flat';const cell=el('span',proportion?proportion+'%':'',kind);cell.style.flexBasis=proportion+'%';bar.append(cell); labels.append(el('span',name+' '+proportion+'%',kind));}
   const ol=el('ol');
   for(const [d,k] of o[key]){
    const li=el('li',null,k==='상승'?'up':k==='하락'?'down':'flat'),t=el('time',d.slice(5).replace('-','/')),a=el('b',glyph[k]);t.dateTime=d;a.setAttribute('aria-label',k);li.title=d+' '+k;li.append(a,t);ol.append(li);
   }
   row.append(bar,labels,ol);host.append(row);
  }
  host.dataset.indexAsOf=last;
 }).catch(()=>host.replaceChildren(el('p','확인된 지수 자료를 표시할 수 없습니다. 위젯으로 대체하지 않습니다.')));
};
document.querySelectorAll('[data-public-db-index]').forEach(window.V3MountIndexDirection);
})();
