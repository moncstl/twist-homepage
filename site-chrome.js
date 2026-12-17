/* 세상을비틀다 · 공개 페이지 공통 머리글 동작 (2026-12-10, hp-common-header)
 *
 * 1) 전역 기준 시각 — data/search.json 의 as_of 한 값. 모든 페이지가 같은 파일을 읽으므로 값이 갈릴 수 없다.
 *    (한국장·미국장 세션은 data/home-market-snapshot.json 에서 읽어 title 로만 덧붙인다.)
 * 2) 통합 검색 — data/search.json 의 종목 색인(이름·코드·초성)을 그때 불러와 찾고 종목 상세로 보낸다.
 *    페이지마다 다른 색인을 만들지 않는다.
 */
(() => {
  'use strict';

  /* @private-only:start */
  /* ── 0) 개발 노트(개인용 전용) 링크 ─────────────────────────
   * 개인용 빌드(data-build="private")가 아니면 data-private-only 링크와 그 구분자(·)를 지운다.
   * 공개(상업용) 빌드는 빌드 단계에서 이미 지워지므로 이 코드는 루트·미리보기용 안전장치다. */
  if (document.documentElement.dataset.build !== 'private') {
    document.querySelectorAll('a[data-private-only]').forEach((a) => {
      const prev = a.previousSibling, next = a.nextSibling;
      const sep = /^\s*[·|]\s*$/;
      if (prev && prev.nodeType === 3 && sep.test(prev.textContent)) prev.remove();
      else if (next && next.nodeType === 3 && sep.test(next.textContent)) next.remove();
      a.remove();
    });
  }
  /* @private-only:end */

  const header = document.querySelector('.site-chrome, [data-sc-sidebar]');
  if (!header) return;

  const root = header.dataset.scRoot || '';
  const url = (path) => new URL(root + path, document.baseURI).href;

  // Dedicated pages keep their own header/search and share one site-wide side menu.
  if (!document.querySelector('.sidenav')) {
    const groups = [
      ['홈', [['오늘 상황판', 'index.html']]],
      ['시장', [['글로벌 릴레이·유동성', 'market-detail.html#view/market/global'], ['경제 일정(2주)', 'market-detail.html#view/market/calendar'], ['업종 자금이동', 'market-detail.html#view/market/sectors'], ['업종 히트맵', 'heatmap.html'], ['공시·공식 뉴스', 'market-detail.html#view/market/sources']]],
      ['종목 탐색', [['관찰 구간 TOP 5', 'market-detail.html#view/explore/picks'], ['기업 관계도(수주·공시)', 'relations.html'], ['수급·공매도', 'market-detail.html#view/explore/flow'], ['ETF 2안', 'market-detail.html#view/explore/etf'], ['테마 레이더', 'market-detail.html#view/explore/themes'], ['ETF 일일 원장', 'market-detail.html#view/explore/etf-lab']]],
      ['리서치', [['우리 리포트', 'reports/index.html'], ['시황 브리핑', 'market-briefing.html'], ['그림 용어집', 'glossary/index.html'], ['돈의 궤도', 'orbit.html']]],
      ['검증', [['전략 성적표', 'market-detail.html#view/verify/scorecard'], ['영상 허브', 'market-detail.html#view/verify/content'], ['보는 법·방법론', 'market-detail.html#view/verify/guide'], ['연결 데이터 예시', 'market-detail.html#view/verify/combo'], ['큰손 13F 보유', 'market-detail.html#view/verify/battle'], ['개인 예측 기록', 'market-detail.html#view/verify/league']]],
      ['내 보드', [['관심종목·계획', 'market-detail.html#view/my/watch']]],
    ];
    const currentPath = location.pathname.replace(/\/index\.html$/, '/');
    const reportsPath = new URL(url('reports/')).pathname;
    const isCurrent = (path) => {
      if (path === 'reports/index.html') return currentPath.startsWith(reportsPath);
      const target = new URL(url(path));
      return !target.hash && currentPath === target.pathname.replace(/\/index\.html$/, '/');
    };
    const layout = document.createElement('details');
    layout.className = 'sc-site-side';
    const label = document.createElement('summary');
    label.textContent = '시장 레이더 메뉴';
    layout.append(label);
    const nav = document.createElement('nav');
    nav.setAttribute('aria-label', '시장 레이더 전체 메뉴');
    groups.forEach(([title, links], index) => {
      const group = document.createElement('details');
      const summary = document.createElement('summary');
      const number = document.createElement('span');
      number.className = 'sc-side-number';
      number.setAttribute('aria-hidden', 'true');
      number.textContent = String(index+1).padStart(2,'0');
      const titleEl = document.createElement('strong');
      titleEl.textContent = title;
      summary.append(number,titleEl);
      group.open = links.some(([, path]) => isCurrent(path));
      group.append(summary);
      const ul = document.createElement('ul');
      links.forEach(([name, path]) => {
        const item = document.createElement('li');
        const a = document.createElement('a');
        a.textContent = name;
        a.href = url(path);
        if (isCurrent(path)) a.setAttribute('aria-current', 'page');
        item.append(a);
        ul.append(item);
      });
      group.append(ul);
      nav.append(group);
    });
    layout.append(nav);
    const wide = window.matchMedia('(min-width: 1120px)');
    const fit = () => { layout.open = wide.matches; };
    fit();
    wide.addEventListener('change', fit);
    document.body.classList.add('sc-with-side');
    header.after(layout);
  }

  /* ── 1) 전역 기준 시각 ─────────────────────────────────── */
  const dateEl = header.querySelector('[data-sc-date]');
  const basisEl = header.querySelector('.sc-basis');
  const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];

  function dayLabel(value) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof value === 'string' ? value : '');
    if (!m) return null;
    const time = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const date = new Date(time);
    if (Number.isNaN(time) || date.getUTCDate() !== Number(m[3])) return null;
    return m[1] + '-' + m[2] + '-' + m[3] + '(' + WEEKDAY[date.getUTCDay()] + ')';
  }

  const getJSON = (path) =>
    fetch(url(path), { cache: 'no-store', credentials: 'omit', redirect: 'error' })
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);

  (async () => {
    const [index, snapshot] = await Promise.all([
      getJSON('data/search.json'),
      getJSON('data/home-market-snapshot.json'),
    ]);
    const label = dayLabel(index && index.as_of);
    if (dateEl) dateEl.textContent = label || '확인 불가';
    if (!basisEl) return;
    if (!label) {
      basisEl.title = '데이터 기준일을 불러오지 못했습니다.';
      return;
    }
    const parts = ['데이터 기준일 ' + label];
    const kr = dayLabel(snapshot && snapshot.kr_session);
    const us = dayLabel(snapshot && snapshot.us_reference_session);
    if (kr) parts.push('한국장 ' + kr.slice(0, 10) + ' 마감');
    if (us) parts.push('미국장 참고 ' + us.slice(0, 10));
    basisEl.title = parts.join(' · ');
  })();

  /* ── 2) 통합 검색 ─────────────────────────────────────── */
  const button = header.querySelector('.sc-search-btn');
  const panel = header.querySelector('.sc-panel');
  const input = header.querySelector('.sc-input');
  const statusEl = header.querySelector('[data-sc-status]');
  const listEl = header.querySelector('[data-sc-results]');

  if (!button || !panel || !input || !listEl) return;

  const CHOSEONG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  let entries = null;
  let loading = null;
  let matches = [];

  const norm = (value) => String(value || '').toLowerCase().replace(/\s+/g, '');
  const toChoseong = (value) =>
    Array.from(value).map((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0xac00 && code <= 0xd7a3 ? CHOSEONG[Math.floor((code - 0xac00) / 588)] : ch;
    }).join('');

  function loadIndex() {
    if (entries) return Promise.resolve(entries);
    if (loading) return loading;
    loading = getJSON('data/search.json').then((data) => {
      entries = Array.isArray(data && data.search_index) ? data.search_index : [];
      return entries;
    });
    return loading;
  }

  function render(query) {
    const q = norm(query);
    listEl.textContent = '';
    matches = [];
    if (!q) {
      statusEl.textContent = '종목명·종목코드·초성으로 찾습니다. 예: 삼성전자, 005930, ㅅㅅㅈㅈ';
      return;
    }
    if (!entries) {
      statusEl.textContent = '색인을 불러오는 중…';
      return;
    }
    const cho = toChoseong(q);
    matches = entries.filter((row) => {
      const name = norm(row.n);
      const code = norm(row.t);
      const hs = norm(row.hs);
      return name.includes(q) || code.startsWith(q) || hs.includes(q) || (cho !== q && hs.includes(cho));
    });
    statusEl.textContent = matches.length
      ? matches.length + '건 · 위에서부터 8건을 보여줍니다.'
      : '찾는 종목이 없습니다. 종목명·종목코드·초성으로 다시 찾아보세요.';
    matches.slice(0, 8).forEach((row) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      const kind = row.m === 'ETF' ? 'etf' : 'stock';
      a.href = url('market-detail.html#detail/' + kind + '/' + encodeURIComponent(row.t));
      const name = document.createElement('span');
      name.textContent = row.n;
      const code = document.createElement('span');
      code.className = 'sc-code';
      code.textContent = row.t;
      const market = document.createElement('span');
      market.className = 'sc-market';
      market.textContent = row.m || '';
      a.append(name, code, market);
      li.append(a);
      listEl.append(li);
    });
  }

  function open() {
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    input.focus();
    loadIndex().then(() => render(input.value));
  }

  function close(refocus) {
    if (panel.hidden) return;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (refocus) button.focus();
  }

  button.addEventListener('click', () => (panel.hidden ? open() : close(true)));
  input.addEventListener('input', () => render(input.value));
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const first = listEl.querySelector('a');
      if (first) location.href = first.href;
    }
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    }
  });
  document.addEventListener('click', (event) => {
    if (!panel.hidden && !header.contains(event.target)) close(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
    const active = document.activeElement;
    const typing = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable);
    if (typing) return;
    event.preventDefault();
    open();
  });
})();
