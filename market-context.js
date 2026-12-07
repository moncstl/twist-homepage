(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  const mount=()=>{
    const el=document.getElementById('market-context');
    if(el)api.mount(el,root.__MR?.DATA||{},root.RadarLocale?.language==='en',document);
    const home=document.getElementById('v3-market-context');
    if(home)api.mount(home,root.V3Core||{},false,document,{home:true,calendar:root.V3OfficialCalendar});
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
  document.addEventListener('mr:data',mount);
  document.addEventListener('v3:context',mount);
})(typeof window==='undefined'?globalThis:window,function(){
 'use strict';
 const records=[
   ['calendar','경제 일정','Economic calendar','#view/market/calendar',d=>[null,d.calendar?.as_of]],
   ['relay','글로벌 릴레이','Global relay','#view/market/global',d=>[d.relay?.market_date,d.relay?.generated_at]],
   ['flow','국내 수급','Domestic flows','#view/explore/flow',d=>[d.flow?.as_of,d.flow?.generated_at]],
   ['sectors','업종 자금이동','Sector flows','#view/market/sectors',d=>[d.sectors?.as_of,null]]
 ];
 function day(s){
   if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
   const t=Date.parse(s+'T00:00:00Z');
   return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===s?s:null;
 }
 function stamp(s){
   if(typeof s!=='string')return null;
   const a=/^(\d{4}-\d{2}-\d{2})(?:\([월화수목금토일]\))?[ T]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?(?: (KST|UTC)|(Z|[+-](?:0\d|1[0-4]):[0-5]\d))?$/.exec(s);
   if(!a||!day(a[1]))return null;
   const clock=a[1]+'T'+a[2]+':'+a[3]+':'+(a[4]||'00');
   const offset=a[6]||(a[5]==='KST'?'+09:00':a[5]==='UTC'?'Z':null);
   if(!offset)return {original:s,kst:null,utc:null};
   const t=Date.parse(clock+offset);if(!Number.isFinite(t))return null;
   const iso=n=>new Date(n).toISOString().slice(0,19).replace('T',' ');
   return {original:s,kst:iso(t+9*3600000),utc:iso(t)};
 }
 function calendarSummary(summary,now=Date.now()){
   if(!summary||!['upcoming','no_upcoming'].includes(summary.status))return null;
   const retrieval=stamp(summary.retrieved);
   if(!retrieval?.utc)return null;
   const ts=Date.parse(retrieval.utc.replace(' ','T')+'Z');
   if(ts>now+300000)return null;
   const next=summary.status==='upcoming'?stamp(summary.nextAt):null;
   if(summary.status==='upcoming'&&(!next?.utc||Date.parse(next.utc.replace(' ','T')+'Z')<now))return null;
   const title=typeof summary.nextTitle==='string'&&summary.nextTitle.length<=220?summary.nextTitle:'';
   return {retrieval,next,title,stale:now-ts>48*3600000};
 }
 function model(data){
   const rows=records.map(([id,ko,en,href,read])=>{const [date,time]=read(data||{});
     return {id,ko,en,href,date:day(date),time:stamp(time)};});
   const days=rows.slice(1).map(r=>r.date);
   const known=new Set(days.filter(Boolean));
   const status=known.size>1?'different_days':days.some(d=>!d)?'unknown_days':'same_day_only';
   return {rows,status};
 }
 function mount(el,data,en,doc,opts={}){
   const t=(ko,eng)=>en?eng:ko;const make=(tag,value)=>{const n=doc.createElement(tag);n.textContent=value;return n;};
   const m=model(data);
   const c=opts.home?calendarSummary(opts.calendar,opts.now):null;
   const formatTime=x=>x.kst+' KST / '+x.utc+' UTC';
   const title=make('h3',t('시장 데이터 기준 대조','Market snapshot timing'));title.id=opts.home?'v3-market-context-title':'market-context-title';
   const message=make('p',m.status==='different_days'?
      t('기준 거래일이 달라 한 시장 흐름으로 해석하지 않습니다.','Trading dates differ. These snapshots are not combined into a single interpretation.') :
      m.status==='unknown_days'?
      t('기준 거래일이 확인되지 않은 데이터가 있어 통합 해석을 보류합니다.','Some trading dates are unverified. A combined interpretation is withheld.') :
      t('거래일 표기는 일치합니다. 동일 세션·원천·지연 여부는 확인되지 않아 통합 해석에 쓰지 않습니다.','Reported trading dates match, but session, upstream provenance and latency are unverified. No combined interpretation is made.'));
   message.className='market-context-status';
   const note=make('p',t('이 사이트의 공개 스냅샷입니다. 생성 시각은 거래 시각이나 최초 발표 시각이 아닙니다. 원천 공급자·지연은 스냅샷에 기록되지 않았습니다.','These are this site’s public snapshots. Generation is not trading time or first publication. The snapshots do not specify upstream providers or latency.'));
   note.className='market-context-source';
   const list=make('ul','');list.className='market-context-grid';
   for(const r of m.rows){
     const li=make('li','');li.dataset.marketContextSource=r.id;
     const a=make('a',en?r.en:r.ko);
     a.href=opts.home?(r.id==='calendar'?'#public-us-calendar':'market-detail.html'+r.href):r.href;
     if(opts.home&&r.id==='calendar'){
       const calendarAgency=({BLS:'BLS',Fed:'미 연준',BEA:'BEA'})[opts.calendar?.nextSource]||'BEA';
       const basis=make('p','미국 '+calendarAgency+' 공식 일정 · 예정 시각은 최초 발표 시각이나 거래 시각이 아닙니다.');
       const times=make('p',c?'수집 시각: '+formatTime(c.retrieval)+(c.stale?' · 갱신 지연':''):'수집 시각 미확인');
       li.append(a,basis,times);
       if(c?.next&&!c.stale)li.append(make('p','다음 예정: '+(c.title?c.title+' · ':'')+formatTime(c.next)));
       list.append(li);continue;
     }
     const basis=make('p',r.id==='calendar'?
      t('거래일 비교 대상 아님','Not a trading-date reference'):
      t('기준 거래일: ','Reported trading date: ')+(r.date||t('미확인','unverified')));
     const times=make('p',t('스냅샷 시각: ','Snapshot time: ')+(r.time?
       r.time.kst?r.time.kst+' KST / '+r.time.utc+' UTC':r.time.original+' · '+t('시간대 미기록','timezone not specified'):
       t('미기록','not specified')));
     li.append(a,basis,times);list.append(li);
   }
   el.dataset.marketContextState=m.status;
   el.replaceChildren(title,message,note,list);
   el.hidden=false;
 }
 return {day,stamp,model,mount,calendarSummary};
});
