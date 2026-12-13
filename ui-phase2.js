/* 시장 레이더 UI·UX 2단계(중간·낮음 #8~#24) — 2026-12-12
 *
 * 1단계(ui-phase1.js)와 같은 방식: 값을 새로 계산하지 않고, 이미 있는 DOM·공개 자료를
 * 한 자리로 모으고 표기만 맞춘다.
 *
 *  #14 한국어 기본 — locale.js 기본값을 ko로(《locale.js》에서 처리), 영어 소제목은 한국어로.
 *  #15 성적표 — 큰 글씨로 튀던 '건수(7/10건)'를 본문 글씨로, 계산 방법은 '계산 방법 보기'로 접기.
 *  #13 옛 해시 링크 — #scorecard·#global·#top5 … 를 #view/… 새 주소로 바꾼다.
 *  #23 모바일 햄버거 크기 균형, #17 헤더 장식(BETA·앱설치·도움말) 정리(HTML에서 처리).
 *  #18 「?」는 섹션당 하나(section-help.js에서 처리), 여기서는 중복 라벨만 확인.
 *  #8 반복 정보 — 접힌 '지수 4종 · 매크로 방향 점수' 줄에서 롱숏을 다시 적지 않는다.
 */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  };

  /* 옛 섹션 해시 → 새 화면 주소(#view/…) 한 목록 */
  const ROUTES = {
    '#home': '#view/home',
    '#top5': '#view/explore/picks',
    '#picks': '#view/explore/picks',
    '#explore': '#view/explore/picks',
    '#scorecard': '#view/verify/scorecard',
    '#global': '#view/market/global',
    '#global-link': '#view/market/global',
    '#calendar': '#view/market/calendar',
    '#sectors': '#view/market/sectors',
    '#flow': '#view/explore/flow',
    '#etf': '#view/explore/etf',
    '#themes': '#view/explore/themes',
    '#content': '#view/verify/content',
    '#guide': '#view/verify/guide',
    '#watch': '#view/my/watch',
    '#market': '#view/market/global',
    '#my': '#view/my/watch'
  };

  function unifyHashLinks() {
    $$('a[href^="#"]').forEach((a) => {
      const href = a.getAttribute('href');
      const next = ROUTES[href];
      if (next) a.setAttribute('href', next);
    });
  }

  /* #15 성적표: 결과 숫자를 먼저, 계산 방법은 접어서 뒤로 */
  function foldScoreMethod() {
    const baseline = $('#scorecard .baseline');
    if (!baseline || baseline.dataset.folded === '1') return;
    const body = baseline.closest('.l2-body') || baseline.parentElement;
    const det = el('details', 'calc-details');
    const sum = el('summary');
    sum.append(el('span', '', '계산 방법 보기'),
      el('em', '', '방향 적중 = 익일 종가 부호 · 가상 체결 = 경로(손절가 터치 시 실패)'));
    det.append(sum);
    baseline.dataset.folded = '1';
    baseline.replaceWith(det);
    det.append(baseline);
    /* 결과(타일·표) 뒤로 옮긴다 */
    const grid = body.querySelector('.sc-grid');
    const table = body.querySelector('.sc-tbl, table');
    const anchor = table || grid;
    if (anchor && anchor.parentElement === body) {
      if (table && grid && table.closest('details')) table.closest('details').after(det);
      else anchor.after(det);
    } else body.append(det);
  }

  /* #8 접힌 '지수 4종 · 매크로 방향 점수' 요약 줄은 그 접힘에서만 볼 수 있는 값으로 */
  function trimFoldSummary() {
    const line = $('[data-l2="top"]');
    if (!line || line.dataset.trimmed === '1') return;
    const us = $$('#top .refs-card .ref-list li');
    if (!us.length) return;
    const text = us.map((li) => {
      const label = $('.ref-label', li)?.textContent?.trim() || '';
      const chg = $('.chg', li)?.textContent?.trim() || '';
      return label + ' ' + chg;
    }).filter(Boolean).slice(0, 2).join(' · ');
    if (!text) return;
    line.dataset.trimmed = '1';
    line.textContent = '미국 참고 ' + text + ' (12/02 종가)';
  }

  /* #22 남은 시간은 v3-desk.js가 1분 단위로 그린다 — 예전 초 표기가 남아 있으면 한 번 더 지운다 */
  function normalizeCountdown() {
    $$('.td-countdown').forEach((c) => {
      if (/초 남음/.test(c.textContent || '')) c.textContent = c.textContent.replace(/\s*\d+초 남음/, ' 남음');
    });
  }

  /* #11 테마 바꾸는 곳은 설정 시트 하나로. 예전 테마 스위치가 남아 있으면 숨긴다. */
  function oneThemeSwitch() {
    $$('.v3-desk-controls, #tradeDesk .v3-theme-switch[role="group"][aria-label*="테마"]').forEach((n) => {
      if (/테마/.test(n.getAttribute('aria-label') || '')) n.hidden = true;
    });
  }

  /* #17/#23 헤더 장식: 남아 있는 BETA·설치 버튼·도움말은 서랍으로만 */
  function tidyHeader() {
    $$('.topbar .beta, .topbar .install-btn, .topbar .helpbtn').forEach((n) => n.remove());
  }

  /* #19 섹션 제목 아이콘: 이모지(🏆·🌍·🧲·⭐)와 선 아이콘이 섞여 있던 것을 메뉴와 같은 선 아이콘으로 통일 */
  const SICO_BY_CHAR = { '🏆': 'verify', '📊': 'verify', '🌍': 'market', '🌏': 'market', '🌎': 'market', '🧲': 'stocks', '⭐': 'my', '📈': 'today', '📉': 'today' };
  function svgIcon(key) {
    /* 아이콘 한 벌도 site-shared.js(window.SiteNav) 한 곳에서 읽는다. */
    const paths = (window.SiteNav && window.SiteNav.ICONS) || (window.SiteMenu && window.SiteMenu.ICONS);
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', (paths && paths[key]) || (paths && paths.today) || 'M4 12h16');
    s.append(p);
    return s;
  }
  function unifySectionIcons() {
    $$('.sico').forEach((box) => {
      if (box.querySelector('svg')) return;
      const key = SICO_BY_CHAR[(box.textContent || '').trim()];
      if (!key) return;
      box.replaceChildren(svgIcon(key));
      box.setAttribute('aria-hidden', 'true');
    });
  }

  function run() {
    tidyHeader();
    unifySectionIcons();
    unifyHashLinks();
    foldScoreMethod();
    trimFoldSummary();
    normalizeCountdown();
    oneThemeSwitch();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();

  /* 화면 전환·상세 렌더 뒤에도 같은 규칙을 다시 적용한다. */
  const reapply = () => {
    unifyHashLinks();
    foldScoreMethod();
    normalizeCountdown();
  };
  window.addEventListener('hashchange', () => setTimeout(reapply, 80));
  const detail = $('#detailRoot');
  if (detail) {
    let t = null;
    new MutationObserver(() => { clearTimeout(t); t = setTimeout(reapply, 120); })
      .observe(detail, { childList: true, subtree: true });
  }
})();
