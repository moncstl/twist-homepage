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
  load().catch(()=>{status.textContent='현재 일정 자료를 확인할 수 없습니다. BEA 공식 일정을 이용하세요.';});
})();
