(() => {
  'use strict';
  const panel=document.getElementById('public-collection-status');
  if (!panel) return;
  const el=(attr)=>panel.querySelector(attr);
  const day=(value)=>{
    if (typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const parsed=Date.parse(value+'T00:00:00Z');
    return Number.isFinite(parsed)&&new Date(parsed).toISOString().slice(0,10)===value?value:null;
  };
  (async()=>{
    try {
      const response=await fetch(new URL('data/collection-status.json',document.baseURI),{cache:'no-store',credentials:'omit',redirect:'error'});
      if (!response.ok) throw Error('status unavailable');
      const data=await response.json();
      const stamp=data?.checked_quarter_hour_kst;
      const when=typeof stamp==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+09:00$/.test(stamp)?Date.parse(stamp):NaN;
      if (data?.version!==1 || !Number.isFinite(when) || when>Date.now()+60000) throw Error('status invalid');
      el('[data-krx]').textContent=day(data.krx_latest_complete_category_date)??'미확인';
      el('[data-us]').textContent=day(data.us_latest_observed_reference_date)??'미확인';
      const formatted=new Intl.DateTimeFormat('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Seoul'}).format(when);
      el('[data-sync]').textContent=' · '+formatted+' KST 확인 · 분석 기준일과 별도';
    } catch {
      el('[data-krx]').textContent='미확인';
      el('[data-us]').textContent='미확인';
      el('[data-sync]').textContent=' · 수집 상태를 가져오지 못했습니다.';
    }
  })();
})();
