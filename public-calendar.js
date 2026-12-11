(() => {
  'use strict';
  const panel=document.querySelector('#public-us-calendar'), out=panel.querySelector('ul'), status=panel.querySelector('p');
  const feeds=[
    {
      source:'Fed', file:'data/us-economic-calendar-fed.json', scope:'partial_us_fed_fomc_only',
      officialUrl:url=>url==='https://www.federalreserve.gov/newsevents/2026-december.htm'
    },
    {
      source:'BEA', file:'data/us-economic-calendar.json', scope:'partial_us_bea_only',
      officialUrl:url=>url==='https://www.bea.gov/news/schedule'
    },
    {
      source:'BLS', file:'data/us-economic-calendar-bls.json', scope:'partial_us_bls_only',
      officialUrl:url=>{
        if(typeof url!=='string'||!url.startsWith('https://www.bls.gov/')||/[\s\\]/.test(url))return false;
        return new URL(url).origin==='https://www.bls.gov';
      }
    }
  ];
  const format=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function exactUtc(value){
    if(typeof value!=='string')return NaN;
    const parts=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(?:Z|\+00:00)$/.exec(value);
    if(!parts||parts[0]!==value)return NaN;
    const normalized=parts[1]+'.'+(parts[2]||'').padEnd(3,'0').slice(0,3)+'Z';
    const timestamp=Date.parse(normalized);
    return Number.isFinite(timestamp)&&new Date(timestamp).toISOString()===normalized?timestamp:NaN;
  }
  async function loadFeed(feed){
    const response=await fetch(feed.file,{cache:'no-cache'});
    if(!response.ok)throw Error('calendar unavailable');
    const d=await response.json();
    if(d.schema!=='studio_us_economic_calendar/v1'||d.scope!==feed.scope||!Array.isArray(d.items)||d.items.length>100)throw Error('calendar schema');
    const retrieved=exactUtc(d.retrieved_at_utc);
    if(!Number.isFinite(retrieved)||retrieved>Date.now()+300000)throw Error('retrieval time');
    const events=[];
    for(const item of d.items){
      if(item?.source!==feed.source||item.status!=='upcoming'||typeof item.title!=='string'
        ||item.title.length>220||!feed.officialUrl(item.url))continue;
      const timestamp=exactUtc(item.scheduled_at_utc);
      if(Number.isFinite(timestamp))events.push({item,timestamp,retrieved});
    }
    return {retrieved,events};
  }
  async function load(){
    const results=await Promise.allSettled(feeds.map(loadFeed));
    const now=Date.now(), upcoming=[];
    let latest=-Infinity;
    status.textContent=results.map((result,index)=>{
      const {source}=feeds[index];
      if(result.status==='rejected')return source+' 일정 자료를 확인할 수 없습니다. 공식 일정을 이용하세요.';
      const {retrieved,events}=result.value;
      latest=Math.max(latest,retrieved);
      const remaining=events.filter(event=>event.timestamp>=now);
      upcoming.push(...remaining);
      return source+' 공식 발표 예정 · 한국시간(KST) · 최종 확인 '+format.format(retrieved)
        +(now-retrieved>48*3600000?' · 갱신 지연':'')
        +(remaining.length?'':' · 이 파일에 남은 예정 항목이 없습니다. 공식 일정을 확인하세요.');
    }).join(' / ');
    const summary=document.querySelector('#home-next-release');
    if(!Number.isFinite(latest)){if(summary)summary.textContent='검증된 발표 일정을 가져오지 못했습니다. 공식 일정표를 확인하세요.';return;}
    upcoming.sort((a,b)=>a.timestamp-b.timestamp);
    window.RadarPublicCalendarGrid?.(panel,upcoming,now);
    for(const {item,timestamp} of upcoming){
      const row=document.createElement('li'), time=document.createElement('time'), link=document.createElement('a');
      time.dateTime=item.scheduled_at_utc;time.textContent=format.format(timestamp);
      link.href=item.url;link.textContent=item.source+' · '+item.title;
      row.append(time,' · ',link);out.append(row);
    }
    const seconds=ms=>new Date(ms).toISOString().replace(/\.\d{3}Z$/,'Z');
    const next=upcoming[0];
    const kst=ms=>new Date(ms+9*3600000).toISOString().slice(0,16).replace('T',' ');
    if(summary){
      const verified=next?.retrieved??latest;
      summary.textContent=next?next.item.title+' · '+kst(next.timestamp)+' KST 예정 · '+kst(verified)+' KST 확인':'확인된 예정 발표 없음 · '+kst(verified)+' KST 확인';
    }
    window.V3OfficialCalendar={status:next?'upcoming':'no_upcoming',
      retrieved:seconds(next?next.retrieved:latest),nextAt:next?seconds(next.timestamp):null,nextTitle:next?.item.title||'',nextSource:next?.item.source||''};
    document.dispatchEvent(new Event('v3:context'));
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
  load();
})();
