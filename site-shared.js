/* 세상을비틀다 · 공통 출처 — 메뉴 · 숫자 표기 · 신호 배지 (2026-12-13, feat/signal-meta-and-single-source)
 *
 * 1) 메뉴 — 오늘·시장·종목·리서치·검증·내 보드의 이름·주소·아이콘을 여기 한 곳에만 적는다.
 *    ui-phase1.js(상단·서랍·하단 탭), v3-desk-view.js(시장 홈 데스크), v3-mobile-view.js(모바일)가
 *    모두 window.SiteNav 를 읽는다. 같은 목록을 파일마다 다시 적지 않는다.
 *    하단 탭은 5개(TABS) — 리서치는 상단·서랍에서 연다.
 * 2) 숫자 — 퍼센트·퍼센트p·수치·조/억·달러·손익비·가격 표기를 한 곳에서 만든다.
 *    부호는 −(U+2212), 퍼센트는 소수 둘째 자리, 원화는 조·억 한 단위.
 * 3) 신호 — 관찰 종목 신호의 적중률 배지(pickBadge)와 섹터 순환매 2단계(확정·관찰, sectorTier)를
 *    화면마다 다시 계산하지 않는다. 값이 없으면 배지를 만들지 않는다(0으로 대신하지 않는다).
 */
(() => {
  'use strict';

  /* ── 1) 아이콘 ─────────────────────────────────────────── */
  const ICONS = {
    today: 'M3 17.5 8.5 11l4 4L21 6M21 10.5V6h-4.5',
    market: 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    stocks: 'M12 3.2a8.8 8.8 0 1 1 0 17.6a8.8 8.8 0 1 1 0-17.6M12 7.6a4.4 4.4 0 1 1 0 8.8a4.4 4.4 0 1 1 0-8.8M12 11.2v1.6',
    research: 'M6.5 3.5h7l4.5 4.5v12.5h-11.5zM13.5 3.5v4.5H18M9.5 12.5h5.5M9.5 16h5.5',
    verify: 'M3 3v18h18M7 16v-4m5 4V8m5 8V5',
    my: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z',
    home: 'M3 11.5 12 4l9 7.5M5.5 10v10h13V10',
    bars: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
    list: 'M4 6h16M4 12h16M4 18h10',
    clip: 'M9 3.5h6v3H9zM7 5H5v16h14V5h-2M9 14l2 2 4-4',
    mark: 'M6 3h12v18l-6-4-6 4z',
    up: 'M7 17 17 7M9 7h8v8',
    down: 'M7 7l10 10M17 9v8H9',
    flat: 'M5 12h14',
    shield: 'M12 3l7 3v5c0 4.6-3 8-7 10-4-2-7-5.4-7-10V6zM9 12l2 2 4-4',
    glass: 'M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9',
    stairs: 'M4 19h4v-4h4v-4h4V7h4',
    pause: 'M9 6v12M15 6v12',
    warn: 'M12 4 21 20H3zM12 10v4M12 17v.01',
    inflow: 'M12 4v11M7 10l5 5 5-5M5 20h14',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    x: 'M6 6l12 12M18 6 6 18',
    plus: 'M12 5v14M5 12h14',
    flowin: 'M3 12h11M10 8l4 4-4 4M19 5v14',
    sector: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
    globe: 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    dot: 'M11 12h2',
    sun: 'M12 8a4 4 0 1 1 0 8a4 4 0 1 1 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
    half: 'M12 3.5a8.5 8.5 0 1 1 0 17a8.5 8.5 0 1 1 0-17z',
    halfFill: 'M12 3.5a8.5 8.5 0 0 0 0 17z',
    moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'
  };

  /* ── 2) 메뉴 한 목록 ────────────────────────────────────
   * key    : 화면 안에서 쓰는 이름
   * href   : 주소(#view/… 또는 다른 페이지)
   * desk   : 시장 홈 데스크에서 누를 때 옮겨 갈 자리(스크롤 대상)
   * tab    : 모바일 하단 탭에서 쓰는 화면 이름(null 이면 탭에 넣지 않는다)
   */
  const MENU = [
    { key: 'today', label: '오늘', en: 'Today', href: '#view/home', icon: 'today', note: '시장 한눈에', branch: 'home', desk: 'top', tab: 'today',
      children: [
        { label: '오늘 상황판', href: '#view/home', leaf: 'home' },
        { label: '시장 요약', href: 'market-summary.html' },
        { label: '돈의 궤도', href: 'orbit.html' }
      ] },
    { key: 'market', label: '시장', en: 'Market', href: '#view/market/global', icon: 'market', note: '지수·일정·업종', branch: 'market', desk: 'sector', tab: 'market',
      children: [
        { label: '글로벌 릴레이·유동성', href: '#view/market/global', leaf: 'market/global' },
        { label: '경제 일정(2주)', href: '#view/market/calendar', leaf: 'market/calendar' },
        { label: '업종 자금이동', href: '#view/market/sectors', leaf: 'market/sectors' },
        { label: '업종 히트맵', href: 'heatmap.html' },
        { label: '공시·공식 뉴스', href: '#view/market/sources', leaf: 'market/sources' }
      ] },
    { key: 'stocks', label: '종목', en: 'Stocks', href: '#view/explore/picks', icon: 'stocks', note: '종목·수급·ETF·테마', branch: 'explore', desk: 'top5', tab: 'stocks',
      children: [
        { label: '관찰 구간 TOP 5', href: '#view/explore/picks', leaf: 'explore/picks' },
        { label: '기업 관계도(수주·공시)', href: 'relations.html' },
        { label: '수급·공매도', href: '#view/explore/flow', leaf: 'explore/flow' },
        { label: 'ETF 2안', href: '#view/explore/etf', leaf: 'explore/etf' },
        { label: 'ETF 일일 원장', href: '#view/explore/etf-lab', leaf: 'explore/etf-lab' },
        { label: '테마 레이더', href: '#view/explore/themes', leaf: 'explore/themes' }
      ] },
    { key: 'research', label: '리서치', en: 'Research', href: 'reports/index.html', icon: 'research', note: '리포트·시황·영상', branch: 'research', desk: null, tab: null,
      children: [
        { label: '우리 리포트', href: 'reports/index.html' },
        { label: '시황 브리핑', href: 'market-briefing.html' },
        { label: '그림 용어집', href: 'glossary/index.html' },
        { label: '영상 허브', href: '#view/verify/content', leaf: 'verify/content' }
      ] },
    { key: 'verify', label: '검증', en: 'Verify', href: '#view/verify/scorecard', icon: 'verify', note: '성과·방법·기록', branch: 'verify', desk: 'verify', tab: 'verify',
      children: [
        { label: '전략 성적표', href: '#view/verify/scorecard', leaf: 'verify/scorecard' },
        { label: '보는 법·방법론', href: '#view/verify/guide', leaf: 'verify/guide' },
        { label: '개인 예측 기록', href: '#view/verify/league', leaf: 'verify/league' },
        { label: '연결 데이터 예시', href: '#view/verify/combo', leaf: 'verify/combo' },
        { label: '큰손 13F 보유', href: '#view/verify/battle', leaf: 'verify/battle' }
      ] },
    { key: 'my', label: '내 보드', en: 'My board', href: '#view/my/watch', icon: 'my', note: '관심종목·보유·계획', branch: 'my', desk: 'board', tab: 'board',
      children: [
        { label: '관심종목·계획', href: '#view/my/watch', leaf: 'my/watch' },
        { label: '내 보유 평가', href: '#portfolio' }
      ] }
  ];

  /* 모바일 하단 탭은 5개(리서치는 오늘·서랍에서). */
  const TABS = ['today', 'market', 'stocks', 'verify', 'my'];

  /* 공통 머리글(site-chrome)의 정적 메뉴 — 15개 HTML에 같은 순서·주소로 들어간다.
   * site-chrome.js는 이 목록으로 화면을 다시 그리지 않고(HTML이 원본), tests/site-chrome.cjs 가
   * 페이지마다 이 목록과 같은지 검사한다. 목록을 바꿀 때는 HTML도 함께 바꿔야 한다. */
  const CHROME = [
    { key: 'today', label: '오늘', path: 'index.html' },
    { key: 'market', label: '시장', path: 'market-summary.html' },
    { key: 'stocks', label: '종목', path: 'market-detail.html#view/explore/picks' },
    { key: 'research', label: '리서치', path: 'reports/index.html' },
    { key: 'verify', label: '검증', path: 'market-detail.html#view/verify/scorecard' },
    { key: 'my', label: '내 보드', path: 'market-detail.html#view/my/watch' }
  ];

  const byKey = (key) => MENU.find((m) => m.key === key) || null;
  const tabs = () => TABS.map(byKey).filter(Boolean);

  /* 본문 화면 이름(data-site-view) 하나로 지금 메뉴를 고른다. */
  const activeKey = (view) => {
    const v = typeof view === 'string' ? view : (document.body && document.body.dataset.siteView) || 'home';
    if (v === 'verify/content') return 'research';
    if (v.startsWith('market')) return 'market';
    if (v.startsWith('explore')) return 'stocks';
    if (v.startsWith('verify')) return 'verify';
    if (v.startsWith('my')) return 'my';
    return 'today';
  };

  /* ── 3) 숫자 표기 ─────────────────────────────────────── */
  const NUMBER = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });
  const sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '');
  /* 소수 자리를 채우지 않는 수치(−는 U+2212) */
  const num = (v) => typeof v === 'number' && Number.isFinite(v) ? NUMBER.format(v).replace(/^-/, '−') : '—';
  const fixed = (v, d) => Number.isFinite(v) ? v.toFixed(d) : '—';
  /* 소수 자리를 채우는 수치(단위 없는 값) */
  const fmt = (v, d) => !Number.isFinite(v) ? '—'
    : Number(v).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const pc = (v, d) => !Number.isFinite(v) ? '—' : sg(v) + Math.abs(v).toFixed(d === undefined ? 2 : d) + '%';
  const pp = (v, d) => !Number.isFinite(v) ? '—' : sg(v) + Math.abs(v).toFixed(d === undefined ? 2 : d) + '%p';
  const signed = (v) => typeof v === 'number' && Number.isFinite(v) ? (v > 0 ? '+' : '') + num(v) : '—';
  /* 주가·수량처럼 소수점 없는 값. 0·미확인은 —(0으로 채우지 않는다) */
  const price = (v) => Number.isFinite(Number(v)) && Number(v) !== 0 ? Math.round(Number(v)).toLocaleString('en-US') : '—';
  const eok = (v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
    const a = Math.abs(Math.round(v)), jo = Math.floor(a / 10000), rest = a % 10000;
    return sg(v) + (jo ? jo + '조' + (rest ? ' ' + NUMBER.format(rest) + '억' : '') : NUMBER.format(rest) + '억');
  };
  const usdEok = (v) => typeof v === 'number' && Number.isFinite(v)
    ? sg(v) + NUMBER.format(Math.round(Math.abs(v) * 10)) + '억 달러' : '—';
  const ratio = (hit, total) => typeof hit === 'number' && typeof total === 'number' && total > 0
    ? num(hit) + '/' + num(total) + ' (' + Math.round(hit / total * 100) + '%)' : '—';
  const col = (v) => v > 0 ? 'var(--up)' : v < 0 ? 'var(--dn)' : 'var(--i2)';
  const tone = (v) => v > 0 ? 'up' : v < 0 ? 'down' : '';
  const two = (x) => String(x).padStart(2, '0');
  const rel = (t) => {
    t = Math.max(0, t);
    const d = Math.floor(t / 86400), h = Math.floor(t % 86400 / 3600), m = Math.floor(t % 3600 / 60);
    return d ? d + '일 ' + h + '시간' : h ? h + '시간 ' + m + '분' : m + '분';
  };
  const hms = (t) => {
    t = Math.max(0, t);
    return [Math.floor(t / 3600), Math.floor(t % 3600 / 60), t % 60].map(two).join(':');
  };
  const seg = (on) => ({ bg: on ? 'var(--sel)' : 'transparent', col: on ? 'var(--onsel)' : 'var(--i2)' });
  const helpers = () => ({ sg, num, fixed, fmt, pc, pp, signed, price, eok, usdEok, ratio, col, tone, rel, hms, seg, IC: ICONS });

  /* ── 4) 신호 배지 ─────────────────────────────────────── */
  /* 관찰 종목 신호(data/core.json scorecard.picks) — 채점된 건수와 비교 기준을 함께 돌려준다.
   * 값이 없거나 채점 0건이면 on:false 로 배지를 만들지 않는다. */
  function pickBadge(picks) {
    if (!picks || typeof picks !== 'object') return { on: false };
    const n = Number(picks.n), graded = Number(picks.graded), hit = Number(picks.hit);
    if (!Number.isFinite(graded) || graded <= 0 || !Number.isFinite(hit) || hit < 0 || hit > graded) return { on: false };
    const rate = Math.round(hit / graded * 100);
    const avg = Number(picks.avg), bench = Number(picks.bench);
    const parts = ['적중 ' + hit + '/' + graded + ' (' + rate + '%)'];
    if (Number.isFinite(avg)) parts.push('평균 ' + pc(avg));
    if (Number.isFinite(avg) && Number.isFinite(bench)) parts.push('코스피 ' + pc(bench) + ' · 초과 ' + pp(avg - bench));
    const basis = [picks.period ? picks.period + ' 기준' : '', Number.isFinite(n) ? n + '건' : ''].filter(Boolean).join(' · ');
    return {
      on: true, rate, text: parts.join(' · '), short: parts[0], basis,
      title: '최근 채점된 관찰 종목 신호 · ' + parts.join(' · ') + (basis ? ' · ' + basis : '') +
        ' · 방향 = 익일 종가 부호 기준'
    };
  }

  /* 섹터 순환매 2단계 — 확정(연속·주도 흐름 또는 강한 당일 신호) / 관찰(초기 유입).
   * data/core.json sectors.inflow 의 실제 필드(state·score·breadth·value_eok)만 쓴다. */
  const SECTOR_CONFIRM_SCORE = 90;
  const SECTOR_CONFIRM_BREADTH = 60;
  const SECTOR_CONFIRM_EOK = 1000;
  function sectorTier(sector) {
    if (!sector || typeof sector !== 'object') return null;
    const state = String(sector.state || sector.st || '');
    const score = Number(sector.score), breadth = Number(sector.breadth ?? sector.br), value = Number(sector.valueEok ?? sector.value_eok);
    const streak = /(\d+)\s*일차/.exec(state);
    const sustained = /지속|주도/.test(state) || (streak && Number(streak[1]) >= 2);
    const strong = Number.isFinite(score) && score >= SECTOR_CONFIRM_SCORE &&
      Number.isFinite(breadth) && breadth >= SECTOR_CONFIRM_BREADTH &&
      Number.isFinite(value) && value >= SECTOR_CONFIRM_EOK;
    const confirmed = Boolean(sustained || strong);
    let why;
    if (sustained) why = state ? '연속 흐름(' + state + ')' : '연속 흐름';
    else if (strong) why = '점수 ' + score + ' · 상승 비율 ' + breadth + '% · 거래대금 ' + Math.round(value) + '억';
    else why = [Number.isFinite(score) ? '점수 ' + score : '', Number.isFinite(value) ? Math.round(value) + '억' : ''].filter(Boolean).join(' · ') || '초기 유입';
    return { key: confirmed ? 'confirmed' : 'watch', label: confirmed ? '확정' : '관찰', why,
      bg: confirmed ? 'var(--ink)' : 'var(--wl)', fg: confirmed ? 'var(--onsel)' : 'var(--i2)',
      bd: confirmed ? 'var(--ink)' : 'var(--ln)' };
  }
  function sectorTiers(list) {
    const rows = Array.isArray(list) ? list : [];
    let confirmed = 0, watch = 0;
    rows.forEach((s) => { const t = sectorTier(s); if (t) (t.key === 'confirmed' ? confirmed++ : watch++); });
    return { confirmed, watch, line: rows.length ? '확정 ' + confirmed + ' · 관찰 ' + watch : '' };
  }

  window.SiteIcons = ICONS;
  window.SiteNav = { MENU, TABS, CHROME, ICONS, byKey, tabs, activeKey };
  window.SiteFmt = { number: NUMBER, sg, num, fixed, fmt, pc, pp, signed, price, eok, usdEok, ratio, col, tone, rel, hms, seg, helpers };
  window.SiteSignal = { pickBadge, sectorTier, sectorTiers };
})();
