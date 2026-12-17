/* V3 trading desk, connected to the existing public site snapshot and routes. */
(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const root = $('#tradeDesk');
  if (!root) return;
  let d;
  try { d = JSON.parse($('#site-data').textContent); } catch (_) { return; }
  /* #12 숫자 표기 통일 — 부호는 −(U+2212), 원화는 조·억, 달러는 억 달러 한 단위, 적중은 건수+비율.
   * 표기 함수는 site-shared.js(window.SiteFmt) 한 곳에서 온다. */
  const F = window.SiteFmt || {};
  const n = F.num || (() => '—');
  const signed = F.signed || (() => '—');
  const pct = F.pc || (() => '—');
  const tone = F.tone || (() => '');
  const eok = F.eok || (() => '—');
  const usdEok = F.usdEok || (() => '—');
  const ratio = F.ratio || (() => '—');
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
  /* 기간별 수급 — 지수 상세와 같은 자료(data/index-flow.json)를 데스크 시트에서도 쓴다. */
  let indexFlowReq = null;
  const loadIndexFlow = () => indexFlowReq || (indexFlowReq = fetch(new URL('data/index-flow.json', document.baseURI), { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw Error('index-flow'); return r.json(); })
    .then(v => (v && v.schema === 'index_flow/v1' && v.markets) ? v : null)
    .catch(() => { indexFlowReq = null; return null; }));
  const flowKeyOf = k => k === 'f_net' ? 'f' : k === 'i_net' ? 'i' : k === 'p_net' ? 'p' : null;
  const PERIODS = [5, 10, 15, 30, 60, 120, 240];
  const flowPeriods = (series, key, pair, periods) => (Array.isArray(periods) && periods.length ? periods : PERIODS).map(n => {
    const have = series.filter(r => pair ? (r.f != null && r.i != null) : r[key] != null);
    const win = have.slice(-n);
    const value = win.reduce((sum, r) => sum + (pair ? r.f + r.i : r[key]), 0);
    return { n, days: win.length, from: win[0] ? win[0].d : null, to: win[win.length - 1] ? win[win.length - 1].d : null, value: win.length ? value : null };
  });
  const showFlowSheet = (market, k, label) => {
    const key = flowKeyOf(k), pair = k === 'pair';
    const name = market === 'KOSDAQ' ? '코스닥' : '코스피';
    showSheet(name + ' · ' + (pair ? '외국인+기관' : label) + ' 기간별 누적 순매수', p => {
      const note = el('p', 'td-meta', '기간별 자료를 불러오는 중입니다…');
      p.append(note);
      loadIndexFlow().then(data => {
        note.remove();
        if (!data) { p.append(el('p', 'td-meta', '기간별 수급 자료를 불러오지 못했습니다. 위 값은 오늘 확정치입니다.')); return; }
        const series = ((data.markets || {})[market] || {}).series || [];
        if (!series.length) { p.append(el('p', 'td-meta', name + ' 의 일별 수급 자료가 없습니다.')); return; }
        p.append(el('p', 'td-meta', '값이 확인된 날만 더합니다(0으로 채우지 않음). 단위 억 원.'));
        flowPeriods(series, key, pair, data.periods).forEach(x => {
          const detail = x.days ? x.days + '/' + x.n + '일 확인 · ' + x.from.slice(5) + '~' + x.to.slice(5) : '확인된 값 없음';
          row(p, x.n + '일', detail, x.value == null ? '—' : eok(x.value), x.value == null ? '' : tone(x.value));
        });
        p.append(link('#detail/index/' + market, '지수 상세에서 표·일별 추세로 보기 →'));
      });
    });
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
  /* 행 하나를 '시계열 열기' 동작으로 만든다 — 값은 그대로 두고 누를 수 있게만 한다. */
  function makeIndicatorRow(r, seriesKey, label) {
    if (!r) return r;
    r.classList.add('td-row-act');
    r.tabIndex = 0;
    r.setAttribute('role', 'button');
    r.setAttribute('aria-label', label + ' 누적 시계열 보기');
    const open = () => {
      if (window.RadarIndicator) window.RadarIndicator.open(seriesKey);
      else if (window.__errcount !== -1) location.hash = '#view/market/global';
    };
    r.addEventListener('click', open);
    r.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    return r;
  }
  /* index-flow·indicator-series 의 일별 값으로 '직전/20일 평균/직전 대비'를 계산해 행에 적는다. */
  const indicatorCache = { req: null };
  function withSeries(keys, cb) {
    if (!indicatorCache.req) {
      indicatorCache.req = fetch(new URL('data/indicator-series.json', document.baseURI), { cache: 'no-cache' })
        .then(r => r.ok ? r.json() : null).catch(() => null);
    }
    indicatorCache.req.then(data => { if (data && data.series) cb(data.series); });
  }
  const statOf = (rows) => {
    if (!Array.isArray(rows) || !rows.length) return null;
    const last = rows[rows.length - 1], prev = rows[rows.length - 2];
    const win = rows.slice(-20).map(x => x.v);
    const avg = win.reduce((a, b) => a + b, 0) / win.length;
    return { last, prev, avg, diff: prev ? last.v - prev.v : null };
  };
  const dir = panel('02','매크로 방향',market,ls.as_of);
  adopt(dir,'#top .gauge');
  const risk = panel('03','위험 지표',market);
  adopt(risk,'#top .l1-risk');
  const vx = (d.market?.cards || []).find(x => x.key === 'VIX'), wh = d.whale || {}, liq=d.extra?.liquidity;
  /* #12: 같은 종류 값은 같은 단위·같은 부호로. 십억 달러는 억 달러로 환산해 적는다. */
  const unitText = (value, unit) => {
    if (!Number.isFinite(value)) return '—';
    if (unit === '억 원') return eok(value);
    if (unit === '십억 달러') return usdEok(value);
    if (unit === '%') return n(value) + '%';
    return n(value);
  };
  [
    ['VIX 변동성',vx?.as_of,vx?.value,'','vix'],
    ['미 하이일드 스프레드',wh.credit?.as_of,wh.credit?.oas,'%','hy_oas'],
    ['국내 신용융자 · 5거래일 변화',liq?.date,liq?.credit_5d,'억 원','credit_loan'],
    ['풋·콜 비율',wh.pcr?.as_of,wh.pcr?.value,'','pcr'],
    ['글로벌 순유동성 · 4주 변화',wh.net?.as_of,wh.net?.chg4w,'십억 달러','']
  ].forEach(([title,at,value,unit,seriesKey])=>{
    let r;
    if (Number.isFinite(value)) r = row(risk,title,at,unitText(value,unit),tone(value),market);
    else {
      /* #7: 빈 값은 '—'만 두지 않고 왜 비었는지·언제 것인지를 함께 남긴다 */
      const reason = (vx && vx.state === '외부 위젯' && title.indexOf('VIX') === 0)
        ? '외부 위젯 미연결 — 수집된 마지막 값으로 봅니다'
        : (at ? '기준 ' + at + ' · 값 미제공' : '공개 스냅샷에 값 없음');
      r = row(risk,title,reason,'—','',market);
    }
    /* 누르면 그 지표의 누적 시계열(5~240일 표·일별 이력·추세)이 열린다 */
    if (seriesKey) makeIndicatorRow(r, seriesKey, title);
  });
  const breadth = (d.internals?.markets || []).filter(m => m.market === 'KOSPI').at(-1);
  if (breadth) {
    const r = row(risk,'코스피 상승 종목 비율',breadth.date,pct(breadth.up_ratio),'',market);
    makeIndicatorRow(r, 'KOSPI_breadth', '코스피 상승 종목 비율');
  }
  const f = panel('04','투자자별 순매수','#view/explore/flow',flow.as_of && flow.as_of + ' 기준 · 억 원 단위');
  tabs(f,[['코스피','KOSPI'],['코스닥','KOSDAQ']],(p,key) => {
    const a = (flow.markets || []).find(x => x.market === key);
    if (!a) return empty(p);
    /* #9: 빈 공간을 막대그래프로 채운다 — 같은 눈금(가장 큰 순매수)으로 방향과 크기를 같이 본다 */
    const rows = [['외국인','f_net'],['기관','i_net'],['개인','p_net'],['외국인·기관 합계','pair']];
    const peak = Math.max(1, ...rows.map(([,k]) => Math.abs(Number(a[k]) || 0)));
    rows.forEach(([label,k]) => {
      const value = Number(a[k]);
      const r = el('div','td-row td-flow-row');
      const left = el('div');
      left.append(el('strong','',label));
      const track = el('span','td-flow-track'); track.setAttribute('aria-hidden','true');
      const bar = el('i', Number.isFinite(value) ? tone(value) : '');
      bar.style.width = (Math.abs(Number.isFinite(value) ? value : 0) / peak * 50).toFixed(1) + '%';
      track.append(el('b','td-flow-mid'), bar);
      left.append(track);
      r.append(left, el('b','td-num ' + (Number.isFinite(value) ? tone(value) : ''), eok(Number.isFinite(value) ? value : null)));
      /* 누르면 5~240일 누적 순매수 표·일별 이력·추세가 열린다(오늘 값만 보여 주던 행을 기간으로 넓힌다). */
      r.classList.add('td-flow-act');
      r.tabIndex = 0;
      r.setAttribute('role', 'button');
      r.setAttribute('aria-label', label + ' 기간별 누적 순매수 보기');
      const fkey = key + '_flow_' + (k === 'f_net' ? 'f' : k === 'i_net' ? 'i' : k === 'p_net' ? 'p' : 'pair');
      const openFlow = () => {
        if (window.RadarIndicator) window.RadarIndicator.open(fkey);
        else showFlowSheet(key, k, label);
      };
      r.addEventListener('click', openFlow);
      r.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFlow(); } });
      p.append(r);
      /* 스냅샷에 직전·20일 평균이 없는 항목(개인 등)은 일별 시계열로 계산해 채운다. */
      const sub = el('p', 'td-meta td-flow-stats');
      sub.dataset.flowKey = fkey;
      p.append(sub);
      withSeries([fkey], series => {
        const st = statOf((series[fkey] || {}).rows);
        if (!st) return;
        sub.textContent = '직전 ' + (st.prev ? eok(st.prev.v) : '—')
          + ' · 20일 평균 ' + eok(st.avg)
          + ' · 직전 대비 ' + (st.diff == null ? '—' : eok(st.diff));
      });
    });
    /* 5번째 행 — 시장 폭(상승 종목 비율). 누르면 상승 비율 추세가 열린다. */
    {
      const br = el('div', 'td-row td-flow-row');
      const left = el('div');
      left.append(el('strong', '', '상승 종목 비율'));
      const track = el('span', 'td-flow-track'); track.setAttribute('aria-hidden', 'true');
      const bar = el('i', '');
      bar.style.width = '0%';
      track.append(el('b', 'td-flow-mid'), bar);
      left.append(track);
      br.append(left, el('b', 'td-num', '—'));
      br.classList.add('td-flow-act');
      br.tabIndex = 0;
      br.setAttribute('role', 'button');
      br.setAttribute('aria-label', '상승 종목 비율 시계열 보기');
      const bkey = key + '_breadth';
      const openBr = () => window.RadarIndicator && window.RadarIndicator.open(bkey);
      br.addEventListener('click', openBr);
      br.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBr(); } });
      p.append(br);
      const bsub = el('p', 'td-meta td-flow-stats');
      p.append(bsub);
      withSeries([bkey], series => {
        const st = statOf((series[bkey] || {}).rows);
        if (!st) { bsub.textContent = '상승 비율 일별 시계열이 아직 없습니다.'; return; }
        br.querySelector('.td-num').textContent = st.last.v.toFixed(1) + '%';
        bar.style.width = Math.max(0, Math.min(50, st.last.v / 2)).toFixed(1) + '%';
        bsub.textContent = '직전 ' + (st.prev ? st.prev.v.toFixed(1) + '%' : '—')
          + ' · 20일 평균 ' + st.avg.toFixed(1) + '%'
          + ' · 직전 대비 ' + (st.diff == null ? '—' : (st.diff > 0 ? '+' : '−') + Math.abs(st.diff).toFixed(1) + 'p');
      });
    }
    const detail = a.detail ? el('p','td-meta',a.detail) : null;
    if (detail) p.append(detail);
    /* #9: 남는 공간은 외국인·기관 합계 5거래일 막대로 채운다(flow.trend 원본 그대로) */
    const trend = ((flow.trend || {})[key] || []).filter(t => t && t.date);
    if (trend.length) {
      p.append(el('p','td-meta','외국인·기관 합계 최근 ' + trend.length + '거래일 · 억 원'));
      const box = el('div','td-trend-strip');
      box.setAttribute('role','img');
      box.setAttribute('aria-label','외국인·기관 합계 ' + trend.map(t => String(t.date).slice(5) + ' ' + (t.pair == null ? '값 없음' : eok(Number(t.pair)))).join(', '));
      const vals = trend.map(t => t.pair == null ? 0 : Math.abs(Number(t.pair)) || 0);
      const peakT = Math.max(1, ...vals);
      trend.forEach((t, i) => {
        const col = el('span','td-trend-col');
        if (t.pair == null) {
          col.classList.add('is-na');
          col.append(el('i','na'), el('small','', String(t.date).slice(5).replace('-', '/')));
        } else {
          const v = Number(t.pair);
          const bar = el('i', tone(v));
          bar.style.height = Math.max(3, Math.abs(v) / peakT * 100).toFixed(1) + '%';
          col.append(bar, el('small','', String(t.date).slice(5).replace('-', '/')));
        }
        box.append(col);
      });
      p.append(box);
    }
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
  const exactEvent = x => '#event/' + encodeURIComponent(x.announce_at || (x.date + 'T' + (x.time || ''))) + '/' + encodeURIComponent(x.name);
  const eventMode = el('div','td-tabs');
  eventMode.setAttribute('role','group'); eventMode.setAttribute('aria-label','경제 일정 보기 방식');
  const eventsList = el('div','td-events-list'), eventsGrid = el('div','td-events-days');
  const showMode = isGrid => {
    eventsList.hidden = isGrid; eventsGrid.hidden = !isGrid;
    [...eventMode.children].forEach((b, i) => b.setAttribute('aria-pressed',String(isGrid === (i === 1))));
  };
  ['목록','달력'].forEach((s,i) => {
    const b = el('button','btn',s); b.type='button';
    b.addEventListener('click',() => showMode(i === 1)); eventMode.append(b);
  });
  events.append(eventMode,eventsList,eventsGrid); showMode(false);
  const eventDays = new Map();
  const kstClock = new Intl.DateTimeFormat('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Seoul'});
  const exactTime = x => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/.test(x.announce_at||'') ? Date.parse(x.announce_at) : NaN;
  const dateFor = x => {
    const instant = exactTime(x);
    return Number.isFinite(instant) ? new Date(instant+9*3600000).toISOString().slice(0,10) : String(x.date || x.announce_at).slice(0,10);
  };
  const kstDay = () => new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  const todayKey = kstDay();
  const orderedEvents = sourceSchedule.slice().sort((a,b)=>dateFor(a).localeCompare(dateFor(b))||(exactTime(a)||Infinity)-(exactTime(b)||Infinity));
  const todayAndLater = orderedEvents.filter(x=>dateFor(x)>=todayKey);
  if (!todayAndLater.some(x=>dateFor(x)===todayKey)) {
    const group = el('div','td-event-day');
    group.append(el('b','',todayKey+' · 오늘 (KST)'),el('span','td-meta','이 일정 목록에서 확인된 항목 없음'));
    eventsGrid.append(group);
  }
  for (const x of todayAndLater) {
    const day = dateFor(x);
    if (!eventDays.has(day)) {
      const group = el('div','td-event-day');
      group.append(el('b','',day)); eventsGrid.append(group); eventDays.set(day,group);
    }
    const item=link(exactEvent(x),x.name);item.title=x.name;
    const time=exactTime(x);
    item.append(el('span','td-event-time',Number.isFinite(time)?kstClock.format(time)+' KST':'정확한 시각 미확인'));
    eventDays.get(day).append(item);
  }
  const upcoming = todayAndLater.filter(x=>!Number.isFinite(exactTime(x))||exactTime(x)>=Date.now());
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
  if (!upcoming.length) empty(eventsList,'현재 스냅샷에 다음 발표가 없습니다. 전체 일정에서 기존 기록을 볼 수 있습니다.');
  upcoming.slice(0,7).forEach(x => {
    const when = Number.isFinite(exactTime(x)) ? kstClock.format(exactTime(x))+' KST' : dateFor(x)+' · 정확한 시각 미확인';
    const r = row(eventsList,x.name,when,x.forecast == null ? null : String(x.forecast),'',exactEvent(x));
    const key = eventKey(x), active = saved.some(s => s?.key === key);
    const b = el('button','td-save-event',active ? '✓ 담음' : '+ 담기');
    b.type='button'; b.dataset.saveEvent=key; b.setAttribute('aria-pressed',String(active));
    b.addEventListener('click',() => toggleEvent({key,name:x.name,when})); r.append(b);
  });
  renderSaved();
  const nextDated = upcoming.find(x => Number.isFinite(exactTime(x)));
  if (nextDated) {
    const counter = el('p','td-meta td-countdown'); events.prepend(counter);
    const until = Date.parse(nextDated.announce_at);
    /* #22: 초 단위로 흔들리지 않게 1분 단위로, 하루 이상 남았으면 날짜 고정 표기.
       탭이 안 보이면 멈추고, 다시 보이면 그때 한 번만 계산한다. */
    const dayText = (d2) => kstClock.format(d2) + ' KST';
    const update = () => {
      const left = until - Date.now();
      if (!Number.isFinite(left)) { counter.textContent = ''; return; }
      if (left <= 0) { counter.textContent = nextDated.name + ' · 발표 예정 시각 경과 · 실제 발표 확인 필요'; return; }
      const min = Math.ceil(left / 60000);
      const days = Math.floor(min / 1440), hr = Math.floor((min % 1440) / 60), mm = min % 60;
      const when = dayText(new Date(until));
      counter.textContent = nextDated.name + ' · ' +
        (days >= 1 ? days + '일 뒤 · ' + when : (hr ? hr + '시간 ' + mm + '분 뒤' : mm + '분 뒤'));
    };
    update();
    let timer = setInterval(() => { if (!document.hidden) update(); }, 60000);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { clearInterval(timer); timer = null; }
      else if (!timer) { update(); timer = setInterval(() => { if (!document.hidden) update(); }, 60000); }
    });
  }
  const picks = panel('06','관찰 종목 TOP 5',stock,'공개 관찰 계획 · 매수 권유 아님');
  const board = d.board || d;
  const list = Array.isArray(board.picks) ? board.picks : [];
  let topItems = [], sortBy = 'rank';
  /* #11: 정렬은 표 머리글과 아래 알약 버튼이 같은 상태를 쓰게 한다(한 컴포넌트) */
  const SORTS = [['순위','rank'],['점수','score'],['손익비','rr'],['등락','chg']];
  const sort = el('div','td-tabs td-sort-tabs');
  sort.setAttribute('role','group'); sort.setAttribute('aria-label','정렬 기준');
  const syncSort = () => {
    [...sort.children].forEach(x => x.setAttribute('aria-pressed',String(x.dataset.sort === sortBy)));
    picks.querySelectorAll('th[data-sort]').forEach(th => {
      const on = th.dataset.sort === sortBy;
      th.setAttribute('aria-sort', on ? (sortBy === 'rank' ? 'ascending' : 'descending') : 'none');
      const ind = th.querySelector('.td-sort-ind');
      if (ind) ind.textContent = on ? (sortBy === 'rank' ? ' ▲' : ' ▼') : '';
    });
  };
  const setSort = key => { sortBy = key; syncSort(); paintPicks(topItems); };
  SORTS.forEach(([label,key])=>{
    const b=el('button','',label); b.type='button'; b.dataset.sort=key;
    b.setAttribute('aria-pressed',String(key===sortBy));
    b.addEventListener('click',()=>setSort(key));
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
    /* 정렬을 지원하는 열은 머리글을 눌러 정렬한다(아래 알약 버튼과 같은 상태) */
    [['순위','rank'],['종목',null],['현재가 · 등락','chg'],['가격 위치',null],['관찰가 1',null],['관찰가 2',null],['목표',null],['무효',null],['계획 손익비' + (pickBasis ? '(' + pickBasis + ')' : ''),'rr'],['관심',null]].forEach(([k,key]) => {
      const th=el('th'); th.scope='col';
      if (key) {
        th.dataset.sort = key;
        th.setAttribute('aria-sort', key === sortBy ? (sortBy === 'rank' ? 'ascending' : 'descending') : 'none');
        const btn=el('button','td-sort',k); btn.type='button'; btn.dataset.sort=key;
        btn.append(el('span','td-sort-ind', key === sortBy ? (sortBy === 'rank' ? ' ▲' : ' ▼') : ''));
        btn.addEventListener('click',()=>setSort(key));
        th.append(btn);
      } else th.textContent = k;
      tr.append(th);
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
    syncSort();
    /* 관찰 종목 신호 옆 적중률·비교 기준 — scorecard.picks 가 없으면 배지를 만들지 않는다 */
    const badge = window.SiteSignal ? window.SiteSignal.pickBadge(score.picks) : null;
    const badgeEl = picks.querySelector('.td-signal-badge');
    if (badge && badge.on) {
      if (!badgeEl) picks.append(el('p','td-meta td-signal-badge', badge.text + (badge.basis ? ' · ' + badge.basis : '') + ' · 방향(익일 종가) 기준'));
    } else if (badgeEl) badgeEl.remove();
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
    const a = [...(d.sectors?.[key] || [])];
    if (!a.length) return empty(p);
    /* #13: 무엇으로 정렬했는지 제목 옆에 적고, 기준대로 실제로 정렬한다 */
    const bySurge = key !== 'intraday';
    p.append(el('p','td-sort-hint', bySurge ? '정렬: 거래대금 배수 순' : '정렬: 등락률 순'));
    /* 순환매 2단계(확정·관찰) — 기준은 site-shared.js 한 곳(SiteSignal.sectorTier) */
    const tierOf = x => bySurge && window.SiteSignal ? window.SiteSignal.sectorTier(x) : null;
    const tiers = bySurge && window.SiteSignal ? window.SiteSignal.sectorTiers(a) : null;
    if (tiers && tiers.line) p.append(el('p','td-meta', tiers.line + ' · 확정 = 주도 지속 또는 점수 90↑·상승 비율 60%↑·거래대금 1,000억↑, 그 밖은 관찰'));
    a.sort((x, y) => bySurge ? (Number(y.surge) || 0) - (Number(x.surge) || 0) : (Number(y.chg) || 0) - (Number(x.chg) || 0));
    a.slice(0,6).forEach(x => {
      const t = tierOf(x);
      /* 대장주 등락이 없으면 '대장 네오오토 —'처럼 빈 표기를 붙이지 않는다. */
      const lead = x.lead ? '대장 ' + x.lead + (Number.isFinite(x.lc) ? ' ' + pc(x.lc) : '') : '';
      const meta = [t ? t.label : '', bySurge
        ? [lead, '거래대금 × ' + n(x.surge) + (Number.isFinite(x.value_eok) ? ' · ' + eok(x.value_eok) : ''), x.state].filter(Boolean).join(' · ')
        : [lead, x.surge == null ? (x.note || '') : '거래대금 × ' + n(x.surge)].filter(Boolean).join(' · ')].filter(Boolean).join(' · ');
      const sid = x.id || ((d.sectors || {}).inflow || []).find(y => y && y.name === x.name)?.id;
      const href = sid ? '#detail/sector/' + encodeURIComponent(sid) : '#view/market/sectors';
      row(p, x.name, meta, pct(x.chg), tone(x.chg), href);
    });
  });
  const v = panel('08','검증 성적표',verify,score.as_of);
  const pctLabel = (hit, n2) => Number.isFinite(hit) && Number.isFinite(n2) && n2 > 0 ? ' (' + Math.round(hit / n2 * 100) + '%)' : '';
  tabs(v,[['종목 선점','picks'],['매크로','macro'],['콜·풋','gauge']],(p,key) => {
    const a = score[key]; if (!a) return empty(p);
    if (key==='picks' && a.graded != null) row(p,'채점',a.period || null,n(a.graded)+' / '+n(a.n)+' · 대기 '+n(a.pending ?? 0),'',verify);
    if (key==='macro' && a.hit_range != null) row(p,'예상 범위 적중','집계 기준: '+(a.period || '—'),ratio(a.hit_range,a.n),'',verify);
    /* #3: 같은 이름·같은 비률을 검증 화면 머리 숫자(#scoreHeadline)와 같이 쓴다 */
    if (key==='picks' && a.hit != null) row(p,'가상 체결 적중','목표·손절 도달 기준',ratio(a.hit,a.n),'',verify);
    else if (key!=='macro' && a.hit != null) row(p,'적중',null,ratio(a.hit,a.n ?? a.graded),'',verify);
    if (key==='picks' && a.hit_close != null) row(p,'방향 적중','익일 종가 부호 기준',ratio(a.hit_close,a.n),'',verify);
    if (a.pending != null) row(p,'판정 대기',null,n(a.pending)+'건','',verify);
    if (key === 'picks') {
      const days=(a.by_day || []).filter(x=>Number.isFinite(x.avg) && Number.isFinite(x.bench)).slice(-7);
      const peak=Math.max(1,...days.flatMap(x=>[Math.abs(x.avg),Math.abs(x.bench)]));
      if(days.length) p.append(el('p','td-meta','거래일별 평균 · 전략 / 코스피 비교'));
      days.forEach(x=>{
        const rec=row(p,x.date,'전략 '+pct(x.avg)+' · 코스피 '+pct(x.bench),null,'',verify);
        /* #10: 0을 가운데 두고 음수는 왼쪽으로 — 막대 길이가 방향까지 보여 준다 */
        const chart=el('div','td-day-bars');
        chart.setAttribute('aria-hidden','true');
        [x.avg,x.bench].forEach(y=>{
          const track=el('span','td-day-track');
          const b=el('i',tone(y));
          b.style.width=Math.max(1,Math.abs(y)*100/peak/2).toFixed(1)+'%';
          b.style.left=y<0?'auto':'50%';
          b.style.right=y<0?'50%':'auto';
          track.append(el('b','td-day-mid'),b);
          chart.append(track);
        });
        rec.append(chart);
      });
      if (days.length) {
        const legend = el('p','td-bar-legend');
        legend.append(el('span','', '막대 위 전략 · 아래 코스피'), el('span','', '가운데 기준 0% · 오른쪽 상승 / 왼쪽 하락'));
        p.append(legend);
      }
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
        const nodes=el('ol','ui158-story-nodes');
        item.nodes.slice(0,6).forEach(x=>{
          const card=el('li');
          card.append(el('strong','',x.step),el('p','ui158-story-copy',x.text),el('small','td-meta',[x.src,x.as_of].filter(Boolean).join(' · ')));
          nodes.append(card);
        });
        drawer.append(nodes);
        drawer.append(link('#story/'+encodeURIComponent(item.id),'관련 화면과 전체 근거 →'));
        story.append(drawer);
      });
    }).catch(()=>{});
  }
  const relay = panel('10','글로벌 릴레이',market,d.relay?.generated_at);
  (d.relay?.regions || []).forEach(x => row(relay,x.label,x.state,pct(x.avg_pct),tone(x.avg_pct),market));
  /* #8·#24: 롱·숏 투표는 두 곳에 두지 않는다. 아래 결정 띠의 '오늘의 한 표' 한 곳만 쓴다. */
  const videos = panel('11','영상 허브','#view/verify/content');
  const contents = (d.content?.items || []).filter(x => x.linkable && /^https:\/\/(youtu\.be|(?:www\.)?youtube\.com)\//i.test(x.url || ''));
  /* #20: 제목만 있던 목록에 작은 썸네일과 길이를 붙인다(썸네일이 없으면 글자로 대신) */
  const durText = s => Number.isFinite(s) && s > 0 ? Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0') : '';
  contents.slice(0,6).forEach(x => {
    const card = document.createElement('a');
    card.className = 'td-video';
    card.href = x.url; card.target = '_blank'; card.rel = 'noopener';
    const thumbId = x.video_id || ((/youtu\.be\/([\w-]{6,})/.exec(x.url || '') || [])[1]) || '';
    if (thumbId) {
      const img = el('img','td-video-thumb');
      img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(thumbId) + '/mqdefault.jpg';
      img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
      /* 썸네일이 안 뜨면 자리만 비우지 말고 글자 대체로 바꿔 둔다 */
      img.addEventListener('error', () => {
        const ph = el('span','td-video-thumb td-video-thumb-none', x.theme || '▶');
        img.replaceWith(ph);
      });
      card.append(img);
    } else {
      card.append(el('span','td-video-thumb td-video-thumb-none', x.theme || '▶'));
    }
    const body = el('span','td-video-body');
    body.append(el('b','',x.title), el('small','td-meta',[x.date,x.kind,durText(x.duration)].filter(Boolean).join(' · ')));
    card.append(body);
    videos.append(card);
  });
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
    const card = (title, href, more) => {
      const a = el('article','l1-card td-decision-card');
      const h = el('h2','',title);
      if (href) { const l = link(href, more || '자세히 →'); l.classList.add('td-decision-more'); h.append(' ', l); }
      a.append(h);
      return a;
    };
    /* #8·#9 한 정보는 한 자리에만. 띠는 카드마다 한 가지씩 맡고, 같은 숫자를 다른 카드에 다시 적지 않는다.
       ① 방향·장 분위기(롱숏 58:42) ② 지수 등락 ③ 위험 지표 ④ 오늘 확인할 것 ⑤ 오늘의 한 표 */
    const dirCard = card('방향 · 장 분위기', market, '근거 →');
    const moodHead = mood.querySelector('[data-l1="mood-head"]');
    if (moodHead) { moodHead.classList.add('td-decision-lead'); dirCard.append(moodHead); }
    const gauge = el('div','td-mini-gauge');
    gauge.setAttribute('role','img');
    gauge.setAttribute('aria-label','롱 ' + n(Number(ls.long)) + ', 숏 ' + n(Number(ls.short)));
    [['long','롱',Number(ls.long)],['short','숏',Number(ls.short)]].forEach(([k,label,v]) => {
      const i = el('i',k); i.style.width = Math.max(0,Math.min(100,Number.isFinite(v) ? v : 0)) + '%';
      i.title = label + ' ' + n(v);
      gauge.append(i);
    });
    /* 시험판 꼬리표 — 같은 지표 과거 기록이 1~2건뿐이라 놀람(σ) 대신 실제·예상 차이만 쓴다(2026-12-13). */
    const lsEvents = Number(ls.event_count);
    dirCard.append(gauge, el('p','td-meta',(ls.as_of ? ls.as_of + ' 기준' : '기준일 미확인') +
      ' · 시험판' + (Number.isFinite(lsEvents) ? ' · 이벤트 ' + n(lsEvents) + '건' : '')));

    const idxCard = card('지수', '#detail/index/KOSPI', '코스피 상세 →');
    const idxNums = mood.querySelector('[data-l1="mood-nums"]');
    if (idxNums) {
      idxNums.classList.add('td-decision-nums');
      /* 값이 없는 칸은 이름에 붙은 '—'를 지워 '— —'로 겹쳐 보이지 않게 한다 */
      idxNums.querySelectorAll('.l1-num').forEach(cell => {
        const label = cell.querySelector('span'), value = cell.querySelector('b');
        if (label && value && /^[—−-]$/.test((value.textContent || '').trim())) {
          label.textContent = (label.textContent || '').replace(/\s*[—−-]\s*$/, '');
        }
      });
      idxCard.append(idxNums);
    }

    const riskCard = card('위험 지표', '#view/explore/flow', '수급·공매도 →');
    const riskHead = risk.querySelector('[data-l1="risk-head"]');
    if (riskHead) { riskHead.classList.add('td-decision-lead'); riskCard.append(riskHead); }
    /* 종합이 '—'인 이유를 같이 적는다(값이 없는데 빈 칸만 두지 않는다) */
    const riskBare = !riskHead || /[—−-]\s*$/.test((riskHead.textContent || '').trim());
    riskCard.append(el('p','td-meta', riskBare
      ? 'VIX가 공개 스냅샷에 없어 종합 판정 보류 · 항목별 값은 03에'
      : 'VIX·신용융자·공매도 종합 · ' + (breadth?.date || '기준일 미확인')));

    /* 오늘 확인할 것 — 일정의 집은 05. 여기서는 다음 발표 하나와 '내 관심 조건'만 남긴다. */
    const checkCard = check;
    checkCard.classList.add('td-decision-card');
    checkCard.querySelectorAll('.l1-n').forEach(x => x.remove());
    const checkHead = checkCard.querySelector('h2');
    if (checkHead && !checkHead.querySelector('a')) {
      const l = link(calendar, '일정 →'); l.classList.add('td-decision-more'); checkHead.append(' ', l);
    }
    band.append(dirCard, idxCard, riskCard, checkCard);

    /* #24: 투표는 스토리에서 빼서 이 띠에 따로 세운다(한 곳만). */
    const league = $('#league');
    if (league) {
      const voteCard = card('오늘의 한 표', '#view/my/watch', '내 기록 →');
      league.classList.add('td-vote-compact');
      /* 카드 제목과 같은 문구가 질문에 또 나오면 지운다 */
      const q = league.querySelector('.lg-q');
      if (q) q.textContent = (q.textContent || '').replace(/^\s*오늘의 한 표\s*·\s*/, '');
      voteCard.append(league);
      band.append(voteCard);
    }
    old.before(band);
    /* #9: 남은 껍데기(숨겨도 grid 카드가 보이던 빈 칸)는 지운다 */
    old.remove();
  }

  /* #2: 상단 메뉴는 ui-phase1.js 의 한 목록(site-menu)이 그린다. 여기서는 만들지 않는다. */
  /* '차트에서 보기'는 카드 바깥으로 삐져나오지 않게 카드 안쪽 아래(푸터)에 텍스트 링크로 둔다. */
  if (quoteGrid) [...quoteGrid.querySelectorAll('.stat')].slice(0,2).forEach((q,j)=>{
    const b=el('button','td-index-jump','차트에서 보기 →');
    b.type='button';
    b.addEventListener('click',ev=>{
      ev.stopPropagation();
      const key=j?'KOSDAQ':'KOSPI';
      chart?.querySelector('[data-compare-index="'+key+'"]')?.click();
      i.scrollIntoView({block:'start'});
    });
    let foot=q.querySelector('.stat-foot');
    if (foot) foot.append(' ', b); else q.append(b);
  });
  const order = [...root.children];
  const relayout = () => {
    /* #6: 모바일에서도 홈 섹션 안에 그대로 둔다. 예전에는 display:none 인 다른 화면 섹션으로
       카드를 옮겨 02·03·04·06·07·08·10 이 통째로 사라졌다. */
    root.append(...order);
  };
  const mobile = matchMedia('(max-width: 600px)');
  mobile.addEventListener('change', relayout); relayout();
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
