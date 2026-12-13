/* 시장 레이더 UI·UX 1단계(높음 #1~#7) — 2026-12-12
 *
 * 이 파일은 화면을 새로 그리지 않고, 이미 있는 공개 자료(#site-data)와 기존 DOM을
 * 한 목록·한 자리로 모은다. 값은 새로 계산하지 않는다(원본 컴포넌트 참조).
 *
 *  #1 첫 화면 정리 — 헤드라인을 헤더 바로 아래로, 언어·테마·촘촘은 설정(⚙)으로,
 *     데이터 안내문은 한 줄 배지로.
 *  #2 메뉴 단일 정의 — 상단·서랍·하단 탭·푸터가 MENU 하나를 읽는다. 활성 표시 1개.
 *  #4 기준일 배지 — 카드 우상단 같은 자리, 3거래일 이상 지나면 주황 "N일 전".
 *  #5 하위 화면 4겹 정리 — 반복 안내 상자는 본문 끝 1회, 데이터 대조는 '데이터 기준' 안으로.
 *  #6 모바일 홈 — 숨기지 않고 "요약 1줄 + 펼치기", 상세 카드 순서 교정.
 *  #7 빈 값 — 지수 흐름 대체 그림, 사유·마지막 값, 빈 열 숨김.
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
  let D = null;
  try { D = JSON.parse($('#site-data')?.textContent || 'null'); } catch (_) { D = null; }
  const MARKET_DATE = (D && D.meta && D.meta.market_date) || null;

  /* ── 날짜·거래일 도우미 ─────────────────────────────── */
  const parseDay = (v) => {
    if (typeof v !== 'string') return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    if (!m) return null;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(t);
    return d.getUTCDate() === +m[3] ? d : null;
  };
  const md = (v) => {
    const d = parseDay(v);
    return d ? (d.getUTCMonth() + 1) + '/' + d.getUTCDate() : null;
  };
  /* 거래일(월~금) 기준 차이. 주말·휴장은 구분하지 않는다(달력일 아님). */
  const tradingDaysBetween = (from, to) => {
    const a = parseDay(from), b = parseDay(to);
    if (!a || !b) return null;
    let cur = new Date(a.getTime()), n = 0, guard = 0;
    while (cur < b && guard++ < 400) {
      cur.setUTCDate(cur.getUTCDate() + 1);
      const day = cur.getUTCDay();
      if (day !== 0 && day !== 6) n += 1;
    }
    return n;
  };

  /* ── 1) 메뉴 단일 정의 ──────────────────────────────── */
  const ICONS = {
    today: 'M3 17.5 8.5 11l4 4L21 6M21 10.5V6h-4.5',
    market: 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    stocks: 'M12 3.2a8.8 8.8 0 1 1 0 17.6a8.8 8.8 0 1 1 0-17.6M12 7.6a4.4 4.4 0 1 1 0 8.8a4.4 4.4 0 1 1 0-8.8M12 11.2v1.6',
    research: 'M6.5 3.5h7l4.5 4.5v12.5h-11.5zM13.5 3.5v4.5H18M9.5 12.5h5.5M9.5 16h5.5',
    verify: 'M3 3v18h18M7 16v-4m5 4V8m5 8V5',
    my: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z'
  };
  const MENU = [
    { key: 'today', label: '오늘', en: 'Today', href: '#view/home', icon: 'today', note: '시장 한눈에', branch: 'home',
      children: [
        { label: '오늘 상황판', href: '#view/home', leaf: 'home' },
        { label: '시장 요약', href: 'market-summary.html' }
      ] },
    { key: 'market', label: '시장', en: 'Market', href: '#view/market/global', icon: 'market', note: '지수·일정·업종', branch: 'market',
      children: [
        { label: '글로벌 릴레이·유동성', href: '#view/market/global', leaf: 'market/global' },
        { label: '경제 일정(2주)', href: '#view/market/calendar', leaf: 'market/calendar' },
        { label: '업종 자금이동', href: '#view/market/sectors', leaf: 'market/sectors' },
        { label: '공시·공식 뉴스', href: '#view/market/sources', leaf: 'market/sources' }
      ] },
    { key: 'stocks', label: '종목', en: 'Stocks', href: '#view/explore/picks', icon: 'stocks', note: '종목·수급·ETF·테마', branch: 'explore',
      children: [
        { label: '관찰 구간 TOP 5', href: '#view/explore/picks', leaf: 'explore/picks' },
        { label: '수급·공매도', href: '#view/explore/flow', leaf: 'explore/flow' },
        { label: 'ETF 2안', href: '#view/explore/etf', leaf: 'explore/etf' },
        { label: 'ETF 일일 원장', href: '#view/explore/etf-lab', leaf: 'explore/etf-lab' },
        { label: '테마 레이더', href: '#view/explore/themes', leaf: 'explore/themes' }
      ] },
    { key: 'research', label: '리서치', en: 'Research', href: 'reports/index.html', icon: 'research', note: '리포트·시황·영상', branch: 'research',
      children: [
        { label: '우리 리포트', href: 'reports/index.html' },
        { label: '시황 브리핑', href: 'market-briefing.html' },
        { label: '그림 용어집', href: 'glossary/index.html' },
        { label: '영상 허브', href: '#view/verify/content', leaf: 'verify/content' }
      ] },
    { key: 'verify', label: '검증', en: 'Verify', href: '#view/verify/scorecard', icon: 'verify', note: '성과·방법·기록', branch: 'verify',
      children: [
        { label: '전략 성적표', href: '#view/verify/scorecard', leaf: 'verify/scorecard' },
        { label: '보는 법·방법론', href: '#view/verify/guide', leaf: 'verify/guide' },
        { label: '개인 예측 기록', href: '#view/verify/league', leaf: 'verify/league' },
        { label: '연결 데이터 예시', href: '#view/verify/combo', leaf: 'verify/combo' },
        { label: '기관 비교 예시', href: '#view/verify/battle', leaf: 'verify/battle' }
      ] },
    { key: 'my', label: '내 보드', en: 'My board', href: '#view/my/watch', icon: 'my', note: '관심종목·보유·계획', branch: 'my',
      children: [
        { label: '관심종목·계획', href: '#view/my/watch', leaf: 'my/watch' },
        { label: '내 보유 평가', href: '#portfolio' }
      ] }
  ];
  /* 모바일 하단 탭은 5개(리서치는 오늘·서랍에서). */
  const TABS = ['today', 'market', 'stocks', 'verify', 'my'];

  const activeKey = () => {
    const view = document.body.dataset.siteView || 'home';
    if (view === 'verify/content') return 'research';
    if (view.startsWith('market')) return 'market';
    if (view.startsWith('explore')) return 'stocks';
    if (view.startsWith('verify')) return 'verify';
    if (view.startsWith('my')) return 'my';
    return 'today';
  };

  const svgIcon = (key) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', ICONS[key] || ICONS.today);
    s.append(p);
    return s;
  };

  function buildTopNav() {
    const header = $('.topbar');
    const brand = header && $('.brand', header);
    if (!header || !brand) return;
    let nav = $('.td-top-nav', header);
    if (!nav) {
      nav = el('nav', 'td-top-nav');
      nav.setAttribute('aria-label', '주요 메뉴');
      brand.after(nav);
    }
    nav.replaceChildren();
    MENU.forEach((m) => {
      const a = el('a', '', m.label);
      a.href = m.href;
      a.dataset.menuKey = m.key;
      a.dataset.menuHref = m.href;
      nav.append(a);
    });
  }

  function buildDrawer() {
    const host = $('.side-nav');
    if (!host) return;
    const list = el('ul', 'tree');
    MENU.forEach((m, i) => {
      const li = el('li', 'tree-branch');
      li.dataset.branch = m.branch;
      const row = el('div', 'tree-row');
      const toggle = el('button', 'tree-toggle');
      toggle.type = 'button';
      toggle.setAttribute('aria-controls', 'tnav-' + m.branch);
      toggle.setAttribute('aria-expanded', 'false');
      toggle.append(el('span', 'tree-number', String(i + 1).padStart(2, '0')));
      const ptxt = el('span', 'tree-parent-text');
      ptxt.append(el('strong', '', m.label), el('small', '', m.note));
      toggle.append(ptxt, el('span', 'tree-chevron'));
      row.append(toggle);
      const sub = el('ul', 'tree-sub');
      sub.id = 'tnav-' + m.branch;
      sub.hidden = true;
      m.children.forEach((c) => {
        const cli = el('li');
        const a = el('a', 'tree-leaf', c.label);
        a.href = c.href;
        if (c.leaf) a.dataset.leaf = c.leaf;
        cli.append(a);
        sub.append(cli);
      });
      li.append(row, sub);
      list.append(li);
      toggle.addEventListener('click', () => {
        const on = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(on));
        sub.hidden = !on;
      });
    });
    host.replaceChildren(list);
  }

  function buildTabbar() {
    const bar = $('.tabbar');
    if (!bar) return;
    bar.replaceChildren();
    MENU.filter((m) => TABS.includes(m.key)).forEach((m) => {
      const a = el('a', 'tb');
      a.href = m.href;
      a.dataset.menuKey = m.key;
      a.dataset.menuHref = m.href;
      const ico = el('span');
      ico.append(svgIcon(m.icon));
      const ko = el('span', '', m.label);
      ko.setAttribute('lang', 'ko');
      const en = el('span', '', m.en);
      en.setAttribute('lang', 'en');
      a.append(ico, ko, en);
      if (m.key === 'my') {
        const badge = el('em', 'tab-badge', '0');
        badge.id = 'watchBadge';
        badge.hidden = true;
        a.append(badge);
      }
      bar.append(a);
    });
  }

  function buildFooter() {
    const col = $$('.foot-col').find((c) => /바로가기/.test($('h4', c)?.textContent || ''));
    if (!col) return;
    const box = el('div', 'foot-menu');
    MENU.forEach((m) => {
      const a = el('a', '', m.label + ' — ' + m.note);
      a.href = m.href;
      box.append(a);
    });
    const guide = el('a', '', '데이터 출처와 공개 범위');
    guide.href = 'source-guide.html';
    box.append(guide);
    col.replaceChildren($('h4', col) || el('h4', '', '바로가기'), box);
  }

  /* '전체 메뉴'(설정 시트)도 같은 한 목록을 읽는다. */
  function buildAllGrid() {
    const grid = $('#tplAll .all-grid');
    if (!grid) return;
    grid.replaceChildren();
    MENU.forEach((m) => {
      m.children.forEach((c) => {
        const a = el('a');
        a.href = c.href;
        a.append(el('small', '', m.label), document.createTextNode(c.label));
        grid.append(a);
      });
    });
    const search = el('a');
    search.href = '#top';
    search.dataset.openSearch = '1';
    search.append(el('b', '', '통합 검색'), el('span', '', '종목·섹터·이벤트'));
    grid.append(search);
  }

  function applyMenuState() {
    const key = activeKey();
    const view = document.body.dataset.siteView || 'home';
    $$('.td-top-nav a, .tabbar .tb').forEach((a) => {
      const on = a.dataset.menuKey === key;
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    $$('.sidenav .tree-branch').forEach((b) => {
      const m = MENU.find((x) => x.branch === b.dataset.branch);
      b.classList.toggle('active-branch', !!m && m.key === key);
      const t = $('.tree-toggle', b);
      if (t && m) {
        const open = m.key === key;
        t.setAttribute('aria-expanded', String(open));
        const sub = b.querySelector('.tree-sub');
        if (sub) sub.hidden = !open;
      }
      $$('.tree-leaf', b).forEach((a) => {
        if (a.dataset.leaf === view) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
    });
  }

  /* ── 2) 첫 화면 정리 ───────────────────────────────── */
  function tidyHero() {
    const hero = $('#top');
    if (!hero) return;
    const wrap = $(':scope > .wrap', hero);
    if (wrap) {
      const h1 = $('h1', wrap);
      if (h1 && wrap.firstElementChild !== h1) wrap.prepend(h1);
    }
    $$('.market-landing-nav').forEach((n) => n.remove());

    const notice = $('#domestic-data-notice');
    if (notice && notice.tagName !== 'DETAILS') {
      const det = el('details', 'data-badge');
      det.id = 'domestic-data-notice';
      det.setAttribute('aria-label', notice.getAttribute('aria-label') || '데이터 업데이트 안내');
      const sum = el('summary');
      sum.append(el('span', 'data-badge-line', '지수 12/11 마감 · 전 종목 일봉 12/9'));
      const body = el('div', 'data-badge-body');
      const ko = el('p'); ko.setAttribute('lang', 'ko');
      const en = el('p'); en.setAttribute('lang', 'en');
      $$('strong[lang="ko"], span[lang="ko"]', notice).forEach((n) => ko.append(n.cloneNode(true), ' '));
      $$('strong[lang="en"], span[lang="en"]', notice).forEach((n) => en.append(n.cloneNode(true), ' '));
      body.append(ko, en);
      det.append(sum, body);
      notice.replaceWith(det);
    }
    /* 배지 한 줄: 지수 기준일만 데이터에서 다시 읽고, 전 종목 일봉 기준은 원문을 따른다. */
    const line = $('#domestic-data-notice .data-badge-line');
    if (line && D) {
      const idx = D.market?.cards?.find((c) => c.key === 'KOSPI');
      const idxDate = md(idx?.as_of || MARKET_DATE);
      if (idxDate) {
        const tail = (line.textContent.split('·')[1] || '').trim();
        line.textContent = '지수 ' + idxDate + ' 마감' + (tail ? ' · ' + tail : '');
      }
    }

    /* 언어 줄은 설정 시트로 옮기고 첫 화면에서는 뺀다 */
    const locale = $('.locale-bar');
    if (locale) locale.remove();

    /* 테마·촘촘 보기 줄도 설정으로 — 화면에는 남기지 않는다 */
    $$('#top .v3-desk-controls').forEach((n) => n.remove());

    /* 상단 테마 버튼 → 설정(⚙) 버튼 */
    const theme = $('#themeBtn');
    if (theme) {
      const gear = el('button', 'iconbtn');
      gear.type = 'button';
      gear.id = 'settingsTopBtn';
      gear.setAttribute('aria-label', '표시·언어 설정');
      gear.setAttribute('title', '표시·언어 설정');
      gear.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.9 19.3a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 8.9 4.6 1.7 1.7 0 0 0 9.93 3.04V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 8.9a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15Z"/></svg>';
      theme.replaceWith(gear);
      gear.addEventListener('click', () => {
        const side = $('#settingsBtn');
        if (side) side.click();
      });
    }
  }

  /* 설정 시트에 언어·행 간격 행을 붙인다(같은 자리에서 한 번에 바꾼다). */
  function extendSettings() {
    const tpl = $('#tplAll .all-settings');
    if (!tpl) return;
    if (!$('.set-row[data-set-locale-row]', tpl)) {
      const row = el('div', 'set-row');
      row.dataset.setLocaleRow = '1';
      row.append(el('span', '', '언어'));
      const seg = el('div', 'seg');
      [['ko', '한국어'], ['en', 'English']].forEach(([v, label]) => {
        const b = el('button', '', label);
        b.type = 'button';
        b.dataset.setLocale = v;
        seg.append(b);
      });
      row.append(seg);
      tpl.append(row);
    }
    if (!$('.set-row[data-set-density-row]', tpl)) {
      const row = el('div', 'set-row');
      row.dataset.setDensityRow = '1';
      row.append(el('span', '', '행 간격'));
      const seg = el('div', 'seg');
      [['comfy', '기본'], ['compact', '촘촘']].forEach(([v, label]) => {
        const b = el('button', '', label);
        b.type = 'button';
        b.dataset.setDensity = v;
        seg.append(b);
      });
      row.append(seg);
      tpl.append(row);
    }
    const lang = (document.documentElement.lang || 'ko').slice(0, 2) === 'en' ? 'en' : 'ko';
    const density = document.documentElement.dataset.density || 'comfy';
    $$('[data-set-locale]', tpl).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLocale === lang)));
    $$('[data-set-density]', tpl).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setDensity === density)));
  }

  document.addEventListener('click', (ev) => {
    const loc = ev.target.closest && ev.target.closest('[data-set-locale]');
    if (loc) {
      ev.preventDefault();
      if (window.RadarLocale && typeof window.RadarLocale.switchTo === 'function') {
        window.RadarLocale.switchTo(loc.dataset.setLocale);
      } else {
        const url = new URL(location.href);
        url.searchParams.set('lang', loc.dataset.setLocale);
        location.href = url.href;
      }
      return;
    }
    const den = ev.target.closest && ev.target.closest('[data-set-density]');
    if (den) {
      ev.preventDefault();
      const mode = den.dataset.setDensity === 'compact' ? 'compact' : 'comfy';
      document.documentElement.dataset.density = mode;
      const desk = $('#tradeDesk');
      if (desk) desk.dataset.density = mode;
      try { localStorage.setItem('radar.v3.density', mode); } catch (_) {}
      $$('[data-set-density]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setDensity === mode)));
    }
  });

  /* ── 3) 기준일 배지 ────────────────────────────────── */
  const basisOf = () => ({
    'today': D?.longshort?.as_of || MARKET_DATE,
    'mood': D?.longshort?.as_of || MARKET_DATE,
    'risk': D?.whale?.credit?.as_of || D?.internals?.as_of || MARKET_DATE,
    'check': MARKET_DATE,
    'idx': D?.meta?.market_date || MARKET_DATE,
    'flow': D?.flow?.as_of || MARKET_DATE,
    'calendar': D?.meta?.market_date || MARKET_DATE,
    'picks': D?.picks_meta?.as_of || MARKET_DATE,
    'sectors': D?.sectors?.as_of || MARKET_DATE,
    'scorecard': D?.scorecard?.as_of || MARKET_DATE,
    'global': D?.relay?.generated_at || MARKET_DATE,
    'content': MARKET_DATE,
    'sources': D?.meta?.as_of_run || MARKET_DATE,
    'etf': D?.etf?.date || MARKET_DATE,
    'themes': D?.themes?.as_of || MARKET_DATE,
    'watch': null
  });

  function chipFor(dateStr, label) {
    const d = md(dateStr);
    if (!d) return null;
    const days = tradingDaysBetween(dateStr, MARKET_DATE);
    const chip = el('span', 'basis-chip');
    const stale = days != null && days >= 3;
    if (stale) {
      chip.classList.add('stale');
      chip.textContent = days + '일 전';
      chip.title = '기준 ' + d + ' · ' + days + '거래일 전 자료입니다';
    } else {
      chip.textContent = d + ' 기준';
      chip.title = '기준 ' + d + (label ? ' · ' + label : '');
    }
    return chip;
  }

  const SECTION_BASIS = {
    top: 'today', global: 'global', calendar: 'calendar', picks: 'picks', sectors: 'sectors',
    flow: 'flow', scorecard: 'scorecard', content: 'content', watch: 'watch', etf: 'etf',
    themes: 'themes', 'sources-desk': 'sources', guide: 'scorecard'
  };
  /* 홈 12개 패널의 기준일 — 패널 번호로 정해 두면 화면 안의 다른 날짜를 잘못 집지 않는다. */
  const PANEL_BASIS = {
    '01': 'idx', '02': 'today', '03': 'risk', '04': 'flow', '05': 'calendar', '06': 'picks',
    '07': 'sectors', '08': 'scorecard', '09': 'idx', '10': 'global', '11': 'idx', '12': 'sources'
  };

  function dateIn(elNode) {
    const t = elNode.querySelector('time[datetime]');
    if (t) { const d = parseDay(t.getAttribute('datetime')); if (d) return md(t.getAttribute('datetime')); }
    const asof = elNode.querySelector('.asof, [data-asof], [data-l1$="-asof"], .l1-asof, .stat-foot');
    const m = asof && /(\d{4}-\d{2}-\d{2})|(\d{2})\/(\d{2})/.exec(asof.textContent || '');
    if (m) return m[1] ? md(m[1]) : null;
    const own = /(\d{4}-\d{2}-\d{2})/.exec(elNode.getAttribute('data-basis') || '');
    if (own) return md(own[1]);
    return null;
  }

  function addBasisChips() {
    if (!D) return;
    const b = basisOf();
    const sectionDate = (sec) => {
      const key = SECTION_BASIS[sec.id];
      return key && b[key] ? b[key] : null;
    };
    const put = (head, dateStr, label) => {
      if (!head || head.querySelector('.basis-chip')) return;
      if (head.querySelector('.basis-inline')) return;
      const chip = chipFor(dateStr, label);
      if (chip) head.append(chip);
    };
    /* 화면(섹션) 제목 줄 — 접혀 있어도 같은 자리에 보인다 */
    $$('#main > section').forEach((sec) => {
      const date = sectionDate(sec);
      if (!date) return;
      const sum = sec.querySelector(':scope > .wrap > .l2-fold > .l2-sum');
      if (sum) put(sum, date, sec.id);
      else {
        const head = sec.querySelector(':scope > .wrap > .sec-head, :scope > .wrap > .td-head');
        if (head) put(head, date, sec.id);
      }
    });
    /* 카드마다 우상단 같은 자리 — 카드 머리글에 이미 날짜가 있으면 그 자리를 배지로 바꾼다 */
    $$('#main .card, #main .td-panel, #main .l1-card').forEach((card) => {
      const head = card.querySelector(':scope > .card-head, :scope > .td-head, :scope > .l1-head, :scope > .sec-head');
      if (!head || head.querySelector('.basis-chip')) return;
      const panelKey = card.classList.contains('td-panel')
        ? Array.from(card.classList).find((c) => /^td-\d\d$/.test(c))?.slice(3)
        : null;
      const sec = card.closest('#main > section');
      let date = panelKey && PANEL_BASIS[panelKey] ? b[PANEL_BASIS[panelKey]] : null;
      if (!date) date = dateIn(card);
      if (!date && sec) date = sectionDate(sec);
      if (!date) return;
      const inline = head.querySelector('.asof, [data-asof], .l1-asof, [data-l1$="-asof"]');
      if (inline && /\d/.test(inline.textContent || '')) {
        const c = chipFor(date, card.className);
        if (c) {
          inline.classList.remove('asof', 'l1-asof');
          inline.classList.add('basis-chip');
          inline.replaceWith(c);
        }
        return;
      }
      put(head, date, card.className);
    });
  }

  /* ── 4) 반복 안내 상자는 본문 끝 1회 ───────────────── */
  function moveReadingPath() {
    const path = $('.reading-path');
    const main = $('#main');
    if (!path || !main) return;
    if (!path.classList.contains('reading-path-end')) {
      path.classList.remove('reading-path');
      path.classList.add('reading-path-end');
      const nav = $('nav', path);
      path.replaceChildren();
      path.append(el('strong', '', '함께 볼 자료'));
      if (nav) $$('a', nav).forEach((a) => path.append(a.cloneNode(true)));
      path.setAttribute('aria-label', '함께 볼 자료');
    }
    main.append(path);
  }

  /* 화면 머리에 붙는 '관련 자료' 링크도 본문 끝으로 모은다(#5). */
  function moveContextLinks() {
    const end = $('.reading-path-end');
    if (!end) return;
    const sec = Array.from($$('#main > section')).find((s) => !s.hidden && s.dataset.siteView);
    const links = sec ? $$('.obj-action.context-action', sec) : [];
    let box = end.querySelector('.reading-path-context');
    if (!links.length) {
      if (box) box.remove();
      return;
    }
    if (!box) {
      box = el('nav', 'reading-path-context');
      box.setAttribute('aria-label', '이 화면의 관련 자료');
      end.append(box);
    }
    box.replaceChildren(...links);
  }

  /* ── 5) 데이터 대조 패널은 '데이터 기준' 안으로 접기 ── */
  function foldDataCompare() {
    const ctx = $('#market-context');
    if (!ctx || ctx.closest('.market-context-wrap')) return;
    const det = el('details', 'market-context-wrap');
    const sum = el('summary', '', '데이터 기준 · 지표별 기준 시각 대조');
    ctx.replaceWith(det);
    det.append(sum, ctx);
  }

  /* ── 6) 모바일 홈: 요약 1줄 + 펼치기 ───────────────── */
  const mobileQuery = window.matchMedia('(max-width: 600px)');

  function panelSummary(p) {
    /* 2단계 #9: 요약 1줄은 패널 제목 + 첫 행의 이름·값으로 만든다.
       예전에는 카드 안 글자를 전부 이어 붙여 "롯데하L.G전자 수신호..."처럼 붙어 읽혔다. */
    const clean = (s) => (s || '').replace(/[\u200b-\u200d]/g, '').replace(/\s+/g, ' ').trim();
    const title = clean(p.querySelector(':scope > .td-head h2')?.textContent || '').replace(/^\d{2}\s*/, '');
    let detail = '';
    const storyMain = p.querySelector('.story-slot .story-main');
    if (storyMain) detail = clean(storyMain.textContent);
    const row = detail ? null : (p.querySelector('.td-row:not(.td-flow-row)') || p.querySelector('.td-flow-row'));
    if (row) {
      const name = clean((row.querySelector('strong') || row.querySelector('a'))?.textContent);
      const valueNode = row.querySelector('.td-num') || row.querySelector('b:not(.td-flow-mid)');
      const value = clean(valueNode?.textContent);
      detail = [name, value].filter(Boolean).join(' ');
    }
    if (!detail) {
      const tr = p.querySelector('tbody tr');
      if (tr) {
        const name = clean((tr.querySelector('td:nth-child(2) a') || tr.querySelector('td:nth-child(2)'))?.textContent);
        const nums = Array.from(tr.querySelectorAll('td.td-num')).map((td) => clean(td.textContent)).filter(Boolean);
        detail = [name, nums[nums.length - 1]].filter(Boolean).join(' ');
      }
    }
    if (!detail) {
      const gaugeNums = p.querySelector('.gauge-nums');
      if (gaugeNums) {
        const parts = Array.from(gaugeNums.querySelectorAll('div')).map((d) => clean(d.textContent));
        detail = parts.filter(Boolean).join(' · ');
      }
    }
    if (!detail) {
      for (const sel of ['.story-main', '.td-video b', '.td-verdict', '.l1-verdict', '.td-sort-hint', 'p.td-meta']) {
        const text = clean(p.querySelector(sel)?.textContent);
        if (text) { detail = text; break; }
      }
    }
    const text = (detail || title);
    return (text || '내용 보기').slice(0, 58);
  }

  function applyMobileFolds() {
    const on = mobileQuery.matches;
    $$('#tradeDesk .td-panel').forEach((p) => {
      let btn = p.querySelector(':scope > .td-fold-sum');
      if (!on) {
        p.classList.remove('mobile-fold', 'is-open');
        if (btn) btn.remove();
        return;
      }
      p.classList.add('mobile-fold');
      if (!btn) {
        btn = el('button', 'td-fold-sum');
        btn.type = 'button';
        btn.setAttribute('aria-expanded', 'false');
        btn.append(el('span', '', ''));
        const sum = p.querySelector(':scope > .td-head');
        if (sum) sum.after(btn);
        else p.prepend(btn);
        btn.addEventListener('click', () => {
          const open = !p.classList.contains('is-open');
          p.classList.toggle('is-open', open);
          btn.setAttribute('aria-expanded', String(open));
        });
      }
      /* 내용이 나중에 그려질 수 있으니 요약 글자는 매번 다시 읽는다. */
      const label = btn.firstElementChild;
      const next = panelSummary(p);
      if (label && label.textContent !== next) label.textContent = next;
    });
  }

  /* ── 7) 상세 카드 순서: 가격·등락 → 관찰 계획 → 연결 관계 ── */
  async function labelDetailPlan() {
    const m = /#detail\/stock\/([0-9A-Z]{6})/i.exec(location.hash || '');
    if (!m) return;
    const picks = await loadBoardPicks();
    const p = picks.find((x) => String(x.ticker || x.code) === m[1].toUpperCase());
    if (!p || !p.run_at) return;
    const basis = String(p.run_at).slice(5, 10).replace('-', '/');
    $$('#detailRoot .d-kv > div > span').forEach((span) => {
      const text = (span.textContent || '').trim();
      if (/^계획 손익비$/.test(text)) span.textContent = '계획 손익비(' + basis + ' 산출)';
    });
  }

  function orderDetail() {
    const root = $('#detailRoot');
    if (!root) return;
    const grid = root.querySelector('.d-grid');
    if (grid) {
      const cards = $$(':scope > .card', grid);
      const price = cards.find((c) => /시세·등락/.test((c.querySelector('h3') || c).textContent || ''));
      const chart = cards.find((c) => c.classList.contains('candle-box'));
      const plan = cards.find((c) => c !== chart && /관찰 계획|타점|포지션 계산기|투자계획|계산기/.test((c.querySelector('h3') || c).textContent || ''));
      const first = grid.firstElementChild;
      const wanted = [price, chart, plan].filter((c, i, a) => c && a.indexOf(c) === i);
      if (wanted.length) {
        $$(':scope > .card', grid).forEach((c) => c.classList.remove('is-priority'));
        wanted.forEach((c) => c.classList.add('is-priority'));
        const others = cards.filter((c) => !wanted.includes(c));
        [...wanted, ...others].forEach((c) => grid.append(c));
      }
      void first;
    }
    const mount = root.querySelector('.relation-mount');
    const wrap = root.querySelector('.d-wrap');
    if (mount && wrap && wrap.lastElementChild !== mount) wrap.append(mount);
  }

  /* ── 8) 지수 흐름 대체 그림 + 빈 값 사유 ───────────── */
  function indexFallback() {
    const panel = $('#tradeDesk .td-01');
    if (!panel || panel.querySelector('.index-fallback')) return;
    const series = [
      ['KOSPI', '코스피', '#c0392b'],
      ['KOSDAQ', '코스닥', '#2f6fd0']
    ].map(([key, label, color]) => ({ key, label, color, spark: D?.market?.sparks?.[key] }))
      .filter((s) => s.spark && Array.isArray(s.spark.changes) && s.spark.changes.length > 1);
    if (!series.length) {
      const note = el('p', 'empty-note');
      note.append(el('b', '', '지수 흐름: '), '차트 원본과 대체 계산에 쓸 종가가 모두 없습니다(외부 위젯 미연결).');
      panel.append(note);
      return;
    }
    const fig = el('figure', 'index-fallback');
    const W = 900, H = 190, PAD = 10;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('role', 'img');
    const all = series.map((s) => {
      let v = 100, pts = [v];
      s.spark.changes.forEach((c) => { v = v * (1 + (Number(c) || 0) / 100); pts.push(v); });
      return { ...s, pts };
    });
    const lo = Math.min(...all.flatMap((s) => s.pts));
    const hi = Math.max(...all.flatMap((s) => s.pts));
    const span = hi - lo || 1;
    const x = (i, n) => PAD + (W - PAD * 2) * (i / Math.max(1, n - 1));
    const y = (v) => H - PAD - (H - PAD * 2) * ((v - lo) / span);
    /* 100 기준선(2주 전 = 100) */
    if (lo <= 100 && hi >= 100) {
      const base = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      base.setAttribute('x1', PAD); base.setAttribute('x2', W - PAD);
      base.setAttribute('y1', y(100).toFixed(1)); base.setAttribute('y2', y(100).toFixed(1));
      base.setAttribute('stroke', 'currentColor'); base.setAttribute('stroke-opacity', '.2');
      base.setAttribute('stroke-dasharray', '4 4');
      svg.append(base);
    }
    all.forEach((s) => {
      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      poly.setAttribute('points', s.pts.map((v, i) => x(i, s.pts.length).toFixed(1) + ',' + y(v).toFixed(1)).join(' '));
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', s.color);
      poly.setAttribute('stroke-width', '2.2');
      poly.setAttribute('stroke-linejoin', 'round');
      poly.setAttribute('stroke-linecap', 'round');
      svg.append(poly);
      const end = s.pts[s.pts.length - 1];
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', x(s.pts.length - 1, s.pts.length).toFixed(1));
      dot.setAttribute('cy', y(end).toFixed(1));
      dot.setAttribute('r', '3');
      dot.setAttribute('fill', s.color);
      svg.append(dot);
    });
    svg.setAttribute('aria-label', all.map((s) => s.label + ' 최근 ' + s.spark.changes.length + '거래일 누적 ' + ((s.pts[s.pts.length - 1] - 100)).toFixed(2) + '%').join(', '));
    fig.append(svg);
    const legend = el('div', 'if-legend');
    all.forEach((s) => {
      const item = el('span');
      const swatch = el('i');
      swatch.style.background = s.color;
      item.append(swatch, s.label + ' ' + (s.pts[s.pts.length - 1] - 100 >= 0 ? '+' : '') + (s.pts[s.pts.length - 1] - 100).toFixed(2) + '%');
      legend.append(item);
    });
    fig.append(legend);
    const cap = el('figcaption');
    const dates = (all[0].spark.dates || []);
    cap.textContent = '외부 차트가 뜨지 않을 때 보여 주는 대체 그림입니다. ' + (dates[0] || '') + '~' + (dates[dates.length - 1] || '') +
      ' 일별 등락률을 누적해 그렸고(2주 전 = 100) 공개본은 종가를 싣지 않아 등락률만으로 그립니다. 관측값이 없는 날은 선이 끊깁니다.';
    fig.append(cap);
    panel.append(fig);
  }

  /* ── 헤더 기준일 알약은 한 원천(data/search.json as_of)에서 ── */
  async function headerDate() {
    const pill = document.getElementById('dsPill');
    if (!pill || pill.dataset.synced === '1') return;
    let asof = null;
    try {
      const res = await fetch(new URL('data/search.json', document.baseURI), { cache: 'no-store', credentials: 'omit' });
      if (res.ok) asof = (await res.json()).as_of;
    } catch (_) {}
    asof = asof || D?.meta?.market_date;
    const d = parseDay(asof);
    if (!d) return;
    const wd = ['일', '월', '화', '수', '목', '금', '토'][d.getUTCDay()];
    pill.childNodes.forEach((n) => { if (n.nodeType === 3) n.remove(); });
    pill.append(asof + '(' + wd + ') · 확정');
    pill.dataset.synced = '1';
    pill.title = '데이터 기준일 ' + asof + ' · data/search.json as_of';
  }

  function emptyValueNotes() {
    /* 상단 지수 카드 중 값이 없는 것(VIX·나스닥선물)은 사유를 값 옆에 적는다. */
    $$('#top .v3-market-grid .stat, #top .stat').forEach((card) => {
      const key = (card.getAttribute('data-key') || '') + ' ' + card.textContent;
      if (!/VIX|나스닥100|선물/.test(key)) return;
      if (card.querySelector('.empty-note')) return;
      const note = el('p', 'empty-note');
      note.append(el('b', '', '외부 위젯 미연결 — '), '값 없음 · 대체 지표는 위험 지표(하이일드 스프레드·풋콜)에서 봅니다.');
      card.append(note);
    });
  }

  /* ── 9) 성적표 머리 숫자: 홈 08과 검증 화면이 같은 값·같은 이름 ── */
  function scorecardBand() {
    const sec = $('#scorecard');
    const sc = D?.scorecard?.picks;
    if (!sec || !sc || sc.n == null) return;
    if (sec.querySelector('#scoreHeadline')) return;
    const band = el('div', 'score-headline');
    band.id = 'scoreHeadline';
    const pctOf = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
    const add = (label, value, sub) => {
      const box = el('div', 'score-headline-cell');
      box.append(el('span', '', label), el('b', '', value), el('em', '', sub));
      band.append(box);
    };
    add('가상 체결 적중', sc.hit + '/' + sc.n, '목표·손절 도달 기준 · ' + pctOf(sc.hit, sc.n));
    add('방향 적중', (sc.hit_close ?? '—') + '/' + sc.n, '익일 종가 부호 기준 · ' + pctOf(sc.hit_close, sc.n));
    add('채점', sc.graded + '/' + sc.n, '대기 ' + sc.pending + '건 · ' + (sc.period || '기간 미확인'));
    const head = $('.sec-head', sec);
    if (head && head.nextSibling) head.after(band);
    else sec.querySelector('.wrap')?.prepend(band);

    /* #3: 아래 타일도 성적표 원본(site-data scorecard)에서 그린다 — 고정 문자열(8/10건·대기 20건)을 쓰지 않는다. */
    const grid = $('.sc-grid', sec);
    if (grid && grid.dataset.fromData !== '1') {
      const macro = D?.scorecard?.macro || {};
      const gauge = D?.scorecard?.gauge || {};
      grid.dataset.fromData = '1';
      const tiles = [
        ['코스피100 예측 적중 (방향)', (sc.hit_close ?? '—') + '/' + sc.graded + '건',
          '익일 종가 부호 기준 · ' + pctOf(sc.hit_close, sc.graded), '채점 ' + sc.graded + '건 · 대기 ' + (sc.pending ?? 0) + '건 · ' + (sc.period || '')],
        ['코스피100 가상 체결 (경로)', sc.hit + '/' + sc.graded + '건',
          'EV ' + (Number.isFinite(sc.ev) ? (sc.ev > 0 ? '+' : '') + sc.ev.toFixed(2) + '%' : '—') +
          ' · MDD ' + (Number.isFinite(sc.mdd) ? (sc.mdd * 100).toFixed(2) + '%' : '—'),
          '목표 도달 ' + (sc.target ?? '—') + ' · 손절 ' + (sc.stop ?? '—') + '건'],
        ['거시지표 예상 범위 적중', (macro.hit_range ?? '—') + '/' + (macro.n ?? '—') + '건',
          '방향 적중 ' + (macro.hit_bias ?? '—') + '/' + (macro.n ?? '—') + '건',
          '대기 ' + (macro.pending ?? '—') + '건 · ' + (macro.period || '')],
        ['롱·숏 국면 방향 적중', (gauge.hit ?? '—') + '/' + (gauge.n ?? '—') + '건',
          '발표 다음 거래일 코스피 방향', '대기 ' + (gauge.pending ?? '—') + '건 · ' + (gauge.period || '')]
      ];
      grid.replaceChildren();
      tiles.forEach(([label, value, em, small]) => {
        const tile = el('div', 'sc-tile');
        tile.append(el('span', 'sc-label', label), el('b', 'sc-value', value), el('em', '', em), el('small', '', small));
        grid.append(tile);
      });
      let note = sec.querySelector('#scoreWindowNote');
      if (!note) {
        note = el('p');
        note.id = 'scoreWindowNote';
        note.className = 'mini-note';
        note.style.margin = '2px 0 8px';
        grid.before(note);
      }
      note.innerHTML = '위 머리 숫자와 이 타일은 <b>같은 원본(scorecard 누적 집계)</b>입니다. ' +
        '아래 “전략별 성적” 표는 채점 창이 다른 원 채점(행마다 기간·표본 표시)이라 건수가 다를 수 있습니다.';
    }
  }

  /* ── #3 종목 카드 숫자: 홈 06·종목 상세와 같은 계획(board.json)을 쓴다 ── */
  let boardPicksPromise = null;
  function loadBoardPicks() {
    if (!boardPicksPromise) {
      boardPicksPromise = fetch(new URL('data/board.json', document.baseURI), { cache: 'no-store', credentials: 'omit' })
        .then((r) => (r.ok ? r.json() : null))
        .then((o) => (o && Array.isArray(o.picks) ? o.picks : []))
        .catch(() => []);
    }
    return boardPicksPromise;
  }
  async function syncPickCards() {
    const picks = Array.isArray(D?.picks) && D.picks.length ? D.picks : await loadBoardPicks();
    if (!picks.length) return;
    const byCode = new Map(picks.map((p) => [String(p.ticker || p.code || ''), p]));
    const fmt = (v) => Number.isFinite(Number(v)) && Number(v) !== 0 ? Math.round(Number(v)).toLocaleString('en-US') : '—';
    const pct = (v) => {
      if (!Number.isFinite(v)) return '';
      return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + '% ';
    };
    $$('#picks .pick').forEach((card) => {
      const code = (card.id || '').replace('pick-', '');
      const p = byCode.get(code);
      if (!p) return;
      if (card.dataset.planSynced === (p.run_at || '1')) return;
      card.dataset.planSynced = p.run_at || '1';
      const basis = p.run_at ? String(p.run_at).slice(5, 10).replace('-', '/') : '';
      const entry = Number(p.entry1);
      const cells = $$(':scope .plan .cell', card);
      const set = (cell, value, note) => {
        if (!cell) return;
        const b = cell.querySelector('b');
        const em = cell.querySelector('em');
        if (b) b.textContent = fmt(value);
        if (em && note != null) em.textContent = note;
      };
      if (cells[0]) set(cells[0], p.entry1, pct(0));
      if (cells[1]) set(cells[1], p.entry2, pct(Number.isFinite(entry) && Number(p.entry2) ? (p.entry2 / entry - 1) * 100 : null));
      if (cells[2]) set(cells[2], p.target, pct(Number.isFinite(entry) && Number(p.target) ? (p.target / entry - 1) * 100 : null) + '(1차 관찰가 대비)');
      if (cells[3]) {
        set(cells[3], p.stop, pct(Number.isFinite(entry) && Number(p.stop) ? (p.stop / entry - 1) * 100 : null) + '(1차 관찰가 대비)');
      }
      if (cells[4]) {
        set(cells[4], p.rr != null ? Number(p.rr).toFixed(2) : null, (basis ? basis + ' 산출' : '산출일 미확인') + ' · 홈 06·상세와 같은 값');
        const b = cells[4].querySelector('b');
        if (b && p.rr != null) b.textContent = Number(p.rr).toFixed(2);
        const label = cells[4].querySelector('span');
        if (label && !/계획 손익비/.test(label.textContent || '')) {
          const q = label.querySelector('.gl-q');
          label.textContent = '';
          label.append('계획 손익비 ');
          if (q) label.append(q, ' · 진입가·무효가 기준');
        }
      }
      const when = card.querySelector('.px-when');
      if (when && basis && when.textContent.indexOf('계획') < 0) {
        when.textContent += ' · 계획 ' + basis + ' 산출(홈 06과 같은 값)';
      }
    });
    const chip = $('#picks .asof-chip');
    const run = picks[0]?.run_at ? String(picks[0].run_at) : '';
    if (chip && run) chip.textContent = run.slice(0, 16) + ' 계획 산출 · 홈 06·종목 상세와 같은 값';
  }

  /* ── 실행 ──────────────────────────────────────────── */
  function run() {
    buildTopNav();
    buildDrawer();
    buildTabbar();
    buildFooter();
    buildAllGrid();
    tidyHero();
    extendSettings();
    addBasisChips();
    moveReadingPath();
    moveContextLinks();
    foldDataCompare();
    applyMobileFolds();
    orderDetail();
    indexFallback();
    headerDate();
    emptyValueNotes();
    scorecardBand();
    syncPickCards();
    labelDetailPlan();
    applyMenuState();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();

  /* 화면 전환·재렌더 뒤에도 같은 규칙을 다시 적용한다. */
  const reapply = () => {
    applyMenuState();
    addBasisChips();
    moveContextLinks();
    applyMobileFolds();
    orderDetail();
    emptyValueNotes();
    scorecardBand();
    syncPickCards();
    labelDetailPlan();
  };
  window.addEventListener('hashchange', () => setTimeout(reapply, 60));
  window.addEventListener('popstate', () => setTimeout(reapply, 60));
  if (typeof mobileQuery.addEventListener === 'function') {
    mobileQuery.addEventListener('change', () => { applyMobileFolds(); });
  }
  const detailRoot = $('#detailRoot');
  if (detailRoot) {
    let pending = null;
    new MutationObserver(() => {
      clearTimeout(pending);
      pending = setTimeout(reapply, 80);
    }).observe(detailRoot, { childList: true, subtree: true });
  }
  /* 홈 패널은 표·차트가 늦게 그려진다 — 요약 1줄을 그 뒤에 다시 맞춘다. */
  const desk = $('#tradeDesk');
  if (desk) {
    let t = null;
    new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(() => applyMobileFolds(), 120);
    }).observe(desk, { childList: true, subtree: true });
  }
  /* 종목 카드도 app.js 가 다시 그린다 — 다시 그린 뒤 같은 원본 값으로 맞춘다. */
  const picksSec = $('#picks');
  if (picksSec) {
    let t2 = null;
    new MutationObserver(() => {
      clearTimeout(t2);
      t2 = setTimeout(syncPickCards, 120);
    }).observe(picksSec, { childList: true, subtree: true });
  }
  window.SiteMenu = { MENU, activeKey, apply: applyMenuState, ICONS };
})();
