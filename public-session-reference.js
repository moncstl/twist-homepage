(() => {
  'use strict';
  const markets = {
    KR: {zone:'Asia/Seoul',closed:new Set(['2026-12-25','2026-12-31'])},
    US: {zone:'America/New_York',closed:new Set(['2026-12-25'])}
  };
  const min='2026-12-01',max='2026-12-31';
  const dateAt=(now,timeZone)=>{
    const a=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone}).formatToParts(now);
    const values=Object.fromEntries(a.map(x=>[x.type,x.value]));
    return [values.year,values.month,values.day].join('-');
  };
  const utc=d=>new Date(d+'T00:00:00Z');
  const previous=d=>new Date(utc(d).getTime()-86400000).toISOString().slice(0,10);
  const weekend=d=>[0,6].includes(utc(d).getUTCDay());
  function prior(now){
    const dates=[];
    for(const m of Object.values(markets)){
      let d=dateAt(now,m.zone);
      if(d<=min||d>max)return null;
      d=previous(d);
      while(weekend(d)||m.closed.has(d))d=previous(d);
      if(d<min)return null;
      dates.push(d);
    }
    let common=dates.sort()[0];
    while(weekend(common)||Object.values(markets).some(m=>m.closed.has(common)))common=previous(common);
    return common>=min?common:null;
  }
  const iso=value=>{
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
    const d=utc(value);
    return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value?value:null;
  };
  function render(meta,now=new Date()) {
    const banner=document.getElementById('public-session-reference');
    if(!banner)return;
    const actual=iso(meta?.market_date);
    const expected=prior(now);
    const status=!actual||!expected?'기준일 확인 필요':actual<expected?'데이터 갱신 필요':actual===expected?'기준일 일치':'기준일 이후 별도 관측';
    banner.querySelector('[data-expected]').textContent=expected??'달력 확인 필요';
    banner.querySelector('[data-actual]').textContent=actual??'확인 불가';
    banner.querySelector('[data-context-status]').textContent=status;
    banner.dataset.status=(!actual||!expected)?'unverified':actual<expected?'stale':actual===expected?'matched':'newer';
    banner.hidden=false;
  }
  window.V3SessionReference={prior,render};
  if (document.getElementById('public-session-reference')?.hasAttribute?.('data-standalone')) {
    fetch(new URL('data/core.json', document.baseURI),{credentials:'omit',redirect:'error'})
      .then(response=>{if(!response.ok)throw Error('reference unavailable');return response.json()})
      .then(core=>render(core.meta),()=>render(null));
  }
})();
