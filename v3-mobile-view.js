window.V3Mobile = class extends window.V3Logic {
  constructor(...a) {
    super(...a);
    const base = { tab: 'today', theme: 'light', idx: 'KOSPI', sel: 999, sortKey: 'score', open: '', stars: {}, added: {}, vote: '', secTab: 'inflow', flowMk: 'KOSPI', scoreTab: 'picks', story: '', sheet: false, toast: '' };
    this.state = { now: Math.floor(Date.now() / 1000), ph: [base] };
    this.tt = [];
  }
  componentDidMount() { this.applyPreferences(); this.tick = setInterval(() => this.setState(s => ({ now: Math.floor(Date.now() / 1000) })), 1000); }
  componentWillUnmount() { clearInterval(this.tick); this.tt.forEach(t => clearTimeout(t)); }
  setPh(i, patch) { this.setState(s => { const ph = s.ph.slice(); ph[i] = Object.assign({}, ph[i], typeof patch === 'function' ? patch(ph[i]) : patch); return { ph }; }); }
  say(i, msg) { clearTimeout(this.tt[i]); this.setPh(i, { toast: msg }); this.tt[i] = setTimeout(() => this.setPh(i, { toast: '' }), 2000); }
  top(i) { setTimeout(() => { try { const el = document.getElementById('v3m-sc-' + i); if (el) el.scrollTop = 0; } catch (e) {} }, 20); }
  toEv(i) { setTimeout(() => { try { const sc = document.getElementById('v3m-sc-' + i), el = document.getElementById('v3m-ev-' + i); if (sc && el) { const y = Math.max(0, el.offsetTop - 8); if (sc.scrollTo) sc.scrollTo({ top: y, behavior: 'smooth' }); else sc.scrollTop = y; } } catch (e) {} }, 40); }
  helpers() {
    if (this.H) return this.H;
    const sg = v => v > 0 ? '+' : v < 0 ? '−' : '';
    const pc = (v, d) => !Number.isFinite(v) ? '—' : sg(v) + Math.abs(v).toFixed(d === undefined ? 2 : d) + '%';
    const pp = (v, d) => !Number.isFinite(v) ? '—' : sg(v) + Math.abs(v).toFixed(d === undefined ? 2 : d) + '%p';
    const fmt = (v, d) => !Number.isFinite(v) ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
    const eok = v => { if (!Number.isFinite(v)) return '—'; const a = Math.round(Math.abs(v)), s = sg(v); return a >= 10000 ? s + Math.floor(a / 10000) + '조 ' + fmt(a % 10000) + '억' : s + fmt(a) + '억'; };
    const col = v => v > 0 ? 'var(--up)' : v < 0 ? 'var(--dn)' : 'var(--i2)';
    const two = x => String(x).padStart(2, '0');
    const rel = t => { t = Math.max(0, t); const d = Math.floor(t / 86400), h = Math.floor(t % 86400 / 3600), m = Math.floor(t % 3600 / 60); return d ? d + '일 ' + h + '시간' : h ? h + '시간 ' + m + '분' : m + '분'; };
    const hms = t => { t = Math.max(0, t); return [Math.floor(t / 3600), Math.floor(t % 3600 / 60), t % 60].map(two).join(':'); };
    const seg = on => ({ bg: on ? 'var(--sel)' : 'transparent', col: on ? 'var(--onsel)' : 'var(--i2)' });
    const IC = {
      up: 'M7 17 17 7M9 7h8v8', flat: 'M5 12h14',
      shield: 'M12 3l7 3v5c0 4.6-3 8-7 10-4-2-7-5.4-7-10V6zM9 12l2 2 4-4',
      glass: 'M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9',
      stairs: 'M4 19h4v-4h4v-4h4V7h4', pause: 'M9 6v12M15 6v12', warn: 'M12 4 21 20H3zM12 10v4M12 17v.01',
      inflow: 'M12 4v11M7 10l5 5 5-5M5 20h14', check: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6 6l12 12M18 6 6 18', plus: 'M12 5v14M5 12h14',
      flowin: 'M3 12h11M10 8l4 4-4 4M19 5v14', sector: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
      globe: 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', dot: 'M11 12h2',
      home: 'M3 11.5 12 4l9 7.5M5.5 10v10h13V10', bars: 'M4 20V10M10 20V4M16 20v-8M22 20H2', list: 'M4 6h16M4 12h16M4 18h10',
      clip: 'M9 3.5h6v3H9zM7 5H5v16h14V5h-2M9 14l2 2 4-4', mark: 'M6 3h12v18l-6-4-6 4z',
      sun: 'M12 8a4 4 0 1 1 0 8a4 4 0 1 1 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
      half: 'M12 3.5a8.5 8.5 0 1 1 0 17a8.5 8.5 0 1 1 0-17z', halfFill: 'M12 3.5a8.5 8.5 0 0 0 0 17z', moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'
    };
    return (this.H = { pc, pp, fmt, eok, col, rel, hms, seg, IC });
  }
  data() { return this.props.data; }
  phone(i, st, now) {
    const D = this.data(), H = this.helpers(), pc = H.pc, pp = H.pp, fmt = H.fmt, col = H.col, seg = H.seg, IC = H.IC;
    const set = patch => this.setPh(i, patch);
    const go = tab => { set({ tab }); this.top(i); };
    const themeInfo = { light: ['라이트', '낮 시간 · 밝은 사무실'], gray: ['그레이', '장시간 모니터링 · 눈부심 완화'], dark: ['다크', '야간 · 해외장 대응'] };
    const upcoming = D.events.filter(e => e.at > now), nx = upcoming[0] || {at: 0, name: '예정 발표 없음', d: '', t: '', id: ''}, nx3 = upcoming.filter(e => e.imp === '★★★')[0];
    const cd = nx.at ? H.hms(nx.at - now) : '—';

    const themes = [['light', '라이트 테마', IC.sun, 'M0 0'], ['gray', '그레이 테마', IC.half, IC.halfFill], ['dark', '다크 테마', IC.moon, 'M0 0']].map(t => Object.assign({ aria: t[1], on: st.theme === t[0], icon: t[2], fillP: t[3], pick: () => set({ theme: t[0] }) }, seg(st.theme === t[0])));
    const starN = Object.keys(st.stars).filter(k => st.stars[k]).length, addN = Object.keys(st.added).filter(k => st.added[k]).length, boardN = starN + addN + (st.vote ? 1 : 0);
    const tabs = [['today', '오늘', IC.home], ['market', '시장', IC.bars], ['stocks', '종목', IC.list], ['verify', '검증', IC.clip], ['board', '내 보드', IC.mark]].map(t => ({ label: t[1], icon: t[2], cur: st.tab === t[0] ? 'page' : 'false',
      col: st.tab === t[0] ? 'var(--ink)' : 'var(--i3)', fw: st.tab === t[0] ? 750 : 550, sw: st.tab === t[0] ? 2.3 : 1.9, badge: t[0] === 'board' && boardN > 0, badgeN: String(boardN), pick: () => go(t[0]) }));

    const quotes = D.quotes.slice(0, 4).map(q => ({ ...q, fullAt: q.at, at: V3CompactDate(q.at), d: (q.rawPct>0 ? '▲ ' : q.rawPct<0 ? '▼ ' : '')+q.d, key: q.key || '', to: q.to || 'idx' })).map(q => ({ ...q, on: !!q.key && q.key === st.idx, bd: q.key === st.idx ? 'var(--ink)' : 'var(--ln)', pick: () => { if (q.key) set({ idx: q.key, sel: 999 }); else go('market'); } }));
    const iPhone = i;
    const concl = D.conclusions.map((x, i) => ({ ...x, icon: [IC.up, IC.shield, IC.stairs, IC.glass][i], bg: ['var(--upb)','var(--nb)','var(--upb)','var(--wnb)'][i], fg: ['var(--up)','var(--ink)','var(--up)','var(--wn)'][i], go: () => i === 3 ? this.toEv(iPhone) : go(i === 2 ? 'stocks' : 'market') }));

    const S = D.ser[st.idx], c = S.closes, n = c.length, dI = S.der, isK = st.idx === 'KOSPI';
    const lo = Math.min.apply(null, c), hv = Math.max.apply(null, c), span = (hv - lo) || Math.max(1, lo * .05), y0 = lo - span * 0.16, y1 = hv + span * 0.12;
    const Y = v => (1 - (v - y0) / (y1 - y0)) * 300;
    const P = c.map((v, k) => (k * 1000 / (Math.max(1, n - 1))).toFixed(1) + ' ' + Y(v).toFixed(1));
    const gaps = new Set();
    const dates = S.iso || D.iso;
    for (let i=1;i<dates.length;i++) {
      let d=new Date(dates[i-1]+'T00:00:00Z');
      const end=Date.parse(dates[i]+'T00:00:00Z');
      while(Number.isFinite(d.valueOf()) && (d.setUTCDate(d.getUTCDate()+1))<end) {
        if(d.getUTCDay()!==0&&d.getUTCDay()!==6) {gaps.add(i); break;}
      }
    }
    const solidPath=P.map((xy,i)=>(i===0||gaps.has(i)?'M':'L')+xy).join(' ');
    const discontinuities=[...gaps].map(i=>'M'+P[i-1]+' L'+P[i]).join(' ');
    const Lp = k => (k / Math.max(1, n - 1) * 100).toFixed(2), Tp = v => (Y(v) / 3).toFixed(2);
    const li = c.indexOf(lo), sel = Math.max(0, Math.min(n - 1, st.sel));
    const idxTabs = [['KOSPI', '코스피'], ['KOSDAQ', '코스닥']].map(d => Object.assign({ label: d[1], on: st.idx === d[0], pick: () => set({ idx: d[0], sel: 999 }) }, seg(st.idx === d[0])));

    const gauge = D.gauge.map(g => { const s2 = g[6];
      return { d: g[0], w: g[1], l: g[2], s: g[3], out: s2 === 'pend' ? '채점 전' : s2 === 'none' ? '미채점' : g[5] + (s2 === 'hit' ? ' 적중' : ' 빗나감'),
        oc: s2 === 'hit' ? 'var(--ink)' : s2 === 'pend' ? 'var(--wn)' : 'var(--i3)', icon: s2 === 'hit' ? IC.check : s2 === 'miss' ? IC.x : s2 === 'pend' ? IC.glass : IC.dot,
        ib: s2 === 'hit' ? 'var(--sel)' : s2 === 'pend' ? 'var(--wnb)' : 'var(--wl)', ic: s2 === 'hit' ? 'var(--onsel)' : s2 === 'pend' ? 'var(--wn)' : 'var(--i3)',
        bd: s2 === 'pend' ? 'var(--ink)' : 'var(--ln)', bg: s2 === 'pend' ? 'var(--pn)' : 'var(--pn2)', aria: g[0] + ' ' + g[1] + ' 롱 ' + g[2] + ' 숏 ' + g[3] + ' ' + g[4] }; });

    const fixed = (v,d) => Number.isFinite(v) ? v.toFixed(d) : '—';
    const F = D.flow[st.flowMk], Q = v => Math.max(0, Math.min(100, 50 + v / F.max * 50)).toFixed(1);
    const evs = D.events.map(e => { const added = !!st.added[e.id], k = e.cons, next = e.id === nx.id && e.at > now;
      const out = { d: e.d, t: e.t, name: e.name, imp: e.imp, rel: next ? cd + ' 남음' : e.at > now ? H.rel(e.at - now) + ' 뒤' : '지난 일정', rw: next ? 700 : 500, rc: next ? 'var(--wn)' : 'var(--i2)', next, bg0: next ? 'var(--pn2)' : 'transparent',
        added, hasCons: !!k, hasMid: !!(k && k[2] !== null), cl: '0', cw: '0', cc: '0', hasNote: !!e.note, note: e.note || '',
        bg: added ? 'var(--sel)' : 'transparent', fg: added ? 'var(--onsel)' : 'var(--ink)', bd: added ? 'var(--sel)' : 'var(--ln2)', icon: added ? IC.check : IC.plus, aria: added ? e.name + ' 내 일정에서 빼기' : e.name + ' 내 일정에 담기',
        toggle: () => { set(x => ({ added: Object.assign({}, x.added, { [e.id]: !x.added[e.id] }) })); this.say(i, added ? '내 일정에서 뺌' : '내 일정에 담음 · ' + e.name); } };
      if (k) { const w = k[4] - k[3]; out.cl = ((k[0] - k[3]) / w * 100).toFixed(1); out.cw = ((k[1] - k[0]) / w * 100).toFixed(1); out.cc = k[2] !== null ? ((k[2] - k[3]) / w * 100).toFixed(1) : '0'; }
      return out; });

    const sorters = { score: (a, b) => b.score - a.score, now: (a, b) => b.now - a.now, up: (a, b) => b.up - a.up, chg: (a, b) => b.chg - a.chg };
    const rows = D.picks.slice().sort(sorters[st.sortKey]).map(p => {
      const w = (Number.isFinite(p.tg) && Number.isFinite(p.st)) ? p.tg - p.st : 0, pos = v => Number.isFinite(v) && w > 0 ? Math.max(0, Math.min(100,(v - p.st) / w * 100)) : 0, open = st.open === p.code, starred = !!st.stars[p.code], buy = p.grade === '분할 매수';
      return { rank: p.rank, code: p.code, name: p.name, detailHref: 'market-detail.html#detail/stock/' + encodeURIComponent(p.code), sec: p.sec, score: fixed(p.score, 1), grade: p.grade, pxT: fmt(p.px), chgT: pc(p.chg), chgCol: col(p.chg),
        e2p: pos(p.e2).toFixed(1), ezw: (pos(p.e1) - pos(p.e2)).toFixed(1), pxp: pos(p.px).toFixed(1), stT: fmt(p.st), tgT: fmt(p.tg), eT: fmt(p.e2) + '–' + fmt(p.e1),
        upT: pc(p.up, 1), dnT: pc(p.dn, 1), upW: Math.min(100, p.up / 10 * 100).toFixed(1), dnW: Math.min(100, Math.abs(p.dn) / 10 * 100).toFixed(1),
        nowT: fixed(p.now, 2), nowCol: p.now < 1 ? 'var(--wn)' : 'var(--ink)', rrT: fixed(p.rr, 2), rrCol: p.rr < 1 ? 'var(--wn)' : 'var(--i2)', toE: pc(p.toE, 1),
        aIcon: buy ? IC.stairs : IC.pause, aBg: buy ? 'var(--upb)' : 'var(--wnb)', aFg: buy ? 'var(--up)' : 'var(--wn)', aCol: buy ? 'var(--up)' : 'var(--wn)',
        open, chev: open ? 'rotate(180deg)' : 'rotate(0deg)', toggle: () => set(x => ({ open: x.open === p.code ? '' : p.code })),
        starred, starFill: starred ? 'var(--ink)' : 'none', starStroke: starred ? 'var(--ink)' : 'var(--i3)', starAria: starred ? p.name + ' 내 보드에서 빼기' : p.name + ' 내 보드에 담기',
        star: () => { set(x => ({ stars: Object.assign({}, x.stars, { [p.code]: !x.stars[p.code] }) })); this.say(i, starred ? '내 보드에서 뺌 · ' + p.name : '내 보드에 담음 · ' + p.name); },
        plan: [['1차 진입', p.e1], ['2차 진입', p.e2], ['목표', p.tg], ['손절', p.st]].map(d => ({ k: d[0], v: fmt(d[1]), d: pc(Number.isFinite(d[1]) && p.px ? (d[1] - p.px) / p.px * 100 : null, 1), dc: col(d[1] - p.px) })),
        rs: p.rs, ind: [['RSI', fixed(p.rsi, 1)], ['외국인 5일', Number.isFinite(p.f5) ? (p.f5 >= 0 ? '+' : '−') + fmt(Math.abs(p.f5)) + '주' : '—'], ['공매도', fixed(p.sh, 2) + '%'], ['PER', fixed(p.per, 2)]].map(d => ({ k: d[0], v: d[1] })) }; });

    const inflow = st.secTab === 'inflow', XM = 3.6;
    const secRows = (inflow ? D.sectors : D.intraday).map(r => { const hot = !!r.hot, vs = inflow ? Number.isFinite(D.sectorBenchmark) ? r.pct - D.sectorBenchmark : null : 0;
      return { name: r.name, noSectorHref: !/^\d{1,6}$/.test(r.id), sectorHref: /^\d{1,6}$/.test(r.id) ? 'market-detail.html#detail/sector/'+encodeURIComponent(r.id) : '', sub: r.lead ? '대장 ' + r.lead + ' ' + pc(r.lc) + ' · 거래대금 ' + r.amt + ' · 상승 ' + Number.isFinite(r.br) ? r.br + '%' : '—' : '거래대금 동반 약함 · 상승 ' + Number.isFinite(r.br) ? r.br + '%' : '—', pctT: pc(r.pct), vsT: inflow ? pp(vs) : '—', vsCol: inflow ? col(vs) : 'var(--i3)',
        xW: (Math.min(r.x, XM) / XM * 100).toFixed(1), xC: hot ? 'var(--wnf)' : 'var(--ink)', baseP: (1 / XM * 100).toFixed(1), xT: '×' + fixed(r.x, 2), st: r.st,
        aIcon: hot ? IC.warn : inflow ? IC.inflow : IC.flat, aBg: hot ? 'var(--wnb)' : 'var(--nb)', aFg: hot ? 'var(--wn)' : 'var(--ink)', aCol: hot ? 'var(--wn)' : 'var(--ink)' }; });

    const PH = v => Math.min(50, Math.abs(v) / 7 * 50).toFixed(1), bar = v => v >= 0 ? 'bottom:50%;height:' + PH(v) + '%' : 'top:50%;height:' + PH(v) + '%';
    const callLab = { good: ['적중', 'var(--ink)'], part: ['부분', 'var(--ink)'], bad: ['빗나감', 'var(--i3)'], warn: ['전환', 'var(--wn)'], neutral: ['중립', 'var(--i3)'] };
    const chkTone = { '누락': ['var(--wn)', 'var(--wnb)'], '오류': ['var(--up)', 'var(--upb)'], '불일치': ['var(--up)', 'var(--upb)'], '시차': ['var(--wn)', 'var(--wnb)'], '지연': ['var(--wn)', 'var(--wnb)'] };
    const lOn = st.vote === 'long', sOn = st.vote === 'short', br = F.br;
    const vS = D.verd[sel] || ['none','판정 없음',''];

    return {
      ui: window.V3Labels(D, S), no: '0' + (i + 1), label: themeInfo[st.theme][0], sub: themeInfo[st.theme][1], theme: st.theme, themes, tabs,
      isToday: st.tab === 'today', isMarket: st.tab === 'market', isStocks: st.tab === 'stocks', isVerify: st.tab === 'verify', isBoard: st.tab === 'board',
      scId: 'v3m-sc-' + i, evId: 'v3m-ev-' + i,
      checkN: String(D.checks.length), nxShort: nx.name.split(' ')[0] + ' ' + cd,
      openSheet: () => set({ sheet: true }), closeSheet: () => set({ sheet: false }), sheet: st.sheet,
      dataItems: D.checks.map(x => ({ st: x[0], k: x[1], v: x[2], c: chkTone[x[0]][0], bg: chkTone[x[0]][1] })).concat(D.okItems.map(x => ({ st: '정상', k: x[0], v: x[1], c: 'var(--i2)', bg: 'var(--wl)' }))),
      quotes, concl, idxTabs, hasIndexSeries: n > 0, externalIndex: n === 0, indexUrl: V3IndexLink(st.idx),
      ixV: fmt(S.val, 2), ixD: (S.pct > 0 ? '▲ ' : '▼ ') + pc(S.pct), ixCol: col(S.pct), ixBg: S.pct > 0 ? 'var(--upb)' : 'var(--dnb)',
      ticks: S.ticks.map(v => ({ v: fmt(v), t: Tp(v) })), showBand: isK && !!D.band, bandT: D.band ? Tp(D.band.high) : '0', bandH: D.band ? (Number(Tp(D.band.low)) - Number(Tp(D.band.high))).toFixed(2) : '0',
      solid: solidPath, gapPath: discontinuities, chartAria: (isK ? '코스피' : '코스닥') + ' 2주 종가, 저점 ' + D.dates[li] + ' ' + fmt(lo, 2),
      derL: '-100', derT: '0', selL: Lp(sel), selT: Tp(c[sel]), lowTxt: '저점 ' + D.dates[li] + ' ' + fmt(lo, 2),
      tapChart: e => { const r = e.currentTarget.getBoundingClientRect(); const k = Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left) / r.width * (Math.max(1, n - 1))))); set({ sel: k }); },
      prev: () => set(x => ({ sel: Math.max(0, Math.min(n - 1, x.sel) - 1) })), next: () => set(x => ({ sel: Math.min(n - 1, Math.min(n - 1, x.sel) + 1) })),
      selD: (S.dates?.[sel] || D.dates[sel] || '') + ' (' + (D.dows[sel] || '') + ')' + (sel === n - 1 && S.status ? ' · ' + S.status : ' · 종가'), selClose: fmt(c[sel], 2), selChg: pc(S.chg[sel]), selCol: col(S.chg[sel]),
      selVsLow: sel === li ? '저점' : pc((c[sel] / lo - 1) * 100, 1), selHasV: isK, selMk: D.tones[vS[0]], selV: vS[1] + (D.scen[sel] ? ' · ' + D.scen[sel] : ''),
      ixCmp: S.cmp.map(r => ({ k: r[0], b: r[1], d: pc(r[2], r[3]), col: col(r[2]) })),
      evs, stories: D.stories.map((r, k) => { const open = st.story === String(k); return { kind: r.kind, title: r.title, chip: r.chip, icon: IC[r.icon] || IC.sector, open, chev: open ? 'rotate(180deg)' : 'rotate(0deg)',
        toggle: () => set(x => ({ story: x.story === String(k) ? '' : String(k) })),
        nodes: r.nodes.map(nd => ({ k: nd[0], txt: nd[1], tag: nd[2] === 'i' ? '추론' : '관측', bs: nd[2] === 'i' ? 'dashed' : 'solid', bc: nd[2] === 'i' ? 'var(--wnf)' : 'var(--ln2)', tc: nd[2] === 'i' ? 'var(--wn)' : 'var(--i3)' })) }; }),
      gauge, drivers: D.drivers.map(r => ({ n: r[0], imp: r[1], a: r[2], e: r[3], d: r[4] })),
      risk: D.risk.map(r => { const P2 = v => Math.max(0, Math.min(100, Number.isFinite(v) && Number.isFinite(r.lo) && r.hi > r.lo ? (v - r.lo) / (r.hi - r.lo) * 100 : 50)).toFixed(1); return { k: r.k, at: r.at, v: r.v, cmp: r.cmp, d: r.d, verdict: r.verdict, valP: P2(r.val), refP: P2(r.ref), dc: r.calm === false ? 'var(--wn)' : 'var(--i2)' }; }),
      flowTabs: [['KOSPI', '코스피'], ['KOSDAQ', '코스닥']].map(d => Object.assign({ label: d[1], on: st.flowMk === d[0], pick: () => set({ flowMk: d[0] }) }, seg(st.flowMk === d[0]))),
      flowRows: F.rows.map(r => ({ k: r[0], ph: r[4], v: H.eok(r[1]), c: col(r[1]), w: Math.min(50, Math.abs(r[1]) / F.max * 50).toFixed(1), side: r[1] >= 0 ? 'left:50%' : 'right:50%',
        hasPrev: r[2] !== null, prevP: r[2] !== null ? Q(r[2]) : '50', hasAvg: r[3] !== null, avgP: r[3] !== null ? Q(r[3]) : '50', p: H.eok(r[2]), a: H.eok(r[3]), dd: Number.isFinite(r[1]) && Number.isFinite(r[2]) ? H.eok(r[1] - r[2]) : '—', dc: r[2] !== null ? col(r[1] - r[2]) : 'var(--i3)' })),
      flowSum: F.sum, brV: fixed(br[0], 1) + '%', brW: fixed(br[0], 1), brN: fmt(br[1]) + ' 상승 / ' + fmt(br[2]) + ' 하락', brD: pp(Number.isFinite(br[0]) ? br[0] - 50 : null, 1),
      secTabs: [['inflow', '유입 TOP 5'], ['intraday', '장중 급등']].map(d => Object.assign({ label: d[1], on: st.secTab === d[0], pick: () => set({ secTab: d[0] }) }, seg(st.secTab === d[0]))),
      secRows, secAt: inflow ? (D.sectorsAt || '기준일 미확인') : '공개 장중 관측',
      relay: D.relay.map(r => ({ k: r[0], st: r[1], v: pc(r[2]), c: col(r[2]), w: (Math.min(2, Math.abs(r[2])) / 2 * 50).toFixed(1), side: r[2] >= 0 ? 'left:50%' : 'right:50%' })),
      sortTabs: [['score', '점수'], ['now', '손익비'], ['up', '상승여력'], ['chg', '등락']].map(d => Object.assign({ label: d[1], on: st.sortKey === d[0], pick: () => set({ sortKey: d[0] }) }, seg(st.sortKey === d[0]))),
      rows,
      scoreTabs: [['picks', '종목 선점'], ['macro', '매크로'], ['calls', '콜·풋']].map(d => Object.assign({ label: d[1], on: st.scoreTab === d[0], pick: () => set({ scoreTab: d[0] }) }, seg(st.scoreTab === d[0]))),
      isPicks: st.scoreTab === 'picks', isMacro: st.scoreTab === 'macro', isCalls: st.scoreTab === 'calls',
      days: D.days.map(x => { const pend = x[1] < 0; return { d: x[0], aPos: pend ? 'bottom:50%;height:0%' : bar(x[2]), bPos: pend ? 'bottom:50%;height:0%' : bar(x[3]), aT: pend ? '대기' : pc(x[2]), ac: pend ? 'var(--wn)' : col(x[2]), bT: pend ? '' : pc(x[3]) }; }),
      macroRows: D.macro.map(m => { const mn = Math.min(m[2], m[4]), mx = Math.max(m[3], m[4]), pad = (mx - mn) * 0.3 || 0.1, a0 = mn - pad, a1 = mx + pad, R = v => (v - a0) / (a1 - a0) * 100;
        return { n: m[0], d: m[1], at: m[6], rt: m[7], bl: R(m[2]).toFixed(1), bw: (R(m[3]) - R(m[2])).toFixed(1), ap: R(m[4]).toFixed(1), mark: m[5] ? '범위 안' : '범위 밖', mCol: m[5] ? 'var(--ink)' : 'var(--wn)', dotBg: m[5] ? 'var(--ink)' : 'var(--pn)' }; }),
      callRows: D.verd.map((v,k) => [v,k]).filter(([v]) => callLab[v[0]]).map(([v,k]) => ({ d: D.dates[k], mk: D.tones[v[0]], v: (D.scen[k] ? D.scen[k] + ' → ' : '') + v[1], c: callLab[v[0]][0], cc: callLab[v[0]][1] })),
      voteLong: () => { if (st.vote !== 'long') { set({ vote: 'long' }); this.say(i, '롱 선택을 이 기기에 저장'); } },
      voteShort: () => { if (st.vote !== 'short') { set({ vote: 'short' }); this.say(i, '숏 선택을 이 기기에 저장'); } },
      lOn, sOn, lBg: lOn ? 'var(--up)' : 'transparent', lCol: lOn ? 'var(--onsel)' : 'var(--up)', lBd: lOn ? 'var(--up)' : 'var(--ln2)', sBg: sOn ? 'var(--dn)' : 'transparent', sCol: sOn ? 'var(--onsel)' : 'var(--dn)', sBd: sOn ? 'var(--dn)' : 'var(--ln2)',
      voteNote: st.vote ? '내 선택: ' + (lOn ? '롱' : '숏') + ' · 이 기기에 저장' : '선택은 이 기기에만 저장됩니다.',
      starCount: starN + '종목', noStars: starN === 0, evCount: addN + '건', noEvs: addN === 0,
      boardStars: D.picks.filter(p => st.stars[p.code]).map(p => ({ name: p.name, sec: p.sec, px: fmt(p.px), chg: pc(p.chg), cc: col(p.chg), rr: '손익비 현재가 ' + fixed(p.now, 2) + ' · 진입 시 ' + fixed(p.rr, 2) })),
      boardEvs: D.events.filter(e => st.added[e.id]).map(e => ({ name: e.name, when: e.d + ' ' + e.t + ' KST', rel: e.at > now ? e.at > now ? H.rel(e.at - now) + ' 뒤' : '지난 일정' : '발표됨' })),
      toastOn: !!st.toast, toastMsg: st.toast
    };
  }
  renderVals() {
    const s = this.state;
    return { phones: s.ph.map((st, i) => this.phone(i, st, s.now)) };
  }
};
