
/* 세상을비틀다 · 시장 레이더 — 정적 사이트 인터랙션. 외부 라이브러리 없음. */
(function () {
  'use strict';

  /* 0) 오류 기록기 — 화면이 조용히 깨지지 않았는지 검증할 때 읽는다(콘솔 0건 확인용) */
  window.__errs = window.__errs || [];
  window.addEventListener('error', function (ev) {
    window.__errs.push(String((ev && ev.message) || (ev && ev.error) || 'error'));
  });
  window.addEventListener('unhandledrejection', function (ev) {
    window.__errs.push('promise: ' + String((ev && ev.reason) || 'rejected'));
  });

  /* v3: 저장된 테마는 존중하고, 첫 방문은 라이트로 시작한다. */
  var root = document.documentElement;
  var btn = document.getElementById('themeBtn');
  var themeColors = {light:'#f4f6fa', gray:'#e2e6eb', dark:'#101319'};
  function paint(t) {
    if (!Object.hasOwn(themeColors, t)) t = 'light';
    root.setAttribute('data-theme', t);
    if (btn) btn.setAttribute('aria-label', t === 'dark' ? '라이트 테마로 전환' : '다크 테마로 전환');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', themeColors[t]);
    document.querySelectorAll('[data-set-theme]').forEach(function (b) {
      var active = b.getAttribute('data-set-theme') === t;
      b.classList.toggle('on', active);
      b.setAttribute('aria-pressed', String(active));
    });
  }
  var saved = null;
  try { saved = localStorage.getItem('mr-theme'); } catch (e) {}
  paint(saved || 'light');
  document.addEventListener('click', function (ev) {
    var target = ev.target.closest('[data-set-theme]');
    if (!target && !ev.target.closest('#themeBtn')) return;
    var next = target ? target.getAttribute('data-set-theme') : (root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    if (!Object.hasOwn(themeColors,next)) return;
    paint(next);
    try { localStorage.setItem('mr-theme', next); } catch (e) {}
  });

  /* 2) 일정표 탭 */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
  function selectTab(name) {
    tabs.forEach(function (t) {
      var on = t.dataset.tab === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach(function (p) {
      var on = p.id === 'tab-' + name;
      p.hidden = !on;
      p.classList.toggle('active', on);
    });
  }
  tabs.forEach(function (t) {
    t.addEventListener('click', function () { selectTab(t.dataset.tab); });
    t.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var i = tabs.indexOf(t);
      var n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      n.focus(); selectTab(n.dataset.tab);
    });
  });

  /* 3) 스크롤 등장 */
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });
  } else {
    document.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('in'); });
  }

  /* 4) 상단·하단 내비 현재 섹션 표시 */
  var links = Array.prototype.slice.call(document.querySelectorAll('nav.nav a, .tabbar .tb'));
  var sections = Array.prototype.slice.call(document.querySelectorAll('main section[id]'));
  if ('IntersectionObserver' in window && sections.length) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = '#' + en.target.id;
        links.forEach(function (a) {
          a.classList.toggle('active', a.getAttribute('href') === id);
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach(function (s) { spy.observe(s); });
  }

  /* 5) 썸네일 로드 실패 시 그라데이션 카드로 대체 */
  document.querySelectorAll('.thumb img').forEach(function (img) {
    img.addEventListener('error', function () { img.classList.add('broken'); });
  });

  /* 6) 크로스 점프 — 화면 안 링크는 부드럽게 이동하고 대상 카드를 1.5초 강조한다 */
  /* v5 P1-1(2026-11-30) 접힌 L2 섹션 자동 펼침 — 해시·사이드 메뉴·통합 검색·뒤로가기가 모두 jumpTo 를 지나므로 여기 한 곳에서 연다.
     대상을 감싼 <details>(L2 접기·보는 법·타임라인)를 바깥까지 전부 열고, 대상이 섹션 자체(#calendar)나
     섹션 앞 별칭(#top5)이면 그 섹션의 L2 접기를 연다. 히어로(#top)는 L1 상황판이 곧 본문이라 열지 않는다. */
  function openFolds(el) {
    var d = el.parentElement ? el.parentElement.closest('details') : null;
    while (d) { d.open = true; d = d.parentElement ? d.parentElement.closest('details') : null; }
    if (!el.closest('details.l2-fold')) {
      var sec = el.closest('section.l2');
      var f = sec ? sec.querySelector('details.l2-fold') : null;
      if (f) f.open = true;
    }
  }
  function jumpTo(id) {
    var el = document.getElementById(id);
    if (!el) return false;
    if (window.__MRscreenFor) window.__MRscreenFor(el);   // v6 W3: 숨은 탭이면 먼저 그 탭으로
    openFolds(el);
    if (el.tagName === 'DETAILS') el.open = true;
    var top = el.getBoundingClientRect().top + window.pageYOffset - 72;
    try { window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); }
    catch (e) { window.scrollTo(0, Math.max(0, top)); }
    el.classList.remove('jump-hit');
    void el.offsetWidth;
    el.classList.add('jump-hit');
    clearTimeout(el._jt);
    el._jt = setTimeout(function () { el.classList.remove('jump-hit'); }, 1600);
    return true;
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (href.length < 2) return;
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.button !== 0) return;
    if (window.RadarScreenAlias && window.RadarScreenAlias(href.slice(1), true)) { e.preventDefault(); return; }
    if (!document.getElementById(href.slice(1))) return;
    e.preventDefault();
    jumpTo(href.slice(1));
    try { history.replaceState(null, '', href); } catch (err) {}
  });

  function openHash() {
    var h = (location.hash || '').replace('#', '');
    if (h) setTimeout(function () {
      if (location.hash !== '#'+h || window.RadarScreenAlias?.(h, false)) return;
      jumpTo(h);
    }, 120);
  }
  openHash();
  window.addEventListener('hashchange', openHash);


  /* 8) 일정표 달력 / 목록 뷰 토글 */
  var viewBtns = Array.prototype.slice.call(document.querySelectorAll('.cal-v'));
  var calGrid = document.getElementById('calGrid');
  var calList = document.getElementById('calList');
  function setView(v) {
    viewBtns.forEach(function (b) {
      var on = b.dataset.view === v;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (calGrid) calGrid.hidden = (v !== 'grid');
    if (calList) calList.hidden = (v !== 'list');
  }
  viewBtns.forEach(function (b) {
    b.addEventListener('click', function () { setView(b.dataset.view); });
  });

  /* 9) 종목 1초 검색 · 요약 모달 · 달력 칸 상세 */
  var DATA = {};
  try { DATA = JSON.parse((document.getElementById('site-data') || {}).textContent || '{}'); } catch (e) { DATA = {}; }
  /* v3 비교판은 운영 공개 스냅샷만 참조한다. 누락 평일은 점선으로 건너뛴다. */
  (function mountIndexComparison(sparks, marketDate) {
    var panel = document.getElementById('v3Compare');
    if (!panel || !sparks || !/^\d{4}-\d{2}-\d{2}$/.test(marketDate || '')) return;
    var chart = panel.querySelector('svg'), slider = panel.querySelector('input');
    var options = Array.from(panel.querySelectorAll('[data-compare-index]'));
    var labelDate = panel.querySelector('[data-compare-date]');
    var labelValue = panel.querySelector('[data-compare-value]');
    var ns = 'http://www.w3.org/2000/svg', day = 86400000;
    var series = {}, points = [], selected = -1, dot, cursor, key;
    var fmt = new Intl.NumberFormat(undefined, {minimumFractionDigits:2, maximumFractionDigits:2});
    var start = Date.parse(marketDate + 'T00:00:00Z');
    Object.keys(sparks).forEach(function (name) {
      var source = sparks[name]; if (!source || !Array.isArray(source.dates) || !Array.isArray(source.closes)) return;
      var rows = [], upper = start;
      for (var i = source.dates.length - 1; i >= 0; i--) {
        var md = source.dates[i], value = source.closes[i];
        if (typeof md !== 'string' || !/^\d{2}-\d{2}$/.test(md) || typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
        var year = new Date(upper).getUTCFullYear();
        var t = Date.parse(year + '-' + md + 'T00:00:00Z');
        if (t > upper) t = Date.parse((year - 1) + '-' + md + 'T00:00:00Z');
        if (!Number.isFinite(t) || upper - t > 62 * day || new Date(t).toISOString().slice(5,10) !== md) continue;
        if (rows.length && t >= rows[rows.length - 1].t) continue;
        rows.push({ t:t, iso:new Date(t).toISOString().slice(0,10), value:value });
        upper = t - day;
      }
      if (rows.length >= 2) series[name] = rows.reverse();
    });
    function weekdayGap(left,right) {
      for (var t = left + day; t < right; t += day) {
        var w = new Date(t).getUTCDay();
        if (w > 0 && w < 6) return true;
      }
      return false;
    }
    function svg(tag,attrs) {
      var n = document.createElementNS(ns,tag);
      Object.keys(attrs).forEach(function(k) { n.setAttribute(k,String(attrs[k])); });
      chart.append(n); return n;
    }
    function show(n) {
      if (!points[n] || n === selected) return;
      selected = n;
      var p = points[n], history = points.slice(0,n+1);
      var baselines = {prior:points[n-1], low:history.reduce(function(a,b) {return a.value<=b.value?a:b;}), first:points[0]};
      labelDate.dateTime = p.iso; labelDate.textContent = p.iso; labelValue.textContent = fmt.format(p.value);
      slider.value = n; slider.setAttribute('aria-valuetext', p.iso + ' · ' + fmt.format(p.value));
      cursor.setAttribute('x1',p.x); cursor.setAttribute('x2',p.x);
      dot.setAttribute('cx',p.x); dot.setAttribute('cy',p.y);
      Object.keys(baselines).forEach(function (id) {
        var b=baselines[id], time=panel.querySelector('[data-compare-time="'+id+'"]'), diff=panel.querySelector('[data-compare-delta="'+id+'"]');
        time.textContent=b?b.iso:''; if(b) time.dateTime=b.iso; else time.removeAttribute('datetime');
        panel.querySelector('[data-compare-base="'+id+'"]').textContent=b?fmt.format(b.value):'—';
        var d=b?(p.value/b.value-1)*100:NaN;
        diff.textContent=Number.isFinite(d)?(d>0?'+':'')+d.toFixed(2)+'%':'—';
        diff.className=Number.isFinite(d)&&d!==0?(d>0?'up':'down'):'flat';
      });
    }
    function choose(name) {
      if (!series[name]) return;
      key=name; points=series[key]; selected=-1;
      var values=points.map(function(x){return x.value;}), min=Math.min.apply(null,values), max=Math.max.apply(null,values);
      var first=points[0].t, span=points[points.length-1].t-first;
      chart.replaceChildren();
      [18,71,124].forEach(function(y){svg('line',{x1:12,x2:528,y1:y,y2:y,class:'v3-trend-grid'});});
      points.forEach(function(p,i) {
        p.x=12+516*(p.t-first)/span; p.y=max===min?71:18+106*(max-p.value)/(max-min);
        if(i) {
          var prev=points[i-1], gap=weekdayGap(prev.t,p.t);
          svg('line',{x1:prev.x,y1:prev.y,x2:p.x,y2:p.y,class:gap?'v3-trend-line v3-trend-gap':'v3-trend-line'});
        }
      });
      cursor=svg('line',{y1:12,y2:130,class:'v3-trend-cursor'});
      dot=svg('circle',{r:4.5,class:'v3-trend-point'});
      options.forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.compareIndex===key));});
      panel.querySelector('.v3-compare-link').href='#detail/index/'+key;
      slider.max=points.length-1;
      show(points.length-1);
    }
    options.forEach(function(b){b.disabled=!series[b.dataset.compareIndex];b.addEventListener('click',function(){choose(b.dataset.compareIndex);});});
    if (!series.KOSPI && !series.KOSDAQ) return;
    slider.addEventListener('input',function(){show(Number(slider.value));});
    chart.addEventListener('pointermove',function(ev) {
      if (ev.pointerType !== 'mouse' && !ev.buttons) return;
      var rect=chart.getBoundingClientRect(), x=(ev.clientX-rect.left)*540/Math.max(1,rect.width);
      var nearest=points.reduce(function(cur,p,i){return Math.abs(p.x-x)<Math.abs(points[cur].x-x)?i:cur;},0);
      show(nearest);
    });
    choose(series.KOSPI?'KOSPI':'KOSDAQ');
    panel.hidden=false;
  })((DATA.market || {}).sparks, (DATA.meta || {}).market_date);

  /* v6 W2(2026-11-30) 데이터 분리 — 인라인 #site-data 는 core 만 담는다. 나머지는 data/*.json 을 필요할 때 1회 받아
     **같은 객체·배열에 채운다**(DET·IDX 를 쥔 기존 코드가 그대로 동작). 실패하면 빈 값 그대로 두고 1줄 안내만 한다.
     content-type 이 html 이면 JSON 으로 파싱하지 않는다(서비스워커·404 페이지가 HTML 을 돌려주는 경우). */
  var IDX = DATA.search_index || [];
  DATA.details = DATA.details || {};
  var PARTS = {}, PART_OK = {};
  function loadPart(name) {
    if (PARTS[name]) return PARTS[name];
    PARTS[name] = fetch('data/' + name + '.json', { cache: 'no-cache' }).then(function (r) {
      var ct = (r.headers.get('content-type') || '').toLowerCase();
      if (!r.ok || ct.indexOf('html') >= 0) throw new Error(name + ' ' + r.status);
      return r.json();
    }).then(function (part) {
      part = part && typeof part === 'object' ? part : {};
      if (name === 'detail') { Object.keys(part).forEach(function (k) { DATA.details[k] = part[k]; }); }
      else if (name === 'search') { (part.search_index || []).forEach(function (e) { IDX.push(e); }); }
      else if (name === 'search_rich') {
        var rich = part.rich || {};
        IDX.forEach(function (e) { var x = e && rich[e.t]; if (x) Object.keys(x).forEach(function (k) { e[k] = x[k]; }); });
      } else { Object.keys(part).forEach(function (k) { DATA[k] = part[k]; }); }
      PART_OK[name] = true;
      try { document.dispatchEvent(new CustomEvent('mr:data', { detail: name })); } catch (e) {}
      return true;
    }).catch(function (err) {
      PARTS[name] = null;                       // 다음 시도에서 다시 받는다
      try { (window.__errs = window.__errs || []).push('data ' + name + ': ' + err.message); } catch (e) {}
      return false;
    });
    return PARTS[name];
  }
  function partFailHtml(name) {
    return '<p class="part-fail">불러오지 못했습니다 · <button type="button" class="linkbtn" data-retry="' + name + '">다시 시도</button></p>';
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-retry]') : null;
    if (!b) return;
    loadPart(b.getAttribute('data-retry')).then(function (ok) { if (ok) { try { routeDetail(); } catch (e) {} } });
  });
  window.__MRload = loadPart;
  var CAL = DATA.cal_days || [];

  /* v5 P0(2026-11-29) 단일 원천 바인딩 — 같은 지표를 화면 두 곳에 박아 두면 값이 갈린다(타일 MDD 0.00% vs 표 −1.84%).
     정적 HTML 값은 생성 시점 사본일 뿐이고, 여기서 인라인 데이터 한 필드로 다시 채운다. 값이 없으면 '—'(0 으로 대체하지 않음). */
  (function bindSingleSource() {
    function signed(v) { return v == null || isNaN(v) ? '—' : (v < 0 ? '−' : (v > 0 ? '+' : '')) + Math.abs(v).toFixed(2) + '%'; }
    /* v6 W1: 공개 JSON 에는 내부 전략 ID 가 없다 — 표시용 뷰(bench.view)의 primary 행(코스피100 T+1) 한 필드만 쓴다 */
    var rows = ((DATA.scorecard || {}).bench || {}).view || [];
    var k100 = rows.filter(function (r) { return r.primary; })[0] || {};
    document.querySelectorAll('[data-bind="mdd-kospi100"]').forEach(function (el) { el.textContent = signed(k100.mdd); });
    var calAsOf = (DATA.schedule_meta || {}).as_of || (DATA.meta || {}).market_date;
    document.querySelectorAll('[data-bind="calendar.as_of"]').forEach(function (el) { el.textContent = calAsOf ? '기준 ' + calAsOf : '기준 —'; });
    function sectorBasis() {
      var asOf = DATA.sectors?.as_of;
      var market = DATA.meta?.market_date;
      document.querySelectorAll('[data-bind="sectors.as_of"], [data-bind="sectors.confirmed"]').forEach(function (el) {
        el.textContent = asOf ? '확정 자금 ' + asOf + (market && market > asOf ? ' · 최신 거래일 ' + market + ' 자료 미확인' : '') : '확정 자금 기준일 미확인';
      });
    }
    sectorBasis();
    function themeBasis() {
      var asOf = DATA.themes?.as_of;
      var badge = document.querySelector('[data-bind="themes.as_of"]');
      if (badge) badge.textContent = asOf ? asOf + ' 기준' : '테마 자료 기준일 미확인';
    }
    themeBasis();
    document.addEventListener('mr:data', function (ev) { if (ev.detail === 'board') themeBasis(); });
    var themes = document.getElementById('themes');
    if (themes) {
      if ('IntersectionObserver' in window) {
        var lookout = new IntersectionObserver(function (entries) {
          if (entries.some(function (e) { return e.isIntersecting; })) {
            lookout.disconnect();
            loadPart('board').then(themeBasis);
          }
        });
        lookout.observe(themes);
      } else loadPart('board').then(themeBasis);
    }
  })();

  /* v5 P0: 모바일 첫 화면의 지표별 기준 시각 — 한 줄 칩을 누르면 펼친다(목록은 지우지 않고 접기만). */
  document.querySelectorAll('.ds-toggle').forEach(function (b) {
    b.addEventListener('click', function () {
      var box = b.closest('.ds-strip');
      var open = !box.classList.contains('open');
      box.classList.toggle('open', open);
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });
  var form = document.getElementById('searchForm');
  var input = document.getElementById('q');
  var box = document.getElementById('sres');
  var sBtn = document.getElementById('searchBtn');
  var modal = document.getElementById('stockModal');
  var smBody = document.getElementById('smBody');
  var smClose = document.getElementById('smClose');
  var lastFocus = null;
  var rows = [], cursor = -1;

  function escAttr(s) { return esc(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cls(v) { return v == null ? 'flat' : (v > 0 ? 'up' : (v < 0 ? 'down' : 'flat')); }
  function pct(v) {
    if (v == null) return '';
    return (v > 0 ? '+' : (v < 0 ? '−' : '')) + Math.abs(v).toFixed(2) + '%';
  }
  function comma(v, d) {
    if (v == null) return '—';
    return Number(v).toLocaleString('ko-KR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  }
  function norm(s) { return String(s || '').toLowerCase().replace(/[\s\-_.·()]/g, ''); }
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function isCho(q) { return /^[ㄱ-ㅎ]+$/.test(q); }
  function choOf(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) out += CHO.charAt(Math.floor((c - 0xAC00) / 588));
      else out += s.charAt(i).toLowerCase();
    }
    return out;
  }
  function scoreOf(e, q, qCho) {
    var n = norm(e.n), t = String(e.t || '').toLowerCase();
    if (t === q) return 100;
    if (n === q) return 96;
    if (t.indexOf(q) === 0) return 88;
    if (n.indexOf(q) === 0) return 82;
    if (n.indexOf(q) > -1) return 64;
    if (qCho && e.hs && e.hs.indexOf(qCho) === 0) return 58;
    if (q.length > 1 && qCho && e.hs && e.hs.indexOf(qCho) > -1) return 42;
    if (t.indexOf(q) > -1) return 30;
    return 0;
  }
  function search() {
    var raw = input.value.replace(/^\s+|\s+$/g, '');
    var q = norm(raw);
    cursor = -1;
    if (q.length < 1) { box.hidden = true; box.innerHTML = ''; input.setAttribute('aria-expanded', 'false'); return; }
    var qCho = isCho(raw) ? raw : '';
    var hits = [];
    for (var i = 0; i < IDX.length; i++) {
      var s = scoreOf(IDX[i], q, qCho);
      if (s > 0) hits.push({ e: IDX[i], s: s + (IDX[i].a ? 2 : 0) - (IDX[i].m === 'ETF' ? 4 : 0) });
    }
    hits.sort(function (a, b) { return b.s - a.s; });
    hits = hits.slice(0, 8);
    rows = hits;
    if (!hits.length) {
      box.innerHTML = '<div class="sr-empty">‘' + esc(raw) + '’에 맞는 종목이 없습니다. 이름·초성·티커로 다시 입력해 보세요.</div>';
    } else {
      box.innerHTML = hits.map(function (h, i) {
        var e = h.e;
        var tags = [];
        if (e.k === 'sector') tags.push('섹터');
        if (e.k === 'event') tags.push('일정');
        if (e.pk) tags.push('관찰');
        if (e.sh != null) tags.push('공매도');
        if (e.sq != null && e.sq >= 40) tags.push('물량잠김');
        if (e.nd) tags.push('시세만');   // v6 W1: 상세 데이터가 없는 종목 — 상세 링크 대신 요약 모달만 연다
        var sub = (e.k === 'sector' ? '섹터' : (e.k === 'event' ? '일정 ' + (e.d || '') : e.m))
          + (e.p != null ? ' · ' + comma(e.p, 0) : '');
        if (e.c != null) sub += ' · ' + pct(e.c);
        box_last = i;
        return '<div class="sr" role="option" data-i="' + i + '" aria-selected="false">'
          + '<span class="sr-main"><span class="sr-name">' + esc(e.n) + '<span class="code">' + esc(e.t) + '</span></span>'
          + '<span class="sr-sub">' + esc(sub) + (tags.length ? ' · ' + esc(tags.join(' · ')) : '') + '</span></span>'
          + '<span class="sr-act">'
          + (e.a ? '<button class="sr-go" type="button" data-act="jump">이동</button>' : '')
          + (e.k ? '' : '<button class="sr-go sum" type="button" data-act="sum">요약</button>')
          + '</span></div>';
      }).join('');
    }
    box.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }
  var box_last = -1;
  function jumpEntry(e) {
    // v6 W2: 상세 파일을 아직 못 받았으면 받은 뒤에 다시 판단한다(상세/요약 모달 선택이 DET 에 달려 있다)
    if (e.k !== 'event' && e.k !== 'sector' && !PART_OK.detail) {
      loadPart('detail').then(function (ok) {
        if (ok) jumpEntry(e);
        else openStock(e);
      });
      return;
    }
    if (e.k === 'event') {
      hideSearch();
      if (e.cal != null && e.cal >= 0) { openDay(e.cal); } else { location.hash = '#calendar'; }
      return;
    }
    if (e.a && document.getElementById(e.a)) {
      jumpTo(e.a);
      hideSearch();
      return;
    }
    // 2026-11-27: 종목·ETF는 상세페이지로, 상세 데이터가 없으면 요약 모달로
    if (e.m === 'ETF' && (DET.etfs || {})[e.t]) {
      hideSearch();
      window.SiteCore.bus.onEntitySelect('etf:' + e.t, 'search');
      return;
    }
    if ((DET.stocks || {})[e.t]) {
      hideSearch();
      window.SiteCore.bus.onEntitySelect('stock:' + e.t, 'search');
      return;
    }
    openStock(e);
  }
  function hideSearch() {
    box.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    if (form) form.classList.remove('open');
  }

  if (input) {
    input.addEventListener('input', search);
    input.addEventListener('focus', function () { if (input.value) search(); });
    // v6 W2: 검색을 시작하면 결과 카드·상세에 필요한 파일을 그때 1회 받는다(첫 화면에서는 받지 않음)
    function warm() { loadPart('search').then(function () { loadPart('search_rich'); loadPart('detail'); loadPart('board'); }); }
    input.addEventListener('focus', warm);
    document.addEventListener('mr:data', function (ev) { if (input.value && (ev.detail === 'search' || ev.detail === 'search_rich')) search(); });
    input.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (!rows.length) return;
        cursor = (cursor + (ev.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
        Array.prototype.forEach.call(box.querySelectorAll('.sr'), function (el, i) {
          el.classList.toggle('on', i === cursor);
          el.setAttribute('aria-selected', i === cursor ? 'true' : 'false');
        });
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        var pick = rows[cursor > -1 ? cursor : 0];
        if (pick) jumpEntry(pick.e);
      } else if (ev.key === 'Escape') {
        hideSearch();
        input.blur();
      }
    });
    if (form) form.addEventListener('submit', function (ev) { ev.preventDefault(); });
  }
  if (box) {
    box.addEventListener('click', function (ev) {
      var act = ev.target.getAttribute && ev.target.getAttribute('data-act');
      var row = ev.target.closest ? ev.target.closest('.sr') : null;
      if (!row) return;
      var e = rows[Number(row.getAttribute('data-i'))];
      if (!e) return;
      if (act === 'sum') { openStock(e.e); hideSearch(); return; }
      if (act === 'jump') { jumpTo(e.e.a); hideSearch(); return; }
      jumpEntry(e.e);
    });
  }
  if (sBtn && form) {
    sBtn.addEventListener('click', function () {
      form.classList.toggle('open');
      if (form.classList.contains('open') && input) input.focus();
    });
  }
  document.addEventListener('click', function (ev) {
    if (!form) return;
    if (form.contains(ev.target)) return;
    if (sBtn && (ev.target === sBtn || sBtn.contains(ev.target))) return;
    hideSearch();
  });
  document.addEventListener('keydown', function (ev) {
    var tag = (ev.target && ev.target.tagName) || '';
    if (ev.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && !modalOpen()) {
      ev.preventDefault();
      if (form) form.classList.add('open');
      if (input) { input.focus(); input.select(); }
    }
    if (ev.key === 'Escape' && modalOpen()) closeModal();
  });

  /* 모달 */
  function modalOpen() { return modal && !modal.hidden; }
  function openModal(html) {
    if (!modal) return;
    lastFocus = document.activeElement;
    smBody.innerHTML = html;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    if (smClose) smClose.focus();
  }
  function closeModal() {
    if (!modal) return;
    modal.hidden = true;
    smBody.innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  if (smClose) smClose.addEventListener('click', closeModal);
  if (modal) modal.addEventListener('click', function (ev) {
    var t = ev.target;
    if (t.getAttribute && t.getAttribute('data-close')) closeModal();
  });

  function cell(label, value, sub) {
    return '<div class="sm-cell"><span>' + esc(label) + '</span><b>' + value + '</b>'
      + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</div>';
  }

  function openStock(e) {
    var head = '<div class="sm-head"><div><h3 id="smTitle">' + esc(e.n)
      + '<span class="code">' + esc(e.t) + '</span></h3>'
      + '<div class="sm-sub">' + esc(e.m) + (e.d ? ' · ' + esc(e.d) + ' 종가 기준' : ' (가격 정보 없음)') + '</div></div>'
      + '<div class="sm-px"><b>' + (e.p != null ? comma(e.p, 0) : '—') + '</b>'
      + '<span class="chg ' + cls(e.c) + '">' + pct(e.c) + '</span></div></div>';

    var cells = [];
    if (e.m === 'ETF') {
      if (e.div != null) cells.push(cell('분배율(TTM)', e.div.toFixed(2) + '%', '최근 1년'));
      if (e.ter != null) cells.push(cell('총보수', e.ter.toFixed(2) + '%', '연 기준'));
      if (!cells.length) cells.push(cell('구분', 'ETF', '구성은 ETF 2안 참고'));
    } else {
      if (e.fr != null) cells.push(cell('외인 지분율', e.fr.toFixed(2) + '%',
        e.frd != null ? '전일 ' + (e.frd > 0 ? '+' : '') + e.frd.toFixed(2) + 'p' : ''));
      if (e.fl != null) cells.push(cell('유통비율', e.fl.toFixed(1) + '%', '주요주주·자사주 제외'));
      if (e.sh != null) cells.push(cell('공매도 비중', e.sh.toFixed(2) + '%',
        e.sh5 != null ? '5일 ' + (e.sh5 > 0 ? '+' : '') + e.sh5.toFixed(2) + 'p' : (e.shb != null ? '잔량 ' + e.shb.toFixed(2) + '%' : '')));
      if (e.per != null) cells.push(cell('PER', e.per.toFixed(1) + '배',
        e.up != null ? '컨센 ' + (e.up > 0 ? '+' : '') + e.up.toFixed(0) + '%' : '공개 재무'));
      if (e.atr != null) cells.push(cell('20일 ATR', e.atr.toFixed(2) + '%', '변동성 기준'));
      if (e.sq != null) cells.push(cell('품절 점수', e.sq.toFixed(1), '유통물량 잠김 정도'));
      if (e.tn != null) cells.push(cell('회전율', e.tn.toFixed(1) + '%', '유통주식수 대비'));
      cells.push(cell('구분', esc(e.m), e.sec ? esc(e.sec) : ''));
    }
    var grid = cells.join('');

    var body = '';
    if (e.pk) {
      var p = e.pk;
      body += '<div class="sm-row"><span>선점 타점</span><div>#' + p.rank + ' · ' + esc(p.grade || '')
        + ' · ' + (p.sc != null ? p.sc.toFixed(1) + '점' : '')
        + '<br>1차 ' + comma(p.e1, 0) + ' · 목표 ' + comma(p.tgt, 0)
        + ' · 무효가 ' + comma(p.stop, 0) + (p.rr ? ' · 손익비(진입가·무효가 기준) ' + Number(p.rr).toFixed(2) : '') + '</div></div>';
    }
    if (e.rs) body += '<div class="sm-row"><span>리서치</span><div>' + esc(e.rs) + '</div></div>';
    if (e.etf && e.etf.length) {
      body += '<div class="sm-row"><span>연관 ETF</span><div>'
        + e.etf.map(function (x) { return esc(x[1]) + ' <b>' + x[2].toFixed(2) + '%</b>'; }).join(' · ')
        + '</div></div>';
    }
    var links = '';
    if (e.pk) links += '<a class="sm-chip link" href="#pick-' + esc(e.t) + '" data-jump="1">타점 카드로</a>';
    if (document.getElementById('tl-' + e.t)) links += '<a class="sm-chip link" href="#tl-' + esc(e.t) + '" data-jump="1">타임라인</a>';
    if (document.getElementById('flow-st-' + e.t)) links += '<a class="sm-chip link" href="#flow-st-' + esc(e.t) + '" data-jump="1">수급 표로</a>';
    if (document.getElementById('sq-' + e.t)) links += '<a class="sm-chip link" href="#sq-' + esc(e.t) + '" data-jump="1">품절 표로</a>';
    if (e.m === 'ETF') links += '<a class="sm-chip link" href="#etf" data-jump="1">ETF 2안으로</a>';
    if (e.m === 'ETF' && (DET.etfs || {})[e.t]) links += '<a class="sm-chip link" href="#detail/etf/' + esc(e.t) + '">ETF 상세페이지</a>';
    else if ((DET.stocks || {})[e.t]) links += '<a class="sm-chip link" href="#detail/stock/' + esc(e.t) + '">종목 상세페이지</a>';
    else if (e.nd && (e.m === 'KOSPI' || e.m === 'KOSDAQ') && /^[A-Z0-9]{6}$/.test(String(e.t))) {
      links += '<a class="sm-chip link" href="#detail/stock/' + encodeURIComponent(e.t) + '?sec=chart">공개 차트 조회</a>';
    }
    links += '<a class="sm-chip link" href="#scorecard" data-jump="1">성적표</a>';

    openModal(head + '<div class="sm-grid">' + grid + '</div>' + body
      + (links ? '<div class="sm-chips">' + links + '</div>' : '')
      + '<p class="sm-note">표시된 값은 기준일 종가·확정치입니다. 잠정치나 집계 지연 값은 기준일을 함께 적었습니다.</p>');
  }

  function openDay(i) {
    var d = CAL[i];
    if (!d) return;
    var head = '<div class="sm-head"><div><h3 id="smTitle">' + esc(d.md) + ' (' + esc(d.dow) + ')</h3>'
      + '<div class="sm-sub">' + (d.kind === 'past' ? '지난 결과' : (d.kind === 'future' ? '조건부 시나리오' : '예정 일정'))
      + '</div></div>'
      + (d.kind === 'past'
        ? '<div class="sm-px"><b>' + comma(d.close, 2) + '</b><span class="chg ' + cls(d.chg) + '">' + pct(d.chg) + '</span></div>'
        : '') + '</div>';
    var body = '';
    if (d.kind === 'past') {
      body += '<div class="sm-row"><span>당시 판정</span><div>' + esc(d.verdict || '—') + '</div></div>';
      if (d.driver) body += '<div class="sm-row"><span>그날 재료</span><div>' + esc(d.driver) + '</div></div>';
      if (d.scenario) body += '<div class="sm-row"><span>당시 시나리오</span><div>' + esc(d.scenario) + '</div></div>';
    }
    if (d.kind === 'future') {
      if (d.event_title) body += '<div class="sm-row"><span>이벤트</span><div>' + esc(d.event_title) + '</div></div>';
      var c = d.call || {}, p = d.put || {};
      body += '<div class="sm-row"><span>콜 조건</span><div>' + esc(c.cond || '—')
        + (c.target ? ' → 목표 ' + comma(c.target, 0) : '') + '</div></div>';
      body += '<div class="sm-row"><span>풋 조건</span><div>' + esc(p.cond || '—')
        + (p.target ? ' → 목표 ' + comma(p.target, 0) : '') + '</div></div>';
    }
    if ((d.macro || []).length) {
      body += '<div class="sm-row"><span>지표</span><div>'
        + d.macro.map(function (m) {
          var rng = (m.l != null && m.h != null) ? '예상 ' + comma(m.l, Math.abs(m.l) >= 1000 ? 0 : 2)
            + '~' + comma(m.h, Math.abs(m.h) >= 1000 ? 0 : 2) + ' · ' : '';
          return esc(m.n) + ' — ' + rng + '실제 ' + (m.a != null ? comma(m.a, Math.abs(m.a) >= 1000 ? 0 : 2) : '—')
            + ' <b class="' + (m.a == null || m.hit == null ? '' : m.hit ? 'up' : 'down') + '">' + (m.a == null ? '미발표/확인 대기' : m.hit == null ? '채점 대기' : m.hit ? '범위 안' : '범위 밖') + '</b>';
        }).join('<br>') + '</div></div>';
    }
    if ((d.events || []).length) {
      body += '<div class="sm-row"><span>일정</span><div>'
        /* v5 P0: 칸 날짜는 한국장 반영일 — 발표 시각은 al(발표일·시각·반영일) 로 따로 적는다. */
        + d.events.map(function (e) { return esc(e.n) + (e.al ? ' <em class="ev-at">' + esc(e.al) + '</em>' : (e.t ? ' ' + esc(e.t) : '')); }).join('<br>') + '</div></div>';
    }
    var chips = '';
    if (d.kind === 'past' && d.iso) chips += '<a class="sm-chip link" href="#cal-' + esc(d.iso) + '" data-jump="1">목록에서 보기</a>';
    if (d.iso) chips += '<a class="sm-chip link" href="#day/' + esc(d.iso) + '">거래일 상세</a>';
    if (d.kind === 'future' && d.iso) chips += '<a class="sm-chip link" href="#cf-' + esc(d.iso) + '" data-jump="1">조건 카드로</a>';
    chips += '<a class="sm-chip link" href="#scorecard" data-jump="1">성적표</a>';
    openModal(head + body + '<div class="sm-chips">' + chips + '</div>');
  }

  document.addEventListener('click', function (ev) {
    var c = ev.target.closest ? ev.target.closest('[data-cal]') : null;
    if (c) { openDay(Number(c.getAttribute('data-cal'))); return; }
    var j = ev.target.closest ? ev.target.closest('[data-jump]') : null;
    if (j) {
      ev.preventDefault();
      var href = j.getAttribute('href') || '';
      closeModal();
      if (href.length > 1) setTimeout(function () { jumpTo(href.slice(1)); }, 80);
    }
  });
  /* 달력에서 '목록 보기'로 갈 때 목록 뷰로 전환 */
  window.addEventListener('hashchange', function () {
    var h = location.hash || '';
    if (h.indexOf('#cal-') === 0 || h.indexOf('#cf-') === 0 || h === '#schedule') setView('list');
  });

  /* 10) 🔍 지수·종목·ETF 상세페이지 (#detail/stock|etf|index/{code}) */
  var DET = DATA.details || {};
  var dRoot = document.getElementById('detailRoot');
  var dMain = document.getElementById('main');
  function won(v, d) {
    if (v == null || v === '') return '—';
    return Number(v).toLocaleString('ko-KR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  }
  function pct2(v) {
    if (v == null) return '—';
    return (v > 0 ? '+' : (v < 0 ? '−' : '')) + Math.abs(v).toFixed(2) + '%';
  }
  function pp(v) {
    if (v == null) return '—';
    return (v > 0 ? '+' : (v < 0 ? '−' : '')) + Math.abs(v).toFixed(2) + 'p';
  }
  function eok(v) {
    if (v == null) return '—';
    var a = Math.abs(Number(v));
    var sign = v < 0 ? '−' : (v > 0 ? '+' : '');
    if (a >= 9999.5) {
      var jo = Math.floor(a / 10000);
      var rest = Math.round(a - jo * 10000);
      return sign + jo + '조' + (rest ? ' ' + rest.toLocaleString('ko-KR') + '억' : '');
    }
    return sign + Math.round(a).toLocaleString('ko-KR') + '억';
  }
  function sparkPath(closes, w, h) {
    if (!closes || closes.length < 2) return '';
    var mn = Math.min.apply(null, closes), mx = Math.max.apply(null, closes);
    var span = (mx - mn) || 1;
    var pts = closes.map(function (c, i) {
      var x = (i / (closes.length - 1)) * w;
      var y = h - ((c - mn) / span) * (h - 6) - 3;
      return x.toFixed(1) + ',' + y.toFixed(1);
    });
    return '<svg class="d-spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">'
      + '<polyline points="' + pts.join(' ') + '" fill="none" stroke="currentColor" stroke-width="1.8" '
      + 'stroke-linejoin="round" stroke-linecap="round"/></svg>';
  }
  function kv(label, value, sub) {
    return '<div><span>' + esc(label) + '</span><b>' + value + '</b>' + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</div>';
  }
  /* 누를 수 있는 kv 타일 — 같은 모양을 유지하면서 기간별 상세(드릴다운)를 연다.
     div 대신 button 을 쓰는 이유는 키보드(Tab·Enter·Space)로도 열리게 하기 위해서다. */
  /* 누를 수 있는 kv 타일 중 '다른 화면으로 가는' 것 — 버튼 대신 링크로 두어 새 탭·키보드가 그대로 동작한다. */
  function kvLink(label, value, sub, href) {
    return '<a class="d-kv-act" href="' + escAttr(href) + '"><span>' + esc(label) + '</span><b>' + value + '</b>'
      + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</a>';
  }
  function kvAct(label, value, sub, metric) {
    return '<button type="button" class="d-kv-act" data-idx-drill="' + esc(metric) + '" aria-pressed="false">'
      + '<span>' + esc(label) + '</span><b>' + value + '</b>' + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</button>';
  }
  /* v5 P0(2026-11-29): 산출물이 없는 검증 표기를 지우고, 계산기가 실제로 쓰는 손절 기준을 이름으로 적는다.
     basis — 'plan'이면 타점 카드 무효가(신호가 깨지는 가격), 'atr'이면 타점이 없는 종목이라 ATR 손절밴드로 대신 계산. */
  function calcBox(entry, stop, atrPct, atrStop, note, basis, atrRr) {
    if (!entry || !stop) return '';
    var bName = basis === 'atr' ? 'ATR 손절밴드' : '무효가';
    return '<div class="poscalc" data-entry="' + entry + '" data-stop="' + stop + '" data-price="' + entry + '">'
      + '<div class="pc-head"><b>포지션 계산기</b><span>' + bName + ' 기준 · 권유 아님</span></div>'
      + '<div class="pc-fields">'
      + '<label>총 투자금<input type="text" inputmode="numeric" class="pc-cap" value="10,000,000" aria-label="총 투자금"></label>'
      + '<label>1회 허용 손실<input type="number" step="0.1" min="0.1" max="10" class="pc-risk" value="0.5" aria-label="1회 허용 손실률">%</label>'
      + '</div>'
      + '<div class="pc-out" aria-live="polite"><span>매수 가능 수량 <b class="pc-qty">—</b></span>'
      + '<span>예상 손실 <b class="pc-loss">—</b></span><span>주문 금액 <b class="pc-amt">—</b></span>'
      + '<span>총 투자금 대비 <b class="pc-w">—</b></span></div>'
      + (atrPct ? '<span class="pc-note">20일 ATR ' + atrPct.toFixed(2) + '% · ATR 손절밴드(변동성 기준 참고폭) ' + pct2(atrStop)
        + (atrRr != null ? ' · ATR 밴드 기준 손익비 ' + Number(atrRr).toFixed(2) : '')
        + (basis === 'atr' ? '' : ' — 수량 계산에는 쓰지 않습니다') + '</span>' : '')
      + '<p class="pc-note">1회 허용 손실은 <b>' + bName + '</b> 기준입니다 — '
      + (note || ('진입 ' + won(entry) + '원 · ' + bName + ' ' + won(stop) + '원')) + '. 허용 손실을 넘지 않는 수량만 계산합니다(수수료·세금 제외).</p>'
      + '</div>';
  }

  function bindCalc(root) {
    Array.prototype.forEach.call(root.querySelectorAll('.poscalc'), function (box) {
      var entry = Number(box.getAttribute('data-entry')) || 0;
      var stop = Number(box.getAttribute('data-stop')) || 0;
      var capEl = box.querySelector('.pc-cap');
      var riskEl = box.querySelector('.pc-risk');
      var qtyEl = box.querySelector('.pc-qty');
      var lossEl = box.querySelector('.pc-loss');
      var amtEl = box.querySelector('.pc-amt');
      var wEl = box.querySelector('.pc-w');
      function num(sel) {
        var raw = String(sel.value || '').replace(/[^\d.]/g, '');
        return Number(raw) || 0;
      }
      function run() {
        var cap = num(capEl);
        var riskPct = num(riskEl);
        if (!entry || !stop || stop >= entry || !cap || !riskPct) {
          qtyEl.textContent = '—'; lossEl.textContent = '—'; amtEl.textContent = '—'; wEl.textContent = '—';
          return;
        }
        var perShare = entry - stop;
        var budget = cap * riskPct / 100;
        var qtyByRisk = Math.floor(budget / perShare);
        var qtyByCap = Math.floor(cap / entry);
        var qty = Math.max(0, Math.min(qtyByRisk, qtyByCap));
        var loss = qty * perShare;
        var amt = qty * entry;
        qtyEl.textContent = qty.toLocaleString('ko-KR') + '주';
        lossEl.textContent = won(Math.round(loss)) + '원';
        amtEl.textContent = won(Math.round(amt)) + '원';
        wEl.textContent = cap ? ((amt / cap) * 100).toFixed(1) + '%' : '—';
        var lim = (qtyByRisk < qtyByCap) ? '손실 한도 기준' : '투자금 한도 기준';
        qtyEl.setAttribute('title', lim);
      }
      capEl.addEventListener('input', run);
      capEl.addEventListener('focus', function () { capEl.value = String(num(capEl) || ''); });
      capEl.addEventListener('blur', function () { capEl.value = won(num(capEl)); run(); });
      riskEl.addEventListener('input', run);
      run();
    });
  }

  function detailNotFound(kind, code) {
    return '<div class="wrap d-wrap"><div class="d-top"><button class="d-back" type="button" data-dback="1">← 돌아가기</button>'
      + '<div class="d-title"><h2>자료 없음<span class="code">' + esc(kind) + '/' + esc(code) + '</span></h2>'
      + '<div class="d-sub">이 항목의 상세 데이터가 아직 없습니다. 검색창에서 다른 종목을 찾아보세요.</div></div></div></div>';
  }

  /* v6 W3 상세 허브 — 막다른 길(링크 3개)이던 상세에서 이어지는 곳.
     2026-12-12 UI·UX 2단계 #16: 링크를 14개에서 4개(차트·수급·업종·리포트)로 줄이고 새 주소(#view/…)로 바꿨다. */
  function hubLinks(d) {
    var out = [], has = function (id) { return !!document.getElementById(id); };
    function a(href, t) { out.push('<a href="' + esc(href) + '">' + esc(t) + '</a>'); }
    /* 차트 — 이 화면의 차트 구역을 바로 연다 */
    /* 가격 차트 이동은 상세 머리글에 한 번만 둔다. */
    /* 수급 — 이 종목의 오늘 수급 표가 있으면 그 자리로, 없으면 수급 화면으로 */
    if (has('flow-st-' + d.c)) a('#flow-st-' + d.c, '오늘 수급'); else a('#view/explore/flow', '수급·공매도');
    /* 업종 — 오늘 상위 업종이면 그 카드로 */
    var secIdx = -1;
    (((DATA.sectors || {}).inflow) || []).forEach(function (s, i) { if (s && s.name === d.sec) secIdx = i; });
    if (secIdx >= 0 && has('sec-' + secIdx)) a('#sec-' + secIdx, '업종 · ' + d.sec);
    else a('#view/market/sectors', '업종 자금이동');
    /* 리포트 — 우리 리포트(별도 페이지)와 일정 중 하나만 더 붙여 최대 4개 */
    a('reports/index.html', '우리 리포트');
    return '<section class="card d-card wide d-hub"><h3>이 종목에서 이어 보기 <em>수급·업종·리포트</em></h3>'
      + '<div class="hub-links">' + out.join('') + '</div></section>';
  }

  function renderStock(d) {
    /* 공개 시세 필드(px)는 발행 규칙상 비어 있고, 승인된 일봉 계열(series)의 마지막 종가로 보여 준다. */
    var s0 = d.series || [];
    var lastClose = d.px != null ? d.px : (s0.length ? s0[s0.length - 1] : null);
    var band = (d.fund && d.fund.low52 != null && d.fund.high52 != null)
      ? [d.fund.low52, d.fund.high52]
      : (s0.length > 1 ? [Math.min.apply(null, s0), Math.max.apply(null, s0)] : null);
    var h = '<div class="wrap d-wrap"><div class="d-top">'
      + '<button class="d-back" type="button" data-dback="1">← 돌아가기</button>'
      + '<div class="d-title"><h2>' + esc(d.n) + '<span class="code">' + esc(d.c) + '</span></h2>'
      + '<div class="d-sub">' + esc(d.m) + (d.sec ? ' · ' + esc(d.sec) : '') + (d.d ? ' · ' + esc(d.d) + ' 기준' : '') + '</div></div>'
      + '<div class="d-price"><b>' + (lastClose != null ? won(lastClose) : '—') + '</b>'
      + '<span class="' + cls(d.chg) + '">' + pct2(d.chg) + '</span></div></div>'
      + '<div class="d-grid">';
    if (window.RadarChart) h += RadarChart.html('stock', d.c, d.m);

    /* 시세 */
    h += '<section class="card d-card wide stock-quote-summary"><h3>시세·등락 <em>' + (s0.length ? '최근 ' + s0.length + '거래일' : '보유 시세 자료 없음') + '</em></h3>'
      + '<div class="' + cls(d.chg) + '">' + sparkPath(d.series || [], 320, 56) + '</div>'
      + '<div class="d-kv">'
      + kv('현재가', lastClose != null ? won(lastClose) + '원' : '—', d.d ? d.d + ' 종가' : '')
      + kv('전일 대비', '<span class="' + cls(d.chg) + '">' + pct2(d.chg) + '</span>', '')
      + kv('52주 밴드', band ? won(band[0]) + '~' + won(band[1]) : '—', (d.fund && d.fund.low52 != null) ? '' : '확인된 일봉 기준')
      + '</div>'
      + '<p class="d-hint">' + (function () {
          var s2 = d.series || [];
          if (s2.length < 2) return '종가 흐름을 그릴 관측값이 충분하지 않습니다. 가격 차트의 기준일은 별도로 표시합니다.';
          var mn = Math.min.apply(null, s2), mx = Math.max.apply(null, s2);
          return '최근 ' + s2.length + '거래일 종가 흐름 — 최저 ' + won(mn) + '원 · 최고 ' + won(mx) + '원. 가격 차트의 기준일은 별도로 표시합니다.';
        })() + '</p></section>';

    /* 펀더멘털 */
    var f = d.fund;
    if (f) {
      h += '<section class="card d-card"><h3>펀더멘털 <em>공개 재무·컨센서스 ' + esc(f.date || '') + '</em></h3><div class="d-kv">'
        + kv('PER', f.per != null ? f.per.toFixed(1) + '배' : '—', f.cns_per != null ? '추정 ' + f.cns_per.toFixed(1) + '배' : '')
        + kv('PBR', f.pbr != null ? f.pbr.toFixed(2) + '배' : '—', f.bps != null ? 'BPS ' + won(f.bps) : '')
        + kv('ROE', f.roe_annual != null ? f.roe_annual.toFixed(1) + '%' : (f.roe != null ? f.roe.toFixed(1) + '%' : '—'), '연환산')
        + kv('배당수익률', f.div_yield != null ? f.div_yield.toFixed(2) + '%' : '—', f.dps != null ? 'DPS ' + won(f.dps) + '원' : '')
        + kv('컨센서스 목표', f.target != null ? won(f.target) + '원' : '—', f.upside != null ? pct2(f.upside) : '')
        + kv('투자의견', f.rec_mean != null ? f.rec_mean.toFixed(1) + ' / 5' : '—', '5=매수 우위')
        + kv('영업이익(당기)', f.op_annual != null ? won(f.op_annual) + '억' : '—', f.op_annual_yoy != null ? pct2(f.op_annual_yoy) + ' YoY' : '')
        + kv('영업이익(분기)', f.op_q != null ? won(f.op_q) + '억' : '—', f.op_q_qoq != null ? pct2(f.op_q_qoq) + ' QoQ' : '')
        + kv('실적 모멘텀', f.momentum != null ? f.momentum.toFixed(0) + '점' : '—', f.fiscal_a || '')
        + '</div></section>';
    }

    /* ATR · 포지션 계산기 */
    var a = d.atr;
    h += '<section class="card d-card wide"><h3>20일 ATR · 포지션 계산기 <em>변동성 기준</em></h3>';
    if (a) {
      h += '<div class="d-kv">'
        + kv('ATR20', a.atr20 != null ? won(a.atr20) + '원' : '—', a.atr_pct != null ? a.atr_pct.toFixed(2) + '%' : '')
        + kv('변동성 국면', a.regime || '—', a.rank20 != null ? '20일 백분위 ' + a.rank20.toFixed(0) : '')
        /* v5 P0: 손익비를 두 기준으로 계산하므로 기준을 이름 안에 넣는다(카드·상세 동일 규칙).
           UI·UX 1단계 #3(2026-12-12): 이름에 산출일까지 붙여 화면마다 다른 날짜의 값이 섞이지 않게 한다. */
        + kv('ATR 손절밴드', a.stop_band != null ? won(a.stop_band) : '—', a.stop_dist != null ? pct2(a.stop_dist) + ' (1.5×ATR · 변동성 참고폭)' : '')
        + kv('ATR 목표밴드', a.target_band != null ? won(a.target_band) : '—', a.target_dist != null ? pct2(a.target_dist) + ' (2.5×ATR)' : '')
        + kv('ATR 손익비' + (a.date ? '(' + String(a.date).slice(5).replace('-', '/') + ')' : ''), a.rr != null ? a.rr.toFixed(2) : '—', '목표밴드 ÷ 손절밴드')
        + (d.pick && d.pick.rr != null ? kv('계획 손익비' + (d.pick.run_at ? '(' + String(d.pick.run_at).slice(5, 10).replace('-', '/') + ' 산출)' : ''), Number(d.pick.rr).toFixed(2), '진입가·무효가 기준 · 타점 카드와 같은 값') : '')
        + kv('산출 근거', a.bars != null ? a.bars + '봉' : '—', a.date || '')
        + '</div>';
    } else {
      h += '<p class="d-hint">ATR 데이터가 아직 없습니다.</p>';
    }
    var plan = d.plan || {};
    /* 타점이 있으면 카드 무효가로, 없으면 ATR 손절밴드로 계산한다 — 어느 쪽인지 basis 로 넘겨 화면에 적는다. */
    var basis = plan.stop ? 'plan' : 'atr';
    h += calcBox(plan.entry || d.px, plan.stop || (a && a.stop_band), a && a.atr_pct, a && a.stop_dist,
      d.pick ? ('타점 카드 기준 · 1차 관찰 ' + won(plan.entry) + '원 · 무효가 ' + won(plan.stop) + '원') : '',
      basis, a && a.rr)
      + (d.pick && plan.stop && plan.entry && a && a.atr_pct
        ? '<p class="d-hint">무효가(신호가 깨지는 가격)는 1차 관찰가 대비 ' + pct2((plan.stop / plan.entry - 1) * 100)
          + ' — ATR 대비 ' + (Math.abs(plan.stop / plan.entry - 1) * 100 / a.atr_pct).toFixed(2) + '배입니다. '
          + 'ATR 손절밴드 ' + pct2(a.stop_dist) + '는 변동성 기준 참고폭이며 무효가와 다른 값입니다.</p>' : '')
      + '</section>';

    /* 수급·유통비율 */
    var fl = d.float || {}, fm = d.fm || {}, sh = d.sh || {};
    h += '<section class="card d-card" id="sec-flow"><h3>수급 · 유통비율 <em>공개 지분 기준</em></h3><div class="d-kv">'
      + kv('외인 지분율', fm.fr != null ? fm.fr.toFixed(2) + '%' : '—', fm.frd != null ? pp(fm.frd) + ' 전일' : '')
      + kv('유통비율', fl.float != null ? fl.float.toFixed(1) + '%' : '—',
           fl.float != null ? '주요주주·자사주 제외' : '공개 지분 없음')
      + kv('내부자·주요주주', fl.insider != null ? fl.insider.toFixed(1) + '%' : '—', fl.disclosed != null ? '공개 지분 ' + fl.disclosed.toFixed(1) + '%' : '')
      + kv('회전율', fm.turn != null ? fm.turn.toFixed(1) + '%' : '—',
           fm.turn != null ? '유통주식수 대비' : '수급 집계 전')
      + kv('품절 점수', fm.sq != null ? fm.sq.toFixed(1) : '—', '유통물량 잠김 정도')
      + kv('상장주식수', fl.shares != null ? won(fl.shares) + '주' : '—', '')
      + '</div></section>';

    /* 공매도 5/20일 */
    h += '<section class="card d-card" id="sec-short"><h3>공매도 5·20일 추이 <em>' + esc(sh.date || '') + ' 기준</em></h3>'
      + '<div class="d-kv">'
      + kv('공매도 비중', sh.ratio != null ? sh.ratio.toFixed(2) + '%' : '—', '거래량 기준')
      + kv('5일 변화', '<span class="' + cls(sh.chg5) + '">' + pp(sh.chg5) + '</span>', '비중 증감')
      + kv('20일 변화', '<span class="' + cls(sh.chg20) + '">' + pp(sh.chg20) + '</span>', '비중 증감')
      + kv('잔량 5일', sh.balance5 != null ? pct2(sh.balance5) : '—', '집계 ' + (sh.lag != null ? sh.lag + '일 지연' : '—'))
      + kv('신호', ({ STRONG_PRESSURE: '압력 강화', PRESSURE: '압력', COVER: '숏커버', STRONG_COVER: '숏커버 강함', NEUTRAL: '중립' })[sh.signal] || '—', '')
      + kv('현재 비중 순위', sh.rank20 != null ? sh.rank20.toFixed(0) + ' 백분위' : '—', '최근 20관측 중')
      + '</div><p class="d-hint">비중이 줄면 숏커버(매수 여력), 늘면 공매도 압력으로 읽습니다. 잔량은 공개분·2~3거래일 지연입니다.</p></section>';

    /* 타임라인 */
    var tl = (DATA.timelines || {})[d.c];
    if (tl && (tl.points || []).length) {
      h += '<section class="card d-card wide"><h3>변곡점 타임라인 <em>' + esc(tl.start || '') + ' ~ ' + esc(tl.end || '') + '</em></h3>'
        + '<div class="tbl-wrap"><table class="d-tbl"><thead><tr><th>날짜</th><th>등락</th><th>구분</th><th>같은 날 재료</th></tr></thead><tbody>';
      (tl.points || []).forEach(function (pt) {
        h += '<tr><td>' + esc(pt.date) + '</td><td class="num ' + cls(pt.chg) + '">' + pct2(pt.chg) + '</td>'
          + '<td>' + esc(pt.kind) + '</td><td>' + esc((pt.cause || {}).text || '') + '</td></tr>';
      });
      h += '</tbody></table></div>';
      if ((tl.common || []).length) {
        h += '<div class="d-hint">같은 기간 글로벌 이벤트(발표 시차 보정 · 다음 한국 거래일 기준): '
          + (tl.common || []).map(function (c) { return esc(c.date + ' ' + c.label); }).join(' / ') + '</div>';
      }
      if ((tl.future || []).length) {
        h += '<div class="d-hint">다가오는 일정: '
          + (tl.future || []).map(function (e) { return esc((e.announce_label || (e.date + ' ' + (e.time || ''))) + ' ' + e.name); }).join(' / ') + '</div>';
      }
      h += '</section>';
    }

    /* 연관 ETF */
    if ((d.etfs || []).length) {
      h += '<section class="card d-card wide" id="sec-etf"><h3>연관 ETF <em>구성 비중 상위</em></h3><div class="d-chips">';
      d.etfs.forEach(function (e) {
        h += '<a class="d-chip" href="#detail/etf/' + esc(e[0]) + '"><b>' + esc(e[1]) + '</b>'
          + '<span>' + (e[2] != null ? e[2].toFixed(2) + '%' : '') + '</span>'
          + (e[3] ? '<em class="' + cls(e[3]) + '">' + pp(e[3]) + '</em>' : '') + '</a>';
      });
      h += '</div></section>';
    }
    h += hubLinks(d);                               // v6 W3: 상세 허브 링크 묶음
    h += '</div></div>';
    return h;
  }

  function renderEtf(d) {
    var h = '<div class="wrap d-wrap"><div class="d-top">'
      + '<button class="d-back" type="button" data-dback="1">← 돌아가기</button>'
      + '<div class="d-title"><h2>' + esc(d.n) + '<span class="code">' + esc(d.c) + '</span></h2>'
      + '<div class="d-sub">ETF · ' + esc(d.issuer || '') + (d.d ? ' · ' + esc(d.d) + ' 기준' : '') + '</div></div>'
      + '<div class="d-price"><b>' + (d.px != null ? won(d.px) : '—') + '</b>'
      + '<span class="' + cls(d.chg) + '">' + pct2(d.chg) + '</span></div></div><div class="d-grid">';
    if (window.RadarChart) h += RadarChart.html('etf', d.c, d.m);

    h += '<section class="card d-card"><h3>시세 · NAV <em>괴리율 포함</em></h3><div class="d-kv">'
      + kv('현재가', d.px != null ? won(d.px) + '원' : '—', '')
      + kv('NAV', (d.nav || d.inav) != null ? won(d.nav || d.inav) : '—', d.inav && d.nav && d.inav !== d.nav ? 'iNAV ' + won(d.inav) : '')
      + kv('괴리율', d.dev != null ? pct2(d.dev) : '—', '동시호가 iNAV 대비')
      + kv('거래대금', d.val != null ? won(d.val) + '억' : '—', '당일')
      + kv('순자산', d.aum != null ? won(d.aum) + '억' : '—', '')
      + kv('구성종목', d.holdings != null ? d.holdings + '종' : '—', d.top10 != null ? '상위10 ' + d.top10.toFixed(1) + '%' : '')
      + '</div></section>';

    h += '<section class="card d-card"><h3>수익률 · 비용 · 분배</h3><div class="d-kv">'
      + kv('1개월', '<span class="' + cls(d.r1m) + '">' + pct2(d.r1m) + '</span>', '')
      + kv('3개월', '<span class="' + cls(d.r3m) + '">' + pct2(d.r3m) + '</span>', '')
      + kv('1년', '<span class="' + cls(d.r1y) + '">' + pct2(d.r1y) + '</span>', '')
      + kv('총보수', d.ter != null ? d.ter.toFixed(2) + '%' : '—', '연 기준')
      + kv('분배율(TTM)', d.div != null ? d.div.toFixed(2) + '%' : '—', d.cycle || '')
      + kv('최근 분배금', d.last_div != null ? won(d.last_div) + '원' : '—', d.ex_date ? '배당락 ' + d.ex_date : '')
      + '</div><p class="d-hint">분배율이 높아도 그만큼 주가가 빠지면 남는 수익이 없습니다. 위 1·3개월 수익률과 함께 보세요. NAV는 기준일이 하루 전일 수 있어, 현재가와 NAV의 차이는 괴리율이 아닙니다(괴리율은 iNAV 기준).</p></section>';

    var tops = d.tops || [];
    h += '<section class="card d-card wide"><h3>구성종목 TOP 10 <em>비중 · 전일비 변동</em></h3>';
    if (tops.length) {
      h += '<div class="tbl-wrap"><table class="d-tbl"><thead><tr><th>#</th><th>종목</th><th>비중</th><th>전일비</th><th>현재가</th><th>등락</th></tr></thead><tbody>';
      tops.slice(0, 10).forEach(function (t, i) {
        h += '<tr><td>' + (i + 1) + '</td>'
          + '<td>' + (t.c ? '<a class="row-link" href="#detail/stock/' + esc(t.c) + '">' + esc(t.n) + '</a>' : esc(t.n)) + '</td>'
          + '<td class="num">' + (t.w != null ? t.w.toFixed(2) + '%' : '—') + '</td>'
          + '<td class="num ' + cls(t.d) + '">' + (t.d ? pp(t.d) : '—') + '</td>'
          + '<td class="num">' + (t.px != null ? won(t.px) : '—') + '</td>'
          + '<td class="num ' + cls(t.chg) + '">' + pct2(t.chg) + '</td></tr>';
      });
      h += '</tbody></table></div>';
    } else {
      h += '<p class="d-hint">구성종목 스냅샷이 없습니다.</p>';
    }
    h += '</section>';

    if ((d.sectors || []).length) {
      h += '<section class="card d-card wide"><h3>연관 섹터 흐름 <em>' + esc(d.flow_date || '') + '</em></h3><div class="d-chips">';
      d.sectors.forEach(function (x) {
        var sectors = DATA.master?.sectors || {};
        var key = Object.keys(sectors).find(function(k){return /^\d+$/.test(k)&&sectors[k].n===x.n;});
        h += (key ? '<a class="d-chip" href="#detail/sector/'+esc(key)+'">' : '<span class="d-chip">') + '<b>' + esc(x.n) + '</b>'
          + (x.chg != null ? '<span class="' + cls(x.chg) + '">' + pct2(x.chg) + '</span>' : '')
          + (x.score != null ? '<em>자금점수 ' + x.score.toFixed(0) + '</em>' : '') + picta(x.state) + (key ? '</a>' : '</span>');
      });
      h += '</div><p class="d-hint">이 ETF가 담는 업종의 당일 자금 흐름입니다. 칩을 누르면 섹터 레이더로 이동합니다.</p></section>';
    }
    h += '</div></div>';
    return h;
  }

  function picta(state) {
    return state ? '<em>' + esc(state) + '</em>' : '';
  }

  function officialSeriesLink(code) {
    var refs = {
      KOSPI:['금융위원회 지수 자료','https://www.data.go.kr/data/15094807/openapi.do'],
      KOSDAQ:['금융위원회 지수 자료','https://www.data.go.kr/data/15094807/openapi.do'],
      '^GSPC':['FRED S&P 500 원문','https://fred.stlouisfed.org/series/SP500'],
      SP500:['FRED S&P 500 원문','https://fred.stlouisfed.org/series/SP500'],
      SPX:['FRED S&P 500 원문','https://fred.stlouisfed.org/series/SP500'],
      VIX:['Cboe VIX 공식 이력','https://www.cboe.com/tradable-products/vix/vix-historical-data/'],
      NQ:['CME E-mini Nasdaq-100 공식 정보','https://www.cmegroup.com/markets/equities/nasdaq/e-mini-nasdaq-100.html'],
      'NQ=F':['CME E-mini Nasdaq-100 공식 정보','https://www.cmegroup.com/markets/equities/nasdaq/e-mini-nasdaq-100.html']
    };
    var ref=Object.hasOwn(refs,code)?refs[code]:null;
    return ref ? '<a class="obj-action" href="'+esc(ref[1])+'" rel="noopener noreferrer" target="_blank">'+esc(ref[0])+' ↗</a>' : '';
  }

  function renderIndex(d) {
    var up = d.up || 0, dn = d.down || 0, tot = up + dn;
    var upw = tot ? (up / tot * 100) : 0;
    var h = '<div class="wrap d-wrap"><div class="d-top">'
      + '<button class="d-back" type="button" data-dback="1">← 돌아가기</button>'
      + '<div class="d-title"><h2>' + esc(d.n) + '<span class="code">' + esc(d.c) + '</span></h2>'
      + '<div class="d-sub">지수 · ' + esc(d.d) + ' 기준</div></div>'
      + '<div class="d-price"><b>' + won(d.px, 2) + '</b><span class="' + cls(d.chg) + '">' + pct2(d.chg) + '</span></div></div>'
      + '<div class="d-grid">';
    if (window.RadarChart) h += RadarChart.html('index', d.c);
    if (['KOSPI','KOSDAQ'].includes(d.c) && document.documentElement.dataset.build !== 'private') {
      h += '<section class="card d-card wide"><h3>지수 과거 자료</h3><p>공개판의 지수 가격 원본과 아래 시장 폭·투자자별 수급은 다른 자료입니다. 원문에서 지수 관측 기간을 확인할 수 있습니다.</p>'+officialSeriesLink(d.c)+'</section>';
    }

    h += '<section class="card d-card" id="sec-breadth"><h3>시장 내부 강도 <em>시장 폭 · 누르면 기간별</em></h3><div class="d-kv">'
      + kvAct('상승 종목', up.toLocaleString('ko-KR'), '5~240일 추세', 'breadth')
      + kvAct('하락 종목', dn.toLocaleString('ko-KR'), '5~240일 추세', 'breadth')
      + kvAct('상승 비율', upw.toFixed(1) + '%', '상승÷(상승+하락)', 'breadth')
      + '</div><div class="int-bar"><i style="width:' + upw.toFixed(1) + '%"></i></div>'
      + '<p class="d-hint">지수 등락이 커도 상승 종목이 적으면 좁은 상승입니다. 타일을 누르면 5·10·15·30·60·120·240일 시장 폭 추세가 열립니다.</p></section>';

    h += '<section class="card d-card" id="sec-flow"><h3>투자자별 순매수 <em>당일 확정 · 누르면 기간별</em></h3><div class="d-kv">'
      + kvAct('외국인', '<span class="' + cls(d.f) + '">' + eok(d.f) + '</span>', '5~240일 누적', 'f')
      + kvAct('기관', '<span class="' + cls(d.i) + '">' + eok(d.i) + '</span>', '5~240일 누적', 'i')
      + kvAct('개인', '<span class="' + cls(d.p) + '">' + eok(d.p) + '</span>', '5~240일 누적', 'p')
      + '</div><p class="d-hint">타일을 누르면 5·10·15·30·60·120·240일 누적 순매수 표와 일별 추세가 열립니다.</p></section>';

    h += '<section class="card d-card wide d-idx-drill" data-idx-panel hidden aria-live="polite"></section>';

    h += '<section class="card d-card wide"><h3>최근 5거래일 <em>종가 · 폭 · 수급</em></h3>'
      + '<div class="tbl-wrap"><table class="d-tbl"><thead><tr><th>날짜</th><th>종가</th><th>등락</th><th>상승/하락</th><th>외국인</th><th>기관</th></tr></thead><tbody>';
    (d.series || []).slice().reverse().forEach(function (r) {
      h += '<tr><td>' + esc(r.d) + '</td><td class="num">' + won(r.c, 2) + '</td>'
        + '<td class="num ' + cls(r.chg) + '">' + pct2(r.chg) + '</td>'
        + '<td class="num">' + (r.up != null ? r.up + '/' + r.down : '—') + '</td>'
        + '<td class="num ' + cls(r.f) + '">' + eok(r.f) + '</td>'
        + '<td class="num ' + cls(r.i) + '">' + eok(r.i) + '</td></tr>';
    });
    h += '</tbody></table></div></section>';

    /* 글로벌 릴레이 내 위치 · 거시 연계 */
    var reg = null;
    ((DATA.relay || {}).regions || []).forEach(function (r) {
      (r.items || []).forEach(function (it) {
        if (reg) return;
        var nm = String(it.name || '');
        if ((d.c === 'KOSPI' && nm.indexOf('코스피') === 0) || (d.c === 'KOSDAQ' && nm.indexOf('코스닥') === 0)) reg = { region: r, item: it };
      });
    });
    var ls = DATA.longshort || {};
    var wh = (DATA.whale || {}).net || {};
    h += '<section class="card d-card wide"><h3>글로벌 릴레이 내 위치 · 거시 연계 <em>누르면 해당 화면</em></h3><div class="d-kv">'
      + kvLink('아시아 평균', reg ? '<span class="' + cls(reg.region.avg_pct) + '">' + pct2(reg.region.avg_pct) + '</span>' : '—', reg ? reg.region.state || '' : '', '#global')
      + kvLink('매크로 롱:숏', (ls.long != null ? ls.long + ' : ' + ls.short : '—'), ls.regime || '', '#top')
      + kvLink('큰손 순유동성', wh.value != null ? won(wh.value) + 'bn$' : '—', wh.chg4w != null ? '4주 ' + (wh.chg4w > 0 ? '+' : '') + won(wh.chg4w) + 'bn$' : '', '#whale')
      + '</div><div class="d-chips" style="margin-top:10px">'
      + '<a class="d-chip" href="#global">🌍 글로벌 릴레이</a><a class="d-chip" href="#top">롱·숏 게이지</a>'
      + (function () {
          var extra = '';
          var evs = ((DATA.calendar || {}).events || []).slice(0, 2);
          evs.forEach(function (ev) {
            extra += '<a class="d-chip" href="#calendar">📅 ' + esc(ev.name || ev.title || '주요 일정') + ' (' + esc(ev.date || '') + ')</a>';
          });
          var secs = ((DATA.sectors || {}).sectors || []).slice(0, 2);
          secs.forEach(function (sc) {
            var sn = sc.name || sc.n || '';
            if (sn) extra += '<a class="d-chip" href="#detail/sector/' + esc(encodeURIComponent(sn)) + '">🏷️ 강세 업종 · ' + esc(sn) + '</a>';
          });
          return extra;
        })()
      + '<a class="d-chip" href="#sectors">섹터 레이더</a><a class="d-chip" href="#scorecard">성적표</a></div></section>';

    h += '</div></div>';
    return h;
  }
  /* 지수 상세 드릴다운 — 상승·하락·상승 비율 / 외국인·기관·개인 타일을 누르면
     5·10·15·30·60·120·240일 누적과 일별 추세를 연다.
     자료는 data/index-flow.json 한 파일(시장별 일별 수급·시장 폭)만 읽는다. 파일이 없으면
     타일은 그대로 두고 이유를 한 줄 적는다(빈 패널을 띄우지 않는다). */
  var IDX_FLOW = { data: null, req: null };
  var IDX_LABEL = { breadth: '시장 폭', f: '외국인', i: '기관', p: '개인' };
  var IDX_ORDER = ['breadth', 'f', 'i', 'p'];
  function idxFlowLoad(cb) {
    if (IDX_FLOW.data) return cb(IDX_FLOW.data);
    if (!IDX_FLOW.req) {
      IDX_FLOW.req = fetch('data/index-flow.json', { cache: 'no-cache', credentials: 'omit' })
        .then(function (r) { if (!r.ok) throw new Error('index-flow ' + r.status); return r.json(); })
        .then(function (v) {
          if (!v || v.schema !== 'index_flow/v1' || !v.markets) throw new Error('index-flow schema');
          IDX_FLOW.data = v;
          return v;
        })
        .catch(function (err) {
          IDX_FLOW.req = null;
          try { (window.__errs = window.__errs || []).push('data index-flow: ' + err.message); } catch (e) {}
          return null;
        });
    }
    IDX_FLOW.req.then(cb);
  }
  function idxSeries(data, market) {
    var m = (data.markets || {})[market];
    return m && Array.isArray(m.series) ? m.series : [];
  }
  function idxHas(row, key) {
    return key === 'breadth' ? (row.up != null && row.down != null) : row[key] != null;
  }
  /* 한 기간 창의 값 — 값이 확인된 날만 더하고, 몇 일치인지 함께 돌려준다. */
  function idxStat(series, key, days) {
    var have = series.filter(function (r) { return idxHas(r, key); });
    var win = have.slice(-days);
    var out = { days: win.length, want: days };
    if (!win.length) return out;
    out.from = win[0].d;
    out.to = win[win.length - 1].d;
    if (key === 'breadth') {
      var up = 0, dn = 0;
      win.forEach(function (r) { up += r.up; dn += r.down; });
      out.up = up; out.down = dn;
      out.ratio = (up + dn) ? up / (up + dn) * 100 : null;
    } else {
      var sum = 0, pos = 0, neg = 0;
      win.forEach(function (r) { sum += r[key]; if (r[key] > 0) pos++; else if (r[key] < 0) neg++; });
      out.sum = sum;
      out.avg = sum / win.length;
      out.pos = pos; out.neg = neg;
    }
    out.chg = idxCompound(series, out.from, out.to);
    return out;
  }
  function idxCompound(series, from, to) {
    var p = 1, any = false;
    series.forEach(function (r) {
      if (r.chg == null || r.d < from || r.d > to) return;
      p *= 1 + r.chg / 100;
      any = true;
    });
    return any ? (p - 1) * 100 : null;
  }
  function idxCoverage(st) {
    if (!st.days) return '<span class="d-idx-cov is-none">값 없음</span>';
    if (st.days < st.want) return '<span class="d-idx-cov is-part" title="요청한 ' + st.want + '일 중 ' + st.days + '일치만 확인됐습니다">' + st.days + '/' + st.want + '일</span>';
    return '<span class="d-idx-cov">' + st.days + '일</span>';
  }
  function idxTrend(series, key) {
    var pts = series.filter(function (r) { return idxHas(r, key); }).map(function (r) {
      return key === 'breadth'
        ? { d: r.d, v: r.up / (r.up + r.down) * 100, raw: r.up + '↑' + r.down + '↓' }
        : { d: r.d, v: r[key], raw: eok(r[key]) };
    });
    if (pts.length < 2) return '<p class="d-hint">일별 추세로 그릴 값이 아직 모자랍니다(확인 ' + pts.length + '일).</p>';
    var w = 640, h = 148, L = 40, R = 12, T = 12, B = 24;
    var iw = w - L - R, ih = h - T - B;
    var vals = pts.map(function (p) { return p.v; });
    var lo, hi;
    if (key === 'breadth') { lo = 0; hi = 100; }
    else {
      var peak = Math.max.apply(null, vals.map(Math.abs)) || 1;
      lo = -peak; hi = peak;
    }
    var span = (hi - lo) || 1;
    var x = function (i) { return L + (pts.length < 2 ? iw / 2 : i * iw / (pts.length - 1)); };
    var y = function (v) { return T + ih * (hi - v) / span; };
    var zero = y(key === 'breadth' ? 50 : 0);
    var body = '';
    if (key === 'breadth') {
      body = '<path class="d-idx-line" d="' + pts.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1); }).join(' ') + '"/>';
      body += '<circle class="d-idx-dot" cx="' + x(pts.length - 1).toFixed(1) + '" cy="' + y(pts[pts.length - 1].v).toFixed(1) + '" r="3"/>';
    } else {
      var step = iw / Math.max(1, pts.length);
      var bw = Math.max(1.4, Math.min(9, step * 0.7));
      body = pts.map(function (p, i) {
        var yy = y(p.v), top = Math.min(yy, zero), hh = Math.max(1, Math.abs(yy - zero));
        return '<rect class="' + cls(p.v) + '" fill="currentColor" x="' + (x(i) - bw / 2).toFixed(1) + '" y="' + top.toFixed(1)
          + '" width="' + bw.toFixed(1) + '" height="' + hh.toFixed(1) + '"><title>' + esc(p.d + ' ' + p.raw) + '</title></rect>';
      }).join('');
    }
    var label = key === 'breadth' ? '상승 비율 % · 가운데 50%'
      : IDX_LABEL[key] + ' 일별 순매수(억원) · 가운데 0';
    var hiText = key === 'breadth' ? '100' : won(hi);
    var midText = key === 'breadth' ? '50' : '0';
    var loText = key === 'breadth' ? '0' : won(lo);
    var aria = label + ' · ' + pts.length + '일 · ' + pts[0].d + '~' + pts[pts.length - 1].d
      + ' · 최근 ' + pts[pts.length - 1].raw;
    /* 눈금 글자는 SVG 밖 HTML 로 둔다 — preserveAspectRatio="none" 로 가로를 늘리면
       글자까지 늘어나 읽기 어려워지기 때문이다. */
    return '<p class="d-idx-trend-label">' + esc(label) + ' <em>' + pts.length + '일</em></p>'
      + '<div class="d-idx-chart">'
      + '<div class="d-idx-ylab" aria-hidden="true"><span>' + esc(hiText) + '</span><span>' + esc(midText) + '</span><span>' + esc(loText) + '</span></div>'
      + '<div class="d-idx-plot"><svg class="d-idx-trend" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="' + esc(aria) + '">'
      + '<path class="d-idx-axis" d="M0 ' + zero.toFixed(1) + 'H' + w + '"/>' + body + '</svg>'
      + '<div class="d-idx-xlab" aria-hidden="true"><span>' + esc(pts[0].d.slice(5)) + '</span><span>' + esc(pts[pts.length - 1].d.slice(5)) + '</span></div>'
      + '</div></div>';
  }
  function idxPanelHtml(series, market, key) {
    var periods = (IDX_FLOW.data.periods || [5, 10, 15, 30, 60, 120, 240]);
    var name = market === 'KOSDAQ' ? '코스닥' : '코스피';
    var rows = periods.map(function (n) { return { n: n, st: idxStat(series, key, n) }; });
    var head, body;
    if (key === 'breadth') {
      head = '<th>기간</th><th>확인</th><th>누적 상승</th><th>누적 하락</th><th>상승 비율</th><th>1일 평균(상승/하락)</th><th>기간 지수 등락</th>';
      body = rows.map(function (r) {
        var s = r.st;
        if (!s.days) return '<tr><td>' + r.n + '일</td><td>' + idxCoverage(s) + '</td><td colspan="5" class="d-idx-none">확인된 값이 없습니다</td></tr>';
        var per = (s.up / s.days).toFixed(0) + ' / ' + (s.down / s.days).toFixed(0);
        return '<tr><td>' + r.n + '일<em class="d-idx-range">' + esc(s.from.slice(5)) + '~' + esc(s.to.slice(5)) + '</em></td>'
          + '<td>' + idxCoverage(s) + '</td>'
          + '<td class="num">' + s.up.toLocaleString('ko-KR') + '</td>'
          + '<td class="num">' + s.down.toLocaleString('ko-KR') + '</td>'
          + '<td class="num"><b>' + (s.ratio == null ? '—' : s.ratio.toFixed(1) + '%') + '</b></td>'
          + '<td class="num">' + per + '</td>'
          + '<td class="num ' + cls(s.chg) + '">' + (s.chg == null ? '—' : pct2(s.chg)) + '</td></tr>';
      }).join('');
    } else {
      head = '<th>기간</th><th>확인</th><th>누적 순매수</th><th>1일 평균</th><th>순매수/순매도 일수</th><th>기간 지수 등락</th>';
      body = rows.map(function (r) {
        var s = r.st;
        if (!s.days) return '<tr><td>' + r.n + '일</td><td>' + idxCoverage(s) + '</td><td colspan="4" class="d-idx-none">확인된 값이 없습니다</td></tr>';
        return '<tr><td>' + r.n + '일<em class="d-idx-range">' + esc(s.from.slice(5)) + '~' + esc(s.to.slice(5)) + '</em></td>'
          + '<td>' + idxCoverage(s) + '</td>'
          + '<td class="num ' + cls(s.sum) + '"><b>' + eok(s.sum) + '</b></td>'
          + '<td class="num ' + cls(s.avg) + '">' + eok(s.avg) + '</td>'
          + '<td class="num">' + s.pos + ' / ' + s.neg + '</td>'
          + '<td class="num ' + cls(s.chg) + '">' + (s.chg == null ? '—' : pct2(s.chg)) + '</td></tr>';
      }).join('');
    }
    var last = series[series.length - 1] || {};
    var note = key === 'breadth'
      ? '상승 비율 = 누적 상승 ÷ (누적 상승 + 누적 하락). 지수 등락이 커도 상승 종목이 적으면 좁은 상승입니다.'
      : '누적 순매수는 그 기간 순매수(+)·순매도(−)의 합입니다. 값은 억원, 확정 자료 기준입니다.';
    return '<div class="d-idx-head"><h3>기간별 ' + IDX_LABEL[key] + ' <em>' + name + ' · ' + periods[0] + '~' + periods[periods.length - 1] + '일</em></h3>'
      + '<button type="button" class="d-idx-close" data-idx-close="1">닫기</button></div>'
      + '<div class="d-idx-tabs" role="group" aria-label="기간별로 볼 지표">'
      + IDX_ORDER.map(function (k) {
        return '<button type="button" data-idx-drill="' + k + '" aria-pressed="' + String(k === key) + '">' + IDX_LABEL[k] + '</button>';
      }).join('')
      + '</div>'
      + '<div class="tbl-wrap"><table class="d-tbl d-idx-table"><thead><tr>' + head + '</tr></thead><tbody>' + body + '</tbody></table></div>'
      + '<p class="d-hint">확인 = 그 기간에 값이 확인된 거래일 수입니다. 모자라면 있는 날만 더하고 모자란 사실을 그대로 적습니다(0으로 채우지 않음). ' + esc(note) + '</p>'
      + idxTrend(series, key)
      + '<p class="d-hint d-idx-foot">자료 기준일 ' + esc(last.d || '—')
      + (key === 'breadth' ? ' · 시장 폭 자료는 최근 ' + series.filter(function (r) { return idxHas(r, 'breadth'); }).length + '일치' : '')
      + ' · 매매 추천이 아닙니다.</p>';
  }
  function idxMarketOf(wrap) {
    var code = wrap.querySelector('.d-title .code');
    var text = code ? String(code.textContent || '').trim().toUpperCase() : '';
    return text === 'KOSDAQ' ? 'KOSDAQ' : 'KOSPI';
  }
  function idxPanelShow(wrap, market, key) {
    var panel = wrap.querySelector('[data-idx-panel]');
    if (!panel) return;
    Array.prototype.forEach.call(wrap.querySelectorAll('[data-idx-drill]'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-idx-drill') === key));
    });
    panel.hidden = false;
    if (!panel.innerHTML) panel.innerHTML = '<h3>기간별 추세</h3><p class="d-hint">자료를 불러오는 중입니다…</p>';
    idxFlowLoad(function (data) {
      if (!panel.isConnected) return;
      if (!data) {
        panel.innerHTML = '<h3>기간별 추세</h3><p class="d-hint">기간별 수급·시장 폭 자료를 불러오지 못했습니다. 당일 값은 위 타일과 최근 거래일 표에 그대로 남아 있습니다.</p>';
        return;
      }
      var series = idxSeries(data, market);
      if (!series.length) {
        panel.innerHTML = '<h3>기간별 추세</h3><p class="d-hint">' + esc(market) + ' 의 일별 수급 자료가 없습니다.</p>';
        return;
      }
      panel.innerHTML = idxPanelHtml(series, market, key);
      /* 표·추세가 실제로 그려진 뒤에 스크롤한다(자리 표시 높이로 스크롤하면 머리글이 화면 밖으로 간다).
         모바일에서는 화면 위쪽 머리(상단 띠 + 종목 머리)가 붙어 있어 그 높이만큼 띄운다. */
      requestAnimationFrame(function () {
        setTimeout(function () {
          if (!panel.isConnected || panel.hidden) return;
          var cover = 0;
          var bar = document.querySelector('.topbar');
          if (bar) cover = Math.max(cover, bar.getBoundingClientRect().bottom);
          var head = wrap.querySelector('.d-top');
          if (head && window.getComputedStyle(head).position === 'sticky') cover = Math.max(cover, head.getBoundingClientRect().bottom);
          var top = panel.getBoundingClientRect().top + window.pageYOffset - cover - 8;
          window.scrollTo({ top: Math.max(0, top), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        }, 40);
      });
    });
  }
  document.addEventListener('click', function (ev) {
    if (!ev.target || !ev.target.closest) return;
    var close = ev.target.closest('[data-idx-close]');
    if (close) {
      var box = close.closest('[data-idx-panel]');
      if (box) {
        box.hidden = true;
        box.innerHTML = '';
        var holder = box.closest('.d-wrap');
        if (holder) Array.prototype.forEach.call(holder.querySelectorAll('[data-idx-drill]'), function (b) { b.setAttribute('aria-pressed', 'false'); });
      }
      return;
    }
    var b = ev.target.closest('[data-idx-drill]');
    if (!b) return;
    var panel = b.closest('[data-idx-panel]') || (b.closest('.d-wrap') || document).querySelector('[data-idx-panel]');
    if (!panel) return;
    var wrap = panel.closest('.d-wrap') || document;
    idxPanelShow(wrap, idxMarketOf(wrap), b.getAttribute('data-idx-drill'));
  });

  var _savedScrollY = 0;


  function renderSector(sectorKey) {
    var master=DATA.master||{}, sectors=master.sectors||{}, instruments=master.instruments||{};
    var id=Object.hasOwn(sectors,sectorKey) ? sectorKey : Object.keys(sectors).find(function(key){return sectors[key].n===sectorKey;});
    var sectorName=id ? sectors[id].n : sectorKey;
    var members=id ? Object.entries(instruments).filter(function(pair){
      return /^[0-9A-Z]{6}$/.test(pair[0])&&Array.isArray(pair[1])&&String(pair[1][2])===id;
    }).sort(function(a,b){return String(a[1][0]).localeCompare(String(b[1][0]),'ko')}) : [];
    var etfs=(id&&window.RadarRelations) ? RadarRelations.groupDetail('sector',id,DATA).get('관련 ETF') : null;
    var date=id&&(sectors[id].as_of||master.as_of);
    var h='<div class="wrap d-wrap"><div class="d-top"><button class="d-back" type="button" data-dback>← 돌아가기</button>'
      +'<div class="d-title"><h2>'+esc(sectorName)+'</h2><p class="d-sub">공개 종목 마스터의 업종 분류'+(date?' · '+esc(date)+' 기준':' · 기준일 미확인')+'</p></div></div>'
      +'<div class="d-grid"><section class="card d-card wide" data-sector-members><h3>소속 종목 <em>'+members.length+'종목</em></h3><div class="d-chips">';
    h+=members.length ? members.map(function(row){
      /* 칩 자체가 상세로 가는 한 개의 클릭 대상이다 — 바깥에 '상세 보기' 버튼을 따로 붙이지 않는다. */
      return '<a class="d-chip" href="#detail/stock/'+encodeURIComponent(row[0])+'" aria-label="'+esc(row[1][0])+' 상세 보기"><b>'+esc(row[1][0])+'</b><span>'+esc(row[1][1]||'')+' · '+esc(row[0])+'</span></a>';
    }).join('') : '<p class="d-hint">공개 종목 마스터에서 이 업종에 해당하는 종목을 확인하지 못했습니다.</p>';
    h+='</div></section><section class="card d-card wide"><h3>관련 ETF</h3><div class="d-chips">';
    h+=etfs?.size ? Array.from(etfs.values()).map(function(e){return '<a class="d-chip" href="'+esc(e.href)+'"><b>'+esc(e.name)+'</b></a>';}).join('') : '<p class="d-hint">확인된 ETF 연결이 없습니다.</p>';
    return h+'</div></section></div></div>';
  }

  function focusDetailSection(sec) {
    if (!sec || !dRoot) return;
    var el = dRoot.querySelector('#sec-' + sec);
    if (!el) return;
    setTimeout(function () {
      el.setAttribute('tabindex', '-1');
      el.focus({ preventScroll: true });
      el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
      el.classList.add('d-sec-focus');
      setTimeout(function () { el.classList.remove('d-sec-focus'); }, 1800);
    }, 60);
  }

  function mountPriceChart(scope, kind, code, box) {
    if (!window.RadarChart) return;
    var refs=window.RadarVideoRefs ? RadarVideoRefs.rows(kind,code) : [];
    if (refs.length) RadarVideoRefs.attach(scope,refs);
    var fall = [];
    if (kind === 'index' && box) {
      fall = (box.series || []).map(function (r) { return [r.d, null, null, null, r.c]; });
    } else if (kind === 'stock' && code === '005930' && DATA.league && DATA.league.code === code) {
      fall = (DATA.league.closes || []).map(function (r) { return [r[0], null, null, null, r[1]]; });
    }
    var levels = [];
    if (kind==='stock' && box) {
      var pick=box.pick||{}, fund=box.fund||{}, plan=box.plan||{};
      [[pick.entry,'1차 관찰',box.d],[pick.entry2,'2차 관찰',box.d],[plan.stop,'무효 참고',box.d],
       [plan.target,'시나리오 목표',box.d],[fund.target,'컨센서스 목표',fund.date]].forEach(function(row){
        if(Number.isFinite(row[0])&&row[0]>0&&/^\d{4}-\d{2}-\d{2}$/.test(row[2]||''))levels.push({value:row[0],label:row[1],date:row[2]});
      });
    }
    var t=scope.querySelector('[data-chart]');
    var naver=(kind==='stock'||kind==='etf')&&/^[A-Z0-9]{6}$/i.test(code)?'https://stock.naver.com/domestic/stock/'+code+'/price':
      kind==='index'&&['KOSPI','KOSDAQ'].includes(code)?'https://stock.naver.com/domestic/index/'+code+'/price':'';
    var quote=naver||(kind==='metric'&&code==='NQ'?'https://www.cmegroup.com/markets/equities/nasdaq/e-mini-nasdaq-100.html':
      kind==='metric'&&code==='VIX'?'https://www.cboe.com/tradable-products/vix/vix-historical-data/':
      kind==='metric'&&code==='BTC'?'https://upbit.com/exchange?code=CRIX.UPBIT.KRW-BTC':'');
    if (t&&quote&&!t.querySelector('.candle-quote-links a[href^="https://finance.naver.com/item/"]')) {
      var a=document.createElement('a'); a.className='obj-action price-source-action';a.href=quote;a.target='_blank';a.rel='noopener noreferrer';
      a.textContent='공개 시세 보기';a.setAttribute('aria-label','공개 시세 보기');
      t.append(a);
    }
    RadarChart.mount(scope, {daily: RadarChart.rows(fall, false),levels:levels,videoRefs:refs});
  }

  function addRelations(root, kind, code, requested) {
    if (!window.RadarRelations || kind==='sector') return;
    var wrap = root.querySelector('.d-wrap'), head = wrap?.querySelector('.d-top');
    if (!head) return;
    var mount = document.createElement('div');
    mount.className = 'relation-mount';
    head.after(mount);
    function show() {
      if (!mount.isConnected || requested !== location.hash) return;
      RadarRelations.mount(mount, RadarRelations.detail(kind, code, DATA));
    }
    show();
    if (!PART_OK.master) {
      loadPart('master').then(function (ok) {
        if (ok) show();
        else if (mount.isConnected && !mount.innerHTML) mount.innerHTML = partFailHtml('master');
      });
    }
  }
  function enterDetail(category, name, listRoute) {
    if (!dRoot) return;
    dRoot.hidden = false;
    document.body.classList.add('detail-open');
    var path = document.getElementById('breadcrumb');
    if (path) {
      var a = document.createElement('a'); a.href = listRoute; a.textContent = category;
      var txt = document.createElement('span'); txt.textContent = name; txt.setAttribute('aria-current','page');
      path.replaceChildren(a,document.createTextNode(' / '),txt);
    }
    var skip = document.querySelector('a[href="#main"].skip, a.skip-link');
    if (skip) skip.href = '#detailRoot';
    var group=listRoute.split('/')[1];
    document.querySelectorAll('.tree-branch').forEach(function(b){
      var on=b.dataset.branch===group, trigger=b.querySelector('.tree-toggle');
      b.classList.toggle('active-branch',on);
      if(trigger){trigger.setAttribute('aria-expanded',String(on));document.getElementById(trigger.getAttribute('aria-controls')).hidden=!on;}
      b.querySelectorAll('[aria-current]').forEach(a=>a.removeAttribute('aria-current'));
      var item=[...b.querySelectorAll('a')].find(a=>a.getAttribute('href')===listRoute);
      if(item)item.setAttribute('aria-current','location');
    });
  }

  function listedQuote(code) {
    return IDX.find(function(row) { return row.t === code && (row.m === 'KOSPI' || row.m === 'KOSDAQ'); });
  }

  function fillMissingQuoteLink(code, capturedRoot) {
    if (!capturedRoot) return;
    var requested = location.hash;
    var stillHere = function() { return capturedRoot.isConnected && location.hash === requested; };
    function attempt(retries) {
      if (!stillHere()) return;
      loadPart('search').then(function(ok) {
        if (!stillHere()) return;
        if (!ok) {
          if (retries > 0) setTimeout(function() { attempt(retries - 1); }, 400);
          return;
        }
        var entry = listedQuote(code);
        var links = capturedRoot.querySelector('.candle-quote-links');
        if (!entry || !links || links.querySelector('a[href^="https://finance.yahoo.com/quote/"]')) return;
        var quote = RadarChart.quoteLinks('stock', code, entry.m).find(function(pair) { return pair[0] === 'Yahoo Finance'; });
        if (!quote) return;
        var a = document.createElement('a');
        a.className = 'obj-action'; a.href = quote[1]; a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.textContent = quote[0] + ' ↗';
        links.querySelector('a')?.after(a);
      });
    }
    attempt(1);
  }

  function openDetail(kind, code, sec, masterTried) {
    if (!dRoot) return;
    if (dRoot.hidden) _savedScrollY = window.scrollY || 0;
    // v6 W2: 상세·타임라인은 data/detail.json·board.json 에 있다 — 처음 열 때 1회 받고 다시 그린다
    if (!PART_OK.detail || !PART_OK.board || (['sector','theme'].includes(kind) && !PART_OK.master)) {
      dRoot.innerHTML = '<div class="wrap d-wrap"><p class="d-hint">상세 데이터를 불러오는 중…</p></div>';
      dRoot.hidden = false;
      document.body.classList.add('detail-open');
      var requested = location.hash;
      var parts = ['detail','board'].concat(['sector','theme'].includes(kind)?['master']:[]);
      Promise.all(parts.map(loadPart)).then(function (ok) {
        if (location.hash !== requested) return;
        if (ok.every(Boolean)) openDetail(kind, code, sec);
        else dRoot.innerHTML = '<div class="wrap d-wrap">' + partFailHtml(parts[ok.indexOf(false)]) + '</div>';
      });
      return;
    }
    if ((kind === 'etf' || kind === 'stock' && !DET.stocks?.[code]) && !PART_OK.master && !masterTried) {
      var masterHash = location.hash;
      loadPart('master').then(function () {
        if (location.hash === masterHash) openDetail(kind, code, sec, true);
      });
      return;
    }
    if (typeof modalOpen === 'function' && modalOpen()) closeModal();
    var box, html;
    if (kind === 'stock') {
      box = (DET.stocks || {})[code];
      var themeStock = /^[A-Z0-9]{6}$/.test(code) && document.querySelector('#themes .theme-card ul a[href="#detail/stock/' + code + '"]');
      html = box ? renderStock(box) : detailNotFound(kind, code);
      var knownName = /^[A-Z0-9]{6}$/.test(code) && !DET.etfs?.[code] && DATA.master?.instruments?.[code]?.[0];
      if (!box && (themeStock || knownName)) {
        var title = esc(knownName || themeStock.textContent);
        html = '<div class="wrap d-wrap"><header class="d-top"><button class="d-back" type="button" data-dback>← 돌아가기</button>'
          + '<div class="d-title"><h2>' + title + '</h2><p class="d-sub">종목 코드 · ' + code + '</p></div></header>'
          + '<section class="card d-card wide"><h3>종목 자료</h3><p>사이트에 저장된 상세 시세는 없습니다.</p>'
          + '<a class="obj-action" href="https://finance.naver.com/item/main.naver?code=' + code + '" rel="noopener noreferrer" target="_blank">Npay 증권 종목 상세 ↗</a> '
          + (themeStock ? '<a class="obj-action" href="#view/explore/themes">테마 레이더</a>' : '')
          + '</section></div>';
      }
    }
    else if (kind === 'etf') { box = (DET.etfs || {})[code]; html = box ? renderEtf(box) : detailNotFound(kind, code); }
    else if (kind === 'sector' || kind === 'theme') {
      var named = window.RadarRelations && RadarRelations.entityInfo(kind, code, DATA);
      box = { n: named?.name || code };
      var label = kind === 'sector' ? '업종' : '테마';
      html = '<div class="wrap d-wrap"><div class="d-top"><button class="d-back" type="button" data-dback>← 돌아가기</button>'
        + '<div class="d-title"><h2>'+esc(box.n)+'</h2><p class="d-sub">'+label+' · 연결된 종목과 ETF</p></div></div></div>';
      if (kind === 'sector') html = renderSector(named?.id || code);
    }
    else {
      box = (DET.indices || {})[code];
      var relayRegion = (DATA.relay?.regions || []).find(function (r) {
        return (r.items || []).some(function (x) { return x.symbol === code; });
      });
      var relayIndex = relayRegion?.items.find(function (x) { return x.symbol === code; });
      if (box) html = renderIndex(box);
      else if (relayIndex) {
        // This saved observation does not imply a current price, breadth or foreign-investor total.
        box = {n:relayIndex.name};
        html = '<div class="wrap d-wrap"><header class="d-top"><button type="button" class="d-back" data-dback>← 돌아가기</button>'
          + '<div class="d-title"><h2>' + esc(relayIndex.name) + '</h2><p class="d-sub">' + esc(relayRegion.label) + ' · 글로벌 증시 릴레이</p></div></header>'
          + '<section class="card d-card wide"><h3>최근 기록된 관측</h3><div class="d-kv">'
          + kv('지수 수치', relayIndex.price == null ? '—' : comma(relayIndex.price, 2), relayIndex.price == null ? '가격 원본 미제공' : '')
          + kv('등락', pct(relayIndex.pct), '') + kv('관측 시각', esc(relayIndex.as_of || '미확인'), esc(relayIndex.status || ''))
          + '</div><p class="d-hint">릴레이에 저장된 값입니다. 실시간 시세나 과거 시계열이 아닙니다.</p>'
          + officialSeriesLink(code) + '</section></div>';
      } else html = detailNotFound(kind, code);
    }
    if (window.RadarChart) RadarChart.unmount(dRoot);
    var lookupQuoteMarket = false;
    if (!box && window.RadarChart && !['sector','theme'].includes(kind)) {
      var quoteMarket = '';
      if (kind === 'stock' && /^(?:[0-9]{6}|[0-9]{4}[A-Z][0-9])$/.test(code)) {
        var quoteEntry = listedQuote(code);
        lookupQuoteMarket = !quoteEntry && !PART_OK.search;
        quoteMarket = quoteEntry ? quoteEntry.m : '';
      }
      html += '<div class="wrap d-wrap">' + RadarChart.html(kind, code, quoteMarket) + '</div>';
    }
    dRoot.innerHTML = html;
    mountPriceChart(dRoot, kind, code, box);
    if (lookupQuoteMarket) fillMissingQuoteLink(code, dRoot.querySelector('[data-chart]'));
    dRoot.hidden = false;
    document.body.classList.add('detail-open');
    bindCalc(dRoot);
    var back = dRoot.querySelector('[data-dback]');
    if (back) back.addEventListener('click', goBack);
    var info = window.RadarRelations && RadarRelations.entityInfo(kind, code, DATA);
    var ttl = (box?.n || themeStock?.textContent || info?.name || code);
    enterDetail(kind === 'sector' ? '업종 자금이동' : kind === 'theme' ? '테마 레이더' : kind === 'index' ? '시장' : '종목 탐색', ttl,
      '#view/'+({sector:'market/sectors',theme:'explore/themes',index:'market/global',etf:'explore/etf',stock:'explore/picks'}[kind]||'home'));
    addRelations(dRoot, kind, code, location.hash);
    if(dRoot.querySelector('#sec-chart')){
      var shortcut=document.createElement('a');
      shortcut.className='obj-action context-action';shortcut.href='#detail/'+kind+'/'+encodeURIComponent(code)+'?sec=chart';
      shortcut.textContent='가격 차트';dRoot.querySelector('.d-top')?.after(shortcut);
      if(kind==='stock'&&/^[A-Z0-9]{6}$/.test(code)){
        var filing=document.createElement('a');filing.className='obj-action context-action';filing.href='#filings/'+code;filing.textContent='공시 원문·자료';shortcut.after(filing);
      }
    }
    if(window.RadarJournal&&box) RadarJournal.mount(dRoot.querySelector('.d-wrap'),RadarJournal.capture(kind,code,box,DATA));
    if(window.RadarEtf&&box){
      var relatedArea=dRoot.querySelector('.d-grid')||dRoot.querySelector('.d-wrap');
      if(relatedArea&&kind==='etf')RadarEtf.performance(relatedArea,box,DATA);
      if(relatedArea&&kind==='stock')RadarEtf.passiveCard(relatedArea,box,DATA);
    }
    if (sec) { focusDetailSection(sec); } else { window.scrollTo(0, 0); }
    document.title = ttl + ' — ' + (DATA.meta || {}).site;
  }

  function closeDetail() {
    if (!dRoot) return;
    if (!dRoot.hidden) {
      dRoot.hidden = true;
      if (window.RadarChart) RadarChart.unmount(dRoot);
      dRoot.innerHTML = '';
      document.body.classList.remove('detail-open');
      document.title = ((DATA.meta || {}).site || '세상을비틀다') + ' — 시장 레이더';
      var skip = document.querySelector('a[href="#detailRoot"].skip, a.skip-link');
      if (skip) skip.href = '#main';
      if (_savedScrollY > 0) { var sy = _savedScrollY; _savedScrollY = 0; setTimeout(function () { window.scrollTo(0, sy); }, 20); }
    }
  }

  function goBack() {
    // 상세로 들어올 때 해시가 쌓였으면 뒤로, 바로 열었으면 목록으로
    if (window.history.length > 1 && history.state && (history.state.mrObject || history.state.entity)) {
      window.history.back();
    } else {
      location.hash = '#top';
    }
  }

  document.addEventListener('click', function (ev) {
    if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || ev.shiftKey || ev.button !== 0) return;
    var a = ev.target.closest && ev.target.closest('a[href]');
    var h = a && a.getAttribute('href');
    if (!h || !/^#(?:detail|event|story|metric|day|filings)\//.test(h) || a.target || h === location.hash) return;
    ev.preventDefault();
    if (typeof modalOpen==='function' && modalOpen()) closeModal();
    history.pushState({ mrObject: true }, '', h);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });



  var macroSnapshotRequest, indicatorSnapshotRequest;
  var marketDate = /^\d{4}-\d{2}-\d{2}$/;
  var metricSeriesKey = { US10Y:'us10y', VIX:'vix', USDKRW:'usdkrw', NASDAQ:'nasdaq', SPX:'sp500', SP500:'sp500', SOX:'sox' };
  var metricIssuer = { CAT:['Caterpillar','https://www.caterpillar.com/en/investors.html'],
    GEV:['GE Vernova','https://www.gevernova.com/investors'] };
  function marketSnapshot(path, schema, field) {
    return fetch(path, { cache:'no-cache', credentials:'omit' })
      .then(function(r) { if (!r.ok) throw Error('snapshot'); return r.json(); })
      .then(function(x) { return x && x.schema === schema && x[field] && typeof x[field] === 'object' ? x : null; })
      .catch(function() { return null; });
  }
  function macroSnapshot() {
    return macroSnapshotRequest || (macroSnapshotRequest = marketSnapshot('data/macro-latest.json','macro_latest/v1','items'));
  }
  function indicatorSnapshot() {
    return indicatorSnapshotRequest || (indicatorSnapshotRequest = marketSnapshot('data/indicator-series.json','indicator_series/v1','series'));
  }
  function macroQuote(x, key) {
    var q = x && Object.hasOwn(x.items,key) && x.items[key];
    return q && Number.isFinite(q.value) && marketDate.test(q.as_of || '') ? q : null;
  }
  function paintMacroHeader() {
    if (!document.querySelector('[data-macro-card]')) return;
    macroSnapshot().then(function(x) {
      document.querySelectorAll('[data-macro-card]').forEach(function(tile) {
        var key = tile.dataset.macroCard, q = macroQuote(x,key);
        if (!q) return; // Retain the explicitly dated HTML fallback.
        var value = tile.querySelector('.stat-value'), change = document.createElement('span');
        change.className = 'chg ' + cls(q.chg);
        change.textContent = Number.isFinite(q.chg) ? pct(q.chg) : '등락 미확인';
        value.replaceChildren(comma(q.value,key === 'NQ' ? 1 : 2) + ' ',change);
        tile.querySelector('.stat-foot').textContent = q.as_of + ' 기준 · 저장된 확정치';
        var stamp = document.querySelector('[data-macro-date="'+key+'"]');
        if (stamp) stamp.textContent = q.as_of + ' 기준';
        var cards = (DATA.market && DATA.market.cards) || [];
        var backing = cards.find(function(c) { return c.key === key; });
        if (backing) Object.assign(backing,{value:q.value,pct:q.chg,as_of:q.as_of});
      });
      document.dispatchEvent(new CustomEvent('mr:data',{detail:'macro-quotes'}));
    });
  }
  function paintMetricObservations(node, key, card) {
    Promise.all([macroSnapshot(),indicatorSnapshot()]).then(function(payload) {
      if (!node.isConnected) return;
      var macro = payload[0], input = payload[1], macroKey = key === 'SPX' ? 'SP500' : key;
      var q = macroQuote(macro,macroKey);
      var seriesKey = Object.hasOwn(metricSeriesKey,key) ? metricSeriesKey[key] : key.toLowerCase();
      var series = input && Object.hasOwn(input.series,seriesKey) && input.series[seriesKey];
      var byDate = new Map();
      if (series && Array.isArray(series.rows)) series.rows.forEach(function (r) {
        if (r && marketDate.test(r.d || '') && Number.isFinite(r.v)) byDate.set(r.d,r.v);
      });
      var dates = [...byDate.keys()].sort(), day = dates.at(-1), before = dates.at(-2);
      var latest = day && byDate.get(day), previous = before && byDate.get(before);
      var useQuote = q && (!day || q.as_of >= day);
      var date = useQuote ? q.as_of : day || card.as_of || '';
      var value = useQuote ? q.value : day ? latest : card.value;
      var unit = (useQuote ? q.unit : series && series.unit) || '';
      var ratio = useQuote && Number.isFinite(q.chg) ? q.chg
        : !useQuote && day && Number.isFinite(previous) && previous > 0 ? (latest / previous - 1) * 100
        : !useQuote && !day && Number.isFinite(card.pct) ? card.pct : null;
      var reason = !input && !macro ? '공개 자료 파일을 읽지 못했습니다.'
        : (input && input.missing && Object.hasOwn(input.missing,seriesKey) && input.missing[seriesKey])
        || '이 지표와 일치하는 공개 관측 자료가 연결되지 않았습니다.';
      var asOf = date || (input && marketDate.test(input.as_of || '') ? '자료 점검 ' + input.as_of : '미확인');
      var chartDates = dates.slice(-60);
      node.innerHTML = '<div class="d-kv">'
        + kv('수치', Number.isFinite(value) ? comma(value,unit === '%' ? 3 : 2) + (unit ? ' '+esc(unit) : '') : '미확인','')
        + kv(useQuote || !before ? '전일 대비' : '직전 관측 대비', Number.isFinite(ratio) ? pct(ratio)
          : !useQuote && day && Number.isFinite(previous) ? (latest > previous ? '+' : '') + comma(latest - previous,2) + (unit ? ' '+esc(unit) : '') : '미확인',
          !useQuote && before ? before + ' 관측과 비교' : '')
        + kv('기준일',esc(asOf),'') + '</div>'
        + (Number.isFinite(value) ? (useQuote ? '<p class="d-hint">저장된 시장 요약 · 실시간 아님</p>' : '')
          : '<p class="d-hint">' + esc(reason) + '</p>')
        + (dates.length > 1 ? '<div class="metric-observation-trend"><h4>공개 관측 추세</h4>'
          + '<p class="d-hint">차트 ' + chartDates[0] + ' ~ ' + day + (date !== day ? ' · 상단 관측 기준일과 다릅니다.' : '') + '</p>'
          + sparkPath(chartDates.map(function(d) { return byDate.get(d); }),640,100)
          + '<button type="button" class="obj-action" data-observation-history>기간별 수치와 일별 이력</button></div>'
          : (!input ? '<p class="d-hint">과거 자료 파일을 불러오지 못했습니다.</p>' :
             '<p class="d-hint">이 지표와 일치하는 과거 이력은 연결되지 않았습니다.</p>'));
      var historyButton = node.querySelector('[data-observation-history]');
      if (historyButton) {
        historyButton.hidden = !window.RadarIndicator;
        if (!historyButton.hidden) historyButton.addEventListener('click',function() { window.RadarIndicator.open(seriesKey); });
      }
    });
  }
  paintMacroHeader();

  function openMetric(key) {
    var card = (((DATA.market || {}).cards) || []).find(function (x) { return x.key === key; });
    if (!card && Object.hasOwn(metricIssuer,key)) card = {label:metricIssuer[key][0]+' · '+key, source:'기업 시세 및 연결 지표'};
    if (!card && key === 'BTC') card = {label:'비트코인 · KRW-BTC', source:'Upbit 공개 시세'};
    if (!card && /^[A-Z][A-Z0-9._-]{0,15}$/.test(key)) card = {label:key, source:'종가 상관 자료 · 종목 간 동행성'};
    if (!card) return false;
    if (window.RadarChart) RadarChart.unmount(dRoot);
    if (dRoot.hidden) _savedScrollY = window.scrollY || 0;
    dRoot.hidden = false;
    document.body.classList.add('detail-open');
    dRoot.innerHTML = '<div class="wrap d-wrap"><header class="d-top"><button type="button" class="d-back" data-dback>← 돌아가기</button>'
      + '<div class="d-title"><h2>' + esc(card.label) + '</h2><p class="d-sub">' + esc(card.source || '공개 지표') + '</p></div></header>'
      + (window.RadarChart && (key === 'BTC'|| (!['NQ','VIX'].includes(key) && RadarChart.externalMetric(key))) ? RadarChart.html('metric', key) : '')
      + (key === 'BTC' ? '<section class="card d-card"><a class="obj-action" href="#metric/VIX">VIX 변동성 지표</a></section></div>' : '<section class="card d-card wide"><h3>최근 관측값</h3><div data-metric-observation><p class="d-hint">공개 관측값 확인 중…</p></div>'
      + (Object.hasOwn(metricIssuer,key) ? '<p><a class="obj-action" href="'+esc(metricIssuer[key][1])+'" target="_blank" rel="noopener noreferrer">기업 공식 투자자 정보 ↗</a> <a class="obj-action" href="https://www.tradingview.com/symbols/NYSE-'+esc(key)+'/" target="_blank" rel="noopener noreferrer">외부 가격 차트 ↗</a></p>' : '')
      + officialSeriesLink(key) + '<a class="obj-action" href="#view/market/global">글로벌 시장에서 비교 →</a>'
      + '</section></div>');
    mountPriceChart(dRoot, 'metric', key);
    var observations = dRoot.querySelector('[data-metric-observation]');
    if (observations) paintMetricObservations(observations,key,card);
    enterDetail('글로벌 시장', card.label, '#view/market/global');
    if (!['BTC','NQ','VIX'].includes(key)) addRelations(dRoot, 'metric', key, location.hash);
    dRoot.querySelector('[data-dback]').addEventListener('click', goBack);
    document.title = card.label + ' — ' + (DATA.meta || {}).site;
    window.scrollTo(0, 0);
    return true;
  }

  function eventHref(e) {
    return '#event/' + encodeURIComponent(e.announce_at || (e.date + 'T' + (e.time || ''))) + '/' + encodeURIComponent(e.name);
  }

  function openExactEvent(at, name) {
    if (window.RadarChart) RadarChart.unmount(dRoot);
    var e = (DATA.schedule || []).find(function (x) {
      return x.name === name && (x.announce_at || (x.date + 'T' + (x.time || ''))) === at;
    });
    if (dRoot.hidden) _savedScrollY = window.scrollY || 0;
    dRoot.hidden = false;
    document.body.classList.add('detail-open');
    var source = e && /^https?:\/\//i.test(e.url || '') ?
      '<a class="obj-action" href="' + esc(e.url) + '" rel="noopener">원본 발표 일정 ↗</a>' : '';
    var date = e ? esc(e.date || '미확인') : '—';
    var calDate = e && /^\d{4}-\d{2}-\d{2}$/.test(e.date||'') ? e.date : '';
    var eventDay = /^\d{4}-\d{2}-\d{2}/.exec(at)?.[0] || '';
    function norm(s) { return String(s || '').toLowerCase().replace(/\s+/g,''); }
    var macro = (DATA.scorecard?.macro?.rows || []).filter(function (x) { return norm(x.event_name) === norm(name); });
    var exact = macro.filter(function (x) { return x.event_date === eventDay && x.event_time_kst === at.slice(11,16); });
    var recorded = exact.length === 1 ? exact[0] : null;
    var range = recorded?.forecast_low != null && recorded?.forecast_high != null ? esc(recorded.forecast_low) + ' ~ ' + esc(recorded.forecast_high) :
      (e?.forecast != null ? esc(e.forecast) : '자료 없음');
    var actual = e?.actual ?? recorded?.actual_val;
    var asOf = DATA.schedule_meta?.as_of || DATA.meta?.market_date;
    var historical = macro.filter(function (x) { return eventDay && x.event_date < eventDay; })
      .sort(function (a,b) { return b.event_date.localeCompare(a.event_date); });
    var historyHtml = historical.length ? '<ul>' + historical.map(function (x) {
      var historicalRange = x.forecast_low != null && x.forecast_high != null ? esc(x.forecast_low) + ' ~ ' + esc(x.forecast_high) : '자료 없음';
      return '<li>' + esc(x.event_date) + ' · 예상 ' + historicalRange + ' · 실제 ' + (x.actual_val == null ? '미확인' : esc(x.actual_val)) + '</li>';
    }).join('') + '</ul>' : '<p class="d-hint">자료 없음 · 공개 자료에 같은 이름의 이전 발표 이력이 없습니다.</p>';
    dRoot.innerHTML = '<div class="wrap d-wrap"><header class="d-top"><button type="button" class="d-back" data-dback>← 돌아가기</button>'
      + '<div class="d-title"><h2>' + esc(name) + '</h2><p class="d-sub">경제 이벤트 · 발표와 한국장 반영일을 분리합니다</p></div></header>'
      + '<section class="d-card wide"><h3>발표 정보</h3><div class="d-kvs">'
      + kv('발표 시각', e ? esc(e.announce_label || at) : '이 날짜의 원본 기록 없음', '')
      + kv('한국장 반영일', date, '') + kv('예상 범위', range, '') + kv('자료 기준일', esc(asOf || '자료 없음'), '')
      + kv('실제', actual == null ? '미발표/확인 대기' : esc(actual), '') + kv('서프라이즈', e?.surprise != null ? esc(e.surprise) : '—', '')
      + '</div><p class="d-hint">' + (e ? esc(e.announce_basis || '') : '지나간 일정이나 삭제된 링크일 수 있습니다.') + '</p>'
      + '<div class="entity-actions">' + source + (e&&e.announce_at ? '<button type="button" class="obj-action" data-ics-name="'+esc(e.name)+'" data-ics-at="'+esc(e.announce_at)+'">일정 저장</button>' : '')
      + '<a class="obj-action" href="#view/market/calendar">전체 일정</a></div></section>'
      + '<section class="card d-card wide"><h3>역대 발표 이력</h3>' + historyHtml + '</section>'
      + (calDate && window.RadarRelations ? '<div data-event-relations></div>' : '') + '</div>';
    enterDetail('경제 일정', name, '#view/market/calendar');
    if (calDate && window.RadarRelations) RadarRelations.mount(dRoot.querySelector('[data-event-relations]'),RadarRelations.events(DATA,calDate,e));
    dRoot.querySelector('[data-dback]').addEventListener('click', goBack);
    document.title = name + ' — ' + (DATA.meta || {}).site;
    window.scrollTo(0, 0);
  }

  function openFilings(code) {
    if (!window.RadarSources) return;
    if (window.RadarChart) RadarChart.unmount(dRoot);
    if (dRoot.hidden) _savedScrollY = window.scrollY || 0;
    enterDetail('공시·공식 뉴스',code,'#view/market/sources');
    dRoot.innerHTML='<div class="wrap d-wrap"><div class="d-top"><button type="button" class="d-back" data-dback>← 돌아가기</button><h2>'+esc(code)+'</h2></div><div data-filings></div></div>';
    RadarSources.mount(dRoot.querySelector('[data-filings]'),code);
    bindBack();
    document.title=code+' · 공시 — '+(DATA.meta||{}).site;
    window.scrollTo(0,0);
  }

  function openTradingDay(date) {
    if (window.RadarChart) RadarChart.unmount(dRoot);
    if (dRoot.hidden) _savedScrollY = window.scrollY || 0;
    var day = CAL.find(function(d) { return d.iso === date; });
    function plan(x) {
      if (!x) return '등록되지 않음';
      return esc(x.cond||'조건 미제공')+(x.target==null ? '' : ' · '+esc(comma(x.target,0)));
    }
    enterDetail('경제 일정',date+' 거래일','#view/market/calendar');
    var items = (DATA.schedule||[]).filter(function(e) { return e.date===date; });
    dRoot.innerHTML = '<div class="wrap d-wrap"><header class="d-top"><button type="button" class="d-back" data-dback>← 돌아가기</button>'
      + '<div class="d-title"><h2>'+esc(date)+' 거래일</h2><p class="d-sub">한국장 반영일 기준 · 발표 일정과 당시 계획</p></div></header>'
      + '<section class="card d-card"><h3>시장 시나리오</h3><div class="d-kv">'+kv('콜 조건',plan(day?.call),'')+kv('풋 조건',plan(day?.put),'')+'</div></section>'
      + (items.length&&window.RadarRelations?'<div data-event-relations></div>':'<p class="d-hint">이 날짜에 연결된 발표가 없습니다.</p>')+'</div>';
    bindBack();
    if (items.length&&window.RadarRelations) RadarRelations.mount(dRoot.querySelector('[data-event-relations]'),RadarRelations.events(DATA,date,null));
    document.title=date+' 거래일 — '+(DATA.meta||{}).site;
    window.scrollTo(0,0);
  }

  function promoteExactEventLinks() {
    var schedule = DATA.schedule || [];
    function norm(t) { return (t || '').replace(/[\s\u200b-\u200d]/g, ''); }
    function promote(el, records) {
      if (!el || el.closest('a,button') || el.querySelector('a')) return;
      if (records.length !== 1) return;
      var link = document.createElement('a');
      link.href = eventHref(records[0]);
      link.className = 'obj-action';
      link.textContent = (el.innerText || el.textContent).trim() + ' →';
      el.replaceChildren(link);
    }
    document.querySelectorAll('#rightRail .rail-ev').forEach(function (row) {
      var name = row.querySelector('.rev-n'), button = row.querySelector('[data-ics-at]');
      if (name && button) promote(name, schedule.filter(function (e) {
        return norm(e.name) === norm(name.textContent) && e.announce_at === button.dataset.icsAt;
      }));
    });
    var hero = document.querySelector('[data-l1="check-head"]');
    if (hero) promote(hero, schedule.filter(function (e) { return norm(e.name) === norm(hero.textContent); }));
    document.querySelectorAll('#calendar .sched-what').forEach(function (cell) {
      var row = cell.closest('tr'), label = row && row.querySelector('.sched-when');
      if (!label || !cell.firstChild || cell.querySelector('a[href^="#event/"]')) return;
      var date = label.textContent.match(/(\d{1,2})\/(\d{1,2})/);
      if (!date) return;
      var key = date[1].padStart(2, '0') + '-' + date[2].padStart(2, '0');
      var original = cell.querySelector('a.n-link') || cell.firstChild;
      var match = schedule.filter(function (e) {
        return norm(original.textContent).startsWith(norm(e.name)) && (e.announce_at || e.date).slice(5, 10) === key;
      });
      if (match.length !== 1) return;
      var a = document.createElement('a'); a.href = eventHref(match[0]); a.className = 'obj-action';
      a.textContent = match[0].name;
      a.textContent = '발표 상세';
      cell.append(' ',a);
    });
  }

  function routeDetail() {
    var h = '';
    try { h = decodeURIComponent((location.hash || '').replace(/^#/, '')); } catch (err) { h = ''; }
    var m = h.match(/^(?:detail|e)\/(stock|etf|index|sector|theme)\/([^?]+?)(?:\?sec=([a-z0-9_-]+))?$/);
    if (m) { openDetail(m[1], m[2], m[3]); return true; }
    var filings = h.match(/^filings\/([A-Z0-9]{6})$/);
    if(filings) { openFilings(filings[1]); return true; }
    var day = h.match(/^day\/(\d{4}-\d{2}-\d{2})$/);
    if (day) { openTradingDay(day[1]); return true; }
    var metric = h.match(/^metric\/([A-Z0-9._-]{1,16})$/);
    if (metric && openMetric(metric[1])) return true;
    if (h.indexOf('event/') === 0) {
      var parts = h.slice(6).split('/');
      if (parts.length >= 2) { openExactEvent(parts.shift(), parts.join('/')); return true; }
    }
    var sm = h.match(/^story\/([A-Za-z0-9_:.-]+)$/);
    if (sm) { openStory(sm[1]); return true; }
    closeDetail();
    return false;
  }

  /* v6 W4(2026-11-30) 스토리 오버레이 — data/stories/{기준일}.json 한 파일만 읽는다(core 에는 파일 이름만).
     노드 6개(촉매→시장 반응→자금 검증→대상→조건·무효→사후 채점)마다 원천·기준일·확신도(관측/추론)를 함께 적는다. */
  function openStory(id) {
    if (window.RadarChart) RadarChart.unmount(dRoot);
    if (!dRoot) return;
    var ref = DATA.story_ref;
    dRoot.hidden = false;
    document.body.classList.add('detail-open');
    if (!ref) { dRoot.innerHTML = '<div class="wrap d-wrap"><p class="d-hint">스토리 준비 중 — 오늘부터 이력 적재</p><button type="button" class="linkbtn" data-dback>← 돌아가기</button></div>'; bindBack(); return; }
    if (!PART_OK[ref]) {
      dRoot.innerHTML = '<div class="wrap d-wrap"><p class="d-hint">스토리를 불러오는 중…</p></div>';
      loadPart(ref).then(function (ok) {
        if (location.hash.indexOf('#story/') !== 0) return;
        if (ok) openStory(id); else dRoot.innerHTML = '<div class="wrap d-wrap">' + partFailHtml(ref) + '</div>';
      });
      return;
    }
    var items = ((DATA.stories || {}).items) || [];
    var s = items.filter(function (x) { return x.id === id; })[0];
    enterDetail('홈', s?.title || '시장 스토리', '#view/home');
    if (!s) { dRoot.innerHTML = '<div class="wrap d-wrap"><p class="d-hint">이 스토리는 오늘 목록에 없습니다.</p><button type="button" class="linkbtn" data-dback>← 돌아가기</button></div>'; bindBack(); return; }
    var conf = { observed: '관측', inferred: '추론' };
    var h = '<div class="wrap d-wrap"><button type="button" class="linkbtn" data-dback>← 돌아가기</button>'
      + '<h2 class="st-title">' + esc(s.title) + '</h2><p class="d-hint">' + esc(s.as_of) + ' 기준 · ' + esc((DATA.stories || {}).rule || '') + '</p><ol class="st-nodes ui158-story-nodes">';
    (s.nodes || []).forEach(function (n) {
      h += '<li><b>' + esc(n.step) + '</b><p>' + esc(n.text) + '</p><small>' + esc(n.src) + ' · ' + esc(n.as_of) + ' · ' + (conf[n.confidence] || esc(n.confidence)) + '</small></li>';
    });
    h += '</ol><div class="hub-links st-links">';
    (s.links || []).forEach(function (l) {
      var t = String(l).replace(/^#/, ''), ok = false, dm = t.match(/^detail\/stock\/(.+)$/);
      if (dm) ok = !!(DET.stocks || {})[dm[1]] || !PART_OK.detail; else ok = !!document.getElementById(t);
      if (ok) h += '<a href="' + esc(l) + '">' + (dm ? '종목 상세' : (t === 'flow' ? '수급 표' : t === 'global' ? '글로벌 릴레이' : t === 'sectors' ? '업종 자금이동' : '본문 위치')) + ' →</a>';
    });
    h += '</div><p class="d-hint">이 글은 투자 권유가 아니며, 같은 날 확인된 공개 데이터를 순서대로 엮은 것입니다.</p></div>';
    dRoot.innerHTML = h;
    bindBack();
    window.scrollTo(0, 0);
    document.title = s.title + ' — ' + ((DATA.meta || {}).site || '');
  }
  function bindBack() {
    var back = dRoot.querySelector('[data-dback]');
    if (back) back.addEventListener('click', goBack);
  }

  /* v6 W4 원클릭 롱/숏 리그 — 서버·계정·식별자 없음. localStorage('mr:league')에만 저장하고
     다음 거래일 KRX 확정 종가(DATA.league.closes, 상세와 같은 원천)로 채점한다. 피클 AI 기준선도 같은 규칙으로 채점. */
  var LG = DATA.league || null, LKEY = 'mr:league';
  function lgLoad() { try { return JSON.parse(localStorage.getItem(LKEY) || '[]') || []; } catch (e) { return []; } }
  function lgSave(a) { try { localStorage.setItem(LKEY, JSON.stringify(a.slice(-60))); } catch (e) {} }
  function lgHasPrices(base, next) {
    return Number.isFinite(base) && base > 0 && Number.isFinite(next) && next > 0;
  }
  function lgJudge(dir, base, next) {
    if (!['long','short'].includes(dir) || !lgHasPrices(base,next)) return null;
    if (next === base) return 'draw';
    return ((next > base) === (dir === 'long')) ? 'hit' : 'miss';
  }
  function lgGrade(a) {
    var cl = (LG && LG.closes) || [];
    a.forEach(function (v) {
      if (v.resolved || v.code !== (LG || {}).code) return;
      var nx = cl.filter(function (c) { return c[0] > v.date; })[0];
      if (!nx || !lgHasPrices(v.base,nx[1])) return;
      v.resolved = true; v.next_date = nx[0]; v.next = nx[1];
      v.result = lgJudge(v.direction, v.base, nx[1]);
      v.ai_result = lgJudge((v.basis_snapshot || {}).ai_dir, v.base, nx[1]);
    });
    return a;
  }
  function lgRender() {
    var a = lgGrade(lgLoad()); lgSave(a);
    var today = a.filter(function (v) { return LG && v.date === LG.as_of && v.code === LG.code; })[0];
    var st = document.getElementById('leagueState');
    if (st) st.textContent = today ? ('내 표: ' + (today.direction === 'long' ? '롱' : '숏') + ' · 채점 대기') : '';
    Array.prototype.forEach.call(document.querySelectorAll('#league [data-vote]'),function (b) { b.classList.toggle('on', !!today && b.getAttribute('data-vote') === today.direction); });
    var box = document.getElementById('leagueMy');
    var w = document.querySelector('#watch .wrap');
    if (!box && w && LG) { box = document.createElement('div'); box.id = 'leagueMy'; box.className = 'league-my'; w.appendChild(box); }
    if (!box) return;
    var done = a.filter(function (v) { return v.resolved && lgHasPrices(v.base,v.next) && lgJudge(v.direction,v.base,v.next) === v.result && v.result; });
    var cnt = function (k, r) { return done.filter(function (v) { return v[k] === r; }).length; };
    var rows = a.slice(-10).reverse().map(function (v) {
      var lab = { hit: '적중', miss: '빗나감', draw: '무승부' };
      var counted = done.includes(v);
      var label = counted ? lab[v.result] : (!Number.isFinite(v.base) || v.base <= 0 || v.resolved ? '미집계' : '채점 대기');
      return '<tr><td>' + esc(v.date) + '</td><td>' + (v.direction === 'long' ? '롱' : '숏') + '</td><td>' + label
        + '</td><td>' + (counted ? (lab[v.ai_result] || '기준선 없음') : '미집계') + '</td></tr>';
    }).join('');
    box.innerHTML = '<h3>내 리그 기록 <em>이 브라우저에만 저장 · 서버로 보내지 않습니다</em></h3>'
      + '<p class="d-hint">' + esc((LG || {}).rule || '') + '</p>'
      + '<p>나 <b>' + cnt('result', 'hit') + '승 ' + cnt('result', 'miss') + '패</b> · 피클 AI 기준선 <b>' + cnt('ai_result', 'hit') + '승 ' + cnt('ai_result', 'miss') + '패</b> (채점 ' + done.length + '건)</p>'
      + (rows ? '<table class="lg-tbl"><thead><tr><th>기준일</th><th>내 표</th><th>결과</th><th>피클 AI</th></tr></thead><tbody>' + rows + '</tbody></table>' : '<p class="d-hint">아직 표가 없습니다 — 홈 첫 화면의 "오늘의 한 표"에서 1클릭.</p>');
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('#league [data-vote]') : null;
    if (!b || !LG || !LG.as_of) return;
    var a = lgLoad().filter(function (v) { return !(v.date === LG.as_of && v.code === LG.code); });
    var base = (LG.closes[LG.closes.length - 1] || [])[1];
    a.push({ date: LG.as_of, code: LG.code, direction: b.getAttribute('data-vote'), base: base,
             basis_snapshot: { ai_dir: (LG.ai || {}).dir || null }, resolved: false });
    lgSave(a); lgRender();
  });
  lgRender();
  requestAnimationFrame(promoteExactEventLinks);
  window.addEventListener('hashchange', routeDetail);
  routeDetail();
  // v6 W2: 검색 최소 색인은 첫 화면 직후, 탐색용 보드는 잠시 뒤(첫 로드 예산 밖) 1회 받는다
  window.addEventListener('load', function () {
    loadPart('search');
    setTimeout(function () { loadPart('board'); }, 2500);
  });
  bindCalc(document);

  /* 11) v4 모듈(아래 'v4 개편 추가 모듈')에 넘기는 최소 인터페이스 — 화면 렌더 함수를 복사하지 않고 재사용한다 */
  window.__MR = {
    mountPriceChart: mountPriceChart,
    DATA: DATA, DET: DET, IDX: IDX,
    load: loadPart, ready: function (n) { return !!PART_OK[n]; },
    openDetail: openDetail, closeDetail: closeDetail, goBack: goBack,
    renderStock: renderStock, renderEtf: renderEtf, renderIndex: renderIndex,
    bindCalc: bindCalc, openDay: openDay, openStock: openStock, jumpTo: jumpTo,
    esc: esc, comma: comma, pct: pct, cls: cls,
  };

  /* 7) PWA 서비스워커(http/https에서만 — file:// 미리보기에서는 건너뜀) */
  if (false && 'serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();

/* ── v4 개편 추가 모듈 ── */
/* ══════════════════════════════════════════════════════════════════
   세상을비틀다 v4 — 화면 모드 · 상세 패널 · 관심종목 · 투자계획 · 가격 조건
   · 모든 사용자 데이터는 localStorage 에만 저장한다(서버 전송 없음)
   · 백그라운드 알림·자동 주문·기기 간 동기화는 없다(있는 척하지 않는다)
   ══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var MR = window.__MR || {};
  var DATA = MR.DATA || {};
  var DET = MR.DET || {};
  var IDX = MR.IDX || [];
  if (!MR.esc) return;

  var esc = MR.esc;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;

  /* ── 0) 저장소 ─────────────────────────────────────────── */
  var K = { watch: 'mr:watch', plan: 'mr:plan', alert: 'mr:alert', color: 'mr:color', side: 'mr:side', ex: 'mr:ex' };
  function load(k, d) { try { var s = localStorage.getItem(k); return s ? JSON.parse(s) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  var watch = load(K.watch, {}) || {};
  var plans = load(K.plan, []) || [];
  var alerts = load(K.alert, []) || [];
  if (!watch || typeof watch !== 'object' || Array.isArray(watch)) watch = {};
  if (!Array.isArray(plans)) plans = [];
  if (!Array.isArray(alerts)) alerts = [];

  function nowIso() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(t._t);
    t._t = setTimeout(function () { t.hidden = true; }, 2400);
  }

  /* ── 1) 종목 정보 해석 — 상세 데이터 우선, 없으면 검색 색인 ── */
  var idxBy = {};
  IDX.forEach(function (e) { if (e && e.t) idxBy[e.t] = e; });

  function stockInfo(code) {
    var d = (DET.stocks || {})[code];
    if (d) {
      return { code: code, name: d.n, px: d.px, chg: d.chg, market: d.m, sec: d.sec,
               plan: d.plan || {}, pick: d.pick || null, date: d.d };
    }
    var e = idxBy[code];
    if (e) {
      var pk = e.pk || null;
      return { code: code, name: e.n, px: e.p, chg: e.c, market: e.m, sec: pk && pk.sec || '',
               plan: pk ? { entry: pk.e1, stop: pk.stop, target: pk.tgt } : {}, pick: pk, date: e.d };
    }
    return null;
  }
  function nameOf(code) { var i = stockInfo(code); return i ? i.name : code; }
  function pxOf(code) { var i = stockInfo(code); return i && i.px != null ? Number(i.px) : null; }

  function won(v, d) {
    if (v == null || v === '') return '—';
    return Number(v).toLocaleString('ko-KR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  }
  function pct2(v) {
    if (v == null) return '—';
    return (v > 0 ? '+' : (v < 0 ? '−' : '')) + Math.abs(v).toFixed(2) + '%';
  }
  function cls(v) { return v == null ? 'flat' : (v > 0 ? 'up' : (v < 0 ? 'down' : 'flat')); }
  function escAttr(s) { return String(s == null ? '' : s).replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  /* ── 2) 화면 모드: home / explore / watch ───────────────── */
  var EX_TABS = ['picks', 'sectors', 'flow', 'etf', 'content'];
  var exTab = 'picks';
  try { exTab = sessionStorage.getItem(K.ex) || 'picks'; } catch (e) {}
  if (EX_TABS.indexOf(exTab) < 0) exTab = 'picks';

  function applyExplore(tab) {
    exTab = tab || exTab;
    $$('#main > section').forEach(function (s) { s.classList.toggle('ex-active', s.id === exTab); });
    $$('.ex-tab').forEach(function (b) {
      var on = b.getAttribute('data-ex') === exTab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    try { sessionStorage.setItem(K.ex, exTab); } catch (e) {}
    // v5 P1-1: 탐색 탭으로 섹션 하나만 볼 때는 그 섹션의 L2 접기를 펼친다(제목만 덩그러니 남지 않게)
    var f = $('#' + exTab + ' details.l2-fold');
    if (f) f.open = true;
  }

  /* v6 W3(2026-11-30) 5화면 — home·market·explore·verify·my. 'watch' 는 옛 이름(MY)으로 받아 준다.
     화면이 바뀌면 열린 L2 폴드를 닫고 맨 위로(한 화면 폴드 1개 규칙), 화면 이름은 sessionStorage 에 남긴다. */
  // 생성기가 전달한 뷰 목록으로 루트·최근 leaf·현재 위치를 결정한다.
  var siteViews = JSON.parse(document.getElementById('site-views').textContent);
  var siteViewIds = Object.keys(siteViews);
  var SCREENS = Array.from(new Set(siteViewIds.map(function (id) { return siteViews[id].root; })));
  var lastView = Object.create(null);
  try { lastView = JSON.parse(sessionStorage.getItem('mr:lastView')) || lastView; } catch (e) {}

  function rootView(root) {
    var prior = siteViews[lastView[root]];
    return prior && prior.root === root ? lastView[root] : siteViewIds.find(function (id) {
      return siteViews[id].root === root;
    });
  }

  function toggleTree(button, on) {
    if (!button) return;
    button.setAttribute('aria-expanded', String(on));
    document.getElementById(button.getAttribute('aria-controls')).hidden = !on;
  }

  $$('.tree-toggle').forEach(function (button) {
    button.addEventListener('click', function () {
      var collapsed = button.closest('.appshell.side-collapsed');
      if (collapsed && window.matchMedia('(min-width:1240px)').matches) {
        collapsed.classList.remove('side-collapsed');
        var toggle = document.getElementById('sideCollapse'); if (toggle) toggle.textContent='«';
        try { localStorage.setItem(K.side,'0'); } catch (e) {}
        toggleTree(button,true);
        return;
      }
      toggleTree(button, button.getAttribute('aria-expanded') !== 'true');
    });
  });

  var screenHints = {market:'시장 흐름을 비교하고, 지표나 일정에서 관련 화면으로 이어 보세요.',explore:'종목·업종·ETF를 누르면 편입 비중과 연결 근거를 확인할 수 있습니다.',verify:'전략 성적, 사례, 개인 기록을 구분해 확인합니다.',my:'이 기기에 저장된 관심종목과 계획입니다.'};
  function selectView(id, focus) {
    var locale=window.RadarLocale?.text||function(x){return x;};
    var view = siteViews[id];
    if (!view || !view.section) return;
    var changed = document.body.dataset.siteView !== id, keep = document.getElementById(view.section);
    setScreen(view.root);
    document.body.dataset.siteView = id;
    $$('#main > section[data-tab]').forEach(function (section) {
      section.hidden = section !== keep;
      section.inert = section !== keep;
    });
    $$('.tree-branch').forEach(function (branch) {
      var active = branch.dataset.branch === view.root;
      branch.classList.toggle('active-branch',active);
      if (changed || active && (focus || !branch.querySelector('.tree-toggle')?.matches('[aria-expanded=true]'))) toggleTree(branch.querySelector('.tree-toggle'),active);
    });
    $$('.tree-leaf').forEach(function (link) {
      if (link.dataset.leaf === id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    var path = document.getElementById('breadcrumb');
    if (!document.body.classList.contains('detail-open')) {
      var parent = document.createElement('span'); parent.className = 'breadcrumb-parent'; parent.textContent = locale(view.labels[0]);
      var leaf = document.createElement('span'); leaf.setAttribute('aria-current','page'); leaf.textContent = locale(view.labels[1]);
      path.replaceChildren(parent, document.createTextNode(' / '), leaf);
    }
    var current = document.getElementById('screenTitle');
    document.getElementById('screenHead').hidden = view.root === 'home';
    current.textContent = locale(view.labels[1]);
    document.getElementById('screenHint').textContent = screenHints[view.root] || '';
    var siblings = document.getElementById('screenSiblings');
    siblings.replaceChildren(...siteViewIds.filter(function (k) { return siteViews[k].root === view.root; }).map(function(k) {
      var a=document.createElement('a'); a.href=siteViews[k].route; a.textContent=locale(siteViews[k].labels[1]);
      if(k===id) a.setAttribute('aria-current','page');
      return a;
    }));
    siblings.hidden = siblings.children.length < 2;
    /* #2(2026-12-12 UI·UX 1단계): 상단 메뉴 강조도 같은 화면 목록(site-views)에서 고친다.
       메뉴 정의는 ui-phase1.js 한 곳에 있고, 여기서는 그 모듈에 다시 그리라고 알린다. */
    if (window.SiteMenu && typeof window.SiteMenu.apply === 'function') window.SiteMenu.apply();
    if (keep && (view.root !== 'home' || focus || location.hash === '#top')) { var fold = keep.querySelector('details.l2-fold'); if (fold) fold.open = true; }
    if(id==='explore/etf-lab'&&window.RadarEtf){
      Promise.all([MR.load('detail'),MR.load('master')]).then(function(ok){
        if(document.body.dataset.siteView!==id)return;
        var root=document.getElementById('etfWorkbench');
        if(ok[0])RadarEtf.mount(root,DATA);
        else root.textContent='ETF 자료를 불러오지 못했습니다.';
      });
    }
    if(id==='market/sources'&&window.RadarSources)RadarSources.mount(document.getElementById('sourceWorkbench'));
    lastView[view.root] = id;
    try { sessionStorage.setItem('mr:lastView', JSON.stringify(lastView)); } catch (e) {}
    if (!document.body.classList.contains('detail-open')) {
      document.title = locale(view.labels[1]) + ' — ' + ((DATA.meta || {}).site || '세상을비틀다');
      if (changed || focus) window.scrollTo(0,0);
      if (focus) (view.root==='home' ? document.getElementById('main') : current).focus({preventScroll:true});
    }
  }

  function directView(hash) {
    if (hash.indexOf('view/') === 0) return hash.slice(5);
    return hash.indexOf('/') >= 0 && Object.hasOwn(siteViews, hash) ? hash : null;
  }
  function setScreen(name) {
    name = name === 'watch' ? 'my' : name;
    if (SCREENS.indexOf(name) < 0) name = 'home';
    var cur = document.body.getAttribute('data-screen') || 'home';
    document.body.setAttribute('data-screen', name);
    $$('.tabbar .tb').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-nav') === name); });
    if (cur !== name) {
      $$('details.l2-fold[open]').forEach(function (d) { d.open = false; });
      window.scrollTo(0, 0);
    }
    try { sessionStorage.setItem('mr:screen', name); } catch (e) {}
    // MY 화면은 관심 섹션 하나뿐이라 접기를 펼친다
    if (name === 'my' && $('#fold-watch')) $('#fold-watch').open = true;
  }

  $$('.ex-tab').forEach(function (b) {
    b.addEventListener('click', function () { applyExplore(b.getAttribute('data-ex')); window.scrollTo(0, 0); });
  });

  /* ── 3) 테마·색상 모드 ─────────────────────────────────── */
  function applyColor(mode) {
    root.setAttribute('data-colormode', mode === 'global' ? 'global' : 'kr');
    try { localStorage.setItem(K.color, mode); } catch (e) {}
    $$('[data-set-color]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-set-color') === (mode === 'global' ? 'global' : 'kr'));
    });
  }
  applyColor(load(K.color, 'kr') || 'kr');
  function syncThemeBtns() {
    var t = root.getAttribute('data-theme');
    $$('[data-set-theme]').forEach(function (b) { var active = b.getAttribute('data-set-theme') === t; b.classList.toggle('on', active); b.setAttribute('aria-pressed', String(active)); });
  }

  /* ── 4) 시트(전체·도움말·입력) ─────────────────────────── */
  var sheet = $('#sheet'), sheetBody = $('#sheetBody'), sheetTitle = $('#sheetTitle');
  function openSheet(title, html) {
    if (!sheet) return;
    sheetTitle.textContent = title;
    sheetBody.innerHTML = html;
    sheet.hidden = false;
    syncThemeBtns();
    var first = sheetBody.querySelector('input, button, a');
    if (first) setTimeout(function () { try { first.focus(); } catch (e) {} }, 30);
  }
  function closeSheet() { if (sheet) { sheet.hidden = true; sheetBody.innerHTML = ''; } }
  function openAll() {
    var tpl = $('#tplAll');
    openSheet('전체 메뉴 · 표시 설정', tpl ? tpl.innerHTML : '');
    syncThemeBtns();
  }
  function openHelp() {
    var tpl = $('#tplHelp');
    openSheet('도움말 센터 — 지표 읽는 법', tpl ? tpl.innerHTML : '');
  }
  if (sheet) {
    sheet.addEventListener('click', function (ev) {
      if (ev.target.getAttribute && ev.target.getAttribute('data-sheet-close')) closeSheet();
    });
  }

  /* ── 5) 상세 패널(drawer) ──────────────────────────────── */
  var drawer = $('#drawer'), dBody = $('#drawerBody'), dScrim = $('#drawerScrim'), dTitle = $('#drawerTitle'), dFull = $('#drawerFull');
  var wide = function () { return window.matchMedia('(min-width:1240px)').matches; };

  function renderDetail(kind, code) {
    if (kind === 'stock') { var s = (DET.stocks || {})[code]; return s ? MR.renderStock(s) : null; }
    if (kind === 'etf') { var e = (DET.etfs || {})[code]; return e ? MR.renderEtf(e) : null; }
    var i = (DET.indices || {})[code];
    return i ? MR.renderIndex(i) : null;
  }
  function detailName(kind, code) {
    if (kind === 'stock') { var s = (DET.stocks || {})[code]; return s ? s.n : code; }
    if (kind === 'etf') { var e = (DET.etfs || {})[code]; return e ? e.n : code; }
    var i = (DET.indices || {})[code]; return i ? (i.n || code) : code;
  }

  function openDrawer(kind, code, masterTried) {
    if (!drawer || (!drawer.hidden && drawer.dataset.route === location.hash)) return;
    var instrument = ['stock', 'etf', 'index'].includes(kind);
    if (instrument && MR.ready && (!MR.ready('detail') || !MR.ready('board'))) {
      // 뒤로 가거나 다른 종목을 열었다면 비동기 응답이 패널을 덮지 않는다.
      var requested = location.hash;
      Promise.all([MR.load('detail'), MR.load('board')]).then(function (ok) {
        if (requested !== location.hash) return;
        if (ok.every(Boolean)) openDrawer(kind, code);
        else showDrawer(kind, code, esc(entityLabels['entity.unavailable']));
      });
      return;
    }
    if (kind === 'etf' && !PART_OK.master && !masterTried) {
      var etfHash = location.hash;
      loadPart('master').then(function () {
        if (location.hash === etfHash) openDrawer(kind, code, true);
      });
      return;
    }
    if (kind === 'sector' || kind === 'theme') {
      var currentHash = location.hash;
      MR.load('master').then(function () {
        if (location.hash === currentHash) showDrawer(kind, code, relatedHtml(kind, code));
      });
      return;
    }
    var html = instrument ? renderDetail(kind, code) : null;
    if (!html) {
      html = '<div class="wrap"><p class="wp-empty"><b>데이터가 없는 종목입니다</b>' + esc(nameOf(code)) +
             ' — 상세 데이터를 아직 수집하지 못했습니다. 검색 색인 값으로만 확인할 수 있습니다.</p></div>';
    }
    showDrawer(kind, code, html);
  }
  function showDrawer(kind, code, html) {
    if (!drawer.hidden && drawer.dataset.route === location.hash) return;
    var instrument = ['stock', 'etf', 'index'].includes(kind);
    drawer.dataset.route = location.hash;
    if (window.RadarChart) RadarChart.unmount(dBody);
    dBody.innerHTML = html;
    if (MR.mountPriceChart) MR.mountPriceChart(dBody, kind, code, (DET[{stock:'stocks',etf:'etfs',index:'indices'}[kind]] || {})[code]);
    if (kind === 'stock' || kind === 'etf') {
      dBody.append(pfButton(pfText('add'), function () {
        history.pushState({ portfolio: true }, '', '#portfolio');
        routeV4();
        pfEdit({ c: code }, null);
      }));
    }
    dTitle.textContent = entityName(kind, code);
    dFull.hidden = !instrument;
    dFull.setAttribute('href', '#detail/' + kind + '/' + code);
    dFull.setAttribute('data-nodrawer', '1');
    drawer.hidden = false;
    dScrim.hidden = false;
    document.body.classList.add('drawer-open');
    try { MR.bindCalc(dBody); } catch (e) {}
    injectTools(dBody, kind, code);
    dBody.scrollTop = 0;
    dTitle.focus({ preventScroll: true });
    if (instrument && !location.hash.startsWith('#panel/')) {
      var selectedHash = location.hash;
      MR.load('master').then(function (ok) {
        if (ok && location.hash === selectedHash && !drawer.hidden) {
          dBody.insertAdjacentHTML('beforeend', relatedHtml(kind, code));
        }
      });
    }
  }
  function closeDrawer(pop) {
    if (!drawer || drawer.hidden) return;
    drawer.hidden = true;
    dScrim.hidden = true;
    if (window.RadarChart) RadarChart.unmount(dBody);
    dBody.innerHTML = '';
    document.body.classList.remove('drawer-open');
    if (entityTrigger?.isConnected) entityTrigger.focus({ preventScroll: true });
    entityTrigger = null;
    if (!pop && location.hash.indexOf('#e/') === 0) {
      var current = document.body.dataset.siteView;
      if (history.state?.entity) history.back();
      else location.replace(siteViews[current].route);
    } else if (!pop && location.hash.startsWith('#panel/')) {
      if (history.state?.panel) history.back();
      else location.replace(siteViews[document.body.dataset.siteView].route);
    }
  }
  if ($('#drawerClose')) $('#drawerClose').addEventListener('click', function () { closeDrawer(false); });
  if (dScrim) dScrim.addEventListener('click', function () { closeDrawer(false); });

  // 렌더된 카드와 나중에 추가되는 상세 링크가 같은 선택 이벤트를 사용한다.
  var ENTITY_TYPES = JSON.parse($('#site-entities').textContent);
  var entityLabels = JSON.parse($('#site-entity-labels').textContent);
  var listeners = new Map(), entityTrigger = null;
  var bus = {
    on: function (type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      var group = listeners.get(type);
      group.add(fn);
      return function () { group.delete(fn); };
    },
    emit: function (type, payload) {
      Array.from(listeners.get(type) || []).forEach(function (fn) { fn(payload); });
    },
    onEntitySelect: function (entity, source) {
      if (parseEntity(entity)) bus.emit('entity:select', { entity: entity, source: source });
    }
  };
  // 기존 공개 마스터 엣지를 양방향으로 읽되 출처가 붙은 실재 대상만 링크한다.
  function entityName(kind, code) {
    var master = DATA.master || {};
    if (kind === 'sector') return master.sectors?.[code]?.n || code;
    if (kind === 'theme') return master.themes?.find(function (item) { return String(item.id) === code; })?.n || code;
    if (kind === 'stock') return master.instruments?.[code]?.[0] || detailName(kind, code);
    return ['etf', 'index'].includes(kind) ? detailName(kind, code) : code;
  }

  function relatedHtml(kind, code) {
    var master = DATA.master || {};
    var entity = kind + ':' + code, rows = new Map();
    (master.edges || []).forEach(function (edge) {
      var peer = edge.from === entity ? edge.to : edge.to === entity ? edge.from : null;
      if (!peer || !edge.src || !edge.as_of || rows.has(peer) || rows.size >= 16) return;
      var parts = parseEntity(peer);
      if (!parts) return;
      var dest = '#e/' + parts.join('/');
      rows.set(peer, '<li><a data-entity="' + escAttr(peer) + '" href="' + escAttr(dest) + '">' +
        esc(entityName(parts[0], parts[1])) + '</a> <small>' + esc(edge.src + ' · ' + edge.as_of) + '</small></li>');
    });
    return '<section class="wrap"><h3>' + esc(entityLabels['entity.related']) + '</h3>' +
      (rows.size ? '<ul>' + Array.from(rows.values()).join('') + '</ul>' :
       '<p>' + esc(entityLabels['entity.no_related']) + '</p>') + '</section>';
  }

  function parseEntity(entity) {
    if (typeof entity !== 'string') return null;
    var colon = entity.indexOf(':');
    var kind = entity.slice(0, colon), id = entity.slice(colon + 1);
    return colon > 0 && Object.hasOwn(ENTITY_TYPES, kind) &&
      new RegExp('^(?:' + ENTITY_TYPES[kind] + ')$').test(id) ? [kind, id] : null;
  }
  window.SiteCore = { bus: bus, drawer: { open: function (entity) {
    var parts = parseEntity(entity);
    if (!parts) return;
    var full = ['stock','etf','index','sector','theme'].includes(parts[0]);
    var hash = full && window.RadarEntityLinks ? window.RadarEntityLinks.detailHref(parts[0], parts[1]) :
      (full?'#detail/':'#e/') + parts.map(encodeURIComponent).join('/');
    if (!hash) return;
    if (location.hash !== hash) history.pushState(full?{mrObject:true}:{entity:true}, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } } };
  bus.on('entity:select', function (event) { window.SiteCore.drawer.open(event.entity); });
  document.addEventListener('click', function (ev) {
    if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
    var link = ev.target.closest && ev.target.closest('[data-entity], a[href^="#detail/"]');
    if (!link || link.closest('[data-nodrawer]')) return;
    var legacy = (link.getAttribute('href') || '').match(/^#detail\/(stock|etf|index)\/([A-Za-z0-9._-]+)$/);
    if (link.matches('a[href^="#detail/"]')) return;
    var entity = link.dataset.entity || (legacy && legacy[1] + ':' + legacy[2]);
    if (!entity || !parseEntity(entity)) return;
    ev.preventDefault();
    entityTrigger = link;
    bus.onEntitySelect(entity, link.closest('[data-site-view]')?.dataset.siteView || 'detail');
  }, true);

  /* v6.1 X5 — 입력은 mr:pf 한 칸과 메모리에서만 다룬다. */
  var pfDialog = $('#portfolio'), pfForm = $('#pfForm'), pfEditing = null, pfSessionOnly = false, pfFocus = null;
  var pfKey = 'mr:pf', pfRows = [];
  function pfText(id) { return entityLabels['pf.' + id]; }

  function pfValid(row) {
    return row && /^[A-Z0-9]{6}$/i.test(row.c) && typeof row.note === 'string' && row.note.length <= 240 &&
      (row.manual ? Number.isFinite(row.manual)&&row.manual>0&&row.manual<=100 :
      [row.qty,row.avg,row.qty*row.avg].every(n=>Number.isFinite(n)&&n>0)&&row.qty<=1e12&&row.avg<=1e12);
  }
  try {
    var savedPf = JSON.parse(localStorage.getItem(pfKey));
    if (savedPf?.v === 1 && Array.isArray(savedPf.rows)) pfRows = savedPf.rows.filter(pfValid).slice(0, 30);
  } catch (e) { pfSessionOnly = true; }

  function pfStore(rows) {
    var serialized = JSON.stringify({ v: 1, rows: rows });
    if (rows.length > 30 || new TextEncoder().encode(serialized).length > 20480) {
      $('#pfStatus').textContent = pfText('limit');
      return false;
    }
    pfRows = rows;
    try {
      if (rows.length) localStorage.setItem(pfKey, serialized);
      else localStorage.removeItem(pfKey);
      pfSessionOnly = false;
    } catch (e) { pfSessionOnly = true; }
    paintPortfolio();
    return true;
  }

  function pfPublic(code) {
    var detail = DET.stocks?.[code] || DET.etfs?.[code], master = DATA.master || {};
    var instrument = master.instruments?.[code];
    var index = MR.IDX.find(function (item) { return item.t === code; });
    return { name: detail?.n || instrument?.[0] || index?.n || code,
      sector: detail?.sec || master.sectors?.[instrument?.[2]]?.n,
      kind: (DET.etfs?.[code] || index?.m === 'ETF') ? 'etf' : 'stock',
      detail: detail };
  }

  function pfAllocation(rows, lookup, edges) {
    // 종가가 없는 종목은 단가 원가로 계산하며 구분을 화면에 표시한다.
    var holdings = rows.map(function (row) {
      var info = lookup(row.c);
      return { code: row.c, info: info, value: row.manual || row.qty * (info.detail?.px > 0 ? info.detail.px : row.avg) };
    });
    var total = holdings.reduce(function (sum, holding) { return sum + holding.value; }, 0);
    var groups = new Map(), warnings = [], themes = new Map(), weights = new Map();
    holdings.forEach(function (holding) {
      var sector = holding.info.sector || null;
      holding.weight = 100 * holding.value / total;
      weights.set(holding.info.kind + ':' + holding.code, holding.weight);
      groups.set(sector, (groups.get(sector) || 0) + holding.weight);
    });
    var sorted = Array.from(groups, function (entry) {
      return { sector: entry[0], raw: entry[1], share: Math.floor(entry[1] * 100) };
    }).sort(function (a, b) { return b.raw - a.raw; });
    if (sorted.length) sorted[0].share += 10000 - sorted.reduce(function (sum, row) { return sum + row.share; }, 0);
    if (sorted.some(function (row) { return row.sector && row.raw >= 40; })) warnings.push('w1');
    var top3 = Array.from(weights.values()).sort(function (a, b) { return b - a; }).slice(0, 3);
    if (top3.reduce(function (sum, weight) { return sum + weight; }, 0) >= 60) warnings.push('w2');
    edges.forEach(function (edge) {
      if (edge.type === 'theme_stock' && weights.has(edge.to)) {
        if (!themes.has(edge.from)) themes.set(edge.from, new Set());
        themes.get(edge.from).add(edge.to);
      }
    });
    if (Array.from(themes.values()).some(function (codes) { return codes.size >= 3; })) warnings.push('w3');
    if (edges.some(function (edge) {
      return edge.type === 'stock_etf' && edge.weight >= 5 && weights.has(edge.to) && weights.has(edge.from);
    })) warnings.push('w4');
    if (groups.get(null) >= 20) warnings.push('w5');
    if (top3[0] >= 30) warnings.push('w6');
    return { holdings: holdings, sectors: sorted, warnings: warnings };
  }
  window.SiteCore.portfolio = { allocation: pfAllocation };

  function pfButton(text, handler) {
    var button = document.createElement('button');
    button.className = 'btn';
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', handler);
    return button;
  }
  function pfEdit(row, index) {
    pfEditing = index;
    $('#pfCode').value = row.c;
    $('#pfQty').value = row.qty || '';
    $('#pfAvg').value = row.avg || '';
    $('#pfNote').value = row.note || '';
    $('#pfWeight').value = row.manual || '';
    $('#pfCode').focus();
  }
  function paintPortfolio() {
    var predicted = pfAllocation(pfRows, pfPublic, DATA.master?.edges || []);
    var body = $('#pfRows'), sectors = $('#pfSectors'), warnings = $('#pfWarnings');
    body.replaceChildren(); sectors.replaceChildren(); warnings.replaceChildren();
    $('#pfStatus').textContent = pfSessionOnly ? pfText('session') : pfRows.length ? '' : pfText('empty');
    $('#pfClear').disabled = !pfRows.length;
    predicted.holdings.forEach(function (holding, index) {
      var row = pfRows[index], item = document.createElement('li');
      item.append(document.createTextNode(holding.info.name + ' · ' + holding.weight.toFixed(2) + '%'));
      if (row.note) item.append(document.createTextNode(' · ' + row.note));
      item.append(pfButton(pfText('edit'), function () { pfEdit(row, index); }));
      item.append(pfButton(pfText('remove'), function () {
        if (pfStore(pfRows.filter(function (_, i) { return i !== index; }))) { pfEditing = null; pfForm.reset(); }
      }));
      if (holding.info.detail) item.append(pfButton(pfText('detail'), function () {
        // 상세는 공개 식별자만 사용하며 로컬 평가 창을 닫고 이동한다.
        pfDialog.close();
        pfForm.reset();
        pfEditing = null;
        history.replaceState(null, '', siteViews[document.body.dataset.siteView].route);
        history.pushState({mrObject:true},'','#detail/'+holding.info.kind+'/'+encodeURIComponent(row.c)+'?sec=chart');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }));
      body.append(item);
    });
    predicted.sectors.forEach(function (sector) {
      var item = document.createElement('li');
      item.textContent = (sector.sector || pfText('unknown')) + ' · ' + (sector.share / 100).toFixed(2) + '%';
      sectors.append(item);
    });
    if(window.RadarPortfolioReview) {
      var riskRows=$('#pfRiskRows'), riskSummary=$('#pfRiskSummary'), riskSource=$('#pfRiskSource');
      if(riskRows&&riskSummary&&riskSource&&RadarPortfolioReview.hedgeCoverage){
        var risk=RadarPortfolioReview.hedgeCoverage(predicted.holdings,DATA.master);
        riskRows.replaceChildren();
        risk.rows.forEach(function(item){
          var li=document.createElement('li');
          li.textContent=item.name+' · 직접 '+item.direct.toFixed(2)+'% + 관측 ETF 간접 '+item.indirect.toFixed(2)+'%p';
          riskRows.append(li);
        });
        riskSource.textContent='스냅샷 기준일: '+(risk.asOf||'미확인')+' · 출처: '+(risk.source?'공개 master.json / '+risk.source:'검증 가능한 편입 없음');
        var covText = risk.coverage && risk.etfCount
          ? ' · 구성 확인 '+risk.coverage.covered.toFixed(1)+'%p · 안 보이는 몫 '+risk.coverage.unseen.toFixed(1)+'%p(최소값 기준)'
          : '';
        riskSummary.textContent=(risk.potential?'관측 쌍 '+risk.observed+'/'+risk.potential+' · 중복 관측 ETF '+risk.coveredFunds+'/'+risk.etfCount+' · 불일치/누락 근거 제외 '+risk.excluded+'건':'직접 보유 주식과 보유 ETF가 함께 있을 때만 계산합니다.')+covText;
      }
      var dest=$('#pfAnalysis'), exports=$('#pfExport');
      var positions=predicted.holdings.map(function(h){
        return RadarPortfolioReview.review(h,DATA,window.RadarChart?.importedDaily(h.info.kind+'-'+h.code));
      });
      dest.replaceChildren();
      if (positions.length) {
        var summary=document.createElement('p'), coverage=positions.reduce((n,x)=>n+x.axes.filter(a=>a.value).length,0);
        summary.textContent='근거가 확인된 항목 '+coverage+' / '+(positions.length*6)+' · '+(predicted.warnings.length?'집중 또는 중복 노출 '+predicted.warnings.length+'건':'설정된 집중 기준 초과 없음');
        dest.append(summary);
      }
      positions.forEach(function(x){
        var card=document.createElement('details'), title=document.createElement('summary'), dl=document.createElement('dl');
        title.textContent=x.name+' · '+x.weight.toFixed(2)+'% · 근거 '+x.axes.filter(a=>a.value).length+'/6';
        x.axes.forEach(function(axis){
          var dt=document.createElement('dt'),dd=document.createElement('dd');
          dt.textContent=axis.name;
          dd.textContent=axis.value?[axis.value,axis.date,axis.source].filter(Boolean).join(' · '):'원본 미확인';
          dl.append(dt,dd);
        });
        card.append(title,dl);dest.append(card);
      });
      exports.hidden=!positions.length;
      $('#pfBrief').value=positions.length?RadarPortfolioReview.brief(positions,predicted.sectors,predicted.warnings.map(pfText)):'';
    }
    predicted.warnings.forEach(function (warning) {
      var item = document.createElement('li');
      item.textContent = pfText(warning);
      warnings.append(item);
    });
    /* 홈 상단 요약도 같은 계산 결과로 맞춘다 */
    try { paintHomeOverlap(); } catch (e) {}
  }
  /* 홈 상단 ETF 중복 노출 요약 (2026-12-13) — 계산은 portfolio-review.js 의 hedgeCoverage 한 곳만 쓴다.
     기존 '내 보유 종합 평가'(#portfolio) 안의 계산·보기·버튼은 그대로 두고, 홈에서도 요약과 열기를 제공한다. */
  var homeOverlapLoad = false;
  function paintHomeOverlap() {
    var card = document.getElementById('homeEtfOverlap');
    if (!card || !window.RadarPortfolioReview || !RadarPortfolioReview.hedgeCoverage) return;
    var sumEl = card.querySelector('[data-eo="summary"]'), asofEl = card.querySelector('[data-eo="asof"]'), rowsEl = card.querySelector('[data-eo="rows"]');
    var unseenEl = card.querySelector('[data-eo="unseen"]');
    if (!sumEl || !asofEl || !rowsEl) return;
    rowsEl.replaceChildren();
    if (unseenEl) { unseenEl.textContent = ''; unseenEl.hidden = true; }
    if (!pfRows.length) {
      asofEl.textContent = '로컬 입력 기준';
      sumEl.textContent = '내 보유를 등록하면 직접 보유 종목과 보유 ETF 편입이 겹치는 정도를 계산합니다.';
      card.dataset.state = 'empty';
      return;
    }
    /* 종목·ETF 구분(DETAIL)과 편입 근거(MASTER)가 모두 있어야 계산한다. 없으면 한 번만 받아 온다. */
    var haveDetail = DATA.details && Object.keys(DATA.details.stocks || {}).length > 0 && Object.keys(DATA.details.etfs || {}).length > 0;
    if (!DATA.master || !Array.isArray(DATA.master.edges) || !haveDetail) {
      asofEl.textContent = '편입 자료 불러오는 중';
      sumEl.textContent = '보유 ' + pfRows.length + '종목 등록됨 · 공개 편입 자료를 불러오면 중복 노출을 계산합니다.';
      if (!homeOverlapLoad && MR.load) {
        homeOverlapLoad = true;
        Promise.all([MR.load('detail'), MR.load('master')]).then(function (ok) {
          if (ok.every(Boolean)) return;
          asofEl.textContent = '편입 자료 미확인';
          sumEl.textContent = '보유 ' + pfRows.length + '종목 등록됨 · 공개 편입 자료를 불러오지 못해 중복 노출을 계산하지 못했습니다. 내 보유 종합 평가에서 다시 시도할 수 있습니다.';
        }).catch(function () {});
      }
      return;
    }
    var predicted = pfAllocation(pfRows, pfPublic, DATA.master.edges);
    var risk = RadarPortfolioReview.hedgeCoverage(predicted.holdings, DATA.master);
    var etfCount = risk.etfCount, stockCount = predicted.holdings.length - etfCount;
    asofEl.textContent = '편입 스냅샷 ' + (risk.asOf || '미확인');
    sumEl.textContent = '보유 ' + predicted.holdings.length + '종목(주식 ' + stockCount + ' · ETF ' + etfCount + ') · 관측 쌍 ' + risk.observed + '/' + risk.potential +
      (etfCount ? ' · 중복 관측 ETF ' + risk.coveredFunds + '/' + etfCount : '') + (risk.excluded ? ' · 근거 제외 ' + risk.excluded + '건' : '');
    risk.rows.slice(0, 3).forEach(function (item) {
      var li = document.createElement('li');
      li.textContent = item.name + ' — 직접 ' + item.direct.toFixed(2) + '% + ETF 간접 ' + item.indirect.toFixed(2) + '%p · 합계 최소 ' + (item.direct + item.indirect).toFixed(2) + '%';
      rowsEl.append(li);
    });
    /* 안 보이는 몫 — ETF 공개 구성에 안 적힌 나머지. 0으로 읽히지 않게 따로 한 줄로 둔다. */
    var cov = risk.coverage;
    if (unseenEl && cov && etfCount > 0) {
      var unseenTxt = '구성 확인 ' + cov.covered.toFixed(1) + '%p · 안 보이는 몫 ' + cov.unseen.toFixed(1) + '%p';
      if (cov.leveragedFunds) unseenTxt += ' · 레버리지 ' + cov.leveragedFunds + '종은 확인 몫이 보유 비중보다 커서 합계 ' + cov.total.toFixed(1) + '%';
      else if (cov.total > 100.5) unseenTxt += ' · 합계 ' + cov.total.toFixed(1) + '%p(100% 초과)';
      if (cov.unlistedFunds) unseenTxt += ' · 구성 자료 없는 ETF ' + cov.unlistedFunds + '종은 전액 안 보이는 몫';
      unseenEl.textContent = unseenTxt;
      unseenEl.hidden = false;
    }
    if (!risk.rows.length) {
      var none = document.createElement('li');
      none.textContent = risk.potential ? '관측된 편입 근거가 없어 중복 노출을 계산하지 않았습니다.' : '직접 보유 주식과 보유 ETF가 함께 있을 때만 계산합니다.';
      rowsEl.append(none);
    }
    card.dataset.state = risk.rows.length ? 'ready' : 'none';
  }
  window.SiteCore.portfolio.paintHome = paintHomeOverlap;
  document.addEventListener('mr:data', function (event) { if (event.detail === 'master' || event.detail === 'detail') paintHomeOverlap(); });

  /* ── 듀엣 2차 설계(2026-12-13) 근거·표본 표시 ────────────────────────────
     순환매 예상(T+1~T+3) · 글로벌→한국 연결 · 매크로 방향 점수는 표본이 짧다.
     숫자를 키우지 않고 '무엇을 근거로 나온 값인지'(표본 · 설명력 · 시험판)를 옆에 붙인다.
     자료가 없으면 아무것도 그리지 않는다(0이나 100%로 대신하지 않음). */
  var TRIAL_MIN_N = 60;
  function trialTag(el, text) {
    if (!el) return;
    el.textContent = text || '';
    el.hidden = !text;
  }
  function paintRotationForecast() {
    var list = document.querySelector('[data-fc="list"]');
    if (!list) return;
    var block = DATA.sectors || {};
    var rows = Array.isArray(block.forecasts) ? block.forecasts : [];
    var tag = document.querySelector('[data-fc="tag"]');
    list.replaceChildren();
    if (!rows.length) {
      var empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = '예상 산출 없음';
      list.append(empty);
      trialTag(tag, '');
      return;
    }
    var seen = [];
    rows.forEach(function (sector) {
      var card = document.createElement('article');
      card.className = 'fc-row';
      var head = document.createElement('div');
      head.className = 'fc-head';
      var name = document.createElement('b');
      name.textContent = sector.name || '—';
      var state = document.createElement('span');
      state.className = 'fc-state';
      state.textContent = sector.state || '';
      head.append(name, state);
      var cells = document.createElement('ol');
      cells.className = 'fc-cells';
      (Array.isArray(sector.rows) ? sector.rows : []).forEach(function (cell) {
        var n = Number(cell.n);
        var li = document.createElement('li');
        li.className = 'fc-cell ' + (cell.dir === 'UP' ? 'up' : cell.dir === 'DOWN' ? 'down' : 'none');
        var t = document.createElement('span');
        t.className = 'fc-t';
        t.textContent = cell.t || '—';
        var d = document.createElement('b');
        d.className = 'fc-d';
        d.textContent = !(n > 0) ? (cell.dir ? '경향 참고' : '방향 판단 안 함')
          : cell.dir === 'UP' ? '상승 우위' : cell.dir === 'DOWN' ? '하락 우위' : '방향 판단 안 함';
        var m = document.createElement('em');
        m.className = 'fc-m';
        m.textContent = Number.isFinite(cell.hit) && n > 0
          ? '적중 ' + Number(cell.hit).toFixed(0) + '% · 표본 ' + n + '건'
          : '표본 0건 — 확률 없음';
        li.append(t, d, m);
        var grade = cell.grade === '참고' || cell.heuristic ? '참고' : '시험판';
        var chip = document.createElement('i');
        chip.className = 'tr-tag';
        chip.textContent = grade;
        li.append(chip);
        if (cell.src) li.title = String(cell.src);
        if (Number.isFinite(n) && n > 0) seen.push(n);
        cells.append(li);
      });
      card.append(head, cells);
      list.append(card);
    });
    var label = '시험판';
    if (seen.length) {
      var lo = Math.min.apply(null, seen), hi = Math.max.apply(null, seen);
      label += ' · 표본 ' + (lo === hi ? hi : lo + '~' + hi) + '건';
    }
    if (block.as_of) label += ' · 기준 ' + block.as_of;
    trialTag(tag, label);
  }
  function paintGlinkEvidence() {
    var ul = document.querySelector('.glink-links');
    if (!ul) return;
    var glink = DATA.glink || {};
    var links = Array.isArray(glink.links) ? glink.links : [];
    if (!links.length) return;                       // 자료가 없으면 기존 표시를 지우지 않는다
    var tag = document.querySelector('[data-link="tag"]');
    var seen = [];
    ul.replaceChildren();
    links.forEach(function (link) {
      var r = Number(link.r), n = Number(link.n);
      var li = document.createElement('li');
      var name = document.createElement('span');
      var confirmedRoutes = new Map([
        ['종목:SK하이닉스', '#detail/stock/000660'], ['종목:LG전자', '#detail/stock/066570'],
        ['시장:코스피', '#detail/index/KOSPI'], ['시장:나스닥', '#metric/NASDAQ'], ['시장:VIX', '#metric/VIX']
      ]);
      function label(value) {
        var href = confirmedRoutes.get(link.scope + ':' + value);
        if (!href) return document.createTextNode(value || '—');
        var anchor = document.createElement('a');
        anchor.className = 'ui158-entity-link';
        anchor.href = href;
        anchor.textContent = value;
        return anchor;
      }
      name.append(label(link.name), ' ↔ ', label(link.us));
      var rho = document.createElement('b');
      rho.textContent = Number.isFinite(r) ? 'ρ ' + (r >= 0 ? '+' : '−') + Math.abs(r).toFixed(2) : 'ρ —';
      var meta = document.createElement('em');
      var parts = [];
      if (link.scope) parts.push(String(link.scope));
      if (Number.isFinite(n)) parts.push('표본 ' + n + '/' + TRIAL_MIN_N + '일');
      if (Number.isFinite(r)) parts.push('설명력 R² ' + (r * r).toFixed(2));
      if (Number.isFinite(n) && n < TRIAL_MIN_N) parts.push('시험판');
      meta.textContent = parts.join(' · ');
      li.append(name, document.createTextNode(' '), rho, document.createTextNode(' '), meta);
      ul.append(li);
      if (Number.isFinite(n)) seen.push(n);
    });
    if (tag) {
      var hi = seen.length ? Math.max.apply(null, seen) : 0;
      trialTag(tag, hi ? '시험판 · 상관 표본 ' + hi + '/' + TRIAL_MIN_N + '일' : '시험판 · 표본 미확인');
    }
  }
  function paintGaugeEvidence() {
    var longshort = DATA.longshort || {};
    var tag = document.querySelector('[data-gauge="tag"]');
    var count = Number(longshort.event_count);
    trialTag(tag, '시험판 · 표본 ' + (Number.isFinite(count) ? count + '건' : '미확인'));
  }
  function paintEvidenceNotes() {
    paintRotationForecast();
    paintGlinkEvidence();
    paintGaugeEvidence();
  }
  window.SiteCore.evidence = { paint: paintEvidenceNotes };

  var pfInput = $('#pfCode'), pfList = $('#pfOptions'), pfChoices = [], pfActive = -1;
  function pfCandidates() {
    return MR.IDX.filter(function (item) { return /^[A-Z0-9]{6}$/i.test(item.t) && !item.nd; });
  }
  function closePfOptions() {
    pfList.hidden = true;
    pfInput.setAttribute('aria-expanded', 'false');
    pfInput.removeAttribute('aria-activedescendant');
    pfActive = -1;
  }
  function setPfActive(index) {
    pfActive = index;
    Array.from(pfList.children).forEach(function (item, i) {
      item.setAttribute('aria-selected', String(i === index));
    });
    var active = pfList.children[index];
    if (active) {
      pfInput.setAttribute('aria-activedescendant', active.id);
      active.scrollIntoView({ block: 'nearest' });
    }
  }
  function choosePfOption(index) {
    var row = pfChoices[index];
    if (!row) return;
    pfInput.value = row.n + ' (' + row.t + ')';
    closePfOptions();
  }
  function updatePfOptions() {
    closePfOptions();
    pfList.replaceChildren();
    if (document.activeElement !== pfInput) return;
    var key = pfInput.value.trim().toLocaleLowerCase('ko');
    // Search keys (including Hangul initials) never become visible option labels.
    pfChoices = pfCandidates().filter(function (item) {
      return !key || [item.t, item.n, item.hs].some(function (part) {
        return String(part || '').toLocaleLowerCase('ko').includes(key);
      });
    }).slice(0, 12);
    pfChoices.forEach(function (item, i) {
      var option = document.createElement('li');
      option.id = 'pfOption-' + i;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      option.dataset.optionIndex = i;
      option.textContent = item.n + ' (' + item.t + ')';
      pfList.append(option);
    });
    if (pfChoices.length) {
      pfList.hidden = false;
      pfInput.setAttribute('aria-expanded', 'true');
    }
  }
  pfInput.addEventListener('input', updatePfOptions);
  pfInput.addEventListener('focus', updatePfOptions);
  pfInput.addEventListener('blur', closePfOptions);
  pfInput.addEventListener('keydown', function (event) {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (pfList.hidden) updatePfOptions();
      if (pfList.hidden) return;
      event.preventDefault();
      var n = pfChoices.length;
      setPfActive(pfActive < 0 ? (event.key === 'ArrowUp' ? n - 1 : 0) :
        (pfActive + (event.key === 'ArrowUp' ? n - 1 : 1)) % n);
    } else if (event.key === 'Enter' && !pfList.hidden && pfActive >= 0) {
      event.preventDefault(); choosePfOption(pfActive);
    } else if (event.key === 'Escape' && !pfList.hidden) {
      event.preventDefault(); event.stopPropagation(); closePfOptions();
    }
  });
  pfList.addEventListener('mousedown', function (event) { event.preventDefault(); });
  pfList.addEventListener('click', function (event) {
    var option = event.target.closest('[data-option-index]');
    if (option) choosePfOption(Number(option.dataset.optionIndex));
  });
  pfForm.addEventListener('reset', closePfOptions);
  function openPortfolio() {
    if (pfDialog.open) return;
    updatePfOptions();
    paintPortfolio();
    pfDialog.showModal();
    /* 홈 요약의 'ETF 중복 노출' 버튼으로 열면 그 항목을 펼쳐 바로 보여 준다(기존 항목·계산은 그대로). */
    if (pfFocus) {
      var focusEl = pfFocus === 'etf' ? $('#pfRisk') : null;
      if (focusEl) { focusEl.open = true; setTimeout(function () { try { focusEl.scrollIntoView({ block: 'nearest' }); } catch (e) {} }, 0); }
      pfFocus = null;
    }
    Promise.all(['search','detail','master'].map(function(k){ return MR.load?.(k); })).then(function(result){
      if (pfDialog.open) {
        updatePfOptions(); paintPortfolio();
        if(!result.every(Boolean)) $('#pfStatus').textContent='공개 자료 일부를 불러오지 못했습니다.';
      }
    });
  }
  function closePortfolio() {
    pfDialog.close();
    pfForm.reset();
    pfEditing = null;
    if (location.hash !== '#portfolio') return;
    var view = siteViews[document.body.dataset.siteView];
    if (history.state?.portfolio) history.back();
    else history.replaceState(null, '', view.route);
  }
  $('#pfClose').addEventListener('click', closePortfolio);
  pfDialog.addEventListener('cancel', function (event) { event.preventDefault(); closePortfolio(); });
  $('#pfClear').addEventListener('click', function () {
    if (window.confirm(pfText('confirm'))) { pfStore([]); pfForm.reset(); pfEditing = null; }
  });
  pfForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var query = $('#pfCode').value.trim();
    var normalized = query.toLocaleLowerCase('ko');
    var match = pfCandidates().find(function (item) {
      return [item.t, item.n, item.hs, item.n + ' (' + item.t + ')'].some(function (value) {
        return value && String(value).toLocaleLowerCase('ko') === normalized;
      });
    });
    var row = { c: (match?.t || query).toUpperCase(), qty: $('#pfQty').valueAsNumber,
      avg: $('#pfAvg').valueAsNumber, note: $('#pfNote').value.trim() };
    var manual=$('#pfWeight').valueAsNumber;
    if(Number.isFinite(manual)) row={c:row.c,manual:manual,note:row.note};
    if (!pfValid(row) || (!match && !pfPublic(row.c).detail && !(DATA.master||{}).instruments?.[row.c] && !pfRows.some(function (old) { return old.c === row.c; }))) {
      $('#pfStatus').textContent = pfText('invalid'); return;
    }
    var rows = pfRows.filter(function (_, index) { return index !== pfEditing; });
    if(rows.some(item=>Boolean(item.manual)!==Boolean(row.manual))){
      $('#pfStatus').textContent='한 포트폴리오에서 직접 비중과 수량·매입가 방식을 섞을 수 없습니다.';return;
    }
    var existing = rows.findIndex(function (item) { return item.c === row.c; });
    if (existing >= 0) {
      var previous = rows[existing], combined = previous.qty + row.qty;
      row.avg = (previous.avg * previous.qty + row.avg * row.qty) / combined;
      row.qty = combined;
      row.note = row.note || previous.note;
      rows[existing] = row;
    } else rows.push(row);
    if (!pfValid(row)) { $('#pfStatus').textContent = pfText('limit'); return; }
    if (pfStore(rows)) { pfForm.reset(); pfEditing = null; }
  });
  document.addEventListener('mr:data', function (event) {
    if (!pfDialog.open) return;
    if (event.detail === 'search') updatePfOptions();
    if (event.detail === 'detail' || event.detail === 'master') paintPortfolio();
  });

  /* ── 6) 사용자 도구(관심·계획·조건·공유) ───────────────── */
  function watchBtnHtml(code, info) {
    var on = !!watch[code];
    return '<button class="btn' + (on ? ' starred' : '') + '" type="button" data-watch="' + escAttr(code) + '" ' +
      'data-name="' + escAttr(info && info.name || nameOf(code)) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      (on ? '★ 관심 등록됨' : '☆ 관심 등록') + '</button>';
  }

  function injectTools(box, kind, code) {
    if (!box || kind !== 'stock') return;
    if (box.querySelector('.user-tools[data-code="' + code + '"]')) return;
    var info = stockInfo(code);
    if (!info) return;
    var bar = document.createElement('div');
    bar.className = 'user-tools';
    bar.setAttribute('data-code', code);
    bar.innerHTML = watchBtnHtml(code, info) +
      '<button class="btn" type="button" data-plan="' + escAttr(code) + '">🧮 투자계획</button>' +
      '<button class="btn" type="button" data-alert="' + escAttr(code) + '">🔔 가격 조건</button>' +
      '<button class="btn ghost" type="button" data-share="' + escAttr(kind + '/' + code) + '">🔗 링크 복사</button>';
    var anchor = box.querySelector('.d-top') || box.firstElementChild;
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(bar, anchor.nextSibling);
    else box.insertBefore(bar, box.firstChild);
  }

  function syncWatchButtons(code) {
    var on = !!watch[code];
    $$('[data-watch="' + code + '"]').forEach(function (b) {
      b.classList.toggle('starred', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.textContent = on ? '★ 관심 등록됨' : '☆ 관심 등록';
    });
  }

  function toggleWatch(code, name) {
    if (watch[code]) { delete watch[code]; toast(name + ' 관심 해제'); }
    else { watch[code] = { code: code, name: name || nameOf(code), added: nowIso() }; toast(name + ' 관심 등록 — 관심 탭에서 관리'); }
    save(K.watch, watch);
    syncWatchButtons(code);
    renderWatch();
  }

  /* ── 7) 관심·계획·조건 렌더 ─────────────────────────────── */
  var wtab = 'watch';
  function counts() {
    return { w: Object.keys(watch).length, p: plans.length, a: alerts.length };
  }
  function planStatus(p, px) {
    if (px == null) return { k: 'info', t: '가격 미확인' };
    if (px <= p.stop) return { k: 'bad', t: '무효 — 무효 기준 이탈' };
    if (px >= p.target) return { k: 'on', t: '목표 도달' };
    if (px <= p.entry) return { k: 'info', t: '관찰 구간 안' };
    return { k: '', t: '관찰 중 — 진입가 위' };
  }
  function alertState(a, px) {
    if (px == null) return { k: 'info', t: '가격 미확인' };
    var hit = a.op === 'above' ? px >= a.price : px <= a.price;
    return hit ? { k: 'on', t: '조건 충족 — 앱 열 때 확인됨' } : { k: '', t: '대기' };
  }

  function itemHead(code, info, px) {
    return '<div class="wp-top"><h3><a href="#detail/stock/' + escAttr(code) + '">' + esc(info ? info.name : nameOf(code)) +
      '</a><span class="code">' + esc(code) + '</span></h3>' +
      '<div class="wp-px"><b>' + (px != null ? won(px) + '원' : '—') + '</b>' +
      '<span class="' + cls(info && info.chg) + '">' + (info && info.chg != null ? pct2(info.chg) : '기준가 미확인') + '</span></div></div>';
  }

  function renderWatch() {
    var pane = $('#watchPane');
    var c = counts();
    if ($('#wCount')) $('#wCount').textContent = c.w;
    if ($('#pCount')) $('#pCount').textContent = c.p;
    if ($('#aCount')) $('#aCount').textContent = c.a;
    var badge = $('#watchBadge');
    if (badge) {
      badge.textContent = c.w;
      if (c.w) badge.hidden = false; else badge.hidden = true;
    }
    var sc = $('#sideWatchCount');
    if (sc) sc.textContent = c.w;
    $$('#watch-tabs button').forEach(function (b) {
      var on = b.getAttribute('data-wtab') === wtab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var asof = $('#watchAsOf');
    if (asof) asof.textContent = '이 브라우저에 저장 · ' + nowIso();

    if (!pane) return;
    var html = '';
    if (wtab === 'watch') {
      var codes = Object.keys(watch);
      if (!codes.length) {
        html = '<div class="wp-empty"><b>아직 등록한 종목이 없습니다</b>' +
          '종목 카드나 상세 화면의 <b class="nowrap">☆ 관심 등록</b>을 누르면 여기에 모입니다.' +
          '<div class="wp-actions" style="justify-content:center"><a class="btn primary" href="#view/explore/picks">탐색에서 종목 찾기</a></div></div>';
      } else {
        html = codes.map(function (code) {
          var info = stockInfo(code);
          var px = info && info.px != null ? Number(info.px) : null;
          var pl = plans.filter(function (x) { return x.code === code; })[0];
          var al = alerts.filter(function (x) { return x.code === code; })[0];
          var badges = '';
          if (pl) { var st = planStatus(pl, px); badges += '<span class="wp-badge ' + st.k + '">계획 · ' + esc(st.t) + '</span>'; }
          if (al) { var as = alertState(al, px); badges += '<span class="wp-badge ' + as.k + '">조건 · ' + esc(as.t) + '</span>'; }
          var line = pl ? '<div class="wp-planline"><span>진입 <b>' + won(pl.entry) + '</b></span><span>무효 <b>' + won(pl.stop) + '</b></span>' +
            '<span>목표 <b>' + won(pl.target) + '</b></span><span>수량 <b>' + won(pl.qty) + '주</b></span>' +
            '<span>손익비(진입·무효 기준) <b>' + (pl.rr != null ? Number(pl.rr).toFixed(2) : '—') + '</b></span></div>' : '';
          return '<article class="wp-item" data-item="' + escAttr(code) + '">' + itemHead(code, info, px) +
            '<div class="wp-badges">' + (badges || '<span class="wp-badge">계획 없음</span>') + '</div>' + line +
            '<div class="wp-actions">' +
            '<a class="btn" href="#detail/stock/' + escAttr(code) + '">상세</a>' +
            '<button class="btn" type="button" data-plan="' + escAttr(code) + '">계획 ' + (pl ? '수정' : '만들기') + '</button>' +
            '<button class="btn" type="button" data-alert="' + escAttr(code) + '">조건 ' + (al ? '수정' : '설정') + '</button>' +
            '<button class="btn danger" type="button" data-unwatch="' + escAttr(code) + '">관심 해제</button>' +
            '</div></article>';
        }).join('');
      }
    } else if (wtab === 'plan') {
      if (!plans.length) {
        html = '<div class="wp-empty"><b>아직 만든 투자계획이 없습니다</b>' +
          '종목 상세에서 <b>🧮 투자계획</b>을 누르면 진입·무효·목표 가격과 손실 한도로 수량을 계산해 저장합니다.' +
          '<div class="wp-actions" style="justify-content:center"><a class="btn primary" href="#explore">종목 보기</a></div></div>';
      } else {
        html = plans.slice().reverse().map(function (p) {
          var info = stockInfo(p.code);
          var px = info && info.px != null ? Number(info.px) : null;
          var st = planStatus(p, px);
          return '<article class="wp-item">' + itemHead(p.code, info, px) +
            '<div class="wp-badges"><span class="wp-badge ' + st.k + '">' + esc(st.t) + '</span>' +
            '<span class="wp-badge">' + esc(p.created || '') + ' 저장</span></div>' +
            '<div class="wp-planline"><span>진입 <b>' + won(p.entry) + '</b> <em>' + (px != null ? pct2((px / p.entry - 1) * 100) : '') + '</em></span>' +
            '<span>무효 <b>' + won(p.stop) + '</b></span><span>목표 <b>' + won(p.target) + '</b></span>' +
            '<span>수량 <b>' + won(p.qty) + '주</b></span><span>예상 손실 <b>' + won(p.loss) + '원</b></span>' +
            '<span>손익비(진입·무효 기준) <b>' + (p.rr != null ? Number(p.rr).toFixed(2) : '—') + '</b></span></div>' +
            '<div class="wp-actions"><a class="btn" href="#detail/stock/' + escAttr(p.code) + '">상세</a>' +
            '<button class="btn" type="button" data-plan="' + escAttr(p.code) + '" data-planid="' + escAttr(p.id) + '">수정</button>' +
            '<button class="btn danger" type="button" data-delplan="' + escAttr(p.id) + '">삭제</button></div></article>';
        }).join('');
      }
    } else {
      if (!alerts.length) {
        html = '<div class="wp-empty"><b>설정한 가격 조건이 없습니다</b>' +
          '종목 상세에서 <b>🔔 가격 조건</b>을 누르면 ‘이 가격 이상/이하’를 저장합니다. 조건은 앱을 열 때 비교합니다.' +
          '<div class="wp-actions" style="justify-content:center"><a class="btn primary" href="#explore">종목 보기</a></div></div>';
      } else {
        html = alerts.slice().reverse().map(function (a) {
          var info = stockInfo(a.code);
          var px = info && info.px != null ? Number(info.px) : null;
          var st = alertState(a, px);
          return '<article class="wp-item">' + itemHead(a.code, info, px) +
            '<div class="wp-badges"><span class="wp-badge ' + st.k + '">' + esc(st.t) + '</span></div>' +
            '<div class="wp-planline"><span>조건 <b>' + (a.op === 'above' ? '이상' : '이하') + ' ' + won(a.price) + '원</b></span>' +
            '<span>현재 <b>' + (px != null ? won(px) + '원' : '—') + '</b></span><span>' + esc(a.created || '') + ' 저장</span></div>' +
            '<div class="wp-actions"><a class="btn" href="#detail/stock/' + escAttr(a.code) + '">상세</a>' +
            '<button class="btn" type="button" data-alert="' + escAttr(a.code) + '" data-alertid="' + escAttr(a.id) + '">수정</button>' +
            '<button class="btn danger" type="button" data-delalert="' + escAttr(a.id) + '">삭제</button></div></article>';
        }).join('');
      }
    }
    pane.innerHTML = html;

    // 우측 패널의 관심종목 미니 목록
    var rail = $('#railWatch');
    if (rail) {
      var codes2 = Object.keys(watch).slice(0, 5);
      if (!codes2.length) rail.innerHTML = '<p class="rail-empty">아직 등록한 종목이 없습니다.</p>';
      else rail.innerHTML = codes2.map(function (code) {
        var i = stockInfo(code);
        var px = i && i.px != null ? Number(i.px) : null;
        return '<a class="rw-item" href="#detail/stock/' + escAttr(code) + '"><b>' + esc(i ? i.name : code) + '</b>' +
          '<span class="rw-px">' + (px != null ? won(px) : '—') + '</span>' +
          '<span class="rw-chg ' + cls(i && i.chg) + '">' + (i && i.chg != null ? pct2(i.chg) : '') + '</span></a>';
      }).join('');
    }
    // v5 P1-1: 관심·계획·조건이 바뀌면 L1 '오늘 확인할 것'과 관심 섹션 요약 줄도 같은 상태로 다시 그린다
    paintWatchBits();
  }

  $$('#watch-tabs button').forEach(function (b) {
    b.addEventListener('click', function () { wtab = b.getAttribute('data-wtab'); renderWatch(); });
  });

  /* ── 8) 투자계획 입력 ───────────────────────────────────── */
  function calcPlan(v) {
    var entry = Number(v.entry), stop = Number(v.stop), target = Number(v.target);
    var cap = Number(v.capital), riskPct = Number(v.riskPct);
    var out = { ok: false, qty: 0, loss: 0, amt: 0, weight: 0, rr: null, gain: 0, warn: '' };
    if (!(entry > 0) || !(stop > 0) || !(target > 0)) { out.warn = '진입·무효·목표 가격을 모두 입력하세요.'; return out; }
    if (stop >= entry) { out.warn = '무효(손절) 가격은 진입가보다 낮아야 합니다.'; return out; }
    if (target <= entry) { out.warn = '목표 가격은 진입가보다 높아야 합니다.'; return out; }
    if (!(cap > 0) || !(riskPct > 0)) { out.warn = '총 투자금과 허용 손실률을 확인하세요.'; return out; }
    var per = entry - stop;
    var budget = cap * riskPct / 100;
    var qRisk = Math.floor(budget / per);
    var qCap = Math.floor(cap / entry);
    out.qty = Math.max(0, Math.min(qRisk, qCap));
    out.loss = out.qty * per;
    out.amt = out.qty * entry;
    out.weight = cap > 0 ? out.amt / cap * 100 : 0;
    out.rr = (target - entry) / per;
    out.gain = out.qty * (target - entry);
    out.ok = out.qty > 0;
    if (!out.qty) out.warn = '계산된 수량이 0주입니다 — 허용 손실 또는 투자금을 늘리거나 가격 폭을 확인하세요.';
    else if (qRisk > qCap) out.warn = '허용 손실로는 ' + won(qRisk) + '주지만 투자금 한도에서 ' + won(qCap) + '주로 제한했습니다.';
    return out;
  }

  function planForm(p) {
    var code = p.code, info = stockInfo(code) || {};
    var base = p.id ? plans.filter(function (x) { return x.id === p.id; })[0] : null;
    var entry = base ? base.entry : (p.entry || info.plan.entry || info.px || '');
    var stop = base ? base.stop : (p.stop || info.plan.stop || '');
    var target = base ? base.target : (p.target || info.plan.target || '');
    var capital = base ? base.capital : 10000000;
    var riskPct = base ? base.riskPct : 0.5;
    return {
      title: '투자계획 — ' + (info.name || code),
      html: '<form class="form-grid" id="planForm" novalidate>' +
        '<p class="help-lead">' + esc(info.name || code) + ' <b>' + esc(code) + '</b> · 현재가 ' +
        (info.px != null ? won(info.px) + '원' : '미확인') + ' (기준 ' + esc(info.date || '—') + ')' +
        '<br>값을 바꾸면 수량·손실이 바로 계산됩니다. 저장은 이 브라우저에만 됩니다.</p>' +
        '<div class="form-3"><div class="fld"><label for="plEntry">진입가</label><input id="plEntry" type="number" min="1" step="1" value="' + (entry || '') + '" inputmode="numeric"></div>' +
        '<div class="fld"><label for="plStop">무효(손절)가</label><input id="plStop" type="number" min="1" step="1" value="' + (stop || '') + '" inputmode="numeric"></div>' +
        '<div class="fld"><label for="plTarget">목표가</label><input id="plTarget" type="number" min="1" step="1" value="' + (target || '') + '" inputmode="numeric"></div></div>' +
        '<div class="form-2"><div class="fld"><label for="plCap">총 투자금(원)</label><input id="plCap" type="number" min="0" step="100000" value="' + capital + '" inputmode="numeric"><span class="hint">이 종목에 배정할 금액</span></div>' +
        '<div class="fld"><label for="plRisk">1회 허용 손실률(%)</label><input id="plRisk" type="number" min="0.1" max="100" step="0.1" value="' + riskPct + '" inputmode="decimal"><span class="hint">총 투자금 대비</span></div></div>' +
        '<div class="plan-calc" id="planCalc"></div>' +
        '<p class="plan-warn" id="planWarn" hidden></p>' +
        '<div class="sheet-actions"><button class="btn primary" type="submit">계획 저장</button>' +
        (base ? '<button class="btn danger" type="button" data-delplan="' + escAttr(base.id) + '">삭제</button>' : '') +
        '<button class="btn ghost" type="button" data-sheet-close="1">취소</button></div>' +
        '<p class="wp-note">계산은 입력값에 따른 산술 결과이며 매수 권유가 아닙니다. 실제 체결가는 수수료·슬리피지로 달라집니다.</p>' +
        '</form>'
    };
  }

  function openPlan(code, planId) {
    var info = stockInfo(code);
    if (!info && !planId) { toast('종목 정보를 찾지 못했습니다'); return; }
    var p = { code: code, entry: info && info.plan ? info.plan.entry : null, stop: info && info.plan ? info.plan.stop : null,
              target: info && info.plan ? info.plan.target : null, id: planId || null };
    var f = planForm(p);
    openSheet(f.title, f.html);
    var form = $('#planForm');
    if (!form) return;
    function read() {
      return { entry: $('#plEntry').value, stop: $('#plStop').value, target: $('#plTarget').value,
               capital: $('#plCap').value, riskPct: $('#plRisk').value };
    }
    function run() {
      var v = read();
      var r = calcPlan(v);
      var el = $('#planCalc');
      el.innerHTML =
        '<div><span>매수 가능 수량</span><b>' + won(r.qty) + '주</b></div>' +
        '<div><span>주문 금액</span><b>' + won(r.amt) + '원</b></div>' +
        '<div><span>투자금 대비</span><b>' + (r.weight ? r.weight.toFixed(1) : '0') + '%</b></div>' +
        '<div><span>예상 손실(무효 시)</span><b>' + won(r.loss) + '원</b></div>' +
        '<div><span>목표 시 이익</span><b>' + won(r.gain) + '원</b></div>' +
        '<div><span>손익비(진입·무효 기준)</span><b>' + (r.rr != null ? r.rr.toFixed(2) + ' : 1' : '—') + '</b></div>';
      var w = $('#planWarn');
      if (r.warn) { w.textContent = r.warn; w.hidden = false; w.className = 'plan-warn' + (r.ok ? '' : ' bad'); }
      else w.hidden = true;
      return r;
    }
    ['plEntry', 'plStop', 'plTarget', 'plCap', 'plRisk'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', run);
    });
    run();
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = read();
      var r = calcPlan(v);
      if (!r.ok) { toast(r.warn || '입력값을 확인하세요'); return; }
      var rec = {
        id: planId || ('p' + Date.now().toString(36)),
        code: code, name: info ? info.name : nameOf(code),
        entry: Number(v.entry), stop: Number(v.stop), target: Number(v.target),
        capital: Number(v.capital), riskPct: Number(v.riskPct),
        qty: r.qty, loss: r.loss, amt: r.amt, rr: Math.round(r.rr * 100) / 100,
        created: nowIso()
      };
      var i = plans.findIndex(function (x) { return x.id === rec.id; });
      if (i >= 0) plans[i] = rec; else plans.push(rec);
      save(K.plan, plans);
      if (!watch[code]) { watch[code] = { code: code, name: rec.name, added: nowIso() }; save(K.watch, watch); syncWatchButtons(code); }
      wtab = 'plan';
      renderWatch();
      closeSheet();
      toast(rec.name + ' 투자계획 저장 — ' + won(rec.qty) + '주 · 예상 손실 ' + won(rec.loss) + '원');
    });
  }

  /* ── 9) 가격 조건 입력 ──────────────────────────────────── */
  function openAlert(code, alertId) {
    var info = stockInfo(code) || {};
    var base = alertId ? alerts.filter(function (x) { return x.id === alertId; })[0] : null;
    var op = base ? base.op : 'above';
    var price = base ? base.price : (info.px != null ? info.px : '');
    openSheet('가격 조건 — ' + (info.name || code),
      '<form class="form-grid" id="alertForm" novalidate>' +
      '<p class="help-lead">' + esc(info.name || code) + ' <b>' + esc(code) + '</b> · 현재가 ' +
      (info.px != null ? won(info.px) + '원' : '미확인') + '</p>' +
      '<div class="form-2"><div class="fld"><label for="alOp">조건</label><select id="alOp">' +
      '<option value="above"' + (op === 'above' ? ' selected' : '') + '>이 가격 이상이면</option>' +
      '<option value="below"' + (op === 'below' ? ' selected' : '') + '>이 가격 이하이면</option></select></div>' +
      '<div class="fld"><label for="alPrice">가격(원)</label><input id="alPrice" type="number" min="1" step="1" value="' + (price || '') + '" inputmode="numeric"></div></div>' +
      '<p class="plan-warn" id="alertWarn" hidden></p>' +
      '<div class="sheet-actions"><button class="btn primary" type="submit">조건 저장</button>' +
      (base ? '<button class="btn danger" type="button" data-delalert="' + escAttr(base.id) + '">삭제</button>' : '') +
      '<button class="btn ghost" type="button" data-sheet-close="1">취소</button></div>' +
      '<p class="wp-note">이 조건은 <b>앱을 열 때</b> 현재가와 비교해 ‘조건 충족’을 표시합니다. 백그라운드 푸시 알림·문자·자동 주문은 지원하지 않습니다.</p>' +
      '</form>');
    var form = $('#alertForm');
    if (!form) return;
    function check() {
      var pr = Number($('#alPrice').value);
      var w = $('#alertWarn');
      if (!(pr > 0)) { w.textContent = '가격을 입력하세요.'; w.hidden = false; w.className = 'plan-warn bad'; return false; }
      var opv = $('#alOp').value;
      if (info.px != null && ((opv === 'above' && pr <= info.px) || (opv === 'below' && pr >= info.px))) {
        w.textContent = '현재가(' + won(info.px) + '원) 기준으로 이미 충족되는 조건입니다 — 저장은 되지만 바로 ‘조건 충족’으로 표시됩니다.';
        w.hidden = false; w.className = 'plan-warn';
      } else w.hidden = true;
      return true;
    }
    $('#alPrice').addEventListener('input', check);
    $('#alOp').addEventListener('change', check);
    check();
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!check()) return;
      var rec = { id: alertId || ('a' + Date.now().toString(36)), code: code, name: info.name || nameOf(code),
                  op: $('#alOp').value, price: Number($('#alPrice').value), created: nowIso() };
      var i = alerts.findIndex(function (x) { return x.id === rec.id; });
      if (i >= 0) alerts[i] = rec; else alerts.push(rec);
      save(K.alert, alerts);
      if (!watch[code]) { watch[code] = { code: code, name: rec.name, added: nowIso() }; save(K.watch, watch); syncWatchButtons(code); }
      wtab = 'alert';
      renderWatch();
      closeSheet();
      toast(rec.name + ' 가격 조건 저장 — ' + (rec.op === 'above' ? '이상 ' : '이하 ') + won(rec.price) + '원');
    });
  }

  /* ── 10) 캘린더 ICS 내보내기 ───────────────────────────── */
  function icsEscape(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 400);
  }
  /* v5 P0(2026-11-29) — RFC 5545 규격으로 다시 씀.
     예전 출력은 ① DTEND = DTSTART(길이 0분) ② 종일 DTEND = 같은 날(DTEND 는 배타적이라 0일) ③ TZID 만 있고 VTIMEZONE 없음.
     이제 입력은 발표 시각 원천(announce_at, KST ISO 8601) 하나뿐이다.
       - 'YYYY-MM-DDTHH:MM+09:00' → UTC(Z)로 출력, 종료 = 시작 +30분, 30분 전 알림
       - 'YYYY-MM-DD'(시각 미확인)  → 종일 일정, DTEND = 다음 날, 알림 없음
     UTC 로만 내보내므로 TZID 를 쓰지 않고, 따라서 VTIMEZONE 도 필요 없다. */
  function icsUtc(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''); }
  function icsDate(d) { return d.toISOString().slice(0, 10).replace(/-/g, ''); }
  /* 75옥텟 폴딩 — UTF-8 바이트 기준으로 자르고, 이어지는 줄은 공백 한 칸으로 시작한다(한글 한 글자를 쪼개지 않음). */
  function icsFold(line) {
    var out = [], cur = '', bytes = 0, limit = 75;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i], code = line.charCodeAt(i);
      if (code >= 0xD800 && code <= 0xDBFF && i + 1 < line.length) { ch += line[++i]; }
      var b = new TextEncoder().encode(ch).length;
      if (bytes + b > limit) { out.push(cur); cur = ' '; bytes = 1; limit = 75; }
      cur += ch; bytes += b;
    }
    out.push(cur);
    return out.join('\r\n');
  }
  function buildIcs(name, at, now) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::\d{2})?([+-]\d{2}:?\d{2}|Z))?$/.exec(String(at || ''));
    if (!m) return null;
    var key = m[1] + m[2] + m[3];
    var uid = key + (m[4] ? m[4] + m[5] : '') + '-' + Math.abs(String(name).split('').reduce(function (h, c) { return (h * 31 + c.charCodeAt(0)) | 0; }, 7)) + '@moncstl.github.io';
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//twist-the-world//market-radar//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:' + icsUtc(now || new Date())];
    if (m[4]) {
      // 시각 일정 — 오프셋을 그대로 해석해 UTC 로 바꾼다(브라우저 시간대와 무관).
      var start = new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':00' + (m[6] === 'Z' ? 'Z' : m[6].replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')));
      if (isNaN(start.getTime())) return null;
      var end = new Date(start.getTime() + 30 * 60 * 1000);
      lines.push('DTSTART:' + icsUtc(start), 'DTEND:' + icsUtc(end));
      lines.push('SUMMARY:' + icsEscape(name));
      lines.push('DESCRIPTION:' + icsEscape('세상을비틀다 시장 레이더의 공개 시장 일정입니다. 발표 시각(KST) ' + m[4] + ':' + m[5] + '.'));
      lines.push('BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape(name), 'END:VALARM');
    } else {
      // 종일 일정 — DTEND 는 배타적이므로 다음 날. 알림은 넣지 않는다.
      var day = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
      var next = new Date(day.getTime() + 86400000);
      lines.push('DTSTART;VALUE=DATE:' + icsDate(day), 'DTEND;VALUE=DATE:' + icsDate(next));
      lines.push('SUMMARY:' + icsEscape(name));
      lines.push('DESCRIPTION:' + icsEscape('세상을비틀다 시장 레이더의 공개 시장 일정입니다. 발표 시각 미확인 — 날짜만 저장합니다.'));
    }
    lines.push('END:VEVENT', 'END:VCALENDAR');
    return { text: lines.map(icsFold).join('\r\n') + '\r\n', key: key };
  }
  function exportIcs(name, at) {
    var r = buildIcs(name, at);
    if (!r) { toast('발표 시각이 확인되지 않아 일정 파일을 만들 수 없습니다'); return; }
    download(new Blob([r.text], { type: 'text/calendar;charset=utf-8' }), 'market-event-' + r.key + '.ics');
    toast('일정 파일을 내려받았습니다 — 캘린더 앱에서 열어 추가하세요');
  }
  MR.buildIcs = buildIcs;  // 검증용 노출(화면 동작에는 쓰지 않음)

  /* ── 11) 공유 링크 복사 ─────────────────────────────────── */
  function shareLink(path) {
    var base = location.protocol === 'file:' ? location.href.split('#')[0] : location.origin + location.pathname;
    var url = base + '#detail/' + path;
    function done() { toast('링크를 복사했습니다 — ' + url); }
    function fallback() {
      var t = document.createElement('textarea');
      t.value = url; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('링크: ' + url); }
      t.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, fallback);
    else fallback();
  }

  /* ── 12) 클릭 위임 ──────────────────────────────────────── */
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var el;
    if ((el = t.closest('[data-watch]'))) {
      ev.preventDefault();
      toggleWatch(el.getAttribute('data-watch'), el.getAttribute('data-name'));
      return;
    }
    if ((el = t.closest('[data-unwatch]'))) {
      ev.preventDefault();
      var c = el.getAttribute('data-unwatch');
      toggleWatch(c, watch[c] && watch[c].name);
      return;
    }
    if ((el = t.closest('[data-plan]'))) {
      ev.preventDefault();
      openPlan(el.getAttribute('data-plan'), el.getAttribute('data-planid'));
      return;
    }
    if ((el = t.closest('[data-alert]'))) {
      ev.preventDefault();
      openAlert(el.getAttribute('data-alert'), el.getAttribute('data-alertid'));
      return;
    }
    if ((el = t.closest('[data-delplan]'))) {
      ev.preventDefault();
      var idp = el.getAttribute('data-delplan');
      plans = plans.filter(function (x) { return x.id !== idp; });
      save(K.plan, plans);
      if (sheet && !sheet.hidden) closeSheet();
      renderWatch();
      toast('투자계획을 삭제했습니다');
      return;
    }
    if ((el = t.closest('[data-delalert]'))) {
      ev.preventDefault();
      var ida = el.getAttribute('data-delalert');
      alerts = alerts.filter(function (x) { return x.id !== ida; });
      save(K.alert, alerts);
      if (sheet && !sheet.hidden) closeSheet();
      renderWatch();
      toast('가격 조건을 삭제했습니다');
      return;
    }
    if ((el = t.closest('[data-share]'))) {
      ev.preventDefault();
      shareLink(el.getAttribute('data-share'));
      return;
    }
    if ((el = t.closest('[data-ics-name]'))) {
      ev.preventDefault();
      exportIcs(el.getAttribute('data-ics-name'), el.getAttribute('data-ics-at'));
      return;
    }
    if ((el = t.closest('[data-set-color]'))) { applyColor(el.getAttribute('data-set-color')); return; }
    if ((el = t.closest('[data-sheet]'))) {
      ev.preventDefault();
      openAll();
      return;
    }
    if ((el = t.closest('[data-open-search]'))) {
      ev.preventDefault();
      closeSheet();
      var sb = $('#searchBtn'), q = $('#q');
      if (sb && sb.offsetParent !== null) sb.click();
      if (q) setTimeout(function () { q.focus(); }, 60);
      return;
    }
  });

  /* 시트 안의 바로가기 링크는 시트를 닫고 이동 */
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest ? ev.target.closest('#sheetBody a[href^="#"]') : null;
    if (!a) return;
    if (a.hasAttribute('data-open-search')) return;
    closeSheet();
  });

  /* 메뉴 버튼(좁은 화면) */
  var side = $('#sideNav'), scrim = $('#sideScrim'), menuBtn = $('#menuBtn');
  function openSide(open) {
    if (!side) return;
    side.classList.toggle('open', open);
    if (scrim) scrim.hidden = !open;
    if (menuBtn) menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) $('#sideClose')?.focus();
  }
  if (menuBtn) menuBtn.addEventListener('click', function () { openSide(!side.classList.contains('open')); });
  if (scrim) scrim.addEventListener('click', function () { openSide(false); menuBtn?.focus(); });
  $('#sideClose')?.addEventListener('click', function () { openSide(false); menuBtn?.focus(); });
  $$('#sideNav .side-nav a').forEach(function (a) { a.addEventListener('click', function () { openSide(false); }); });

  /* 좌측 접기(데스크톱) */
  var shell = $('.appshell'), sideBtn = $('#sideCollapse');
  if (sideBtn) sideBtn.addEventListener('click', function () {
    var col = shell.classList.toggle('side-collapsed');
    sideBtn.textContent = col ? '»' : '«';
    try { localStorage.setItem(K.side, col ? '1' : '0'); } catch (e) {}
  });
  if (load(K.side, '0') === '1' && shell) { shell.classList.add('side-collapsed'); if (sideBtn) sideBtn.textContent = '»'; }

  /* 도움말·설정 */
  ['#helpBtn', '#helpBtn2'].forEach(function (sel) {
    var b = $(sel);
    if (b) b.addEventListener('click', function (ev) { ev.preventDefault(); openHelp(); });
  });
  var setBtn = $('#settingsBtn');
  if (setBtn) setBtn.addEventListener('click', function () { openAll(); });

  /* ── 13) 화면 전환·해시 라우팅 ─────────────────────────── */
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var w = href.charAt(0) === '#' ? href.slice(1) : '';
    if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    if (w === 'portfolio') {
      ev.preventDefault();
      pfFocus = a.getAttribute('data-pf-focus') || null;
      if (location.hash !== '#portfolio') history.pushState({ portfolio: true }, '', '#portfolio');
      routeV4();
      return;
    }
    if (directView(w) || SCREENS.indexOf(w) >= 0) {
      ev.preventDefault();
      var id = directView(w) || rootView(w);
      if (!Object.hasOwn(siteViews, id)) return;
      if (a.closest('#sheetBody')) closeSheet();
      if (location.hash !== siteViews[id].route) history.pushState(null, '', siteViews[id].route);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      selectView(id,true);
      return;
    }
    if (href === '#help') { ev.preventDefault(); openHelp(); return; }
  }, true);

  function routeV4() {
    var h = '';
    try { h = decodeURIComponent((location.hash || '').replace(/^#/, '')); } catch (e) { h = ''; }
    if (h === 'portfolio') {
      closeDrawer(true);
      openPortfolio();
      return;
    }
    if (pfDialog.open) closePortfolio();
    var selected = h.match(/^e\/([^/]+)\/([^/]+)$/);
    var entity = selected && parseEntity(selected[1] + ':' + selected[2]);
    if (entity) { if (['stock','etf','index','sector','theme'].includes(entity[0])) closeDrawer(true); else openDrawer(entity[0], entity[1]); return; }
    var m = h.match(/^panel\/(stock|etf|index)\/([A-Za-z0-9._-]+)$/);
    if (m) {
      if (wide()) { openDrawer(m[1], m[2]); }
      else { location.hash = '#detail/' + m[1] + '/' + m[2]; }
      return;
    }
    closeDrawer(true);
    if (h === 'help') { openHelp(); return; }
    var id = directView(h);
    if (SCREENS.indexOf(h) >= 0) {
      id = rootView(h);
      history.replaceState(history.state, '', siteViews[id].route);
    }
    if (id) { selectView(id); return; }
    if (!h) selectView(rootView('home'));
    else if (h.indexOf('/') < 0) routeAlias(h);
  }
  window.addEventListener('hashchange', routeV4);
  window.addEventListener('popstate', routeV4);

  /* 공유용 쿼리 — ?code=006260 → 종목 상세 */
  (function () {
    try {
      var qs = new URLSearchParams(location.search);
      var code = qs.get('code');
      if (code && !location.hash) {
        (MR.load ? MR.load('detail') : Promise.resolve()).then(function () {
          var kind = (DET.etfs || {})[code] ? 'etf' : 'stock';
          location.replace(location.pathname + location.search + '#detail/' + kind + '/' + code.replace(/[^A-Za-z0-9._-]/g, ''));
        });
      }
    } catch (e) {}
  })();

  /* ── 14) 종목 카드에 관심·계획 버튼 ─────────────────────── */
  $$('.pick').forEach(function (card) {
    var code = (card.id || '').replace('pick-', '');
    if (!code) return;
    var body = card.querySelector('.pick-body');
    if (!body) return;
    var bar = document.createElement('div');
    bar.className = 'pick-userbar';
    bar.innerHTML = '<button type="button" data-watch="' + escAttr(code) + '" data-name="' + escAttr(nameOf(code)) + '">☆ 관심</button>' +
      '<button type="button" data-plan="' + escAttr(code) + '">🧮 계획</button>' +
      '<button type="button" data-alert="' + escAttr(code) + '">🔔 조건</button>';
    body.appendChild(bar);
    syncWatchButtons(code);
  });

  /* ── 15) 통합 검색 색인 보강(섹터·일정) ─────────────────── */
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function choseong(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) out += CHO.charAt(Math.floor((c - 0xAC00) / 588));
      else out += s.charAt(i).toLowerCase();
    }
    return out;
  }
  (function () {
    var anchor = {};
    ((DATA.flow || {}).sectors || []).forEach(function (s) {
      if (s && s.name && s.anchor) anchor[s.name] = String(s.anchor).replace('#', '');
    });
    ((DATA.sectors || {}).inflow || []).forEach(function (s) {
      if (!s || !s.name) return;
      IDX.push({ t: 'sec:' + s.name, n: s.name, m: '섹터', k: 'sector', hs: choseong(s.name),
                 a: anchor[s.name] || 'sectors', c: s.chg });
    });
    var calIdx = {};
    ((DATA.cal_days || [])).forEach(function (d, i) { if (d && d.iso) calIdx[d.iso] = i; });
    ((DATA.schedule || [])).forEach(function (e) {
      if (!e || !e.name) return;
      var iso = String(e.date || '').slice(0, 10);
      IDX.push({ t: 'ev:' + iso + ':' + String(e.name).slice(0, 8), n: e.name, m: '일정', k: 'event',
                 hs: choseong(e.name), d: iso.slice(5).replace('-', '/'),
                 cal: calIdx[iso] != null ? calIdx[iso] : -1 });
    });
  })();

  /* ══ v5 P1(2026-11-30) ════════════════════════════════════════════
     17) L1 3질문 상황판 · L2 요약 줄 · 용어 툴팁
     · 새 점수·새 지표를 만들지 않는다 — site-data 에 이미 있는 필드와 그 단순 비교만 쓴다.
     · 값이 없으면 '—'(0 으로 대체하지 않음). 같은 지표는 한 필드에서만 읽는다(P0 bindSingleSource 원칙).
     ═══════════════════════════════════════════════════════════════ */
  function isNum(v) { return v != null && v !== '' && !isNaN(v); }
  function sgnPct(v, d) { return isNum(v) ? (v > 0 ? '+' : (v < 0 ? '−' : '')) + Math.abs(v).toFixed(d == null ? 2 : d) + '%' : '—'; }
  function sgnNum(v) { return isNum(v) ? (v > 0 ? '+' : (v < 0 ? '−' : '')) + won(Math.abs(v)) : '—'; }
  // 억 원 단위 값 → '25.0조' (잔액)
  function joShort(v) { return isNum(v) ? (Math.abs(v) >= 10000 ? (v / 10000).toFixed(1) + '조' : won(v) + '억') : '—'; }
  // 억 원 단위 증감 → '+2조 2,781억' · '−8,617억' (섹션 머리 칩과 같은 표기)
  function joEok(v) {
    if (!isNum(v)) return '—';
    var a = Math.abs(Math.round(v)), jo = Math.floor(a / 10000), eok = a % 10000;
    return (v > 0 ? '+' : (v < 0 ? '−' : '')) + (jo ? jo + '조' + (eok ? ' ' + won(eok) + '억' : '') : won(eok) + '억');
  }
  function mdShort(s) { var m = String(s || '').match(/(\d{4})-(\d{2})-(\d{2})/); return m ? Number(m[2]) + '/' + Number(m[3]) : '—'; }
  function setL(key, html) { $$('[data-l1="' + key + '"]').forEach(function (el) { el.innerHTML = html; }); }
  function setL2(key, html) { $$('[data-l2="' + key + '"]').forEach(function (el) { el.innerHTML = html; }); }
  function mcard(k) { return (((DATA.market || {}).cards) || []).filter(function (c) { return c && c.key === k; })[0] || null; }
  function cellHtml(label, value, sub, tone) {
    return '<div class="l1-num"><span>' + esc(label) + '</span><b class="' + (tone || '') + '">' + value +
      (sub ? ' <small>' + esc(sub) + '</small>' : '') + '</b></div>';
  }
  function rowHtml(label, value, verdict, tone) {
    return '<div class="l1-row"><span>' + label + '</span><b>' + value + '</b><i class="' + (tone || '') + '">' + esc(verdict || '') + '</i></div>';
  }

  /* ① 오늘 장 분위기 — 결론은 longshort.headline, 국면은 longshort 에서만(picks[].regime 은 종목별 값이라 쓰지 않음) */
  function paintMood() {
    var ls = DATA.longshort || {}, kr = (DATA.market || {}).kr || {};
    var K = kr.KOSPI || {}, Q = kr.KOSDAQ || {}, V = mcard('VIX'), KC = mcard('KOSPI');
    setL('mood-asof', KC && KC.as_of ? '기준 ' + esc(KC.as_of) : '기준 —');
    setL('mood-head', esc(ls.headline || '—'));
    setL('mood-nums',
      cellHtml('코스피', sgnPct(K.pct), '', cls(K.pct)) +
      cellHtml('코스닥', sgnPct(Q.pct), '', cls(Q.pct)) +
      // VIX 는 칸이 좁아 등락률을 이름 줄에 붙인다(값 줄이 잘리지 않게)
      cellHtml('VIX ' + (V ? sgnPct(V.pct) : ''), V && isNum(V.value) ? Number(V.value).toFixed(V.digits == null ? 2 : V.digits) : '—', ''));
    var wv = (DATA.whale || {}).verdict;
    setL('mood-sub', wv ? '큰손 유동성 · ' + esc(wv) : '—');
  }

  /* ② 시장 위험도 — 계좌 값은 없다. 공개 지표 3개를 각자 데이터가 말하는 그대로 판정하고,
     종합은 합성 점수 없이 '가장 강한 신호 1개'를 인용한다. 강도는 판정 단계(변동성 낮음0·보통1·높음2 / 빚투 완화0·경계1 /
     공매도 부담 완화0·부담 확대1)로만 비교하고, 같으면 변동성 → 빚투 → 공매도 순서로 앞의 것을 고른다. */
  function paintRisk() {
    var V = mcard('VIX');
    var liq = ((DATA.extra || {}).liquidity) || {};
    var sk = ((((DATA.short || {}).markets) || []).filter(function (m) { return m && m.market === 'KOSPI'; })[0]) || {};
    var ax = [];
    var vOk = V && isNum(V.value);
    var vLv = !vOk ? null : (V.value < 20 ? 0 : (V.value < 30 ? 1 : 2));
    var vWord = vLv == null ? '—' : ['낮음', '보통', '높음'][vLv];
    var vBand = vLv == null ? '' : ['20 미만', '20~30 구간', '30 이상'][vLv];
    ax.push({ lv: vLv, quote: vOk ? vWord + ' — 변동성 ' + Number(V.value).toFixed(2) + '(' + vBand + ')' : null,
      row: rowHtml('변동성 <small>' + esc(mdShort(V && V.as_of)) + '</small>',
        vOk ? Number(V.value).toFixed(2) + ' <small>(' + sgnPct(V.pct) + ')</small>' : '—', vWord,
        vLv == null ? '' : ['t-ok', 't-warn', 't-bad'][vLv]) });
    var cOk = isNum(liq.credit) && isNum(liq.credit_5d);
    var cLv = !cOk ? null : (liq.credit_5d < 0 ? 0 : (liq.credit_5d > 0 ? 1 : null));
    var cWord = cLv == null ? '—' : ['완화', '경계'][cLv];
    ax.push({ lv: cLv, quote: cLv == null ? null : cWord + ' — 빚투(신용융자) 5일 ' + joEok(liq.credit_5d),
      row: rowHtml('빚투<button type="button" class="gl-q" data-gloss="credit" aria-label="신용융자 뜻 보기" aria-expanded="false" aria-controls="glTip">?</button> <small>' + esc(mdShort(liq.date)) + '</small>',
        cOk ? joShort(liq.credit) + ' · 5일 ' + joEok(liq.credit_5d) : '—', cWord, cLv == null ? '' : ['t-ok', 't-warn'][cLv]) });
    var sOk = isNum(sk.ratio) && isNum(sk.avg20);
    var sLv = !sOk ? null : (sk.ratio < sk.avg20 ? 0 : (sk.ratio > sk.avg20 ? 1 : null));
    var sWord = sLv == null ? '—' : ['부담 완화', '부담 확대'][sLv];
    ax.push({ lv: sLv, quote: sLv == null ? null : sWord + ' — 코스피 공매도 ' + Number(sk.ratio).toFixed(2) + '%(20일 평균 ' + Number(sk.avg20).toFixed(2) + '%)',
      row: rowHtml('공매도<button type="button" class="gl-q" data-gloss="short" aria-label="공매도 비중 뜻 보기" aria-expanded="false" aria-controls="glTip">?</button> <small>' + esc(mdShort((DATA.short || {}).as_of)) + '</small>',
        sOk ? Number(sk.ratio).toFixed(2) + '% · 20일 평균 ' + Number(sk.avg20).toFixed(2) + '%' : '—', sWord, sLv == null ? '' : ['t-ok', 't-warn'][sLv]) });
    setL('risk-nums', ax.map(function (a) { return a.row; }).join(''));
    // 하나라도 비면 종합도 '—'(지시서 §2-2)
    var full = ax.every(function (a) { return a.lv != null && a.quote; });
    var top = null;
    if (full) ax.forEach(function (a) { if (!top || a.lv > top.lv) top = a; });
    setL('risk-head', top ? '위험도: ' + esc(top.quote) : '위험도: —');
  }

  /* ③ 오늘 확인할 것 — 행동 지시가 아니라 확인 항목. 새 계산 없이 이미 있는 값만 모은다. */
  function nextEvent() {
    var now = Date.now(), best = null;
    ((DATA.schedule) || []).forEach(function (e) {
      if (!e || Number(e.importance) !== 3 || !e.announce_at) return;   // 발표 시각(또는 날짜)이 없는 이벤트는 쓰지 않는다
      var s = String(e.announce_at);
      var t = Date.parse(s.indexOf('T') > -1 ? s : s + 'T23:59:59+09:00');
      if (isNaN(t) || t < now) return;
      if (!best || t < best.t) best = { t: t, e: e };
    });
    return best && best.e;
  }
  function paintCheck() {
    var ev = nextEvent();
    setL('check-head', ev ? esc(ev.name) : '예정된 중요 발표 —');
    var sp = ((DATA.scorecard || {}).picks) || {};
    // 관심 탭 '가격 조건'이 이미 계산한 상태(alertState)를 그대로 센다 — 새 판정 없음
    var hit = alerts.filter(function (a) { return alertState(a, pxOf(a.code)).k === 'on'; }).length;
    setL('check-nums',
      rowHtml('발표', ev && ev.announce_label ? esc(ev.announce_label) : '—', '중요도 3', 't-warn') +
      rowHtml('관심 조건', '조건 충족 ' + hit + '건', '가격 조건 ' + alerts.length + '개', '') +
      rowHtml('성적표', isNum(sp.graded) && isNum(sp.pending) ? '채점 ' + sp.graded + '건 · 대기 ' + sp.pending + '건' : '—', '코스피100', ''));
  }

  /* L2 요약 줄 — 섹션마다 핵심 수치 2개(데이터 필드 그대로) */
  function paintL2() {
    var ls = DATA.longshort || {}, NQ = mcard('NQ');
    setL2('top', '나스닥100 선물 <b>' + (NQ && isNum(NQ.value) ? won(NQ.value, NQ.digits || 0) : '—') + '</b> ' + (NQ ? sgnPct(NQ.pct) : '') +
      ' · 매크로 <b>롱 ' + (isNum(ls.long) ? ls.long : '—') + ' : 숏 ' + (isNum(ls.short) ? ls.short : '—') + '</b>');
    setL2('guide', '지표 <b>' + $$('#guide .g30-item').length + '개</b> · 항목마다 ‘? 보는 법’ 3줄 요약');
    var sp = ((DATA.scorecard || {}).picks) || {};
    setL2('scorecard', '코스피100 방향 적중 <b>' + (isNum(sp.hit_close) ? sp.hit_close + '/' + sp.graded + '건' : '—') + '</b> · 가상 체결 <b>' +
      (isNum(sp.hit) ? sp.hit + '/' + sp.graded + '건' : '—') + '</b> · 대기 ' + (isNum(sp.pending) ? sp.pending + '건' : '—'));
    var rg = ((DATA.relay || {}).regions) || [];
    var r0 = rg[0], r1 = rg[rg.length - 1];
    setL2('global', r0 ? esc(r0.label) + ' <b>' + sgnPct(r0.avg_pct) + '</b> → ' + esc(r1.label) + ' <b>' + sgnPct(r1.avg_pct) + '</b>' : '—');
    var cal = DATA.calendar || {};
    setL2('calendar', '지난 결과 <b>' + ((cal.history || []).length) + '일</b> · 조건부 콜·풋 <b>' + ((cal.future || []).length) + '일</b>');
    var pk = DATA.picks || [];
    setL2('picks', pk.length ? '<b>' + pk.length + '종목</b> · 1위 ' + esc(pk[0].name) + ' <b class="' + cls(pk[0].chg) + '">' + sgnPct(pk[0].chg) + '</b>' : '—');
    var inf = ((DATA.sectors || {}).inflow) || [];
    setL2('sectors', inf.length > 1 ? '유입 1위 ' + esc(inf[0].name) + ' <b>' + sgnPct(inf[0].chg) + '</b> · 2위 ' + esc(inf[1].name) + ' <b>' + sgnPct(inf[1].chg) + '</b>' : '—');
    var sk = ((((DATA.short || {}).markets) || []).filter(function (m) { return m && m.market === 'KOSPI'; })[0]) || {};
    setL2('flow', '외인+기관 <b>' + joEok((DATA.flow || {}).total_eok) + '</b> · 코스피 공매도 <b>' + (isNum(sk.ratio) ? Number(sk.ratio).toFixed(2) + '%' : '—') + '</b>');
    var et = DATA.etf || {}, a1 = (et.an1 || [])[0], a2 = (et.an2 || [])[0];
    setL2('etf', (a1 ? '거래대금형 ' + esc(a1.name) + ' <b>' + sgnPct(a1.change_pct) + '</b>' : '—') + ' · ' +
      (a2 ? '집중형 ' + esc(a2.name) + ' <b>' + sgnPct(a2.change_pct) + '</b>' : '—'));
    var ct = DATA.content || {};
    setL2('content', '영상 <b>' + ((ct.items || []).length) + '편</b> · 분석 글 <b>' + ((ct.blogs || []).length + (ct.pending || []).length) + '편</b>');
  }
  function paintWatchBits() {
    try { paintCheck(); } catch (e) {}
    var c = counts();
    setL2('watch', '관심 <b>' + c.w + '</b> · 투자계획 <b>' + c.p + '</b> · 가격 조건 <b>' + c.a + '</b> · 이 브라우저에만 저장');
  }
  try { paintMood(); } catch (e) { window.__errs.push('L1 mood: ' + e.message); }
  try { paintRisk(); } catch (e) { window.__errs.push('L1 risk: ' + e.message); }
  try { paintL2(); } catch (e) { window.__errs.push('L2: ' + e.message); }

  /* v6 W2 지연 데이터가 도착하면 그 데이터를 쓰는 화면만 다시 그린다(검색 색인·관심 목록·L1·L2 요약·상세 도구) */
  document.addEventListener('mr:data', function (ev) {
    var n = ev.detail;
    if (n === 'macro-quotes') { paintMood(); paintRisk(); paintL2(); return; }
    if (n === 'search' || n === 'search_rich') IDX.forEach(function (e) { if (e && e.t) idxBy[e.t] = e; });
    try { renderWatch(); } catch (e) {}
    try { paintL2(); paintCheck(); } catch (e) {}
    if (n === 'detail' || n === 'board') { try { decorateDetailRoot(); } catch (e) {} }
  });

  /* 접힘 상태를 섹션 여백에 반영(접힌 섹션은 한 줄 카드처럼 촘촘하게). 상태는 저장하지 않는다 —
     새로 열면 첫 화면은 언제나 압축 상태(첫 방문자 기준). */
  $$('details.l2-fold').forEach(function (d) {
    var s = d.closest('section');
    function sync() { if (s) s.classList.toggle('l2-open', d.open); }
    d.addEventListener('toggle', sync);
    // v6 W1(2026-11-30) 아코디언 — 한 화면에 L2 폴드는 하나만 열린다(탐색 전환 뒤 23,519px 로 늘던 문제).
    //   앵커 점프·탐색 탭·검색이 모두 폴드를 '여는' 쪽으로 오므로, 열릴 때 나머지를 닫는 한 곳이면 된다.
    d.addEventListener('toggle', function () {
      if (!d.open) return;
      $$('details.l2-fold[open]').forEach(function (o) { if (o !== d) o.open = false; });
    });
    sync();
  });

  /* v6 W1 별칭 → 화면 매핑표(코드 1곳). 기존 섹션 앵커 14개로 들어와도 해당 화면으로 바꾼 뒤 섹션을 연다.
     스모크(8번)가 이 표의 키 14개와 대상 id 를 검사한다 — 표 이름(ANCHOR_SCREEN)을 바꾸지 않는다. */
  var ANCHOR_SCREEN = {
    top: 'home', guide: 'verify', scorecard: 'verify', global: 'market', calendar: 'market', whale: 'market',
    top5: 'explore', picks: 'explore', sectors: 'market', flow: 'explore', etf: 'explore', content: 'verify',
    watch: 'my', explore: 'explore'
  };
  // 기존 별칭은 실제 섹션을 우선하고, 데이터가 생략되면 해당 루트를 연다.
  function viewOf(id) {
    var el = document.getElementById(id);
    var section = el && el.closest('section[data-site-view]');
    return section ? section.dataset.siteView :
      (Object.hasOwn(ANCHOR_SCREEN, id) ? rootView(ANCHOR_SCREEN[id]) : null);
  }
  window.RadarScreenAlias = function (hash, clicked) {
    var leaf = siteViewIds.find(id=>siteViews[id].section===hash);
    if (!leaf && hash === 'top5') leaf = 'explore/picks';
    if (!leaf) return false;
    var url = siteViews[leaf].route;
    if (clicked && location.hash!==url) {
      history.pushState(null,'',url);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      selectView(leaf,true);
    }
    return true;
  };
  window.__MRscreenFor = function (el) {
    var id = viewOf(el.id);
    if (id) selectView(id);
  };
  function routeAlias(hash) {
    var id = viewOf(hash);
    if (id) selectView(id);
    if (id && !window.RadarScreenAlias(hash,false) && document.getElementById(hash) && MR.jumpTo) MR.jumpTo(hash);
    else if (id && window.RadarScreenAlias(hash,false)) history.replaceState(history.state,'',siteViews[id].route);
  }

  function makeSectionActions() {
    function action(parent,href,text) {
      var a=document.createElement('a'); a.className='obj-action context-action'; a.href=href; a.textContent=text; parent.append(a);
    }
    /* 업종 카드는 제목 링크와 카드 자체 클릭이 이미 상세로 간다 — 바깥 '상세 보기' 버튼은 붙이지 않는다. */
    $$('#main a[href^="#sec-"]').forEach(function(a){
      var id=a.getAttribute('href').slice(1),sector=document.getElementById(id)?.dataset.sector;
      if(sector)a.href='#detail/sector/'+encodeURIComponent(sector);
    });
    var contentActions={
      'global':[['#detail/index/KOSPI','코스피 차트와 일정'],['#metric/VIX','VIX 일봉'],['#view/market/sources','공시·공식 뉴스'],['#view/verify/content','시황 콘텐츠']],
      'calendar':[['#detail/index/KOSPI','코스피 시세·일정']],
      'picks':[['#view/explore/flow','수급·공매도 전체']],
      'flow':[['#view/market/sectors','업종 자금이동']],
      'etf':[['#view/explore/etf-lab','ETF 일일 원장'],['#view/market/sectors','업종별 ETF 탐색']],
      'scorecard':[['#view/verify/league','개인 예측 기록'],['#view/market/calendar','발표 일정']]
    };
    Object.entries(contentActions).forEach(function([id,items]) {
      var section=document.getElementById(id);
      if(!section)return;
      var nav=document.createElement('nav');nav.className='section-connections';nav.setAttribute('aria-label','이 화면과 함께 볼 자료');
      items.forEach(function(x){action(nav,x[0],x[1]);});section.prepend(nav);
    });
  }
  /* 섹터 자금이동 카드의 '대표주'·'대표 ETF' 이름을 해당 상세로 연결한다(2026-12-15).
     이름→코드 사전은 공개 검색 색인(search_index)과 종목 마스터에서 만든다. 코드를 모르면 글자만 둔다. */
  (function linkSectorCards() {
    var cards = document.querySelectorAll('#sectors .flow-card');
    if (!cards.length) return;
    var sectors = DATA.sectors || {};
    var latestObservation;
    var observationalDay;
    var supplement = document.createElement('p');
    supplement.className = 'mini-note';
    supplement.textContent = '확정 자금과 최신 거래일의 업종 등락은 서로 다른 자료입니다.';
    document.querySelector('#sectors .flow-grid')?.before(supplement);
    function link(text, kind, code) {
      var a = document.createElement('a');
      a.href = '#detail/' + kind + '/' + encodeURIComponent(code);
      a.textContent = text;
      a.setAttribute('aria-label', text + ' 상세 보기');
      return a;
    }
    function paint() {
      var etfs = DATA.details?.etfs || {};
      var searchEtfs = (IDX || []).filter(function (x) { return x?.m === 'ETF'; });
      cards.forEach(function (card) {
        var item = (sectors.inflow || []).find(function (x) { return x.name === card.dataset.sector; });
        if (!item) return;
        var lead = Array.from(card.querySelectorAll('.flow-meta b')).find(function (b) { return b.textContent.trim() === item.lead; });
        var indexed = (IDX || []).find(function (x) { return x?.m !== 'ETF' && x?.n === item.lead && /^[A-Z0-9]{6}$/.test(x.t); });
        if (lead && indexed && !lead.querySelector('a')) lead.replaceChildren(link(item.lead, 'stock', indexed.t));
        var observation = (latestObservation || []).find(function (x) { return String(x.id) === String(item.id); });
        if (observation && Number.isFinite(observation.c)) {
          var recent = card.querySelector('[data-sector-recent]');
          if (!recent) {
            recent = document.createElement('p'); recent.className = 'flow-sector-recent';
            recent.dataset.sectorRecent = 'true';
            card.querySelector('.flow-meta')?.after(recent);
          }
          recent.textContent = '최신 업종 등락 ' + pct2(observation.c) + ' · ' + observationalDay;
        }
        var line = card.querySelector('.flow-etf');
        if (!line) {
          line = document.createElement('div'); line.className = 'flow-etf'; card.append(line);
        }
        var quote = Object.values(etfs).find(function (x) { return x?.n === item.etf && Number.isFinite(x.chg) && /^\d{4}-\d{2}-\d{2}$/.test(x.d); });
        var etfCode = searchEtfs.find(function (x) { return x.n === item.etf && /^[A-Z0-9]{6}$/.test(x.t); })?.t || quote?.c
          || observation?.etfs?.find(function (x) { return x.n === item.etf && x.m === 'KR' && /^[A-Z0-9]{6}$/.test(x.t); })?.t;
        var val = Number.isFinite(item.etf_chg) ? item.etf_chg : quote?.chg;
        var dt = Number.isFinite(item.etf_chg) ? sectors.as_of : quote?.d;
        var note = document.createElement('small'); note.className = 'flow-etf-note';
        var display = document.createElement('b');
        display.className = cls(val);
        display.textContent = pct2(val);
        note.textContent = Number.isFinite(val) ? (dt || '기준일 미확인') + ' 기준' :
          (item.etf ? '공개 등락 자료 미확인' : '대표 ETF 미지정');
        line.replaceChildren('대표 ETF · ', item.etf && etfCode ? link(item.etf,'etf',etfCode) : item.etf || '미지정', ' ', display, note);
      });
    }
    paint();
    document.addEventListener('mr:data', function (ev) {
      if (ev.detail === 'detail' || ev.detail === 'search') paint();
    });
    function loadData() {
      if (MR?.load) Promise.all([MR.load('detail'), MR.load('search')]);
      fetch('data/daily/heatmap_sector.json', { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) throw Error('sector observations unavailable');
        return r.json();
      }).then(function (days) {
        if (!Array.isArray(days)) return;
        var latest = days.filter(function (x) {
          return /^\d{4}-\d{2}-\d{2}$/.test(x?.d) && Array.isArray(x.items) && x.items.length;
        }).sort(function (a,b) { return b.d.localeCompare(a.d); })[0];
        if (!latest) return;
        latestObservation = latest.items; observationalDay = latest.d;
        supplement.textContent = '최신 업종 등락 ' + observationalDay + ' 기준 · 확정 자금 집계 ' + (sectors.as_of || '기준일 미확인') + '와 별도입니다.';
        document.querySelectorAll('[data-bind="sectors.as_of"], [data-bind="sectors.confirmed"]').forEach(function (el) {
          el.textContent = '확정 자금 ' + (sectors.as_of || '기준일 미확인') + ' · 업종 등락 ' + observationalDay;
        });
        paint();
      }).catch(function () { supplement.textContent += ' 최신 업종 등락은 확인하지 못했습니다.'; });
    }
    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        if (entries.some(function (x) { return x.isIntersecting; })) { observer.disconnect(); loadData(); }
      });
      cards.forEach(function (card) { observer.observe(card); });
    } else loadData();
  })();
  makeSectionActions();

  /* ── 18) P1-2 용어 툴팁 — 정의는 여기 한 곳. 숫자·수치는 넣지 않는다(기간 상수 '20일'·'1·5거래일' 제외) ── */
  var GLOSSARY = {
    grade: ['채점', '무엇: 결과를 확인해 점수를 매긴 건수입니다.\n읽기: 10/30은 30건 중 10건을 채점했다는 뜻입니다.\n주의: 아직 채점하지 않은 건은 틀린 것으로 세지 않습니다.'],
    prediction: ['예측 적중(방향)', '무엇: 예상한 상승·하락 방향이 맞은 건수입니다.\n읽기: 맞힌 건수와 채점한 건수를 같이 봅니다.\n주의: 방향을 맞혀도 이익이 났다는 뜻은 아닙니다.'],
    execution: ['가상 체결(경로)', '무엇: 장중 가격 움직임까지 반영한 가상 거래 결과입니다.\n읽기: 종가가 회복해도 장중 손절선에 닿으면 가상 손실이 될 수 있습니다.\n주의: 실제 계좌 거래나 손익이 아닙니다.'],
    'realized-rr': ['평균 손익비', '무엇: 이긴 거래의 평균 이익과 진 거래의 평균 손실을 비교합니다.\n읽기: 1이면 한 번 이겼을 때와 한 번 졌을 때의 평균 크기가 같습니다.\n주의: 승률은 따로 봅니다.'],
    'grading-criteria': ['채점 기준', '무엇: 어떤 결과를 맞음이나 틀림으로 판단했는지 설명합니다.\n읽기: 어느 시점의 가격인지와 장중 움직임을 반영했는지 확인합니다.\n주의: 채점 기준이 다른 전략은 같은 비율로만 비교하지 않습니다.'],
    'macro-range': ['거시지표 예상 범위 적중', '무엇: 발표된 숫자가 미리 본 범위에 들어왔는지 확인합니다.\n읽기: 실제로 나온 값이 표시된 건수부터 봅니다.\n주의: 범위 적중과 시장 방향 적중은 다릅니다.'],
    'gauge-direction': ['롱·숏 국면 방향 적중', '무엇: 점수가 가리킨 시장 방향을 실제 움직임과 비교합니다.\n읽기: 다음 거래일 방향과 맞은 건수를 함께 봅니다.\n주의: 같은 방향이라고 수익을 보장하지 않습니다.'],
    mdd: ['MDD(최대 낙폭)', '건별 가상 체결 수익률을 신호 순서대로 누적했을 때, 고점에서 가장 크게 떨어진 폭입니다.'],
    stop: ['무효가', '가격이 닿으면 그 시나리오가 틀린 것으로 보는 가격, 곧 신호가 깨지는 선입니다. ATR 손절밴드와는 다른 값입니다.'],
    atr: ['ATR 손절밴드', '최근 20일 평균 변동폭(ATR)으로 잡은 참고 손절 폭입니다. 변동성 기준이라 무효가와 다른 값입니다.'],
    rr: ['손익비', '목표가까지의 이익 폭을 무효가까지의 손실 폭으로 나눈 값입니다. 클수록 잃을 폭에 비해 얻을 폭이 큽니다.'],
    ev: ['EV(기대값)', '채점이 끝난 건의 수익률을 평균한 값, 곧 건당 평균 수익률입니다.'],
    alpha: ['α(초과수익률)', '같은 기간 코스피 단순 수익률을 뺀 값입니다. 위험을 조정한 값은 아닙니다.'],
    tn: ['T+1 · T+5', '신호가 나온 뒤 1거래일·5거래일이 지난 시점의 결과로 채점한다는 뜻입니다.'],
    pcr: ['풋/콜 비율', '풋(하락 베팅)을 콜(상승 베팅)로 나눈 비율입니다. 낮을수록 콜이 더 많이 쌓인 상태입니다.'],
    stress: ['신용 스트레스', '하이일드(고위험 회사채) 금리가 얼마나 급하게 올랐는지를 한 점수로 압축한 신용 경계 지표입니다. 높을수록 경계합니다.'],
    credit: ['신용융자(빚투)', '증권사에서 돈을 빌려 주식을 산 잔액입니다. 줄면 나중에 쏟아질 매물 부담이 가벼워집니다.'],
    deposit: ['투자자 예탁금', '주식을 사려고 증권계좌에 대기 중인 현금입니다. 늘수록 매수 여력이 큽니다.'],
    short: ['공매도 비중', '그날 거래량 가운데 공매도로 거래된 비율입니다. 시장 평균보다 높으면 하락 베팅이 몰린 상태입니다.'],
    cover: ['숏커버', '공매도 비중이 줄어드는 흐름입니다. 빌려 판 주식을 되사서 갚는 움직임이라 가격 상승을 뒷받침할 수 있습니다.'],
    netliq: ['순유동성', '시중에 풀린 유동성에서 흡수 요인을 뺀 순액입니다. 4주 증감으로 확장·축소를 판단합니다.'],
    macro: ['매크로 방향 점수', '금리·물가·고용 같은 매크로 재료를 롱·숏 두 방향에 나눠 준 점수입니다. 두 점수를 더하면 만점이며 확률이 아닙니다.']
  };
  MR.GLOSSARY = GLOSSARY;   // 검증용 노출
  (function glossary() {
    var tip = document.createElement('div');
    tip.id = 'glTip'; tip.className = 'gl-tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
    document.body.appendChild(tip);
    // 화면 읽기용 정의 — 버튼에 포커스가 가면 aria-describedby 로 바로 읽힌다(툴팁을 열지 않아도)
    var defs = document.createElement('div');
    defs.id = 'glDefs'; defs.hidden = true;
    defs.innerHTML = Object.keys(GLOSSARY).map(function (k) {
      return '<span id="gld-' + k + '">' + esc(GLOSSARY[k][0] + ' — ' + GLOSSARY[k][1]) + '</span>';
    }).join('');
    document.body.appendChild(defs);
    function wire() {
      $$('[data-gloss]').forEach(function (b) {
        var k = b.getAttribute('data-gloss');
        if (GLOSSARY[k]) b.setAttribute('aria-describedby', 'gld-' + k);
      });
    }
    wire();
    var cur = null, mode = '';
    function place(b) {
      var r = b.getBoundingClientRect();
      tip.hidden = false;
      var w = tip.offsetWidth, h = tip.offsetHeight;
      var vw = document.documentElement.clientWidth, vh = window.innerHeight;
      var x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), Math.max(8, vw - w - 8));
      var y = r.bottom + 6;
      if (y + h > vh - 8) y = Math.max(8, r.top - h - 6);
      tip.style.left = Math.round(x) + 'px';
      tip.style.top = Math.round(y) + 'px';
    }
    function open(b, how) {
      var g = GLOSSARY[b.getAttribute('data-gloss')];
      if (!g) return;
      if (cur && cur !== b) close();            // 동시에 열리는 툴팁은 1개
      cur = b; mode = how;
      tip.innerHTML = '<b>' + esc(g[0]) + '</b>' + esc(g[1]);
      b.setAttribute('aria-expanded', 'true');
      place(b);
    }
    function close() {
      if (!cur) return;
      cur.setAttribute('aria-expanded', 'false');
      cur = null; mode = '';
      tip.hidden = true;
    }
    MR.glossaryClose = close;
    // 탭·클릭(모바일·키보드 Enter 포함): 열기/닫기 고정. 바깥을 누르면 닫는다.
    document.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-gloss]') : null;
      if (b) {
        ev.preventDefault(); ev.stopPropagation();
        if (cur === b && mode === 'pin') close(); else open(b, 'pin');
        return;
      }
      if (cur && !tip.contains(ev.target)) close();
    }, true);
    // PC 호버: 마우스가 올라가면 열고 벗어나면 닫는다(클릭으로 고정한 것은 유지)
    var fine = window.matchMedia ? window.matchMedia('(hover:hover) and (pointer:fine)') : { matches: false };
    document.addEventListener('mouseover', function (ev) {
      if (!fine.matches || mode === 'pin') return;
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-gloss]') : null;
      if (b && b !== cur) open(b, 'hover');
    });
    document.addEventListener('mouseout', function (ev) {
      if (mode !== 'hover' || !cur) return;
      if (ev.relatedTarget && cur.contains(ev.relatedTarget)) return;
      if (ev.target === cur || cur.contains(ev.target)) close();
    });
    // Esc: 툴팁이 열려 있으면 툴팁만 닫고 버튼으로 포커스를 돌린다(모달·시트는 그대로)
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape' || !cur) return;
      var b = cur; close();
      try { b.focus(); } catch (e) {}
      ev.stopPropagation();
    }, true);
    window.addEventListener('scroll', function () { if (cur) place(cur); }, { passive: true });
    window.addEventListener('resize', close);
  })();

  /* ── 16) 초기 상태 ─────────────────────────────────────── */
  renderWatch();
  /* 홈 상단 ETF 중복 노출 요약 — 보유가 있으면 공개 편입 자료를 한 번 받아 채운다 */
  try { paintHomeOverlap(); } catch (e) {}
  /* 표본·한계 표시(순환매 예상 · 글로벌 연결 · 매크로 지표) — 인라인 자료로 바로 그린다 */
  try { paintEvidenceNotes(); } catch (e) {}
  // 상세 직행에서도 뒤에 열릴 기본 뷰를 먼저 설정한다.
  selectView(rootView('home'));
  routeV4();
  syncThemeBtns();

  /* 상세 페이지(#detail/...)에 도구 붙이기 — 기존 라우터가 그린 뒤 실행 */
  function decorateDetailRoot() {
    var r = $('#detailRoot');
    if (!r || r.hidden) return;
    var m = (location.hash || '').match(/^#(?:detail|e)\/(stock|etf|index)\/([A-Za-z0-9._-]+)(?:\?sec=[a-z0-9_-]+)?$/);
    if (m && m[1] === 'stock') injectTools(r, 'stock', m[2]);
  }
  window.addEventListener('hashchange', function () { setTimeout(decorateDetailRoot, 60); });
  setTimeout(decorateDetailRoot, 120);

  /* 키보드 초점이 드로어 뒤 화면으로 빠지지 않게 한다. */
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Tab' && drawer && !drawer.hidden && !pfDialog.open && (sheet?.hidden ?? true)) {
      var controls = Array.from(drawer.querySelectorAll('a[href],button,input,select,textarea,summary'))
        .filter(function (el) { return !el.disabled && el.getClientRects().length; });
      var boundary = ev.shiftKey ? controls[0] : controls[controls.length - 1];
      if (document.activeElement === boundary || !drawer.contains(document.activeElement)) {
        ev.preventDefault();
        (ev.shiftKey ? controls[controls.length - 1] : controls[0])?.focus();
      }
    }
    if (ev.key !== 'Escape' || pfDialog.open) return;
    if (sheet && !sheet.hidden) { closeSheet(); return; }
    if (drawer && !drawer.hidden) { closeDrawer(false); return; }
    if (side?.classList.contains('open')) { openSide(false); menuBtn?.focus(); }
  });

  /* 화면 폭이 넓어지면 열린 패널 유지, 좁아지면 전체 페이지로 */
  window.addEventListener('resize', function () {
    if (!wide() && drawer && !drawer.hidden) {
      var m = (location.hash || '').match(/^#panel\/(stock|etf|index)\/(.+)$/);
      if (m) location.hash = '#detail/' + m[1] + '/' + m[2];
      else if (!location.hash.startsWith('#e/')) closeDrawer(true);
    }
  });
})();


// =================================================================
// [v6.2] 원클릭 롱/숏 예측 투표 인터랙션 로직 (localStorage 연동)
// =================================================================
(function initPredictionLeague() {
  const btnLong = document.getElementById('btnVoteLong');
  const btnShort = document.getElementById('btnVoteShort');
  const fillLong = document.getElementById('fillLong');
  const fillShort = document.getElementById('fillShort');
  const lblLong = document.getElementById('lblLongPct');
  const lblShort = document.getElementById('lblShortPct');
  const voteMsg = document.getElementById('voteMsg');

  if (!btnLong || !btnShort) return;

  const STORAGE_KEY = 'ttw_user_vote_1203';
  let userVote = localStorage.getItem(STORAGE_KEY);
  let longCount = userVote === 'long' ? 1 : 0;
  let shortCount = userVote === 'short' ? 1 : 0;

  function updateUI() {
    const total = longCount + shortCount;
    const longPct = total > 0 ? Math.round((longCount / total) * 100) : 50;
    const shortPct = total > 0 ? (100 - longPct) : 50;

    if (fillLong && fillShort) {
      fillLong.style.width = longPct + '%';
      fillShort.style.width = shortPct + '%';
    }
    if (lblLong && lblShort) {
      lblLong.textContent = userVote === 'long' ? '내 선택: 롱 (상승)' : '롱 (개인 기록 · 예시)';
      lblShort.textContent = userVote === 'short' ? '내 선택: 숏 (하락)' : '숏 (개인 기록 · 예시)';
    }

    if (userVote) {
      voteMsg.innerHTML = '✔ <strong>' + (userVote === 'long' ? '롱 (상승)' : '숏 (하락)') + '</strong>에 투표하셨습니다. (내일 17:05 채점)';
      btnLong.style.opacity = userVote === 'long' ? '1' : '0.5';
      btnShort.style.opacity = userVote === 'short' ? '1' : '0.5';
    }
  }

  btnLong.addEventListener('click', function() {
    if (userVote === 'long') return;
    if (userVote === 'short') shortCount--;
    userVote = 'long';
    longCount++;
    localStorage.setItem(STORAGE_KEY, userVote);
    updateUI();
  });

  btnShort.addEventListener('click', function() {
    if (userVote === 'short') return;
    if (userVote === 'long') longCount--;
    userVote = 'short';
    shortCount++;
    localStorage.setItem(STORAGE_KEY, userVote);
    updateUI();
  });

  updateUI();
})();


// [2채널 무료 직원 구현] 대가 38사 인터랙션 · 모달 · 콤보 MTF 드로어
(function() {
  /* 13F는 분기 말 보유만 담는다 — 45일 안에 공개되고, 공매도·옵션 매도·분기 중 매매·비공개 승인분은
     보이지 않으며 수익률도 담기지 않는다. 그래서 카드에서 'YTD 수익률·AI 대비'를 빼고,
     기준 분기·공개 기한·안 보이는 것을 앞에 둔다(듀엣 2차 설계 2026-12-13). */
  const QLABEL = { 3: 'Q1', 6: 'Q2', 9: 'Q3', 12: 'Q4' };
  function filingWindow(updatedAt) {
    /* '2026-12-02 17:30:00 KST' 처럼 시간대 이름이 붙어 와도 날짜만 읽어 계산한다. */
    const stamp = String(updatedAt || '').trim().replace(/\s*(KST|UTC|GMT)?$/i, '').replace(' ', 'T');
    const now = Date.parse(stamp);
    if (!Number.isFinite(now)) return null;
    let best = null;
    const year = new Date(now).getUTCFullYear();
    for (let y = year - 1; y <= year; y++) {
      [3, 6, 9, 12].forEach((month) => {
        const end = Date.UTC(y, month, 0);          // 분기 말일(3/31·6/30·9/30·12/31)
        const due = end + 45 * 86400000;            // 13F 공개 기한 = 분기 말 + 45일
        if (due <= now && (!best || end > best.end)) {
          best = { end, due, label: y + ' ' + QLABEL[month],
            endText: new Date(end).toISOString().slice(0, 10), dueText: new Date(due).toISOString().slice(0, 10) };
        }
      });
    }
    return best;
  }
  const qTag = data => {
    const q = filingWindow(data && data.updated_at);
    return q ? '13F · 기준 분기 ' + q.label + ' · 공개 기한 ' + q.dueText : '13F · 기준 분기 미확인';
  };
  /* 카드 한 줄짜리 꼬리표 — 긴 기준일·공개 기한은 머리말과 모달에만 둔다. */
  const qTagShort = data => {
    const q = filingWindow(data && data.updated_at);
    return (q ? '13F ' + q.label : '13F') + ' · 45일 지연 공개 · 공매도·옵션 매도 미포함';
  };

  // DOM 요소 참조
  const grid = document.querySelector("#guruGrid");
  const filterGroup = document.querySelector("#guruFilterGroup");
  const modal = document.querySelector("#guruModal");
  const modalClose = document.querySelector("#guruModalClose");
  const modalBadge = document.querySelector("#guruModalBadge");
  const modalTitle = document.querySelector("#guruModalTitle");
  const modalSub = document.querySelector("#guruModalSub");
  const modalBody = document.querySelector("#guruModalBody");

  let gurusData = [];
  let gurusMeta = {};

  // 데이터 로드 — 실패하면 지어낸 값 대신 없다고 말한다
  async function init() {
    try {
      const res = await fetch("./data/guru_battleground.json", { cache: 'no-cache' });
      if (!res.ok) throw new Error("Network response was not ok");
      const json = await res.json();
      gurusData = json.gurus || [];
      gurusMeta = json;
    } catch (e) {
      gurusData = [];
    }
    renderGurus(gurusData);
    setupEvents();
  }

  // 구루 카드 렌더링 — 보유 종목과 13F 기준만 보여 준다
  function renderGurus(data) {
    if (!grid) return;
    if (!data.length) {
      grid.innerHTML = '<p class="guru-empty">13F 보유 자료를 불러오지 못했습니다. 자료가 없을 때는 지어낸 값으로 채우지 않습니다.</p>';
      return;
    }
    const tag = qTag(gurusMeta);
    grid.innerHTML = data.map((g) => `
      <button type="button" class="guru-card actionable" data-idx="${gurusData.indexOf(g)}">
        <div class="guru-hd">
          <span class="guru-rank">${g.rank}위</span>
          <div class="guru-info">
            <h3>${g.name}</h3>
            <span>${g.fund}</span>
          </div>
          <span class="guru-badge">${g.badge}</span>
        </div>
        <div class="guru-holdings">
          ${(g.top_holdings || []).map(h => `<span class="chip">${h}</span>`).join("")}
        </div>
        <p class="guru-13f">${qTagShort(gurusMeta)}</p>
        <div class="guru-action-ft">13F 보유 근거 보기 →</div>
      </button>
    `).join("");
    const asof = document.querySelector('[data-guru="asof"]');
    if (asof) asof.textContent = gurusData.length + '곳 · ' + tag;
    const line = document.querySelector('[data-l2="guru"]');
    if (line) line.textContent = gurusData.length + '곳 · ' + tag;
  }

  // 필터링 로직 — 'AI 대결 승자' 필터는 뺐다(13F로 수익률을 알 수 없음)
  function filterGurus(filter) {
    return gurusData.filter(g => {
      const type = String(g.type || '');
      if (filter === "quant") return type.includes("퀀트") || type.includes("헤지") || type.includes("AI");
      if (filter === "value") return type.includes("가치") || type.includes("국부") || type.includes("연기금");
      return true;
    });
  }

  // 이벤트 리스너 설정
  function setupEvents() {
    // 3. 필터 버튼 클릭 이벤트
    if (filterGroup) {
      filterGroup.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-guru-filter]");
        if (!btn) return;
        filterGroup.querySelectorAll("button").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        const filterType = btn.getAttribute("data-guru-filter");
        renderGurus(filterGurus(filterType));
      });
    }

    // 4. 구루 카드 클릭 시 모달 오픈
    if (grid) {
      grid.addEventListener("click", (e) => {
        const card = e.target.closest(".guru-card");
        if (!card) return;
        const idx = card.getAttribute("data-idx");
        const g = gurusData[idx];
        if (!g || !modal) return;

        if (modalBadge) modalBadge.textContent = g.badge;
        if (modalTitle) modalTitle.textContent = g.name;
        if (modalSub) modalSub.textContent = g.fund;
        if (modalBody) {
          const q = filingWindow(gurusMeta.updated_at);
          modalBody.innerHTML = `
            <div style="display:grid;gap:0.6rem;font-size:0.9rem;">
              <div><strong>자료:</strong> SEC 13F-HR · 기준 분기 ${q ? q.label + ' (분기 말 ' + q.endText + ')' : '미확인'}</div>
              <div><strong>공개 시차:</strong> ${q ? '분기 말 +45일 안에 공개 · 공개 기한 ' + q.dueText : '분기 말 +45일'}</div>
              <div><strong>SEC 13F CIK:</strong> <code>${g.cik || "-"}</code></div>
              <div><strong>전략 구분:</strong> ${g.type || "-"}</div>
              <div><strong>13F에 안 보이는 것:</strong>
                <ul class="guru-hidden">
                  <li>공매도·옵션 매도 포지션(13F는 롱 포지션만)</li>
                  <li>분기 중 매매 — 분기 말 보유만 남습니다</li>
                  <li>비공개 승인을 받은 보유, 해외 상장 주식 일부</li>
                  <li>펀드 수익률 — 13F에는 수익률이 없어 표시하지 않습니다</li>
                </ul>
              </div>
              <div><strong>보유 상위 종목 (13F에 보고된 표기):</strong>
                <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-top:0.4rem;">
                  ${(g.top_holdings || []).map(h => `<span class="etf-pill">${esc(h)}</span>`).join("")}
                </div>
              </div>
            </div>
          `;
          modalBody.querySelectorAll('.modal-jump').forEach(a => {
            a.addEventListener('click', () => { modal.hidden = true; });
          });
        }
        modal.hidden = false;
      });
    }

    // 5. 모달 닫기 (버튼 또는 백드롭)
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal || (modalClose && modalClose.contains(e.target))) {
          modal.hidden = true;
        }
      });
    }

    // 6. 타점 펼치기/접기 토글
    document.addEventListener("click", (e) => {
      const toggleBtn = e.target.closest(".btn-expand-mtf");
      if (!toggleBtn) return;
      const stock = toggleBtn.getAttribute("data-stock");
      const targetEl = document.getElementById("mtf-" + stock);
      if (targetEl) {
        targetEl.hidden = !targetEl.hidden;
        const sub = toggleBtn.querySelector(".m-sub");
        if (sub) sub.textContent = targetEl.hidden ? "(타점 펼치기 ▾)" : "(타점 접기 ▴)";
      }
    });
  }

  init();
})();

// === 2CH_ACTION_AND_PHOTO_WATCH_V1 ===

// Restore deliberately clickable card surfaces without classifying arbitrary numbers as stock codes.
(function bindCardSurfaceActions() {
  var root = document.getElementById('top');
  if (!root) return;
  function action(row, selector) {
    var a = row && row.querySelector(selector);
    return a && a.getAttribute('href');
  }
  root.addEventListener('click', function (ev) {
    var n = ev.target;
    if (ev.defaultPrevented || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey ||
        !n.closest || n.closest('a,button,summary,input,select,textarea,[role="button"]')) return;
    var selected = window.getSelection && window.getSelection();
    if (selected && !selected.isCollapsed) return;
    var l1 = n.closest('.l1-card'), stat = n.closest('.stat-grid .stat');
    var href = stat ? action(stat, '.stat-label a[href]') : '';
    if (!href && l1) {
      var tile = n.closest('[data-l1="mood-nums"] .l1-num');
      var row = n.closest('.l1-nums.rows .l1-row');
      if (tile) {
        var tiles = Array.from(l1.querySelectorAll('[data-l1="mood-nums"] .l1-num'));
        href = ['#detail/index/KOSPI','#detail/index/KOSDAQ','#metric/VIX'][tiles.indexOf(tile)];
      } else if (l1.classList.contains('l1-risk')) {
        var risk = Array.from(l1.querySelectorAll('[data-l1="risk-nums"] .l1-row')).indexOf(row);
        href = ['#metric/VIX','#whale','#flow'][risk] || '#flow';
      } else if (l1.classList.contains('l1-check')) {
        var check = Array.from(l1.querySelectorAll('[data-l1="check-nums"] .l1-row')).indexOf(row);
        href = check === 1 ? '#watch' : check === 2 ? '#scorecard' :
          action(l1, '[data-l1="check-head"] a[href]') || '#calendar';
      } else {
        href = '#detail/index/KOSPI';
      }
    }
    if (!href || location.hash === href) return;
    ev.preventDefault();
    if (/^#(?:detail|metric|event)\//.test(href)) {
      history.pushState({mrObject:true}, '', href);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else {
      location.hash = href;
    }
  });
})();

// === 2CH_PICKS_AND_STOCKS_ACTION_V3 ===
(function(){
  try {
    function bindPicks() {
      document.querySelectorAll('.pick').forEach(function(el) {
        if (el.dataset.pickBound) return;
        el.dataset.pickBound = '1';
        el.style.cursor = 'pointer';
        el.addEventListener('click', function(e) {
          if (e.target.closest('details, summary, button.gl-q, a')) return;
          var code = '';
          var idMatch = (el.id || '').match(/pick-(\d+)/);
          if (idMatch) code = idMatch[1];
          if (!code) {
            var link = el.querySelector('a.row-link');
            if (link) {
              var href = link.getAttribute('href') || '';
              var m = href.match(/stock\/(\d+)/);
              if (m) code = m[1];
            }
          }
          if (code) location.hash = '#detail/stock/' + code;
        });
      });

      document.querySelectorAll('tr[data-code], [data-entity^="stock:"]').forEach(function(el) {
        if (el.dataset.entityBound) return;
        el.dataset.entityBound = '1';
        el.style.cursor = 'pointer';
        el.addEventListener('click', function(e) {
          if (e.target.closest('a, button')) return;
          var code = el.getAttribute('data-code');
          if (!code && el.hasAttribute('data-entity')) {
            var m = (el.getAttribute('data-entity') || '').match(/stock:(\d+)/i);
            if (m) code = m[1];
          }
          if (code) location.hash = '#detail/stock/' + code;
        });
      });
    }

    bindPicks();
    setTimeout(bindPicks, 500);
    setTimeout(bindPicks, 1500);
    window.addEventListener('hashchange', function(){ setTimeout(bindPicks, 200); });
    document.addEventListener('mr:data', function(){ setTimeout(bindPicks, 200); });
  } catch (e) {}
})();


(function syncComboFromDetail() {
  var cells = Array.from(document.querySelectorAll('[data-combo-quote]'));
  if (!cells.length) return;
  fetch('./data/detail.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (det) {
    cells.forEach(function (el) {
      var st = det && det.stocks && det.stocks[el.dataset.comboQuote];
      if (!st || st.px == null) { el.textContent = '종가 미확인'; return; }
      var px = document.createElement('span');
      px.textContent = Number(st.px).toLocaleString('ko-KR') + '원';
      var meta = document.createElement('small');
      var chg = st.chg == null ? null : Number(st.chg);
      meta.textContent = [chg == null ? '' : (chg > 0 ? '+' : '') + chg.toFixed(2) + '%', st.d || ''].filter(Boolean).join(' · ');
      el.replaceChildren(px, meta);
    });
  }).catch(function () { cells.forEach(function (el) { el.textContent = '종가 불러오지 못함'; }); });
})();
