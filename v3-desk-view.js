window.V3Desk = class extends window.V3Logic {
  constructor(...a) {
    super(...a);
    this.state = { theme: 'light', density: 'comfy', idx: 'KOSPI', hi: -1, rail: true, sortKey: 'score', open: '', stars: {}, scoreTab: 'picks', secTab: 'inflow', flowMk: 'KOSPI',
      story: '0', vote: '', palette: location.hash==='#search', q: '', toast: '', now: Math.floor(Date.now() / 1000), added: {}, nav: location.hash==='#verify'?4:0, board: false, dataOpen: false };
  }
  componentDidMount() { this.applyPreferences(); this.shortcut = e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); this.openPal(); } }; window.addEventListener('keydown', this.shortcut); this.tick = setInterval(() => this.setState(s => ({ now: Math.floor(Date.now() / 1000) })), 1000); }
  componentWillUnmount() { window.removeEventListener('keydown', this.shortcut); clearInterval(this.tick); clearTimeout(this.tt); }
  openPal() { this.setState({ palette: true, dataOpen: false }); setTimeout(() => { if (this.inp && this.inp.focus) this.inp.focus(); }, 60); }
  say(msg) { clearTimeout(this.tt); this.setState({ toast: msg }); this.tt = setTimeout(() => this.setState({ toast: '' }), 2200); }
  go(id) { setTimeout(() => { try { const el = document.getElementById(id); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {} }, 40); }
  pick(x) {
    const item=this.entity(x.act,x.key,x.label);
    if (item) { location.href=item.href; return; }
    const st = { palette: false, q: '' };
    if (x.act === 'stock') { st.open = x.key; this.setState(st); this.go('top5'); }
    else if (x.act === 'sector' || x.act === 'theme') { st.secTab = 'inflow'; this.setState(st); this.go('sector'); }
    else if (x.act === 'event') { this.setState(st); this.go('events'); }
    else if (x.act === 'index') { st.idx = x.key; st.hi = -1; this.setState(st); this.go('idx'); }
    else this.setState(st);
  }
  helpers() {
    if (this.H) return this.H;
    /* 숫자·아이콘 한 벌은 site-shared.js(window.SiteFmt) 한 곳에서 읽는다. */
    const F = window.SiteFmt;
    if (F && F.helpers) return (this.H = F.helpers());
    const dash = () => '—';
    const none = () => ({ bg: 'transparent', col: 'var(--i2)' });
    return (this.H = { pc: dash, pp: dash, fmt: dash, eok: dash, col: none, rel: dash, hms: dash, seg: none, IC: {} });
  }
  data() { return this.props.data; }
  entity(kind,code,fallback) {
    const m=this.data().entityMaster;
    const name=kind==='stock'?m?.instruments?.[code]?.[0]:kind==='sector'?m?.sectors?.[code]?.n:null;
    return window.RadarEntityAction?.action(kind,code,name||fallback);
  }
  renderVals() {
    const s = this.state, D = this.data(), H = this.helpers();
    const pc = H.pc, pp = H.pp, fmt = H.fmt, col = H.col, seg = H.seg, IC = H.IC;
    const theme = s.theme || (this.props && this.props.theme) || 'light';
    const isK = s.idx === 'KOSPI';
    const upcoming = D.events.filter(e => e.at > s.now);
    const nx = upcoming[0] || {at: 0, name: '예정 발표 없음', d: '', t: '', id: ''};
    const nx3 = upcoming.filter(e => e.imp === '★★★')[0];
    const cdTxt = nx.at ? H.hms(nx.at - s.now) : '—';

    const starN = Object.keys(s.stars).filter(k => s.stars[k]).length, addN = Object.keys(s.added).filter(k => s.added[k]).length, boardN = starN + addN + (s.vote ? 1 : 0);
    /* 메뉴 여섯 개·순서·목적지는 site-shared.js(window.SiteNav) 한 목록에서 온다. */
    const navDefs = (window.SiteNav && window.SiteNav.MENU) || [];
    const navTabs = navDefs.map((m, i) => ({ label: m.label, cur: s.nav === i ? 'page' : 'false', fw: s.nav === i ? 750 : 550, col: s.nav === i ? 'var(--ink)' : 'var(--i2)', bar: s.nav === i ? 'var(--ink)' : 'transparent',
      badge: m.desk === 'board' && boardN > 0, badgeN: String(boardN), pick: () => { if (m.key === 'research') { location.href = m.href; return; } if (m.desk === 'board') this.setState({ nav: i, board: true }); else { this.setState({ nav: i }); this.go(m.desk); } } }));
    const th = k => Object.assign({ on: theme === k, pick: () => this.setState({ theme: k }) }, seg(theme === k));
    const densBtns = [['comfy', '기본'], ['compact', '촘촘']].map(d => Object.assign({ label: d[1], on: s.density === d[0], pick: () => this.setState({ density: d[0] }) }, seg(s.density === d[0])));

    const quotes = D.quotes.slice(0, 6).map(q => ({ ...q, fullAt: q.at, at: V3CompactDate(q.at), d: (q.rawPct>0 ? '▲ ' : q.rawPct<0 ? '▼ ' : '')+q.d, key: q.key || '', to: q.to || 'idx' })).map(q => ({ ...q, entity: this.entity('index',q.key,q.k), on: !!q.key && q.key === s.idx, bd: q.key === s.idx ? 'var(--ink)' : 'var(--ln)', pick: () => { if (q.key) this.setState({ idx: q.key, hi: -1 }); this.go(q.to); } }));

    const concl = D.conclusions.map((x, i) => ({ ...x, icon: [IC.up, IC.shield, IC.stairs, IC.glass][i], bg: ['var(--upb)','var(--nb)','var(--upb)','var(--wnb)'][i], fg: ['var(--up)','var(--ink)','var(--up)','var(--wn)'][i], go: () => this.go(['dir','risk','top5','events'][i]) }));

    const S = D.ser[s.idx], c = S.closes, n = c.length, dI = S.der;
    const lo = Math.min.apply(null, c), hv = Math.max.apply(null, c), span = (hv - lo) || Math.max(1, lo * .05), y0 = lo - span * 0.14, y1 = hv + span * 0.1;
    const Y = v => (1 - (v - y0) / (y1 - y0)) * 300;
    const P = c.map((v, i) => (i * 1000 / (Math.max(1, n - 1))).toFixed(1) + ' ' + Y(v).toFixed(1));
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
    const Lp = i => (i / Math.max(1, n - 1) * 100).toFixed(2), Tp = v => (Y(v) / 3).toFixed(2);
    const li = c.indexOf(lo);
    const vTxt = fmt(S.val, 2), dp = vTxt.indexOf('.');
    const ixCmp = S.cmp.map(r => ({ k: r[0], b: r[1], d: pc(r[2], r[3]), col: col(r[2]) }));
    const railMarks = (S.dates || D.dates).map((d, i) => ({ l: Lp(i), d, mk: D.tones[(D.verd[i] || ['none','판정 없음',''])[0]], op: isK && s.rail ? 1 : 0, dc: s.hi === i ? 'var(--ink)' : 'var(--i3)', tx: i === 0 ? '0' : i === n - 1 ? '-100%' : '-50%',
      aria: d + ' ' + (isK ? (D.verd[i] || ['none','판정 없음',''])[1] : '판정 없음'), enter: () => this.setState({ hi: i }), leave: () => this.setState({ hi: -1 }) }));
    let tip = { on: false, l: '0', t: '0', pos: 'left:0', d: '', close: '', chg: '', col: 'inherit', vsLow: '', hasV: false, v: '', mk: '', s: '' };
    if (s.hi >= 0 && s.hi < n) {
      const i = s.hi, v = D.verd[i] || ['none','판정 없음',''];
      tip = { on: true, l: Lp(i), t: Tp(c[i]), pos: i > (n - 1) / 2 ? 'right:calc(' + (100 - Number(Lp(i))).toFixed(2) + '% + 14px)' : 'left:calc(' + Lp(i) + '% + 14px)',
        d: (S.dates?.[i] || D.dates[i] || '') + ' (' + (D.dows[i] || '') + ')' + (i === n - 1 && S.status ? ' · ' + S.status : ' · 종가'), close: fmt(c[i], 2), chg: pc(S.chg[i]), col: col(S.chg[i]), vsLow: i === li ? '저점' : pc((c[i] / lo - 1) * 100, 1),
        hasV: isK, v: v[1], mk: D.tones[v[0]], s: v[2] };
    }
    const idxTabs = [['KOSPI', '코스피'], ['KOSDAQ', '코스닥']].map(d => Object.assign({ label: d[1], on: s.idx === d[0], pick: () => this.setState({ idx: d[0], hi: -1 }) }, seg(s.idx === d[0])));

    const gauge = D.gauge.map(g => { const st = g[6];
      return { d: g[0], w: g[1], l: g[2], s: g[3], out: st === 'pend' ? '채점 전' : st === 'none' ? '미채점' : g[5],
        oc: st === 'hit' ? 'var(--ink)' : st === 'pend' ? 'var(--wn)' : 'var(--i3)',
        icon: st === 'hit' ? IC.check : st === 'miss' ? IC.x : st === 'pend' ? IC.glass : IC.dot,
        ib: st === 'hit' ? 'var(--sel)' : st === 'pend' ? 'var(--wnb)' : 'var(--wl)', ic: st === 'hit' ? 'var(--onsel)' : st === 'pend' ? 'var(--wn)' : 'var(--i3)',
        bd: st === 'pend' ? 'var(--ink)' : 'var(--ln)', bg: st === 'pend' ? 'var(--pn)' : 'var(--pn2)',
        aria: g[0] + ' 산출, ' + g[1] + ', 롱 ' + g[2] + ' 숏 ' + g[3] + ' ' + g[4] + ', ' + (st === 'hit' ? '다음 날 ' + g[5] + ' 적중' : st === 'miss' ? '다음 날 ' + g[5] + ' 빗나감' : st === 'pend' ? '채점 전' : '다음 날 자료 누락으로 미채점') }; });
    const drivers = D.drivers.map(r => ({ n: r[0], imp: r[1], a: r[2], e: r[3], d: r[4] }));

    const risk = D.risk.map(r => { const P2 = v => Math.max(0, Math.min(100, Number.isFinite(v) && Number.isFinite(r.lo) && r.hi > r.lo ? (v - r.lo) / (r.hi - r.lo) * 100 : 50)).toFixed(1); return { k: r.k, at: r.at, v: r.v, cmp: r.cmp, d: r.d, verdict: r.verdict, valP: P2(r.val), refP: P2(r.ref), dc: r.calm === false ? 'var(--wn)' : 'var(--i2)' }; });

    const fixed = (v,d) => Number.isFinite(v) ? v.toFixed(d) : '—';
    const F = D.flow[s.flowMk];
    const flowTabs = [['KOSPI', '코스피'], ['KOSDAQ', '코스닥']].map(d => Object.assign({ label: d[1], on: s.flowMk === d[0], pick: () => this.setState({ flowMk: d[0] }) }, seg(s.flowMk === d[0])));
    const Q = v => Math.max(0, Math.min(100, 50 + v / F.max * 50)).toFixed(1);
    const flowRows = F.rows.map(r => ({ k: r[0], ph: r[4], v: H.eok(r[1]), c: col(r[1]), w: Math.min(50, Math.abs(r[1]) / F.max * 50).toFixed(1), side: r[1] >= 0 ? 'left:50%' : 'right:50%',
      hasPrev: r[2] !== null, prevP: r[2] !== null ? Q(r[2]) : '50', hasAvg: r[3] !== null, avgP: r[3] !== null ? Q(r[3]) : '50',
      p: H.eok(r[2]), a: H.eok(r[3]), dd: Number.isFinite(r[1]) && Number.isFinite(r[2]) ? H.eok(r[1] - r[2]) : '—', dc: r[2] !== null ? col(r[1] - r[2]) : 'var(--i3)' }));

    /* 시각이 없는 일정(날짜만 있는 BOJ·휴장 등)은 시각 비교로 '지난 일정'이 되면 안 된다 — 날짜로 판정한다. */
    const todayKst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(s.now * 1000));
    const relOf = e => {
      if (e.at > s.now) return H.rel(e.at - s.now) + ' 뒤';
      const day = e.impactDate || e.announcementDate || '';
      if (e.at === null && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
        const gap = Math.round((Date.parse(day + 'T00:00:00+09:00') - Date.parse(todayKst + 'T00:00:00+09:00')) / 86400000);
        if (gap > 0) return 'D-' + gap + ' · 시각 미확인';
        if (gap === 0) return '오늘 · 시각 미확인';
        return '지난 일정';
      }
      return '지난 일정';
    };
    const evs = D.events.map(e => { const added = !!s.added[e.id], k = e.cons, next = e.id === nx.id && e.at > s.now;
      const timestamp = e.announced || (e.impactDate + 'T' + (e.t || ''));
      const out = { eventDay: e.announcementDate, detailHref: 'market-detail.html#event/' + encodeURIComponent(timestamp) + '/' + encodeURIComponent(e.name), d: e.d, t: e.t, name: e.name, imp: e.imp, rel: next ? cdTxt : relOf(e), rw: next ? 700 : 500, rc: next ? 'var(--wn)' : 'var(--i2)',
        next, bg0: next ? 'var(--pn2)' : 'transparent', added, hasCons: !!k, hasMid: !!(k && k[2] !== null), cl: '0', cw: '0', cc: '0', hasNote: !!e.note, note: e.note || '',
        bg: added ? 'var(--sel)' : 'transparent', fg: added ? 'var(--onsel)' : 'var(--ink)', bd: added ? 'var(--sel)' : 'var(--ln2)', icon: added ? IC.check : IC.plus, aria: added ? e.name + ' 내 일정에서 빼기' : e.name + ' 내 일정에 담기',
        toggle: () => { this.setState(x => ({ added: Object.assign({}, x.added, { [e.id]: !x.added[e.id] }) })); this.say(added ? '내 일정에서 뺌 · ' + e.name : '내 일정에 담음 · ' + e.name); } };
      if (k) { const w = k[4] - k[3]; out.cl = ((k[0] - k[3]) / w * 100).toFixed(1); out.cw = ((k[1] - k[0]) / w * 100).toFixed(1); out.cc = k[2] !== null ? ((k[2] - k[3]) / w * 100).toFixed(1) : '0'; }
      return out; });
    const eventDays = Array.from(new Set(evs.map(e => e.eventDay).filter(Boolean))).sort().map(day => ({
      day, items: evs.filter(e => e.eventDay === day)
    }));
    const eventCalendar = s.eventCalendar === true;
    const setEventCalendar = (eventCalendar) => this.setState({ eventCalendar });

    const sorters = { score: (a, b) => b.score - a.score, now: (a, b) => b.now - a.now, up: (a, b) => b.up - a.up, chg: (a, b) => b.chg - a.chg };
    const sortTabs = [['score', '점수'], ['now', '손익비'], ['up', '상승여력'], ['chg', '등락']].map(d => Object.assign({ label: d[1], on: s.sortKey === d[0], pick: () => this.setState({ sortKey: d[0] }) }, seg(s.sortKey === d[0])));
    const rows = D.picks.slice().sort(sorters[s.sortKey]).map(p => {
      const w = (Number.isFinite(p.tg) && Number.isFinite(p.st)) ? p.tg - p.st : 0, pos = v => Number.isFinite(v) && w > 0 ? Math.max(0, Math.min(100,(v - p.st) / w * 100)) : 0, open = s.open === p.code, starred = !!s.stars[p.code], buy = p.grade === '분할 매수';
      const entity=this.entity('stock',p.code,p.name);
      return { rank: p.rank, code: p.code, name: entity?.label||p.name, entity, detailHref:entity?.href, sec: p.sec, score: fixed(p.score, 1), grade: p.grade, pxT: fmt(p.px), chgT: pc(p.chg), chgCol: col(p.chg),
        e2p: pos(p.e2).toFixed(1), ezw: (pos(p.e1) - pos(p.e2)).toFixed(1), pxp: pos(p.px).toFixed(1), stT: fmt(p.st), tgT: fmt(p.tg), eT: fmt(p.e2) + ' – ' + fmt(p.e1),
        upT: pc(p.up, 1), dnT: pc(p.dn, 1), upW: Math.min(100, p.up / 10 * 100).toFixed(1), dnW: Math.min(100, Math.abs(p.dn) / 10 * 100).toFixed(1),
        nowT: fixed(p.now, 2), nowCol: p.now < 1 ? 'var(--wn)' : 'var(--ink)', rrT: fixed(p.rr, 2), rrCol: p.rr < 1 ? 'var(--wn)' : 'var(--i2)', toE: pc(p.toE, 1),
        aIcon: buy ? IC.stairs : IC.pause, aBg: buy ? 'var(--upb)' : 'var(--wnb)', aFg: buy ? 'var(--up)' : 'var(--wn)', aCol: buy ? 'var(--up)' : 'var(--wn)',
        open, chev: open ? 'rotate(180deg)' : 'rotate(0deg)', rowBg: open ? 'var(--pn2)' : 'transparent', toggle: () => this.setState(x => ({ open: x.open === p.code ? '' : p.code })),
        starred, starFill: starred ? 'var(--ink)' : 'none', starStroke: starred ? 'var(--ink)' : 'var(--i3)', starAria: starred ? p.name + ' 내 보드에서 빼기' : p.name + ' 내 보드에 담기',
        star: () => { this.setState(x => ({ stars: Object.assign({}, x.stars, { [p.code]: !x.stars[p.code] }) })); this.say(starred ? '내 보드에서 뺌 · ' + p.name : '내 보드에 담음 · ' + p.name); },
        plan: [['1차 진입', p.e1], ['2차 진입', p.e2], ['목표', p.tg], ['손절', p.st]].map(d => ({ k: d[0], v: fmt(d[1]), d: pc(Number.isFinite(d[1]) && p.px ? (d[1] - p.px) / p.px * 100 : null, 1), dc: col(d[1] - p.px) })),
        rs: p.rs, ind: [['RSI', fixed(p.rsi, 1)], ['외국인 5일', Number.isFinite(p.f5) ? (p.f5 >= 0 ? '+' : '−') + fmt(Math.abs(p.f5)) + '주' : '—'], ['공매도 비중', fixed(p.sh, 2) + '%'], ['PER', fixed(p.per, 2)]].map(d => ({ k: d[0], v: d[1] })) };
    });

    const secTabs = [['inflow', '유입 TOP 5'], ['intraday', '장중 급등']].map(d => Object.assign({ label: d[1], on: s.secTab === d[0], pick: () => this.setState({ secTab: d[0] }) }, seg(s.secTab === d[0])));
    const inflow = s.secTab === 'inflow', XM = 3.6;
    /* 순환매 2단계(확정·관찰)는 site-shared.js 의 한 기준(SiteSignal.sectorTier)을 쓴다. */
    const secTiers = inflow && window.SiteSignal ? window.SiteSignal.sectorTiers(D.sectors) : null;
    const secRows = (inflow ? D.sectors : D.intraday).map(r => { const hot = !!r.hot, vs = inflow ? Number.isFinite(D.sectorBenchmark) ? r.pct - D.sectorBenchmark : null : 0;
      /* 장중 급등 목록에는 업종 id 가 없어 이름으로 유입 목록의 id 를 찾는다(없으면 업종 화면으로). */
      const sid = r.id || (D.sectors || []).find(x => x && x.name === r.name)?.id;
      const entity=this.entity('sector',sid,r.name);
      const tier = inflow && window.SiteSignal ? window.SiteSignal.sectorTier(r) : null;
      const vsCalc = Number.isFinite(vs) ? vs : (Number.isFinite(r.pct) && Number.isFinite(D.sectorBenchmark) ? r.pct - D.sectorBenchmark : null);
      return { name: entity?.label||r.name, entity, noSectorHref: !entity, sectorHref: entity?.href || '#view/market/sectors', sub: r.lead ? '대장 ' + r.lead + (Number.isFinite(r.lc) ? ' ' + pc(r.lc) : '') + ' · 거래대금 ' + r.amt : '거래대금 동반 약함', pctT: pc(r.pct), vsT: vsCalc == null ? '—' : pp(vsCalc), vsCol: vsCalc == null ? 'var(--i3)' : col(vsCalc),
        xW: (Math.min(r.x, XM) / XM * 100).toFixed(1), xC: hot ? 'var(--wnf)' : 'var(--ink)', baseP: (1 / XM * 100).toFixed(1), xT: '×' + fixed(r.x, 2), brT: Number.isFinite(r.br) ? r.br + '%' : '—', st: r.st,
        tier: tier ? tier.label : '', tierWhy: tier ? tier.why : '', tierBg: tier ? tier.bg : 'transparent', tierFg: tier ? tier.fg : 'var(--i2)', tierBd: tier ? tier.bd : 'transparent',
        aIcon: hot ? IC.warn : inflow ? IC.inflow : IC.flat, aBg: hot ? 'var(--wnb)' : 'var(--nb)', aFg: hot ? 'var(--wn)' : 'var(--ink)', aCol: hot ? 'var(--wn)' : 'var(--ink)' }; });
    /* 관찰 종목 신호 옆 적중률 배지 — scorecard.picks 가 없으면 만들지 않는다. */
    const pickSignal = window.SiteSignal ? window.SiteSignal.pickBadge(D.scoreSummary && D.scoreSummary.picks) : { on: false };

    const scoreTabs = [['picks', '종목 선점'], ['macro', '매크로'], ['calls', '콜·풋']].map(d => Object.assign({ label: d[1], on: s.scoreTab === d[0], pick: () => this.setState({ scoreTab: d[0] }) }, seg(s.scoreTab === d[0])));
    const PH = v => Math.min(50, Math.abs(v) / 7 * 50).toFixed(1);
    const bar = v => v >= 0 ? 'bottom:50%;height:' + PH(v) + '%' : 'top:50%;height:' + PH(v) + '%';
    const days = D.days.map(x => { const pend = x[1] < 0; return { d: x[0], hitT: pend ? '' : x[1] + '/5', aPos: pend ? 'bottom:50%;height:0%' : bar(x[2]), bPos: pend ? 'bottom:50%;height:0%' : bar(x[3]),
      aT: pend ? '채점 대기' : pc(x[2]), ac: pend ? 'var(--wn)' : col(x[2]), bT: pend ? '' : '코스피 ' + pc(x[3]) }; });
    const macroRows = D.macro.map(m => { const mn = Math.min(m[2], m[4]), mx = Math.max(m[3], m[4]), pad = (mx - mn) * 0.3 || 0.1, a0 = mn - pad, a1 = mx + pad, R = v => (v - a0) / (a1 - a0) * 100;
      return { n: m[0], d: m[1], at: m[6], rt: m[7], bl: R(m[2]).toFixed(1), bw: (R(m[3]) - R(m[2])).toFixed(1), ap: R(m[4]).toFixed(1), mark: m[5] ? '범위 안' : '범위 밖', mCol: m[5] ? 'var(--ink)' : 'var(--wn)', dotBg: m[5] ? 'var(--ink)' : 'var(--pn)' }; });
    const callLab = { good: ['적중', 'var(--ink)'], part: ['부분', 'var(--ink)'], bad: ['빗나감', 'var(--i3)'], warn: ['전환', 'var(--wn)'], neutral: ['중립', 'var(--i3)'] };
    const callRows = D.verd.map((v,i) => [v,i]).filter(([v]) => callLab[v[0]]).map(([v,i]) => ({ d: D.dates[i], mk: D.tones[v[0]], v: (v[2] ? v[2] + ' → ' : '') + v[1], c: callLab[v[0]][0], cc: callLab[v[0]][1] }));

    const stories = D.stories.map((r, i) => { const open = s.story === String(i); return { kind: r.kind, title: r.title, icon: IC[r.icon] || IC.sector, open, chev: open ? 'rotate(180deg)' : 'rotate(0deg)',
      toggle: () => this.setState(x => ({ story: x.story === String(i) ? '' : String(i) })),
      chips: r.chips.map(c2 => ({ k: c2[0], v: c2[1], vs: c2[2], col: c2[3] ? 'var(--up)' : 'var(--ink)' })),
      nodes: r.nodes.map(nd => ({ k: nd[0], txt: nd[1], tag: nd[2] === 'i' ? '추론' : '관측', bs: nd[2] === 'i' ? 'dashed' : 'solid', bc: nd[2] === 'i' ? 'var(--wnf)' : 'var(--ln2)', tc: nd[2] === 'i' ? 'var(--wn)' : 'var(--i3)' })) }; });

    const relay = D.relay.map(r => ({ k: r[0], st: r[1], v: pc(r[2]), c: col(r[2]), w: (Math.min(2, Math.abs(r[2])) / 2 * 50).toFixed(1), side: r[2] >= 0 ? 'left:50%' : 'right:50%' }));

    const lOn = s.vote === 'long', sOn = s.vote === 'short';
    const q = s.q.trim().toLowerCase();
    const found = q ? D.index.filter(x => (x.label + ' ' + x.sub + ' ' + x.g).toLowerCase().indexOf(q) >= 0) : D.index.filter(x => x.top);
    const results = found.slice(0, 9).map((x, i, a) => ({ g: x.g, label: this.entity(x.act,x.key,x.label)?.label||x.label, entity:this.entity(x.act,x.key,x.label),local:!this.entity(x.act,x.key,x.label), sub: x.sub, head: i === 0 || a[i - 1].g !== x.g, subCol: x.sub.charAt(0) === '−' ? 'var(--dn)' : x.sub.charAt(0) === '+' ? 'var(--up)' : 'var(--i3)', pick: () => this.pick(x) }));
    const chkTone = { '누락': ['var(--wn)', 'var(--wnb)'], '오류': ['var(--up)', 'var(--upb)'], '불일치': ['var(--up)', 'var(--upb)'], '시차': ['var(--wn)', 'var(--wnb)'], '지연': ['var(--wn)', 'var(--wnb)'] };
    const dataItems = D.checks.map(x => ({ st: x[0], k: x[1], v: x[2], c: chkTone[x[0]][0], bg: chkTone[x[0]][1] })).concat(D.okItems.map(x => ({ st: '정상', k: x[0], v: x[1], c: 'var(--i2)', bg: 'var(--wl)' })));
    const br = F.br;

    return {
      ui: window.V3Labels(D, S), theme, density: s.density, navTabs, densBtns, thL: th('light'), thG: th('gray'), thD: th('dark'),
      openPalette: () => this.openPal(),
      closePalette: () => this.setState({ palette: false, q: '' }), palette: s.palette, q: s.q, results, noResults: !!q && results.length === 0,
      setInput: el => { this.inp = el; }, onQ: e => this.setState({ q: e.target.value }),
      onKey: e => { if (e.key === 'Escape') this.setState({ palette: false, q: '' }); else if (e.key === 'Enter' && results.length) results[0].pick(); },
      dataOpen: s.dataOpen, toggleData: () => this.setState(x => ({ dataOpen: !x.dataOpen })), dataItems, checkN: String(D.checks.length),
      quotes, concl,
      idxTabs, hasIndexSeries: n > 0, externalIndex: n === 0, indexUrl: V3IndexLink(s.idx), rail: s.rail, railBg: s.rail ? 'var(--i2)' : 'transparent', toggleRail: () => this.setState(x => ({ rail: !x.rail })), noRail: !isK,
      ixName: S.name, ixEn: S.en, ixV1: vTxt.slice(0, dp), ixV2: vTxt.slice(dp), ixD: (S.pct > 0 ? '▲ ' : '▼ ') + pc(S.pct), ixCol: col(S.pct), ixBg: S.pct > 0 ? 'var(--upb)' : 'var(--dnb)', ixCmp,
      ticks: S.ticks.map(v => ({ v: fmt(v), t: Tp(v) })), showBand: isK && !!D.band, bandT: D.band ? Tp(D.band.high) : '0', bandH: D.band ? (Number(Tp(D.band.low)) - Number(Tp(D.band.high))).toFixed(2) : '0',
      solid: solidPath, gapPath: discontinuities,
      chartAria: S.name + ' 2주 종가. 저점 ' + D.dates[li] + ' ' + fmt(lo, 2) + ', 현재 ' + vTxt,
      lowL: Lp(li), lowT: Tp(lo), lowTxt: '저점 ' + fmt(lo, 2) + ' · ' + D.dates[li], derL: '-100', derT: '0', lastL: Lp(n - 1), lastT: Tp(c[n - 1]),
      onMove: e => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left) / r.width * (Math.max(1, n - 1))))); if (i !== this.state.hi) this.setState({ hi: i }); },
      onLeave: () => this.setState({ hi: -1 }),
      tipOn: tip.on, tipL: tip.l, tipT: tip.t, tipPos: tip.pos, tipD: tip.d, tipClose: tip.close, tipChg: tip.chg, tipCol: tip.col, tipVsLow: tip.vsLow, tipHasV: tip.hasV, tipV: tip.v, tipMk: tip.mk, tipS: tip.s,
      railMarks, gauge, drivers, risk, flowTabs, flowRows, flowSum: F.sum,
      brV: fixed(br[0], 1) + '%', brW: fixed(br[0], 1), brN: fmt(br[1]) + ' 상승 / ' + fmt(br[2]) + ' 하락', brD: pp(Number.isFinite(br[0]) ? br[0] - 50 : null, 1),
      evs, eventDays, eventCalendar, eventListMode: !eventCalendar, showEventsList: () => setEventCalendar(false), showEventsCalendar: () => setEventCalendar(true), sortTabs, rows, secTabs, secRows, verifyVisible: s.nav === navDefs.findIndex(m => m.key === 'verify'), secAt: inflow ? (D.sectorsAt || '기준일 미확인') : '공개 장중 관측',
      pickSignal, secTierLine: secTiers ? secTiers.line : '',
      secTierHelp: '확정 = 주도 지속·2일차 이상 연속 흐름, 또는 점수 90↑ + 상승 비율 60%↑ + 거래대금 1,000억↑ · 그 밖은 관찰',
      secNote: inflow ? '시장 대비 = 업종 등락 − 같은 날 코스피 등락 · 세로선 = 평소 거래대금(×1.00) · 확정 = 주도 지속 또는 점수 90↑·상승 비율 60%↑·거래대금 1,000억↑, 그 밖은 관찰' : '장중 급등 업종은 거래대금 배수가 평소 수준이라 ‘가격만 상승’으로 분류됩니다',
      scoreTabs, isPicks: s.scoreTab === 'picks', isMacro: s.scoreTab === 'macro', isCalls: s.scoreTab === 'calls', days, macroRows, callRows,
      stories, relay,
      voteLong: () => { if (this.state.vote !== 'long') { this.setState({ vote: 'long' }); this.say('롱 선택을 이 기기에 저장'); } },
      voteShort: () => { if (this.state.vote !== 'short') { this.setState({ vote: 'short' }); this.say('숏 선택을 이 기기에 저장'); } },
      lOn, sOn, lBg: lOn ? 'var(--up)' : 'transparent', lCol: lOn ? 'var(--onsel)' : 'var(--up)', lBd: lOn ? 'var(--up)' : 'var(--ln2)', sBg: sOn ? 'var(--dn)' : 'transparent', sCol: sOn ? 'var(--onsel)' : 'var(--dn)', sBd: sOn ? 'var(--dn)' : 'var(--ln2)',
      voteNote: s.vote ? '내 선택: ' + (lOn ? '롱' : '숏') + ' · 이 기기에 저장' : '선택은 이 기기에만 저장됩니다.',
      hub: D.hub.map(h => ({ k: h[0], t: h[1], d: h[2], href: h[3] })),
      boardOpen: s.board, closeBoard: () => this.setState({ board: false, nav: 0 }), boardEmpty: boardN === 0, voted: !!s.vote, myVote: lOn ? '롱' : '숏',
      boardStars: D.picks.filter(p => s.stars[p.code]).map(p => ({ name: p.name, sec: p.sec, px: fmt(p.px), chg: pc(p.chg), cc: col(p.chg), rr: '손익비 ' + fixed(p.now, 2) })), hasStars: starN > 0,
      boardEvs: D.events.filter(e => s.added[e.id]).map(e => ({ name: e.name, when: e.d + ' ' + e.t, rel: e.at > s.now ? e.at > s.now ? H.rel(e.at - s.now) + ' 뒤' : '지난 일정' : '발표됨' })), hasEvs: addN > 0,
      toastOn: !!s.toast, toastMsg: s.toast
    };
  }
};
