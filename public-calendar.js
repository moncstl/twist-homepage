(() => {
  'use strict';
  const panel=document.querySelector('#public-us-calendar'), out=panel.querySelector('ul'), status=panel.querySelector('p');
  const official='https://www.bea.gov/news/schedule';
  const format=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  async function load(){
    const response=await fetch('data/us-economic-calendar.json',{cache:'no-cache'});
    if(!response.ok) throw Error('calendar unavailable');
    const d=await response.json();
    if(d.schema!=='studio_us_economic_calendar/v1'||d.scope!=='partial_us_bea_only'||!Array.isArray(d.items)||d.items.length>100)throw Error('calendar schema');
    const fetched=Date.parse(d.retrieved_at_utc), now=Date.now();
    if(!Number.isFinite(fetched)||fetched>now+300000)throw Error('retrieval time');
    const events=d.items.filter(item=>item?.source==='BEA'&&item.url===official&&typeof item.title==='string'&&item.title.length<=220&&Number.isFinite(Date.parse(item.scheduled_at_utc)));
    events.sort((a,b)=>Date.parse(a.scheduled_at_utc)-Date.parse(b.scheduled_at_utc));
    const upcoming=events.filter(item=>Date.parse(item.scheduled_at_utc)>=now&&item.status==='upcoming');
    status.textContent='BEA 공식 발표 예정 · 한국시간(KST) · 최종 확인 '+format.format(fetched)+(now-fetched>48*3600000?' · 갱신 지연':'');
    for(const event of upcoming){
      const row=document.createElement('li'), time=document.createElement('time'), link=document.createElement('a');
      time.dateTime=event.scheduled_at_utc;time.textContent=format.format(Date.parse(event.scheduled_at_utc));
      link.href=official;link.textContent=event.title;
      row.append(time,' · ',link);out.append(row);
    }
    const seconds=ms=>new Date(ms).toISOString().replace(/\.\d{3}Z$/,'Z');
    window.V3OfficialCalendar={status:upcoming.length?'upcoming':'no_upcoming',
      retrieved:seconds(fetched),nextAt:upcoming.length?seconds(Date.parse(upcoming[0].scheduled_at_utc)):null,nextTitle:upcoming[0]?.title||''};
    document.dispatchEvent(new Event('v3:context'));
    if(!upcoming.length)status.textContent+=' · 이 파일에 남은 예정 항목이 없습니다. 공식 일정을 확인하세요.';
  }
  async function loadEmploymentReview(){
    const box=document.querySelector('#public-us-employment-review');
    if(!box)return;
    const response=await fetch('data/market-analysis.json',{cache:'no-cache'});
    if(!response.ok)return;
    const data=await response.json(), item=data.sections?.macro?.US;
    if(data.schema!=='market_analysis_public/v1'||item?.state!=='reviewed_current'
      ||item.as_of!==data.market_sessions?.US||!/^\d{4}-\d\d-\d\d$/.test(item.as_of)
      ||item.fields?.release_theme!=='employment'||item.fields?.release_state!=='published'
      ||item.field_sources?.release_theme?.join(',')!=='bls'
      ||item.field_sources?.release_state?.join(',')!=='bls')return;
    const day=new Date(item.as_of+'T12:00:00Z');
    if(!Number.isFinite(day.valueOf())||day.toISOString().slice(0,10)!==item.as_of||day>Date.now())return;
    const time=document.createElement('time'), link=document.createElement('a');
    time.dateTime=item.as_of;
    time.textContent=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric'}).format(day);
    const parts=item.as_of.split('-');
    link.href='https://www.bls.gov/news.release/archives/empsit_'+parts[1]+parts[2]+parts[0]+'.htm';
    link.textContent='미 노동통계국 원문';
    box.replaceChildren('분석에 반영한 미국 고용 발표 기준일: ',time,' · ',link);
    box.hidden=false;
  }
  loadEmploymentReview().catch(()=>{});
  load().catch(()=>{status.textContent='현재 일정 자료를 확인할 수 없습니다. BEA 공식 일정을 이용하세요.';});
})();
