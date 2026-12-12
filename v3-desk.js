/* V3 trading desk, connected to the existing public site snapshot and routes. */
(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const root = $('#tradeDesk');
  if (!root) return;
  let d;
  try { d = JSON.parse($('#site-data').textContent); } catch (_) { return; }
  const fmt = new Intl.NumberFormat('ko-KR', {maximumFractionDigits: 2});
  const n = x => typeof x === 'number' && Number.isFinite(x) ? fmt.format(x) : '—';
  const signed = x => typeof x === 'number' && Number.isFinite(x) ? (x > 0 ? '+' : '') + n(x) : '—';
  const pct = x => signed(x) + (typeof x === 'number' ? '%' : '');
  const tone = x => x > 0 ? 'up' : x < 0 ? 'down' : '';
  const el = (type, cls, text) => {
    const item = document.createElement(type);
    if (cls) item.className = cls;
    if (text != null) item.textContent = String(text);
    return item;
  };
  const link = (url, text) => { const a = el('a','td-link',text); a.setAttribute('href',url); return a; };
  const panel = (index, title, route, meta) => {
    const p = el('section','td-panel td-' + index);
    const head = el('header','td-head');
    const h = el('h2');
    h.append(el('small','td-index',index),title);
    head.append(h);
    if (route) head.append(link(route,'자세히 →'));
    p.append(head);
    if (meta) p.append(el('p','td-meta',meta));
    root.append(p);
    return p;
  };
  const row = (p,title,detail,value,cls,route) => {
    const r = el('div','td-row'), left = el('div');
    if (route) left.append(link(route,title)); else left.append(el('strong','',title));
    if (detail) left.append(el('small','td-meta',detail));
    r.append(left);
    if (value != null) r.append(el('b','td-num ' + (cls || ''),value));
    p.append(r);
    return r;
  };
  const empty = (p,text='공개 스냅샷에 확인된 자료가 없습니다.') => p.append(el('p','td-meta',text));
  const dialog = el('dialog','td-dialog');
  const dialogHead = el('header','td-head'), dialogTitle = el('h2'), dialogBody = el('div');
  dialogTitle.id='td-dialog-title'; dialog.setAttribute('aria-labelledby',dialogTitle.id);
  const close = el('button','btn','닫기'); close.type='button';
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target === dialog)dialog.close();});
  dialog.addEventListener('click',e=>{if(e.target instanceof Element && e.target.closest('a[href]')) dialog.close();});
  dialogHead.append(dialogTitle,close); dialog.append(dialogHead,dialogBody); document.body.append(dialog);
  const showSheet = (title, render) => {
    dialogTitle.textContent=title; dialogBody.replaceChildren(); render(dialogBody);
    if (!dialog.open) dialog.showModal();
  };
  const adopt = (p, s) => { const node = $(s); if (node) p.append(node); };
  const tabs = (p, tabs, paint) => {
    const bar = el('div','td-tabs'), body = el('div','td-tab-body');
    const select = i => {
      Array.from(bar.children).forEach((x,j) => x.setAttribute('aria-pressed',String(i === j)));
      body.replaceChildren(); paint(body,tabs[i][1]);
    };
    tabs.forEach(([label],i) => {
      const b = el('button','',label); b.type='button';
      b.addEventListener('click',() => select(i)); bar.append(b);
    });
    p.append(bar,body); select(0);
  };
  const flow = d.flow || {}, score = d.scorecard || {}, ls = d.longshort || {};
  const market = '#view/market/global', calendar = '#view/market/calendar';
  const stock = '#view/explore/picks', verify = '#view/verify/scorecard';
  const i = panel('01','지수 흐름','#detail/index/KOSPI');
  adopt(i,'#v3Compare');
  const chart = $('#v3Compare',i);
  if (chart) {
    const outcomes = new Map((d.calendar?.history || []).map(x=>[x.iso,x]));
    const verdict = el('p','td-meta td-verdict'); const day=$('[data-compare-date]',chart);
    const comparison = () => {
      const isKospi = $('[data-compare-index="KOSPI"]',chart)?.getAttribute('aria-pressed') === 'true';
      const item = isKospi && outcomes.get(day?.dateTime);
      verdict.textContent = item?.verdict ? '당일 기록 · '+item.verdict : '선택 날짜의 확인된 콜·풋 판정 없음';
    };
    if (day) new MutationObserver(comparison).observe(day,{attributes:true,childList:true,subtree:true});
    chart.querySelectorAll('[data-compare-index]').forEach(x=>x.addEventListener('click',comparison));
    chart.append(verdict); comparison();
    const b=el('button','td-save-event','비교 기준 숨기기'); b.type='button'; b.setAttribute('aria-pressed','true');
    const side=$('.v3-compare-base',chart);
    if (side) {
      b.addEventListener('click',()=>{side.hidden=!side.hidden; chart.classList.toggle('td-no-rail',side.hidden); b.setAttribute('aria-pressed',String(!side.hidden)); b.textContent=side.hidden?'비교 기준 보기':'비교 기준 숨기기';});
      $('.v3-compare-head',chart)?.append(b);
    }
  }
  const dir = panel('02','매크로 방향',market,ls.as_of);
  adopt(dir,'#top .gauge');
  const risk = panel('03','위험 지표',market);
  adopt(risk,'#top .l1-risk');
  const vx = (d.market?.cards || []).find(x => x.key === 'VIX'), wh = d.whale || {}, liq=d.extra?.liquidity;
  [
    ['VIX 변동성',vx?.as_of,vx?.value,''],
    ['미 하이일드 스프레드',wh.credit?.as_of,wh.credit?.oas,'%'],
    ['국내 신용융자 · 5거래일 변화',liq?.date,liq?.credit_5d,'억 원'],
    ['풋·콜 비율',wh.pcr?.as_of,wh.pcr?.value,''],
    ['글로벌 순유동성 · 4주 변화',wh.net?.as_of,wh.net?.chg4w,'십억 달러']
  ].forEach(([title,at,value,unit])=>{
    if (Number.isFinite(value)) { row(risk,title,at,n(value)+(unit?' '+unit:''),'',market); return; }
    /* #7: 빈 값은 '—'만 두지 않고 왜 비었는지·언제 것인지를 함께 남긴다 */
    const reason = (vx && vx.state === '외부 위젯' && title.indexOf('VIX') === 0)
      ? '외부 위젯 미연결 — 마지막 값 확인 불가'
      : (at ? '기준 ' + at + ' · 값 미제공' : '공개 스냅샷에 값 없음');
    row(risk,title,reason,'—','',market);
  });
  const breadth = (d.internals?.markets || []).filter(m => m.market === 'KOSPI').at(-1);
  if (breadth) row(risk,'코스피 상승 종목 비율',breadth.date,pct(breadth.up_ratio),'',market);
  const f = panel('04','투자자별 순매수','#view/explore/flow',flow.as_of && flow.as_of + ' · 억 원');
  tabs(f,[['코스피','KOSPI'],['코스닥','KOSDAQ']],(p,key) => {
    const a = (flow.markets || []).find(x => x.market === key);
    if (!a) return empty(p);
    [['외국인','f_net'],['기관','i_net'],['개인','p_net'],['외국인·기관 합계','pair']].forEach(([label,k]) => row(p,label,null,signed(a[k]),tone(a[k])));
  });
  const events = panel('05','다음 변수 · 경제 일정',calendar);
  const eventKey = x => [x.announce_at || x.date,x.name].join('|');
  const savedKey = 'radar.v3.saved-market-events';
  let saved = [];
  try { const value = JSON.parse(localStorage.getItem(savedKey) || '[]'); if (Array.isArray(value)) saved = value; } catch (_) {}
  const eventBoard = el('section','td-event-board');
  eventBoard.append(el('h2','','내 일정'),el('p','td-meta','이 브라우저에만 저장됩니다.'));
  const eventList = el('div');
  eventBoard.append(eventList);
  $('#watch > .wrap')?.prepend(eventBoard);
  const sourceSchedule = (d.schedule || []).filter(x => x && x.name && (x.announce_at || x.date));
  const kstDay = () => new Intl.DateTimeFormat('fr-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Seoul'}).format(new Date());
  const upcoming = sourceSchedule.filter(x => x.announce_at ? Date.parse(x.announce_at) >= Date.now() : x.date >= kstDay())
    .sort((a,b) => String(a.announce_at || a.date).localeCompare(String(b.announce_at || b.date)));
  const renderSaved = () => {
    eventList.replaceChildren();
    if (!saved.length) return empty(eventList,'담아 둔 시장 일정이 없습니다.');
    saved.forEach(x => {
      if (!x || typeof x !== 'object' || !x.name) return;
      const r = row(eventList,x.name,x.when,null,'',calendar);
      const b = el('button','btn','삭제'); b.type = 'button';
      b.addEventListener('click',() => toggleEvent(x)); r.append(b);
    });
  };
  function toggleEvent(x) {
    const has = saved.some(r => r?.key === x.key);
    saved = has ? saved.filter(r => r?.key !== x.key) : [...saved,x];
    try { localStorage.setItem(savedKey,JSON.stringify(saved)); } catch (_) {}
    renderSaved();
    events.querySelectorAll('button[data-save-event]').forEach(b => {
      const active = saved.some(r => r?.key === b.dataset.saveEvent);
      b.setAttribute('aria-pressed',String(active));
      b.textContent = active ? '✓ 담음' : '+ 담기';
    });
  }
  if (!upcoming.length) empty(events,'현재 스냅샷에 다음 발표가 없습니다. 전체 일정에서 기존 기록을 볼 수 있습니다.');
  upcoming.slice(0,7).forEach(x => {
    const when = x.announce_at ? x.announce_label || x.announce_at : x.date + ' · 시각 미확인';
    const r = row(events,x.name,when,x.forecast == null ? null : String(x.forecast),'',calendar);
    const key = eventKey(x), active = saved.some(s => s?.key === key);
    const b = el('button','td-save-event',active ? '✓ 담음' : '+ 담기');
    b.type='button'; b.dataset.saveEvent=key; b.setAttribute('aria-pressed',String(active));
    b.addEventListener('click',() => toggleEvent({key,name:x.name,when})); r.append(b);
  });
  renderSaved();
  const nextDated = upcoming.find(x => x.announce_at);
  if (nextDated) {
    const counter = el('p','td-meta td-countdown'); events.prepend(counter);
    const until = Date.parse(nextDated.announce_at);
    const update = () => {
      const left = Math.ceil((until-Date.now())/1000);
      if (left <= 0) { counter.textContent='발표 예정 시각 경과 · 실제 발표 확인 필요'; return; }
      const day = Math.floor(left/86400), hr = Math.floor(left%86400/3600), min = Math.floor(left%3600/60);
      counter.textContent=nextDated.name+' · '+(day?day+'일 ':'')+hr+'시간 '+min+'분 '+left%60+'초 남음';
    };
    update(); setInterval(()=>{if(!document.hidden)update();},1000);
  }
  const picks = panel('06','관찰 종목 TOP 5',stock,'공개 관찰 계획 · 매수 권유 아님');
  const board = d.board || d;
  const list = Array.isArray(board.picks) ? board.picks : [];
  let topItems = [], sortBy = 'rank';
  const sort = el('div','td-tabs');
  [['순위','rank'],['점수','score'],['손익비','rr'],['등락','chg']].forEach(([label,key])=>{
    const b=el('button','',label); b.type='button'; b.dataset.sort=key;
    b.setAttribute('aria-pressed',String(key===sortBy));
    b.addEventListener('click',()=>{sortBy=key; [...sort.children].forEach(x=>x.setAttribute('aria-pressed',String(x===b))); paintPicks(topItems);});
    sort.append(b);
  });
  picks.append(sort);
  function paintPicks(items) {
    topItems = items;
    const ordered = [...items].sort((a,b)=>sortBy==='rank'?Number(a.rank)-Number(b.rank):(Number(b[sortBy])||0)-(Number(a[sortBy])||0));
    /* #3: 같은 숫자는 같은 원본(board.json)·같은 이름으로. 계획 손익비는 산출일을 이름에 붙인다. */
    const pickBasis = (() => { const raw = (items[0] && (items[0].run_at || items[0].basis)) || d.picks_meta?.as_of || ''; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(raw)); return m ? (+m[2]) + '/' + (+m[3]) : ''; })();
    const hasPrice = items.some(x => Number.isFinite(Number(x.price)) && Number(x.price) > 0);
    const table = $('table',picks) || el('table','td-table');
    const head=el('thead'), tr=el('tr');
    ['순위','종목','현재가 · 등락','가격 위치','관찰가 1','관찰가 2','목표','무효','계획 손익비' + (pickBasis ? '(' + pickBasis + ')' : ''),'관심'].forEach(k => {
      const th=el('th','',k); th.scope='col'; tr.append(th);
    });
    if (!hasPrice) {
      /* #7: 열 전체가 빈 표 컬럼(현재가·가격 위치)은 숨긴다 */
      [tr.children[2],tr.children[3]].forEach(x=>{ x.hidden = true; x.classList.add('td-empty-col'); });
    } else {
      [tr.children[2],tr.children[3]].forEach(x=>x.classList.add('td-desktop-only'));
    }
    head.append(tr);
    const body=el('tbody');
    ordered.forEach(x => {
      const code = String(x.ticker || x.code || '');
      if (!/^[A-Z0-9]{6}$/i.test(code)) return;
      const r=el('tr');
      r.append(el('td','td-num',n(Number(x.rank))));
      const a=el('td'); a.append(link('#detail/stock/'+code,x.name || code),el('small','td-meta',x.sector)); r.append(a);
      const current=el('td','td-num td-desktop-only');
      current.append(el('b','',n(x.price)),el('small','td-meta '+tone(x.chg),pct(x.chg)));
      if (!hasPrice) { current.hidden = true; current.classList.add('td-empty-col'); }
      const visual=el('td','td-desktop-only td-plan-visual');
      const lo=Number(x.stop), hi=Number(x.target), px=Number(x.price), e1=Number(x.entry1),e2=Number(x.entry2);
      if ([lo,hi,px,e1,e2].every(x=>Number.isFinite(x)&&x>0) && hi>lo) {
        const width=v=>Math.max(0,Math.min(100,100*(v-lo)/(hi-lo)));
        const bar=el('div','td-range'), entry=el('i'), now=el('b');
        bar.setAttribute('role','img');bar.setAttribute('aria-label','무효 '+n(lo)+' · 관찰 '+n(e1)+' / '+n(e2)+' · 목표 '+n(hi)+' · 스냅샷 '+n(px));
        entry.style.left=Math.min(width(e1),width(e2))+'%';entry.style.width=Math.abs(width(e1)-width(e2))+'%';
        now.style.left=width(px)+'%';bar.append(entry,now);visual.append(bar);
        const rr=px>lo&&px<hi?(hi-px)/(px-lo):null;
        visual.append(el('small','td-meta','현재가 기준 손익비 '+n(rr)));
      }else visual.append(el('small','td-meta','가격 구간 미확인'));
      if (!hasPrice) { visual.hidden = true; visual.classList.add('td-empty-col'); }
      r.append(current,visual);
      [x.entry1,x.entry2,x.target,x.stop,x.rr].forEach((v,i) => { const cell=el('td','td-num',n(v == null || v === '' ? null : Number(v))); cell.dataset.label=['관찰가 1','관찰가 2','목표','무효','손익비'][i]; r.append(cell); });
      const action=el('td'), b=el('button','','☆ 관심 등록');
      b.type='button'; b.dataset.watch=code; b.dataset.name=x.name || code;
      const mark = Array.from(document.querySelectorAll('[data-watch]')).find(y => y !== b && y.dataset.watch === code);
      const on = mark?.getAttribute('aria-pressed') === 'true';
      b.setAttribute('aria-pressed',String(on)); if(on) b.textContent='★ 관심 등록됨';
      action.append(b); r.append(action); body.append(r);
      const details = el('details','td-pick-detail');
      details.append(el('summary','','근거'));
      if (x.reasons || x.reasons_plan) details.append(el('p','td-meta',x.reasons || x.reasons_plan));
      if (x.run_at) details.append(el('p','td-meta','계획 산출 ' + x.run_at + ' · 진입가·무효가 기준'));
      if (x.atr && Number.isFinite(x.atr.rr)) details.append(el('p','td-meta','ATR 손익비 ' + n(x.atr.rr) + ' · ' + (x.atr.date || '기준일 미확인') + ' 밴드 기준(다른 계산)'));
      if (x.window) details.append(el('p','td-meta',x.window));
      a.append(details);
      const preview=el('button','td-mobile-preview','종목 요약'); preview.type='button';
      preview.addEventListener('click',()=>showSheet(x.name || code,p=>{
        [['관찰가 1',x.entry1],['관찰가 2',x.entry2],['목표',x.target],['무효',x.stop],['계획 손익비' + (pickBasis ? '(' + pickBasis + ')' : ''),x.rr]].forEach(([label,value])=>row(p,label,null,n(value == null ? null : Number(value))));
        if (x.atr && Number.isFinite(x.atr.rr)) row(p,'ATR 손익비(' + (x.atr.date || '기준 미확인') + ')',null,n(x.atr.rr));
        if(x.run_at) p.append(el('p','td-meta','계획 산출 '+x.run_at));
        if(x.reasons) p.append(el('p','td-meta',x.reasons));
        p.append(link('#detail/stock/'+code,'전체 종목과 차트 →'));
      }));
      a.append(preview);
    });
    table.replaceChildren(head,body);
    if (!table.isConnected) picks.append(table);
    if (!hasPrice) {
      const note = el('p','td-meta td-empty-note','현재가·가격 위치는 이 스냅샷에 시세가 없어 열을 숨겼습니다' + (pickBasis ? ' · 계획 산출 ' + pickBasis : '') + '.');
      if (!picks.querySelector('.td-empty-note')) picks.append(note);
    }
  }
  if (list.length) paintPicks(list.slice(0,5));
  else fetch(new URL('data/board.json',document.baseURI)).then(r => { if (!r.ok) throw Error(); return r.json(); }).then(o => {
    if (o.picks?.length) paintPicks(o.picks.slice(0,5)); else empty(picks);
  }).catch(() => empty(picks));
  const sec = panel('07','섹터 강도','#view/market/sectors',d.sectors?.as_of);
  tabs(sec,[['거래대금 동반','inflow'],['장중','intraday']],(p,key) => {
    const a = d.sectors?.[key] || [];
    if (!a.length) return empty(p);
    a.slice(0,6).forEach(x => row(p,x.name,x.surge == null ? x.state || x.note : '거래대금 × ' + n(x.surge),pct(x.chg),tone(x.chg),'#view/market/sectors'));
  });
  const v = panel('08','검증 성적표',verify,score.as_of);
  const pctLabel = (hit, n) => Number.isFinite(hit) && Number.isFinite(n) && n > 0 ? ' (' + Math.round(hit / n * 100) + '%)' : '';
  tabs(v,[['종목 선점','picks'],['매크로','macro'],['콜·풋','gauge']],(p,key) => {
    const a = score[key]; if (!a) return empty(p);
    if (key==='picks' && a.graded != null) row(p,'채점',a.period || null,n(a.graded)+' / '+n(a.n)+' · 대기 '+n(a.pending ?? 0));
    if (key==='macro' && a.hit_range != null) row(p,'예상 범위 적중','집계 기준: '+(a.period || '—'),n(a.hit_range)+'건');
    /* #3: 같은 이름·같은 비률을 검증 화면 머리 숫자(#scoreHeadline)와 같이 쓴다 */
    if (key==='picks' && a.hit != null) row(p,'가상 체결 적중','목표·손절 도달 기준',n(a.hit)+' / '+n(a.n)+pctLabel(a.hit,a.n));
    else if (key!=='macro' && a.hit != null) row(p,'적중',null,n(a.hit)+'건');
    if (key==='picks' && a.hit_close != null) row(p,'방향 적중','익일 종가 부호 기준',n(a.hit_close)+' / '+n(a.n)+pctLabel(a.hit_close,a.n));
    if (a.pending != null) row(p,'판정 대기',null,n(a.pending)+'건');
    if (key === 'picks') {
      const days=(a.by_day || []).filter(x=>Number.isFinite(x.avg) && Number.isFinite(x.bench)).slice(-7);
      const peak=Math.max(1,...days.flatMap(x=>[Math.abs(x.avg),Math.abs(x.bench)]));
      if(days.length) p.append(el('p','td-meta','거래일별 평균 · 전략 / 코스피 비교'));
      days.forEach(x=>{
        const rec=row(p,x.date,'전략 '+pct(x.avg)+' · 코스피 '+pct(x.bench));
        const chart=el('div','td-day-bars');
        chart.setAttribute('aria-hidden','true');
        [x.avg,x.bench].forEach(y=>{const b=el('i',tone(y));b.style.width=Math.abs(y)*100/peak+'%';chart.append(b);});
        rec.append(chart);
      });
    }
    if (key === 'macro') {
      (a.rows || []).slice(0,7).forEach(x=>{
        const range=Number.isFinite(x.forecast_low)&&Number.isFinite(x.forecast_high)?'예상 '+n(x.forecast_low)+'–'+n(x.forecast_high):'예상 범위 미확인';
        const date=[x.event_date,x.event_time_kst].filter(Boolean).join(' ');
        row(p,x.event_name,[date,range].join(' · '),x.actual_val==null?'발표값 미확인':'실제 '+n(x.actual_val),'',calendar);
      });
    }
    if (key === 'gauge') {
      (a.rows || []).slice(0,7).forEach(x=>{
        row(p,x.as_of_date,[x.regime,'롱 '+n(x.long_pct)+' / 숏 '+n(x.short_pct),x.next_date&&'다음 장 '+x.next_date].filter(Boolean).join(' · '),
          x.hit==null?'판정 대기':x.hit?'적중':'미적중','',verify);
      });
    }
  });
  const story = panel('09','오늘의 스토리');
  adopt(story,'#story-slot');
  Array.from(story.querySelectorAll('a[href^="#story/"]')).forEach(a=>{a.classList.add('td-link');});
  if (/^stories\/\d{4}-\d{2}-\d{2}$/.test(d.story_ref || '')) {
    fetch(new URL('data/'+d.story_ref+'.json',document.baseURI)).then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{
      (data.stories?.items || []).slice(0,5).forEach(item=>{
        if (!item.id || !item.title || !Array.isArray(item.nodes)) return;
        const drawer=el('details','td-story-details');
        drawer.append(el('summary','',item.title));
        item.nodes.slice(0,6).forEach(x=>row(drawer,x.step,[x.text,x.src,x.as_of].filter(Boolean).join(' · ')));
        drawer.append(link('#story/'+encodeURIComponent(item.id),'관련 화면과 전체 근거 →'));
        story.append(drawer);
      });
    }).catch(()=>{});
  }
  const relay = panel('10','글로벌 릴레이',market,d.relay?.generated_at);
  (d.relay?.regions || []).forEach(x => row(relay,x.label,x.state,pct(x.avg_pct),tone(x.avg_pct),market));
  const vote = el('div','td-personal-vote');
  vote.append(el('strong','','내 방향 기록'));
  const voteButtons = el('div','td-tabs'), voteNote = el('p','td-meta');
  const voteKey = 'radar.v3.direction.'+(d.meta?.market_date || 'undated');
  let selectedVote='';
  try { selectedVote=localStorage.getItem(voteKey) || ''; } catch (_) {}
  const setVote = () => {
    [...voteButtons.children].forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.direction === selectedVote)));
    voteNote.textContent=(selectedVote?'선택: '+selectedVote+' · ':'')+'이 브라우저에만 저장 · 다른 이용자 투표 합계 아님';
  };
  ['롱','숏'].forEach(label=>{
    const b=el('button','',label);b.type='button';b.dataset.direction=label;
    b.addEventListener('click',()=>{selectedVote=label;try{localStorage.setItem(voteKey,label);}catch(_){} setVote();});
    voteButtons.append(b);
  });
  vote.append(voteButtons,voteNote); relay.append(vote); setVote();
  const videos = panel('11','영상 허브','#view/verify/content');
  const contents = (d.content?.items || []).filter(x => x.linkable && /^https:\/\/(youtu\.be|(?:www\.)?youtube\.com)\//i.test(x.url || ''));
  contents.slice(0,6).forEach(x => row(videos,x.title,[x.date,x.kind].filter(Boolean).join(' · '),null,'',x.url));
  if (!contents.length) empty(videos);
  const source = panel('12','데이터 기준과 출처','#view/market/sources',d.meta?.as_of_run);
  adopt(source,'#top .ds-strip');
  /* #1: '데이터 기준' 버튼은 첫 화면 컨트롤이 아니라 12번 카드 머리로 옮겼다.
     촘촘 보기는 설정(⚙) 안으로 옮겼다(ui-phase1.js). */
  {
    const quality=el('button','td-save-event td-quality','데이터 기준'); quality.type='button';
    quality.addEventListener('click',()=>showSheet('데이터 기준 시점',p=>{
      [
        ['시장 공개본',d.meta?.market_date,d.meta?.as_of_run],
        ['투자자별 수급',flow.as_of,flow.fallback ? '대체 자료' : null],
        ['섹터',d.sectors?.as_of,null],
        ['글로벌 릴레이',d.relay?.generated_at,null],
        ['검증 성적표',score.as_of,null]
      ].forEach(([label,time,note])=>row(p,label,note,time || '미확인'));
      p.append(el('p','td-meta','지표별 기준 시각이 다릅니다. 차트 관측값이 없는 날은 추정하지 않습니다.'));
      const current=String(d.meta?.market_date || '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(current)) {
        const series=d.market?.sparks?.KOSPI;
        const labels=Array.isArray(series?.dates)?new Set(series.dates):new Set();
        const gaps=[];
        if(labels.size) {
          const end=Date.parse(current+'T12:00:00Z');
          for(let delta=1;delta<=10;delta++) {
            const at=new Date(end-delta*864e5), day=at.getUTCDay(), label=at.toISOString().slice(5,10);
            if(day!==0&&day!==6&&!labels.has(label))gaps.push(label.replace('-','/'));
          }
        }
        if(gaps.length)row(p,'차트 관측값 미제공',gaps.reverse().join(', ')+' · 휴장/누락 구분은 거래소 일정 참고');
      }
      const delayed=(d.market?.cards || []).filter(x=>x.state==='지연');
      delayed.forEach(x=>row(p,'시세 지연 · '+x.label,x.as_of));

      p.append(link('#view/market/sources','출처 전체 보기 →'));
    }));
    const srcHead = source.querySelector('.td-head');
    if (srcHead) srcHead.append(quality); else source.prepend(quality);
  }
  row(source,'공개 시장 자료','장중·지연·확정값은 각 기준 시각으로 표시합니다.',null,'','#view/market/sources');
  const quoteGrid = $('#top .v3-market-grid');
  const krFlow = (flow.markets || []).find(x => x.market === 'KOSPI');
  if (quoteGrid) {
    [[krFlow,'외국인 순매수 · 코스피',krFlow ? signed(krFlow.f_net)+'억 원' : '—',flow.as_of,'#view/explore/flow'],
     [breadth,'상승 종목 비율 · 코스피',breadth ? pct(breadth.up_ratio) : '—',breadth?.date,market]
    ].forEach(([value,label,metric,date,url])=>{
      if (!value) return;
      const a = el('article','stat td-extra-quote');
      a.append(link(url,label),el('div','stat-value',metric),el('div','stat-foot',date || '기준일 미확인'));
      quoteGrid.append(a);
    });
  }
  const check = $('#top .l1-check'), mood = $('#top .l1-mood'), old = $('#top .l1-board');
  if (mood && check && old) {
    const band = el('div','td-decision');
    const decision = (title, value, detail, href) => {
      const a=el('article','l1-card td-decision-card');
      a.append(el('h2','',title),link(href,value),el('p','td-meta',detail));return a;
    };
    band.append(
      decision('방향',ls.headline || '판정 미확인',ls.as_of || '',market),
      decision('위험 지표',risk.querySelector('[data-l1="risk-head"]')?.textContent || '판정 미확인',breadth?.date || '',market),
      check,
      decision('다음 변수',upcoming[0]?.name || '예정 발표 미확인',upcoming[0]?.announce_label || '전체 일정에서 확인',calendar)
    );
    old.before(band); old.hidden = true;
  }

  /* #2: 상단 메뉴는 ui-phase1.js 의 한 목록(site-menu)이 그린다. 여기서는 만들지 않는다. */
  if (quoteGrid) [...quoteGrid.querySelectorAll('.stat')].slice(0,2).forEach((q,j)=>{
    const b=el('button','td-index-jump','차트에서 보기');b.type='button';b.addEventListener('click',()=>{
      const key=j?'KOSDAQ':'KOSPI';
      chart?.querySelector('[data-compare-index="'+key+'"]')?.click();
      i.scrollIntoView({block:'start'});
    });
    q.append(b);
  });
  const homeVote = vote.parentElement, boardVote = $('#watch .td-event-board');
  const order = [...root.children];
  const mobile = matchMedia('(max-width: 600px)');
  const relayout = () => {
    /* #6: 모바일에서도 홈 섹션 안에 그대로 둔다. 예전에는 display:none 인 다른 화면 섹션으로
       카드를 옮겨 02·03·04·06·07·08·10 이 통째로 사라졌다. */
    root.append(...order);
    if(homeVote)homeVote.append(vote);
    if(boardVote)boardVote.before(vote);
  };
  mobile.addEventListener('change',relayout); relayout();
  document.body.classList.add('td-present');
  root.closest('#top').classList.add('td-ready');
  root.hidden = false;
  document.addEventListener('keydown',e=>{
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase()!=='k') return;
    const input = $('#q');
    if (!input) return;
    e.preventDefault();
    if (!input.getClientRects().length) $('#searchBtn')?.click();
    input.focus();
  });
})();
