# v5 P1 생성기 이식 패치 — `pickle-quant-ops/scripts/build_public_site.py`

> **생성기 미반영 시 다음 평일 18:30 자동 발행에서 이번 P1 변경(index.html·styles.css·app.js·sw.js)이 전부 덮어써진다.**
> 이 문서는 quant 대장이 생성기 원본에 같은 변경을 옮기기 위한 것이다. web 대장은 생성기를 **읽기만** 했고 수정하지 않았다.
> 줄 번호는 2026-11-30 시점 참고값이다. 반드시 `찾을 문자열`로 다시 찾을 것.

정적 HTML 치환의 정답은 `_agents/web/claude/v5p1_patch.py`(치환마다 기대 건수 assert)다. 생성기에서는 같은 결과를 f-string 원본에 직접 넣으면 된다.

## 1. 치환 표

| 파일:줄 앵커(참고) | 찾을 문자열 | 바꿀 문자열 | 이유 |
|---|---|---|---|
| `build_public_site.py:2420` `class="hero"` | 히어로 f-string: `hero-grid > hero-main > hero-pills, ds-strip, h1, lead, stat-grid` + `hero-side` | `wrap` 바로 아래 순서를 `hero-pills` → `h1` → **L1 상황판 마크업(§2)** → `<details class="l2-fold hero-fold" id="fold-top">`(summary §3) → `<div class="l2-body">` → 기존 `hero-grid`(hero-main 안에는 `ds-strip`·`lead`·`stat-grid`만) → `</div></details>` | P1-1 첫 화면 압축. 기존 지수 4장·게이지·미국장 참고는 삭제하지 않고 접기 안으로 |
| `:7040` `id="guide"`, `:923` `id="scorecard"`, `:2567` `id="global"`, `:2854` `id="calendar"`, `:3102` `id="picks"`, `:3193` `id="sectors"`, `:7153` `id="flow"`, `:3302` `id="etf"`, `:3400` `id="content"`, `:3608` `id="watch"` | `<section class="section…" id="X">` 의 `.wrap` 안 전체 | ① section class 끝에 ` l2` 추가 ② 섹션의 첫 `<h2>…</h2>`를 빼서 `<summary class="l2-sum"><h2 class="l2-h">…</h2><span class="l2-line" data-l2="X">—</span><span class="l2-more" aria-hidden="true"></span></summary>`로 ③ `.wrap` 안 나머지 전부를 `<details class="l2-fold" id="fold-X">`+summary+`<div class="l2-body">` … `</div></details>`로 감싼다 | P1-1 L2 접기. 요약 줄 값은 app.js `paintL2()`가 site-data 에서 채운다(정적 숫자 없음) |
| `:819` `EV {signed_pct(tile_ev)} · MDD <span data-bind=` | `EV {…} · MDD <span` | `EV`+GQ(ev)+` {…} · MDD`+GQ(mdd)+` <span` | 툴팁 |
| `:822` `수급 이상 T+1 방향 적중` | `수급 이상 T+1 방향 적중` | `수급 이상 T+1`+GQ(tn)+` 방향 적중` | 툴팁 |
| `:955` `<th>EV</th><th>코스피 대비 초과</th><th>MDD</th>` | 같음 | 각 th 텍스트 뒤에 GQ(ev)·GQ(alpha)·GQ(mdd) | 툴팁 |
| `:2396` `<h3>매크로 방향 점수</h3>` | 같음 | `<h3>매크로 방향 점수`+GQ(macro)+`</h3>` | 툴팁 |
| `:480~491` 큰손 셀 라벨 `순유동성`·`신용 스트레스`·`풋 / 콜 비율` | 셀 `<span>라벨</span>` 출력부 | `<span>라벨`+GQ(netliq/stress/pcr)+`</span>` | 툴팁 |
| 보조 신호 카드(`ex-cell`) `투자자 예탁금`·`신용융자` | `<span>투자자 예탁금</span>` / `<span>신용융자</span>` | 라벨 뒤 GQ(deposit)·GQ(credit) | 툴팁 |
| `:1111` `숏커버 상위 — ` | `<div class="sh-sub">숏커버 상위 — ` | `<div class="sh-sub">숏커버`+GQ(cover)+` 상위 — ` | 툴팁 |
| `:3074` `무효가 · 신호가 깨지는 가격` | `<span>무효가 · ` | `<span>무효가`+GQ(stop)+` · ` | 툴팁(TOP5 5건) |
| `:3076` `손익비 · 진입가·무효가 기준` | `<span>손익비 · ` | `<span>손익비`+GQ(rr)+` · ` | 툴팁(TOP5 5건) |
| `:3022` `atr-badge` | atr 배지 `</span>` 닫힘 | 닫힘 **뒤에** GQ(atr) | 툴팁(배지 밖) |
| 타점 카드 공매도 배지(`sh-badge … title="시장 평균`) | 배지 `</span>` 닫힘 | 닫힘 뒤에 GQ(short) | 툴팁 |
| index `styles.css?v=20261129-v5p0` / `app.js?v=20261129-v5p0` | 같음 | `?v=20261129-v5p1` | 캐시 |
| `:5927` `const CACHE = 'market-radar-v3';` | 같음 | `const CACHE = 'market-radar-v4';` | PWA 캐시 |
| `:5094` app.js 원본 `function jumpTo(id) {` | `if (!el) return false;\n    if (el.tagName === 'DETAILS') el.open = true;` | 그 사이에 `openFolds(el);`, 함수 앞에 §5-1 블록 | 해시·메뉴·검색·뒤로가기 자동 펼침 |
| app.js 원본 `applyExplore` 끝 | `try { sessionStorage.setItem(K.ex, exTab); } catch (e) {}` | 뒤에 `var f = $('#' + exTab + ' details.l2-fold'); if (f) f.open = true;` | 탐색 탭 진입 시 펼침 |
| app.js 원본 `setScreen` | `if (name === 'explore') window.scrollTo(0, 0);` | 뒤에 `if (name === 'watch' && $('#fold-watch')) $('#fold-watch').open = true;` | 관심 화면 펼침 |
| app.js 원본 `renderWatch` 끝(`rail.innerHTML = …` 블록 다음) | `}\n  }` (함수 끝) | 함수 끝 직전에 `paintWatchBits();` | L1 ③·관심 요약 동기화 |
| app.js 원본 `/* ── 16) 초기 상태` | 같음 | 바로 앞에 §5-2 블록 전문 | L1·L2·툴팁 |
| styles.css 끝 | — | §4 블록 전문 추가 | 전부 |

`GQ(key)` = `<button type="button" class="gl-q" data-gloss="{key}" aria-label="{용어} 뜻 보기" aria-expanded="false" aria-controls="glTip">?</button>` (정의 문구는 넣지 않는다 — app.js `GLOSSARY` 한 곳).

## 2. L1 상황판 마크업 (h1 바로 아래)

```html
    <!-- v5 P1-1 L1 상황판: 세 질문의 답을 첫 화면에. 값은 app.js(paintBoard)가 site-data 필드에서만 채운다(정적 값 없음, 없으면 '—') -->
    <div class="l1-board" role="group" aria-label="첫 화면 상황판 — 장 분위기·위험 신호·확인할 것">
      <article class="l1-card l1-mood" aria-labelledby="l1h-mood">
        <div class="l1-head"><h2 id="l1h-mood"><span class="l1-n" aria-hidden="true">1</span>오늘 장 분위기</h2><span class="l1-asof" data-l1="mood-asof">—</span></div>
        <p class="l1-verdict" data-l1="mood-head">—</p>
        <div class="l1-nums" data-l1="mood-nums"></div>
        <p class="l1-sub" data-l1="mood-sub">—</p>
        <div class="l1-links"><a href="#scorecard">성적표 →</a><a href="#global">글로벌 →</a></div>
      </article>
      <article class="l1-card l1-risk" aria-labelledby="l1h-risk">
        <div class="l1-head"><h2 id="l1h-risk"><span class="l1-n" aria-hidden="true">2</span>내 계좌 위험도</h2><span class="l1-tag">공개 지표로 본 시장 위험 · 계좌 정보 미포함</span></div>
        <p class="l1-verdict" data-l1="risk-head">—</p>
        <div class="l1-nums rows" data-l1="risk-nums"></div>
        <div class="l1-links"><a href="#flow">수급·공매도 →</a><a href="#whale">유동성 →</a></div>
      </article>
      <article class="l1-card l1-check" aria-labelledby="l1h-check">
        <div class="l1-head"><h2 id="l1h-check"><span class="l1-n" aria-hidden="true">3</span>오늘 확인할 것</h2><span class="l1-tag">권유 아님 · 확인 항목</span></div>
        <p class="l1-verdict" data-l1="check-head">—</p>
        <div class="l1-nums rows" data-l1="check-nums"></div>
        <div class="l1-links"><a href="#calendar">일정 →</a><a href="#watch">관심 →</a><a href="#scorecard">성적표 →</a></div>
      </article>
    </div>
```

## 3. 히어로 접기 summary

```html
    <details class="l2-fold hero-fold" id="fold-top">
      <summary class="l2-sum"><h2 class="l2-h">지수 4종 · 매크로 방향 점수</h2><span class="l2-line" data-l2="top">—</span><span class="l2-more" aria-hidden="true"></span></summary>
```

## 4. styles.css 추가 블록 (파일 끝)

```css
/* ══════════════════════════════════════════════════════════════════
   v5 P1(2026-11-30) — 첫 화면 압축 · 용어 툴팁 · 모바일 44px · 숫자 고정폭
   · 색은 기존 토큰만 쓴다(새 토큰 2개도 기존 값에서 가져옴). 12px 미만 글자 없음.
   ══════════════════════════════════════════════════════════════════ */
/* L1 판정 글자 토큰 — 초록 '낮음·완화'는 라이트에서 --ok(#0E8A66)가 옅은 면 위 4.5:1 에 못 미쳐 P0 글로벌 모드의 짙은 초록을 쓴다 */
:root{ --l1-ok-ink:var(--ok); --l1-warn-ink:var(--st-lag-ink); }
html[data-theme="light"]{ --l1-ok-ink:#0B6E52; }

/* ── P1-1 히어로 압축: 알약 → h1(한 줄) → L1 상황판 → L2 '지수·매크로 상세' 접기 ── */
.hero{padding:20px 0 16px}
.hero-pills{margin-bottom:10px}
.hero h1{font-size:clamp(24px,2.5vw,32px); margin-bottom:12px}
@media (min-width:761px){
  /* PC 는 부제까지 한 줄로 — <br> 은 지우지 않고 화면에서만 접는다 */
  .hero h1 br{display:none}
  .hero h1 .h1-sub{margin-left:10px}
}

/* L1 상황판 — PC(>760) 3단 / 모바일(≤760) 1단 */
.l1-board{display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; margin:0 0 12px}
.l1-card{display:flex; flex-direction:column; gap:6px; min-width:0; padding:12px 14px;
  border:1px solid var(--line); border-radius:var(--radius-sm); background:var(--surface); box-shadow:var(--shadow)}
.l1-head{display:flex; align-items:baseline; justify-content:space-between; gap:2px 10px; flex-wrap:wrap}
.l1-head h2{font-size:15px; display:flex; align-items:center; gap:7px; letter-spacing:-.02em}
.l1-n{display:inline-grid; place-items:center; width:20px; height:20px; border-radius:6px; font-size:12px; font-weight:850;
  color:var(--text); background:color-mix(in srgb,var(--accent) 22%,transparent)}
.l1-asof,.l1-tag{font-size:12px; color:var(--muted); font-weight:650}
.l1-verdict{font-size:15px; font-weight:800; line-height:1.35; color:var(--text);
  overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
.l1-sub{font-size:12.5px; color:var(--muted); line-height:1.4}
.l1-nums{display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:6px}
.l1-num{min-width:0; padding:5px 8px; border-radius:9px; background:var(--surface-2); border:1px solid var(--line-soft)}
.l1-num span{display:block; font-size:12px; color:var(--muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
.l1-num b{display:block; font-size:14px; font-weight:800; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; color:var(--text)}
.l1-num b small{font-size:12px; font-weight:700; color:var(--muted)}
/* 위험 신호·확인 항목은 한 줄 한 축(축 이름 · 값 · 판정) */
.l1-nums.rows{grid-template-columns:minmax(0,1fr); gap:3px}
.l1-row{display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:baseline; gap:8px;
  padding:3px 0; border-top:1px dashed var(--line-soft); font-size:12.5px}
.l1-row:first-child{border-top:0}
.l1-row>span{color:var(--muted); white-space:nowrap}
.l1-row>span small{font-size:12px}
.l1-row>b{font-weight:750; color:var(--text); min-width:0}
.l1-row>i{font-style:normal; font-size:12px; font-weight:800; white-space:nowrap; color:var(--muted)}
.l1-card .up{color:var(--ink-up)} .l1-card .down{color:var(--ink-down)}
.l1-card .t-ok{color:var(--l1-ok-ink)} .l1-card .t-warn{color:var(--l1-warn-ink)} .l1-card .t-bad{color:var(--ink-up)}
.l1-links{display:flex; flex-wrap:wrap; gap:8px; margin-top:auto; padding-top:2px}
.l1-links a{display:inline-flex; align-items:center; min-height:32px; padding:0 10px; border-radius:8px;
  border:1px solid var(--line); font-size:12.5px; font-weight:700; color:var(--accent-2)}
.l1-links a:hover{border-color:var(--accent-2)}

/* ── P1-1 L2 접기: 제목 + 요약 1줄은 항상 보이고 본문은 첫 방문 시 접힘 ── */
.section.l2{padding:5px 0; border-bottom:0; background:none; scroll-margin-top:72px}
.section.l2.l2-open{padding:22px 0 40px; border-bottom:1px solid var(--line-soft)}
.section.l2:first-of-type{padding-top:10px}
.l2-fold{border:1px solid var(--line); border-radius:var(--radius-sm);
  background:color-mix(in srgb,var(--surface) 72%,transparent)}
.l2-fold[open]{border-color:transparent; background:none}
.l2-sum{list-style:none; cursor:pointer; display:flex; align-items:center; flex-wrap:wrap; gap:2px 14px;
  min-height:52px; padding:8px 14px; border-radius:var(--radius-sm)}
.l2-sum::-webkit-details-marker{display:none}
.l2-sum:hover{background:color-mix(in srgb,var(--surface) 90%,transparent)}
.l2-sum h2.l2-h{font-size:16px; display:flex; align-items:center; gap:9px; margin:0; letter-spacing:-.02em}
.l2-sum h2.l2-h .sico{width:28px; height:28px; border-radius:9px}
.l2-sum h2.l2-h .hd-note{font-size:12px}
.l2-line{flex:1 1 240px; min-width:0; font-size:12.5px; color:var(--muted); font-weight:650; line-height:1.45}
.l2-line b{color:var(--text); font-weight:800}
.l2-more{margin-left:auto; font-size:12px; font-weight:750; color:var(--accent-2); white-space:nowrap}
.l2-more::after{content:'펼치기 ▾'}
.l2-fold[open]>.l2-sum .l2-more::after{content:'접기 ▴'}
.l2-fold[open]>.l2-sum{padding-left:0; padding-right:0; margin-bottom:10px}
.l2-fold[open]>.l2-sum h2.l2-h{font-size:clamp(20px,2.3vw,26px)}
.l2-body{padding:0}
.hero-fold{margin-top:2px}
.hero-fold[open]>.l2-sum h2.l2-h{font-size:16px}

/* ── P1-2 용어 툴팁 '?' — 정의는 app.js GLOSSARY 한 곳, 상자는 페이지에 1개 ── */
.gl-q{position:relative; isolation:isolate; display:inline-grid; place-items:center; width:18px; height:18px;
  margin:0 2px 0 4px; padding:0; vertical-align:1px; border-radius:50%; border:1px solid var(--line);
  background:var(--surface-2); color:var(--muted); font:800 12px/1 var(--font); cursor:help; flex:none}
.gl-q:hover,.gl-q[aria-expanded="true"]{color:var(--text); border-color:var(--accent-2)}
.gl-tip[hidden]{display:none}
.gl-tip{position:fixed; z-index:95; left:0; top:0; max-width:min(300px,calc(100vw - 24px)); padding:10px 12px;
  border-radius:10px; border:1px solid var(--line); background:var(--surface); color:var(--text);
  box-shadow:0 18px 40px -18px rgba(0,0,0,.7); font-size:13px; line-height:1.55; font-weight:550}
.gl-tip b{display:block; font-size:12.5px; font-weight:800; margin-bottom:2px; color:var(--text)}

/* ── P1-4 숫자 고정폭 — 기본값을 상속으로 깔고(새로 그리는 JS 값까지 자동), 문장 영역만 비례폭으로 돌린다 ──
   P0 선택자 목록(위)은 그대로 둔다. 'tnum' 기능 설정 같은 중복 수단은 만들지 않는다. */
body,button,input,select,textarea{font-variant-numeric:tabular-nums}
.lead,.mini-note,.note,.g-body,.g30-card p,.sec-head p,.card-head p{font-variant-numeric:normal}
.lead .chg,.mini-note .num,.mini-note .chg{font-variant-numeric:tabular-nums}

/* ── P1-3 모바일(≤760px) 터치 영역 44px — PC 밀도는 건드리지 않는다 ── */
@media (max-width:760px){
  .l1-board{grid-template-columns:minmax(0,1fr); gap:8px; margin-bottom:10px}
  .l1-card{gap:4px; padding:9px 12px 6px}
  .l1-row{padding:2px 0}
  .l1-links{padding-top:0}
  .l1-links a{min-height:44px; min-width:44px; padding:0 12px}
  .hero{padding:8px 0 12px}
  .hero-pills{margin-bottom:6px}
  .hero h1{font-size:24px; margin-bottom:8px}
  .hero h1 .h1-sub{font-size:15px}

  .iconbtn{width:44px; height:44px; flex:0 0 44px}
  /* 아이콘 버튼을 44px 로 키운 만큼 상단바 간격을 줄여 가로 넘침을 막는다(버튼 사이 간격은 8px 유지) */
  .topbar .wrap{gap:8px}
  .top-actions{gap:8px; margin-left:auto}
  .brand{min-width:0; gap:8px}
  .brand em{letter-spacing:.12em}
  .cal-views{gap:8px}
  .cal-v{min-height:44px; min-width:44px}
  .ds-toggle{min-height:44px}
  .pick-userbar{gap:8px}
  .pick-userbar button{min-height:44px; min-width:44px}
  .rail-ev .ics-btn{min-height:44px; min-width:44px}
  .guide>summary,.tl-fold>summary,.sheet .guide summary{min-height:44px; display:flex; align-items:center}
  .seg-tabs,.exbar-in,.wp-actions,.user-tools{gap:8px}
  .wp-actions .btn{min-height:44px}
  .l2-sum{min-height:52px}
  /* 고정폭 숫자는 비례폭보다 조금 넓다 — 한 줄 고정 칩이 360px 에서 1px 넘치지 않게 줄바꿈을 허용 */
  .asof-chip{white-space:normal; max-width:100%; border-radius:12px}
  /* '?' — 보이는 원은 20px 그대로, 실제 버튼 상자만 44px(음수 여백으로 줄 높이는 그대로) */
  .gl-q{width:44px; height:44px; margin:-13px -11px -13px -9px; border:0; background:none; vertical-align:middle}
  .gl-q::before{content:''; position:absolute; left:50%; top:50%; width:20px; height:20px; transform:translate(-50%,-50%);
    border-radius:50%; border:1px solid var(--line); background:var(--surface-2); z-index:-1}
  .gl-q:hover::before,.gl-q[aria-expanded="true"]::before{border-color:var(--accent-2)}
}
@media (max-width:380px){
  /* 360px 폭: 상단바 좌우 여백·로고만 줄인다(글자 12px 하한 유지) */
  .topbar .wrap{padding:0 12px}
  .brand{font-size:15px}
  .brand .logo{width:26px; height:26px}
}
```

## 5. app.js

### 5-1. jumpTo 앞

```js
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
```

### 5-2. `/* ── 16) 초기 상태` 앞

```js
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

  /* ② 내 계좌 위험도 — 계좌 값은 없다. 공개 지표 3개를 각자 데이터가 말하는 그대로 판정하고,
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

  /* 접힘 상태를 섹션 여백에 반영(접힌 섹션은 한 줄 카드처럼 촘촘하게). 상태는 저장하지 않는다 —
     새로 열면 첫 화면은 언제나 압축 상태(첫 방문자 기준). */
  $$('details.l2-fold').forEach(function (d) {
    var s = d.closest('section');
    function sync() { if (s) s.classList.toggle('l2-open', d.open); }
    d.addEventListener('toggle', sync);
    sync();
  });

  /* ── 18) P1-2 용어 툴팁 — 정의는 여기 한 곳. 숫자·수치는 넣지 않는다(기간 상수 '20일'·'1·5거래일' 제외) ── */
  var GLOSSARY = {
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

```
