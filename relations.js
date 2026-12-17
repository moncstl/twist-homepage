/* 세상을비틀다 · 반도체 기업 관계도 (2026-12-11)
 *
 * 원장: data/company-relations.json  — 페이지에 값을 박지 않는다.
 * 그림: vendor/cytoscape.min.js (로컬 사본, CDN 의존 없음)
 *
 * 규칙
 *  - 노드를 누르면 그 기업이 얽힌 관계만 남기고, 선을 누르면 근거·원문 링크를 연다.
 *  - 관계 유형 필터는 '선'을 실제로 숨긴다(흐리게만 하지 않는다).
 *  - 주소 해시(#relation/<id>, #company/<id>)로 특정 관계를 바로 열 수 있다.
 *  - 폭 640px 미만(휴대폰)은 세로 배치(POS_NARROW)로 그려 노드가 화면 밖으로 잘리지 않게 한다.
 */
(() => {
  'use strict';

  const DATA_URL = 'data/company-relations.json';
  const GRAPH = document.getElementById('rel-graph');
  const PANEL = document.getElementById('rel-panel');
  const FILTERS = document.getElementById('rel-filters');
  const STATS = document.getElementById('rel-stats');
  const TABLE = document.getElementById('rel-table-body');
  const FALLBACK = document.getElementById('rel-fallback');
  const HINT = document.getElementById('rel-hint');
  const UNVERIFIED = document.getElementById('rel-unverified');
  const FIT = document.getElementById('rel-fit');

  const GROUP = {
    equipment: { label: '장비', bg: '#1d3a4d', bc: '#5ec2e8' },
    maker: { label: '제조', bg: '#1e3630', bc: '#6fd3a8' },
    design: { label: '설계', bg: '#33294a', bc: '#b48cf2' },
  };
  const GROUP_OF = {
    asml: 'equipment', hanmi: 'equipment',
    tsmc: 'maker', samsung: 'maker', skhynix: 'maker', micron: 'maker', intel: 'maker',
    nvidia: 'design', amd: 'design', broadcom: 'design',
  };
  /* 손으로 잡은 배치 — 기업 생태계를 읽기 좋은 순서로 둔다. 화면이 좁으면 fit 이 줄인다. */
  const POS = {
    asml: { x: 60, y: 60 },
    intel: { x: 330, y: 20 },
    amd: { x: 620, y: 20 },
    samsung: { x: 90, y: 220 },
    tsmc: { x: 400, y: 150 },
    nvidia: { x: 700, y: 190 },
    broadcom: { x: 790, y: 330 },
    skhynix: { x: 330, y: 360 },
    micron: { x: 560, y: 450 },
    hanmi: { x: 110, y: 430 },
  };
  /* 휴대폰(폭 640px 미만)은 가로로 긴 배치를 우겨 넣으면 양 끝 기업이 잘린다.
     같은 관계를 세로로 세운 배치 — fit 이 0.95배쯤에서 끝나 글자도 읽히고 잘리지 않는다. */
  const POS_NARROW = {
    asml: { x: 40, y: 25 },
    intel: { x: 175, y: 25 },
    amd: { x: 295, y: 25 },
    samsung: { x: 40, y: 150 },
    tsmc: { x: 160, y: 150 },
    nvidia: { x: 285, y: 150 },
    skhynix: { x: 95, y: 275 },
    broadcom: { x: 280, y: 275 },
    hanmi: { x: 35, y: 390 },
    micron: { x: 190, y: 390 },
  };
  const isNarrow = () => !!GRAPH && GRAPH.clientWidth > 0 && GRAPH.clientWidth < 640;
  const posOf = (id) => (isNarrow() ? POS_NARROW : POS)[id] || { x: 0, y: 0 };

  const el = (tag, props, kids) => {
    const node = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null) continue;
        if (k === 'text') node.textContent = v;
        else if (k === 'className') node.className = v;
        else node.setAttribute(k, v);
      }
    }
    (kids || []).forEach((kid) => kid && node.append(kid));
    return node;
  };
  const fmt = (n) => Number(n).toLocaleString('ko-KR');
  const byId = (arr) => new Map(arr.map((x) => [x.id, x]));

  function shortDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? `${m[1]}.${m[2]}.${m[3]}` : String(iso || '');
  }

  function boot(data) {
    const nodes = data.nodes || [];
    const edges = data.edges || [];
    const types = data.types || {};
    const nodeMap = byId(nodes);
    const edgeMap = byId(edges);
    const typeOrder = Object.keys(types);
    const nameOf = (id) => (nodeMap.get(id) || { name: id }).name;

    /* ── 요약 수치 ───────────────────────────────────── */
    const sources = new Set();
    edges.forEach((e) => {
      if (e.source && e.source.url) sources.add(e.source.url);
      (e.extra_sources || []).forEach((s) => s && s.url && sources.add(s.url));
    });
    const stat = (value, label) =>
      el('div', { className: 'rel-stat' }, [
        el('b', { text: value }),
        el('span', { text: label }),
      ]);
    if (STATS) {
      STATS.replaceChildren(
        stat(fmt(nodes.length), '기업'),
        stat(fmt(edges.length), '확인된 관계'),
        stat(fmt(sources.size), '1차 자료 링크'),
        stat(data.checked_on ? shortDate(data.checked_on) : '—', '원문 확인일')
      );
    }

    /* ── 필터 버튼 ───────────────────────────────────── */
    const counts = { all: edges.length };
    typeOrder.forEach((t) => { counts[t] = edges.filter((e) => e.type === t).length; });
    const filterButtons = [];
    const makeFilter = (type, label, color) => {
      const btn = el('button', {
        type: 'button',
        'data-type': type,
        'aria-pressed': type === 'all' ? 'true' : 'false',
        /* 화면에는 '전체'와 숫자가 따로 보이지만, 읽어 주는 이름은 한 번에 뜻이 통해야 한다. */
        'aria-label': label + ' — 관계 ' + fmt(counts[type] || 0) + '건',
      }, [
        color ? el('span', { className: 'sw', 'aria-hidden': 'true' }) : null,
        el('span', { text: label }),
        el('span', { className: 'n', text: fmt(counts[type] || 0) }),
      ]);
      if (color) btn.querySelector('.sw').style.background = color;
      btn.addEventListener('click', () => applyFilter(type));
      filterButtons.push(btn);
      return btn;
    };
    if (FILTERS) {
      FILTERS.replaceChildren(
        makeFilter('all', '전체', null),
        ...typeOrder.map((t) => makeFilter(t, types[t].label, types[t].color))
      );
    }
    if (HINT) {
      HINT.replaceChildren();
      HINT.append('선을 누르면 근거가 열립니다. ');
      [
        ['equipment', '장비'],
        ['maker', '제조'],
        ['design', '설계'],
      ].forEach(([g, label]) => {
        const chip = el('span', { style: 'white-space:nowrap;margin-left:8px' }, [
          el('span', {
            style: `display:inline-block;width:8px;height:8px;border-radius:50%;vertical-align:middle;margin-right:4px;background:${GROUP[g].bc}`,
            'aria-hidden': 'true',
          }),
          el('span', { text: label }),
        ]);
        HINT.append(chip);
      });
    }

    /* ── 확인되지 않은 후보 ─────────────────────────── */
    if (UNVERIFIED) {
      UNVERIFIED.replaceChildren();
      (data.unverified || []).forEach((row) => {
        UNVERIFIED.append(el('li', {}, [
          el('b', { text: row.candidate }),
          el('span', { text: ' — ' + (row.why || '') }),
        ]));
      });
    }

    /* ── 표 ─────────────────────────────────────────── */
    function renderTable() {
      if (!TABLE) return;
      TABLE.replaceChildren();
      edges.forEach((e) => {
        const type = types[e.type] || { label: e.type, color: '#9aa5b1' };
        const dot = el('i', { 'aria-hidden': 'true' });
        dot.style.background = type.color;
        const viewBtn = el('button', {
          type: 'button',
          className: 'rp-open',
          'data-edge': e.id,
          style: 'border:1px solid #2b323c;border-radius:8px;background:transparent;color:#e9edf2;font:inherit;font-size:.8rem;padding:5px 10px;cursor:pointer',
          text: '보기',
        });
        viewBtn.addEventListener('click', () => { focusEdge(e.id, true); });
        const src = e.source || {};
        const row = el('tr', { 'data-edge': e.id }, [
          el('td', {}, [el('span', { className: 't' }, [dot, el('span', { text: type.label })])]),
          el('td', { text: `${nameOf(e.from)} → ${nameOf(e.to)}` }),
          el('td', {}, [
            el('b', { text: e.item }),
            e.detail ? el('div', { style: 'color:#9aa5b1;font-size:.82rem;margin-top:2px', text: e.detail }) : null,
          ]),
          el('td', { text: e.period || '—' }),
          el('td', { className: 'amt', text: e.amount ? e.amount : (e.amount_note || '금액 비공개') }),
          el('td', {}, [
            el('a', {
              href: src.url,
              target: '_blank',
              rel: 'noopener noreferrer',
              text: `${src.publisher || '출처'} · ${shortDate(src.date)}`,
            }),
          ]),
          el('td', {}, [viewBtn]),
        ]);
        TABLE.append(row);
      });
    }

    /* ── 그래프 ─────────────────────────────────────── */
    if (typeof window.cytoscape !== 'function') {
      renderTable();
      if (FALLBACK) {
        FALLBACK.hidden = false;
        FALLBACK.textContent = '관계도 그림을 불러오지 못했습니다. 아래 표에 같은 내용과 출처 링크가 모두 있습니다.';
      }
      renderDefaultPanel();
      return;
    }

    const degree = new Map(nodes.map((n) => [n.id, 0]));
    edges.forEach((e) => {
      degree.set(e.from, (degree.get(e.from) || 0) + 1);
      degree.set(e.to, (degree.get(e.to) || 0) + 1);
    });

    const elements = [];
    nodes.forEach((n) => {
      const g = GROUP[GROUP_OF[n.id]] || GROUP.maker;
      const pos = posOf(n.id);
      const d = degree.get(n.id) || 1;
      elements.push({
        group: 'nodes',
        data: {
          id: n.id,
          label: n.name,
          bg: g.bg,
          bc: g.bc,
          size: 40 + Math.min(4, d) * 5,
          name: n.name,
        },
        position: { x: pos.x, y: pos.y },
      });
    });
    edges.forEach((e) => {
      const t = types[e.type] || { color: '#9aa5b1', label: e.type };
      elements.push({
        group: 'edges',
        data: {
          id: e.id,
          source: e.from,
          target: e.to,
          type: e.type,
          color: t.color,
          elabel: `${t.label}` + (e.amount ? ' · ' + e.amount.split(' ')[0] : ''),
        },
      });
    });

    let cy;
    try {
      cy = window.cytoscape({
        container: GRAPH,
        elements,
        layout: { name: 'preset', fit: true, padding: 42 },
        minZoom: 0.45,
        maxZoom: 2.4,
        wheelSensitivity: 0.18,
        boxSelectionEnabled: false,
        autounselectify: false,
        style: [
          {
            selector: 'node',
            style: {
              'background-color': 'data(bg)',
              'border-width': 1.6,
              'border-color': 'data(bc)',
              label: 'data(label)',
              color: '#e9edf2',
              'font-family': '"Pretendard Variable",Pretendard,-apple-system,"Apple SD Gothic Neo",system-ui,sans-serif',
              'font-size': 13.5,
              'font-weight': 700,
              'text-valign': 'bottom',
              'text-halign': 'center',
              'text-margin-y': 6,
              'text-outline-width': 3,
              'text-outline-color': '#12161c',
              'min-zoomed-font-size': 8,
              width: 'data(size)',
              height: 'data(size)',
              'transition-property': 'opacity, border-width',
              'transition-duration': '120ms',
            },
          },
          {
            selector: 'node:selected',
            style: { 'border-width': 3, 'border-color': '#ffffff' },
          },
          {
            selector: 'edge',
            style: {
              width: 2.1,
              'line-color': 'data(color)',
              'target-arrow-color': 'data(color)',
              'target-arrow-shape': 'triangle',
              'arrow-scale': 0.85,
              'curve-style': 'bezier',
              'control-point-step-size': 60,
              opacity: 0.9,
              label: '',
              'transition-property': 'opacity, width',
              'transition-duration': '120ms',
            },
          },
          {
            selector: 'edge[type="equity"]',
            style: { 'line-style': 'dashed', 'line-dash-pattern': [7, 5] },
          },
          {
            selector: 'edge:selected',
            style: {
              width: 4,
              opacity: 1,
              label: 'data(elabel)',
              'font-size': 10.5,
              color: '#e9edf2',
              'text-outline-width': 3,
              'text-outline-color': '#0f1216',
              'text-background-color': '#0f1216',
              'text-background-opacity': 0.82,
              'text-background-padding': '3px',
              'text-rotation': 'none',
              'text-margin-y': -8,
            },
          },
          { selector: '.dim', style: { opacity: 0.1 } },
          { selector: '.hidden', style: { display: 'none' } },
        ],
      });
    } catch (err) {
      renderTable();
      if (FALLBACK) {
        FALLBACK.hidden = false;
        FALLBACK.textContent = '관계도 그림을 그리지 못했습니다. 아래 표에 같은 내용과 출처 링크가 모두 있습니다.';
      }
      renderDefaultPanel();
      return;
    }

    /* ── 패널 ───────────────────────────────────────── */
    function renderDefaultPanel() {
      if (!PANEL) return;
      PANEL.replaceChildren(
        el('h2', { text: '선을 눌러 근거를 보세요' }),
        el('div', { className: 'rp-empty' }, [
          el('p', {
            text: '이 그림은 10개 기업 사이에서 1차 자료로 확인된 14건의 관계입니다. 선의 색은 관계 유형, 점선은 지분 투자입니다.',
          }),
          el('ul', {}, [
            el('li', { text: '노드를 누르면 그 기업이 얽힌 관계만 남습니다.' }),
            el('li', { text: '선을 누르면 품목·기간·금액·근거 문구·원문 링크가 열립니다.' }),
            el('li', { text: '아래 표에서도 같은 내용을 볼 수 있습니다.' }),
          ]),
        ])
      );
    }

    function renderEdgePanel(e) {
      if (!PANEL) return;
      const t = types[e.type] || { label: e.type, color: '#9aa5b1' };
      const badge = el('span', { className: 'rp-type', text: t.label });
      badge.style.background = t.color;
      const clearBtn = el('button', { type: 'button', className: 'rp-close', text: '선택 해제' });
      clearBtn.addEventListener('click', () => clearSelection());

      const fromNode = nodeMap.get(e.from) || {};
      const toNode = nodeMap.get(e.to) || {};
      const row = (label, value, cls) =>
        el('div', {}, [
          el('dt', { text: label }),
          el('dd', { className: cls, text: value }),
        ]);

      const dl = el('dl', { className: 'rp-dl' }, [
        row('품목 · 내용', e.item),
        e.detail ? row('설명', e.detail) : null,
        row('기간', e.period || '확인된 기간 없음'),
        row('금액', e.amount || e.amount_note || '금액 비공개 / 공시 기준', 'rp-amount'),
      ]);
      if (e.quote) {
        dl.append(el('div', {}, [
          el('dt', { text: '근거 문구' }),
          el('dd', {}, [el('blockquote', { className: 'rp-quote', text: e.quote })]),
        ]));
      }
      const src = e.source || {};
      const srcDd = el('dd', {}, [
        el('div', { text: `${src.publisher || ''} · ${shortDate(src.date)}` }),
        el('div', { style: 'color:#cfd8e3;font-size:.84rem;margin-top:2px', text: src.title || '' }),
        el('a', {
          href: src.url,
          target: '_blank',
          rel: 'noopener noreferrer',
          text: '원문 열기 ↗',
        }),
      ]);
      dl.append(el('div', {}, [el('dt', { text: '출처 (1차)' }), srcDd]));

      const panelKids = [
        clearBtn,
        badge,
        el('div', { className: 'rp-flow' }, [
          el('span', {}, [el('span', { text: fromNode.name || e.from }), el('small', { text: fromNode.role || '' })]),
          el('span', { className: 'arrow', text: '→', 'aria-hidden': 'true' }),
          el('span', {}, [el('span', { text: toNode.name || e.to }), el('small', { text: toNode.role || '' })]),
        ]),
        dl,
      ];
      if ((e.extra_sources || []).length) {
        const ul = el('ul', { className: 'rp-extra' });
        e.extra_sources.forEach((s) => {
          ul.append(el('li', {}, [
            el('span', { text: `${s.publisher} · ${shortDate(s.date)} — ` }),
            el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', text: s.title || s.url }),
          ]));
        });
        panelKids.push(el('div', {}, [
          el('div', { style: 'color:#9aa5b1;font-size:.78rem;font-weight:700;margin-top:12px', text: '보조 출처' }),
          ul,
        ]));
      }
      const ev = el('p', { className: 'rp-evidence' });
      ev.append(el('span', { text: '근거 수준: ' }));
      if (e.evidence === 'direct') {
        ev.append(el('b', { text: '1차 자료 직접 확인' }));
      } else {
        ev.append(el('b', { className: 'warn', text: '1차 자료 2건 결합(간접)' }));
        ev.append(el('span', { text: ' — 공급사 이름을 직접 밝힌 단일 자료는 확인되지 않았습니다.' }));
      }
      panelKids.push(ev);
      PANEL.replaceChildren(...panelKids);
    }

    function renderNodePanel(n) {
      if (!PANEL) return;
      const clearBtn = el('button', { type: 'button', className: 'rp-close', text: '선택 해제' });
      clearBtn.addEventListener('click', () => clearSelection());
      const list = el('ul', { className: 'rp-node-list' });
      edges
        .filter((e) => e.from === n.id || e.to === n.id)
        .forEach((e) => {
          const t = types[e.type] || { label: e.type, color: '#9aa5b1' };
          const btn = el('button', { type: 'button', text: `${t.label} · ${nameOf(e.from)} → ${nameOf(e.to)} — ${e.item}` });
          btn.style.borderLeft = `3px solid ${t.color}`;
          btn.addEventListener('click', () => focusEdge(e.id, false));
          list.append(el('li', {}, [btn]));
        });
      PANEL.replaceChildren(
        clearBtn,
        el('h2', { text: n.name }),
        el('p', { style: 'margin:0;color:#9aa5b1;font-size:.86rem', text: [n.name_en, n.ticker, n.country].filter(Boolean).join(' · ') }),
        el('p', { style: 'margin:10px 0 2px;font-weight:700', text: n.role || '' }),
        n.note ? el('p', { style: 'margin:0;color:#cfd8e3;font-size:.88rem', text: n.note }) : null,
        el('div', { style: 'margin-top:14px;color:#9aa5b1;font-size:.78rem;font-weight:700', text: `얽힌 관계 ${list.childElementCount}건` }),
        list
      );
    }

    /* ── 선택·강조 ──────────────────────────────────── */
    function setHash(value) {
      const next = value ? `#${value}` : '#';
      if (location.hash === next) return;
      try {
        history.replaceState(null, '', next);
      } catch (err) { /* 해시만 못 바꾸는 경우는 무시한다. */ }
    }

    function clearHighlight() {
      cy.elements().removeClass('dim');
      cy.elements().unselect();
    }

    function clearSelection(silent) {
      clearHighlight();
      renderDefaultPanel();
      if (!silent) setHash('');
    }

    function focusEdge(id, fromTable) {
      const e = edgeMap.get(id);
      if (!e) return;
      /* 필터가 걸려 있으면 풀고 연다 — 선택한 관계의 양 끝과 근거를 온전히 보여주기 위해서다. */
      if (activeType !== 'all') applyFilter('all');
      const ele = cy.getElementById(id);
      if (!ele || ele.empty()) return;
      showAll();
      clearHighlight();
      cy.elements().addClass('dim');
      ele.removeClass('dim').select();
      ele.connectedNodes().removeClass('dim');
      renderEdgePanel(e);
      setHash(`relation/${id}`);
      if (fromTable || window.matchMedia('(max-width:900px)').matches) {
        if (fromTable) PANEL?.focus({ preventScroll: true });
        if (PANEL?.scrollIntoView) PANEL.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          block: 'center',
        });
      }
    }

    function focusNode(id) {
      const n = nodeMap.get(id);
      if (!n) return;
      if (activeType !== 'all') applyFilter('all');
      const ele = cy.getElementById(id);
      if (!ele || ele.empty()) return;
      showAll();
      clearHighlight();
      cy.elements().addClass('dim');
      ele.removeClass('dim').select();
      ele.connectedEdges().removeClass('dim');
      ele.connectedEdges().connectedNodes().removeClass('dim');
      renderNodePanel(n);
      setHash(`company/${id}`);
      if (window.matchMedia('(max-width:900px)').matches && PANEL && PANEL.scrollIntoView) {
        PANEL.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    /* ── 필터 ───────────────────────────────────────── */
    let activeType = 'all';

    function showAll() {
      cy.elements().removeClass('hidden');
    }

    function applyFilter(type) {
      activeType = type;
      filterButtons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === type ? 'true' : 'false'));
      clearSelection();
      if (type === 'all') {
        showAll();
      } else {
        const keep = new Set();
        edges.filter((e) => e.type === type).forEach((e) => { keep.add(e.from); keep.add(e.to); });
        cy.edges().forEach((edge) => {
          const on = edge.data('type') === type;
          edge.toggleClass('hidden', !on);
          if (!on) edge.unselect();
        });
        cy.nodes().forEach((node) => node.toggleClass('hidden', !keep.has(node.id())));
        cy.nodes().forEach((node) => { if (node.hasClass('hidden')) node.unselect(); });
      }
      fitVisible();
    }

    let fitTimer = null;
    function fitVisible() {
      const visible = cy.elements().filter((x) => !x.hasClass('hidden'));
      if (!visible.length) return;
      cy.fit(visible, isNarrow() ? 24 : 42);
      if (cy.zoom() > 1.6) {
        cy.zoom(1.6);
        cy.center(visible);
      }
      /* 좁은 화면은 전체를 우겨 넣으면 글자가 사라진다 — 읽을 수 있는 배율을 바닥으로 둔다. */
      if (GRAPH && GRAPH.clientWidth < 640 && cy.zoom() < 0.62) {
        cy.zoom(0.62);
        cy.center(visible);
      }
    }

    /* ── 이벤트 ─────────────────────────────────────── */
    cy.on('tap', 'node', (evt) => { focusNode(evt.target.id()); });
    cy.on('tap', 'edge', (evt) => { focusEdge(evt.target.id(), false); });
    cy.on('tap', (evt) => {
      if (evt.target === cy) clearSelection();
    });
    cy.on('mouseover', 'node, edge', () => { if (GRAPH) GRAPH.style.cursor = 'pointer'; });
    cy.on('mouseout', 'node, edge', () => { if (GRAPH) GRAPH.style.cursor = 'default'; });

    if (FIT) {
      FIT.addEventListener('click', () => {
        cy.resize();
        fitVisible();
      });
    }

    let narrowNow = isNarrow() ? 'narrow' : 'wide';
    /* 회전·창 크기 변화 — cy.resize → 배치 전환 → fit 순서로 다시 맞춘다.
       컨테이너 실제 크기가 바뀐 뒤에 돌도록 ResizeObserver 를 쓰고, 없는 환경은 resize 로 받는다. */
    const refit = () => {
      window.clearTimeout(fitTimer);
      fitTimer = window.setTimeout(() => {
        cy.resize();
        const mode = isNarrow() ? 'narrow' : 'wide';
        if (mode !== narrowNow) {
          narrowNow = mode;
          cy.nodes().forEach((n) => { const p = posOf(n.id()); n.position({ x: p.x, y: p.y }); });
        }
        if (activeType === 'all' && !cy.$(':selected').length) fitVisible();
      }, 180);
    };
    window.addEventListener('resize', refit);
    if (window.ResizeObserver && GRAPH) new window.ResizeObserver(refit).observe(GRAPH);

    window.addEventListener('hashchange', () => applyHash());

    function applyHash() {
      const m = /^#(relation|company)\/([\w-]+)$/.exec(location.hash);
      if (!m) { if (location.hash === '' || location.hash === '#') clearSelection(true); return; }
      if (m[1] === 'relation') focusEdge(m[2], false);
      else focusNode(m[2]);
    }

    renderTable();
    renderDefaultPanel();
    applyHash();
  }

  fetch(DATA_URL, { cache: 'no-store', credentials: 'omit' })
    .then((res) => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); })
    .then(boot)
    .catch((err) => {
      if (FALLBACK) {
        FALLBACK.hidden = false;
        FALLBACK.textContent = '관계 원장(data/company-relations.json)을 불러오지 못했습니다. 잠시 뒤 새로 고쳐 주세요.';
      }
      if (PANEL) PANEL.replaceChildren(el('h2', { text: '원장을 불러오지 못했습니다' }));
      console.error('[relations]', err);
    });
})();
