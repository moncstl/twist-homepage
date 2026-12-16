/* 지표 시계열 패널 — 위험·수급 행을 누르면 5·10·15·30·60·120·240일 표와
   최근 일별 이력, 추세 차트를 연다(2026-12-15).
   자료: data/indicator-series.json (원천 DB 에서 만든 누적 시계열) */
(function () {
  'use strict';
  var PERIODS = [5, 10, 15, 30, 60, 120, 240];
  var state = { data: null, req: null };
  var dialog = null, titleEl = null, bodyEl = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v, digits) {
    if (v == null || !isFinite(v)) return '—';
    var d = digits == null ? 2 : digits;
    return Number(v).toLocaleString('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: d });
  }
  function signed(v, digits) {
    if (v == null || !isFinite(v)) return '—';
    return (v > 0 ? '+' : (v < 0 ? '−' : '')) + num(Math.abs(v), digits);
  }
  function toneOf(v) { return v == null ? '' : (v > 0 ? 'up' : (v < 0 ? 'down' : 'flat')); }

  function load(cb) {
    if (state.data) return cb(state.data);
    if (!state.req) {
      state.req = fetch(new URL('data/indicator-series.json', document.baseURI), { cache: 'no-cache' })
        .then(function (r) { if (!r.ok) throw Error('indicator-series ' + r.status); return r.json(); })
        .then(function (v) {
          if (!v || v.schema !== 'indicator_series/v1' || !v.series) throw Error('schema');
          state.data = v; return v;
        })
        .catch(function () { state.req = null; return null; });
    }
    state.req.then(cb);
  }

  function ensureDialog() {
    if (dialog) return;
    dialog = document.createElement('dialog');
    dialog.className = 'ind-panel';
    dialog.setAttribute('aria-modal', 'true');
    var head = document.createElement('header');
    head.className = 'ind-head';
    titleEl = document.createElement('h2');
    titleEl.id = 'ind-title';
    dialog.setAttribute('aria-labelledby', 'ind-title');
    var close = document.createElement('button');
    close.type = 'button'; close.className = 'ind-close'; close.textContent = '닫기';
    close.addEventListener('click', function () { dialog.close(); });
    head.append(titleEl, close);
    bodyEl = document.createElement('div');
    bodyEl.className = 'ind-body';
    dialog.append(head, bodyEl);
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
    document.body.append(dialog);
  }

  function windowRow(rows, n, kind) {
    var win = rows.slice(-n);
    if (!win.length) return null;
    var vals = win.map(function (r) { return r.v; });
    var first = vals[0], last = vals[vals.length - 1];
    var sum = vals.reduce(function (a, b) { return a + b; }, 0);
    var avg = sum / vals.length;
    var up = vals.filter(function (v) { return v > 0; }).length;
    var down = vals.filter(function (v) { return v < 0; }).length;
    return {
      n: n, days: win.length, from: win[0].d, to: win[win.length - 1].d,
      value: kind === 'flow' ? sum : avg,
      avg: avg, first: first, last: last,
      change: last - first, up: up, down: down
    };
  }

  function trendSvg(rows, kind) {
    if (rows.length < 2) return '';
    var w = 640, h = 150, L = 4, R = 4, T = 10, B = 10;
    var iw = w - L - R, ih = h - T - B;
    var vals = rows.map(function (r) { return r.v; });
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (kind === 'flow') { var peak = Math.max.apply(null, vals.map(Math.abs)) || 1; lo = -peak; hi = peak; }
    if (lo === hi) { lo = lo - 1; hi = hi + 1; }
    var span = hi - lo;
    var x = function (i) { return L + i * iw / (rows.length - 1); };
    var y = function (v) { return T + ih * (hi - v) / span; };
    var zero = kind === 'flow' ? y(0) : null;
    var body = '';
    if (kind === 'flow') {
      var step = iw / Math.max(1, rows.length), bw = Math.max(1.2, Math.min(7, step * 0.66));
      body = rows.map(function (r, i) {
        var yy = y(r.v), top = Math.min(yy, zero), hh = Math.max(1, Math.abs(yy - zero));
        return '<rect class="' + toneOf(r.v) + '" fill="currentColor" x="' + (x(i) - bw / 2).toFixed(1) + '" y="' + top.toFixed(1)
          + '" width="' + bw.toFixed(1) + '" height="' + hh.toFixed(1) + '"><title>' + esc(r.d + ' ' + signed(r.v, 1)) + '</title></rect>';
      }).join('');
      body += '<path class="ind-axis" d="M0 ' + zero.toFixed(1) + 'H' + w + '"/>';
    } else {
      body = '<path class="ind-line" d="' + rows.map(function (r, i) {
        return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(r.v).toFixed(1);
      }).join(' ') + '"/>';
      body += '<circle class="ind-dot" cx="' + x(rows.length - 1).toFixed(1) + '" cy="' + y(rows[rows.length - 1].v).toFixed(1) + '" r="3"/>';
    }
    return '<svg class="ind-trend" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="'
      + esc(rows.length + '일 추세, 최근 ' + signed(rows[rows.length - 1].v, 2)) + '">' + body + '</svg>';
  }

  function render(key) {
    var s = (state.data.series || {})[key];
    var miss = (state.data.missing || {})[key];
    dialog.hidden = false;
    if (!s) {
      titleEl.textContent = '지표 시계열';
      bodyEl.innerHTML = '<p class="ind-note">' + esc(miss || '이 지표의 누적 시계열이 아직 수집되지 않았습니다.') + '</p>'
        + '<p class="ind-note">값이 모이면 같은 자리에서 5·10·15·30·60·120·240일 표와 추세가 열립니다.</p>';
      return;
    }
    var rows = s.rows;
    var flow = s.kind === 'flow';
    var unit = s.unit ? ' · ' + s.unit : '';
    titleEl.textContent = s.label + unit;
    var last = rows[rows.length - 1];
    var prev = rows.length > 1 ? rows[rows.length - 2] : null;
    var unitFmt = function (v) { return s.unit === '억원' ? signed(v, 0) : num(v, 2); };
    var head = '<p class="ind-sum"><b class="' + toneOf(flow ? last.v : (prev ? last.v - prev.v : null)) + '">'
      + unitFmt(last.v) + '</b><span>' + esc(last.d) + ' 기준 · 확인 ' + rows.length + '일'
      + (prev ? ' · 직전 ' + esc(prev.d.slice(5)) + ' ' + unitFmt(prev.v) + ' (직전 대비 ' + signed(last.v - prev.v, flow ? 0 : 2) + ')' : '') + '</span></p>';

    var table = '<div class="ind-tablewrap"><table class="ind-table"><thead><tr><th>기간</th><th>확인</th><th>'
      + (flow ? '누적' : '평균') + '</th><th>' + (flow ? '1일 평균' : '구간 변화') + '</th><th>최저~최고</th><th>구간</th></tr></thead><tbody>';
    PERIODS.forEach(function (n) {
      var r = windowRow(rows, n, s.kind);
      if (!r) {
        table += '<tr><td>' + n + '일</td><td><span class="ind-cov none">값 없음</span></td><td colspan="4">—</td></tr>';
        return;
      }
      var cov = r.days < n ? '<span class="ind-cov part">' + r.days + '/' + n + '일</span>' : '<span class="ind-cov">' + r.days + '일</span>';
      var win = rows.slice(-n);
      var wv = win.map(function (x) { return x.v; });
      var wlo = Math.min.apply(null, wv), whi = Math.max.apply(null, wv);
      table += '<tr><td>' + n + '일</td><td>' + cov + '</td><td class="num ' + toneOf(flow ? r.value : null) + '"><b>'
        + (flow ? signed(r.value, 0) : num(r.value, 2)) + '</b></td><td class="num ' + toneOf(r.change) + '">'
        + (flow ? signed(r.avg, 0) : signed(r.change, 2)) + '</td><td class="num">' + num(wlo, 2) + '~' + num(whi, 2) + '</td><td class="num">'
        + esc(r.from.slice(5)) + '~' + esc(r.to.slice(5)) + '</td></tr>';
    });
    table += '</tbody></table></div>';

    var recent = rows.slice(-20).reverse();
    var daily = '<details class="ind-daily" open><summary>최근 일별 이력 <em>' + recent.length + '일</em></summary><div class="ind-tablewrap"><table class="ind-table"><thead><tr><th>날짜</th><th>값</th><th>전일 대비</th></tr></thead><tbody>';
    recent.forEach(function (r, i) {
      var before = rows[rows.length - 1 - i - 1];
      var diff = before ? r.v - before.v : null;
      daily += '<tr><td>' + esc(r.d) + '</td><td class="num">' + unitFmt(r.v) + '</td><td class="num ' + toneOf(diff) + '">'
        + (diff == null ? '—' : signed(diff, flow ? 0 : 2)) + '</td></tr>';
    });
    daily += '</tbody></table></div></details>';

    bodyEl.innerHTML = head
      + '<p class="ind-note">값이 확인된 날만 셉니다(0으로 채우지 않음). 기간이 모자라면 확인 일수를 그대로 적습니다.</p>'
      + trendSvg(flow ? rows.slice(-120) : rows.slice(-120), s.kind)
      + '<p class="ind-cap">' + (flow ? '일별 순매수(최근 120일) · 가운데 0' : '일별 값(최근 120일)') + '</p>'
      + table + daily
      + '<p class="ind-note">자료 기준일 ' + esc(last.d) + ' · 매매 추천이 아닙니다.</p>';
  }

  function open(key) {
    ensureDialog();
    titleEl.textContent = '지표 시계열';
    bodyEl.innerHTML = '<p class="ind-note">자료를 불러오는 중입니다…</p>';
    if (!dialog.open) dialog.showModal();
    load(function (data) {
      if (!data) {
        bodyEl.innerHTML = '<p class="ind-note">지표 시계열 자료를 불러오지 못했습니다.</p>';
        return;
      }
      render(key);
    });
  }

  window.RadarIndicator = { open: open, periods: PERIODS };
})();
