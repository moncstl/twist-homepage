/* 섹션 제목 옆 「?」 — 숫자와 상황을 그림으로 설명하는 팝업 */
(function () {
  var MAP = [
    ['지지', '06'], ['저항', '06'], ['관찰', '06'], ['타점', '06'], ['매물대', '06'],
    ['수급', '04'], ['순매수', '04'], ['공매도', '04'], ['지분율', '04'], ['유통물량', '04'], ['역행', '04'],
    ['지수', '01'], ['매크로', '02'], ['위험', '03'], ['주의', '03'], ['변동성', '03'], ['유동성', '03'],
    ['변수', '05'], ['일정', '05'], ['이벤트', '05'], ['발표', '05'],
    ['섹터', '07'], ['업종', '07'], ['순환매', '07'], ['자금', '07'], ['테마', '07'], ['ETF', '07'], ['비중', '07'],
    ['성적표', '08'], ['검증', '08'], ['적중', '08'], ['보유', '08'], ['평가', '08'],
    ['스토리', '09'], ['콤보', '09'], ['연결', '09'],
    ['글로벌', '10'], ['아시아', '10'], ['유럽', '10'], ['미국장', '10'], ['선물', '10'],
    ['영상', '11'], ['블로그', '11'], ['쇼츠', '11'],
    ['데이터', '12'], ['기준', '12'], ['출처', '12'], ['상태', '12'], ['가이드', '12'], ['규칙', '12'], ['설정', '12'], ['메뉴', '12']
  ];
  var CARDS = {
    '00': {
      t: '이 섹션 읽는 법', img: 'assets/help/story.svg',
      cap: '제목 → 숫자 → 기준 시각 → 앞뒤 섹션 순서로 읽는 기본 틀',
      num: ['제목이 말하는 대상 — 종목·지수·섹터·일정', '숫자의 기준 시각 — 언제 만들어진 값인지', '앞뒤 섹션과의 연결 — 이 숫자가 다음 판단에 어떻게 쓰이는지'],
      when: ['숫자가 처음 보일 때 — 단위와 기준 시각부터', '색과 화살표가 다를 때 — 어느 쪽이 현재 값인지', '다른 화면과 값이 다를 때 — 기준 시각을 먼저 비교'],
      ex: '이 섹션의 숫자 하나만 보지 말고, 바로 옆의 기준 시각과 앞 섹션의 재료를 함께 봅니다. 그래야 숫자가 상황 안에서 의미를 갖습니다.',
      rel: ['01', '06', '12']
    },
    '01': {
      t: '지수와 이동평균', img: 'assets/help/index-ma.svg',
      cap: '현재 지수와 20일·60일 이동평균의 위치를 같은 눈금에 그린 예시',
      num: ['지수 5,260.88 — 지금 시장의 위치', '20일선 — 한 달 평균, 단기 추세', '60일선 — 석 달 평균, 중기 추세'],
      when: ['지수가 20일선 위 — 단기 상승 흐름', '20일선 아래 — 단기 조정', '60일선이 꺾임 — 추세 전환 경계'],
      ex: '지수가 20일선 위에 있으면 눌림을 기다리고, 아래로 종가 이탈하면 추격을 멈춥니다. 두 선의 기울기가 반대면 방향을 정하지 않습니다.',
      rel: ['02', '03', '06']
    },
    '02': {
      t: '매크로 방향 점수', img: 'assets/help/macro-gauge.svg',
      cap: '지표가 예상보다 좋은지 나쁜지를 0~100 한 숫자로 합친 예시',
      num: ['0~100 — 낮을수록 숏, 높을수록 롱', '50 — 방향이 없다는 뜻', '58 — 롱 우위(약), 한쪽으로 기울지 않은 상태'],
      when: ['발표 전 — 점수보다 예상 범위를 봄', '발표 직후 — 예상 상회면 점수 상승', '엇갈린 지표 — 50 근처에서 방향 보류'],
      ex: '점수 하나로 매매하지 않습니다. 어떤 지표가 점수를 움직였는지, 그 지표가 이번 주 핵심인지 함께 봅니다.',
      rel: ['01', '03', '05']
    },
    '03': {
      t: '시장 위험도', img: 'assets/help/risk-gauge.svg',
      cap: 'VIX·신용스프레드·환율을 합쳐 위험 구간을 색으로 나눈 예시',
      num: ['0~15 — 안정', '15~25 — 경계', '25 이상 — 위험, 충격에 취약'],
      when: ['위험도 15 아래 — 추세 전략 유효', '25 위 — 비중 축소·현금 확보', '급등 후 진정 — 반등 후보 관찰'],
      ex: '위험도가 높을 때는 맞히는 것보다 틀렸을 때 버티는 힘이 중요합니다. 손절 폭을 먼저 정합니다.',
      rel: ['02', '04', '10']
    },
    '04': {
      t: '외국인·기관 순매수', img: 'assets/help/flow-bars.svg',
      cap: '같은 기간 외국인·기관·개인의 순매수를 한 줄에 세운 예시',
      num: ['외국인 +2조 8,634억 — 가장 큰 주체', '기관 -1조 240억 — 반대 방향', '합계 +2조 1,273억 — 순유입'],
      when: ['외국인·기관 같은 방향 — 추세 강함', '엇갈림 — 주도권 다툼, 방향 보류', '개인만 매수 — 반등 신뢰도 낮음'],
      ex: '합계가 플러스여도 한 주체만 사고 있으면 오래가지 않습니다. 누가 사는지까지 나눠 봅니다.',
      rel: ['01', '03', '07']
    },
    '05': {
      t: '경제 일정과 시간', img: 'assets/help/calendar.svg',
      cap: '발표 시각과 한국장 반영일을 나눠 본 타임라인 예시',
      num: ['발표 시각 — 원천 국가의 현지 시간', '반영일 — 한국장이 반응하는 날', '다음 확인 — 결과를 다시 보는 시각'],
      when: ['FOMC·CPI — 발표 전 방향 금지', '한국장 마감 뒤 발표 — 다음 날 반영', '동시만기 — 수급이 겹치는 날'],
      ex: '같은 “오늘 발표”라도 밤에 나오면 한국장은 내일 반응합니다. 날짜보다 시각을 먼저 봅니다.',
      rel: ['02', '03', '10']
    },
    '06': {
      t: '관찰 구간 — 지지와 저항', img: 'assets/help/support-resistance.svg',
      cap: '최근 60거래일 종가로 지지·저항을 잡고 현재가와의 거리를 표시한 예시',
      num: ['아래 지지 178,000원 — 최근 저점이 반복해서 막아선 가격', '현재가 187,000원 — 지지까지 -4.8%, 저항까지 +4.3%', '위 저항 195,000원 — 최근 고점에서 매물이 나온 가격'],
      when: ['박스권 — 지지와 저항 사이에서 오르내릴 때', '돌파 — 저항을 종가로 넘고 거래량이 늘 때', '이탈 — 지지를 종가로 깨면 손절 기준'],
      ex: '지지까지 -4.8%인데 저항까지 +4.3%라면, 기대 수익보다 손실 여지가 큰 자리입니다. 이럴 때는 비중을 줄이거나 돌파 확인 후 들어가는 편이 낫습니다.',
      rel: ['01', '04', '07']
    },
    '07': {
      t: '섹터 자금 이동', img: 'assets/help/sector-map.svg',
      cap: '타일 크기를 거래대금, 색을 등락률로 바꾼 섹터 지도 예시',
      num: ['타일 크기 — 거래대금, 돈이 몰린 정도', '색 — 등락률, 빨강 상승·파랑 하락', '상승 비율 — 섹터 안에서 오른 종목 수'],
      when: ['거래대금 배수 상승 — 자금 유입 초기', '등락률만 높고 거래대금 작음 — 신뢰도 낮음', '상승 비율 100% — 과열 경계'],
      ex: '등락률 1위보다 거래대금이 평균의 몇 배인지가 먼저입니다. 돈이 실린 상승인지 확인합니다.',
      rel: ['04', '06', '08']
    },
    '08': {
      t: '성적표 읽는 법', img: 'assets/help/scorecard.svg',
      cap: '방향·경로·위험 회피를 나눠 채점한 예시',
      num: ['방향 적중 67% — 오를지 내릴지 맞힌 비율', '경로 적중 80% — 목표가까지 간 비율', '위험 회피 100% — 손실을 줄인 비율'],
      when: ['표본 10건 미만 — 참고만', '방향은 맞고 경로가 틀림 — 진입가 문제', '위험 회피 하락 — 손절 규칙 점검'],
      ex: '맞힌 횟수보다 틀렸을 때 얼마나 잃었는지가 중요합니다. 표본이 적으면 결론을 내리지 않습니다.',
      rel: ['02', '07', '12']
    },
    '09': {
      t: '오늘의 스토리', img: 'assets/help/story.svg',
      cap: '재료 → 반응 → 자금 → 결과로 이어지는 흐름 예시',
      num: ['재료 — FOMC, 실적, 수주', '반응 — 금리·환율·지수 선물', '자금 — 외국인·기관 순매수', '결과 — 종가와 다음 날 방향'],
      when: ['재료와 반응이 반대 — 해석 필요', '반응과 자금이 같음 — 추세 신뢰', '결과만 좋고 자금 없음 — 반등 지속성 낮음'],
      ex: '뉴스 하나로 결론을 내리지 않고, 시장이 그 뉴스를 어느 쪽으로 소화했는지 순서대로 확인합니다.',
      rel: ['02', '04', '10']
    },
    '10': {
      t: '글로벌 릴레이', img: 'assets/help/global.svg',
      cap: '아시아·유럽·미국·선물의 시간대와 등락을 한 화면에 놓은 예시',
      num: ['아시아 -0.04% — 한국·일본·중국', '유럽 +0.78% — 독일·영국·프랑스', '미국 +1.76% — 전일 정규장', '선물 -0.62% — 다음 본장 대기'],
      when: ['아시아 약세 → 유럽 강세 — 방향 불일치', '미국 강세 → 선물 약세 — 차익실현 경계', '모두 같은 방향 — 추세 신뢰'],
      ex: '앞 시장이 좋았다고 뒤 시장이 좋은 것은 아닙니다. 시간대별로 끊어서 봅니다.',
      rel: ['01', '03', '05']
    },
    '11': {
      t: '영상과 상세 분석', img: 'assets/help/video.svg',
      cap: '영상 요약과 블로그 상세 분석의 역할을 나눈 예시',
      num: ['길이 50초 — 핵심만 요약', '공개 상태 — 공개·비공개·검수', '블로그 — 근거와 계산 과정'],
      when: ['영상만 봄 — 결론만 남음', '블로그까지 봄 — 숫자의 출처 확인', '비공개 — 검수 전 자료로 취급'],
      ex: '영상에서 본 숫자는 블로그나 원문에서 기준 시각과 함께 다시 확인합니다.',
      rel: ['09', '12', '08']
    },
    '12': {
      t: '데이터 기준 시각', img: 'assets/help/source-time.svg',
      cap: '같은 숫자도 기준 시각이 다르면 다른 사실이 되는 이유를 그린 예시',
      num: ['기준 시각 06:10 — 숫자가 만들어진 때', '마지막 확인 06:12 — 내가 본 때', '다음 확인 09:00 — 다시 볼 때'],
      when: ['화면마다 숫자가 다름 — 기준 시각 비교', '장중·마감·지연 — 상태 확인', '정정 공시 — 이전 숫자 폐기'],
      ex: '숫자가 다르면 어느 쪽이 틀렸다기보다 기준 시각이 다를 수 있습니다. 시각을 먼저 맞춥니다.',
      rel: ['05', '08', '10']
    }
  };
  var KEY = {
    '00': '제목 → 숫자 → 기준 시각 순서로 보면 이 섹션이 하는 일이 바로 잡힙니다.',
    '01': '지수가 20일선 위면 단기 상승, 아래면 조정입니다. 60일선 기울기가 추세를 확인합니다.',
    '02': '50이 중립입니다. 58은 롱 우위지만 한쪽으로 크게 기울지 않은 상태입니다.',
    '03': '15 아래는 안정, 25 위는 충격에 취약한 구간입니다.',
    '04': '외국인과 기관이 같은 방향이면 추세가 강하고, 엇갈리면 주도권 다툼입니다.',
    '05': '발표 시각과 한국장 반영일은 다를 수 있습니다. 밤 발표는 다음 날 반영됩니다.',
    '06': '지지까지 -4.8%, 저항까지 +4.3%면 손실 여지가 더 큰 자리입니다. 돌파 확인 전 비중을 줄입니다.',
    '07': '타일 크기는 거래대금, 색은 등락률입니다. 돈이 실린 상승인지 먼저 봅니다.',
    '08': '맞힌 횟수보다 틀렸을 때 얼마나 잃었는지가 중요합니다. 표본 10건 미만은 참고만 합니다.',
    '09': '재료 → 반응 → 자금 → 결과 순서가 끊기면 결론도 약해집니다.',
    '10': '앞 시장이 좋았다고 뒤 시장이 좋은 것은 아닙니다. 시간대별로 끊어 봅니다.',
    '11': '영상은 요약, 블로그는 근거입니다. 숫자는 원문과 기준 시각으로 다시 확인합니다.',
    '12': '숫자가 다르면 틀렸다기보다 기준 시각이 다를 수 있습니다. 시각을 먼저 맞춥니다.'
  };

  function pick(text) {
    for (var i = 0; i < MAP.length; i++) if (text.indexOf(MAP[i][0]) !== -1) return MAP[i][1];
    return null;
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function style() {
    if (document.getElementById('helpStyle')) return;
    var st = document.createElement('style');
    st.id = 'helpStyle';
    st.textContent = [
      '.sec-help,.metric-help{display:inline-grid;place-items:center;vertical-align:middle;min-width:1.45em;min-height:1.45em;margin-inline-start:.3em;border:1px solid currentColor;border-radius:50%;background:none;color:inherit;padding:0;cursor:pointer;font:700 .8em/1 system-ui}',
      '.metric-help{margin-inline-start:.45em}',
      '.sec-help:focus-visible,.metric-help:focus-visible{outline:2px solid currentColor;outline-offset:2px}',
      '.help-modal[hidden]{display:none}',
      '.help-modal{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;padding:18px}',
      '.hm-back{position:absolute;inset:0;background:#000b;backdrop-filter:blur(4px)}',
      '.hm-card{position:relative;width:min(640px,100%);max-height:90vh;overflow:auto;background:#121820;border:1px solid #39434f;border-radius:16px;padding:16px 16px 14px;box-shadow:0 24px 80px #000c;color:#e9edf2;font:14px/1.55 Pretendard,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo",system-ui,sans-serif}',
      '.hm-head{display:flex;align-items:flex-start;gap:8px;margin-bottom:8px}',
      '.hm-head h2{font-size:1rem;line-height:1.4;margin:2px 0 0;flex:1}',
      '.hm-kicker{display:block;color:#9aa5b1;font-size:.68rem;margin-bottom:2px;letter-spacing:.02em}',
      '.hm-close{background:none;border:0;color:#9aa5b1;font-size:1.4rem;line-height:1;cursor:pointer;padding:0 4px}',
      '.hm-figure{margin:0 0 8px}',
      '.hm-figure img{display:block;width:100%;height:auto;border-radius:10px;border:1px solid #2b3541;background:#121820}',
      '.hm-cap{color:#9aa5b1;font-size:.68rem;margin-top:4px}',
      '.hm-key{font-size:.98rem;line-height:1.5;font-weight:700;color:#fff;margin:9px 0 8px;letter-spacing:-.01em}',
      '.hm-chips{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:7px 0 9px}',
      '.hm-chip{background:#171f29;border:1px solid #2b3541;border-radius:8px;padding:7px 8px;font-size:.72rem;line-height:1.4;color:#c6d0dc}',
      '.hm-line{display:flex;gap:8px;font-size:.78rem;line-height:1.5;margin:4px 0;color:#c9d6e6}',
      '.hm-line b{flex:0 0 46px;color:#9aa5b1;font-weight:600;white-space:nowrap}',
      '.hm-links{display:flex;flex-wrap:wrap;gap:7px;margin-top:9px}',
      '.hm-links a{display:inline-flex;border:1px solid #3a434f;border-radius:8px;padding:5px 8px;color:#e9edf2;text-decoration:none;font-size:.74rem;background:#1c222a}',
      '.hm-links a.primary{border-color:#7fb2ff88;background:#7fb2ff16}',
      '@media(max-width:520px){.hm-card{padding:12px}.hm-chips{grid-template-columns:1fr}}'
    ].join('\n');
    document.head.appendChild(st);
  }
  var opener = null;
  function ensure() {
    style();
    if (document.getElementById('helpModal')) return;
    var d = document.createElement('div');
    d.id = 'helpModal'; d.className = 'help-modal'; d.hidden = true;
    d.innerHTML = '<div class="hm-back" data-hm-close></div><div class="hm-card" role="dialog" aria-modal="true" aria-labelledby="hmTitle">' +
      '<div class="hm-head"><div><span class="hm-kicker">한눈에 보기</span><h2 id="hmTitle"></h2></div><button class="hm-close" type="button" data-hm-close aria-label="닫기">×</button></div>' +
      '<figure class="hm-figure"><img id="hmImg" alt=""><figcaption class="hm-cap" id="hmCap"></figcaption></figure>' +
      '<div class="hm-key" id="hmKey"></div><div class="hm-chips" id="hmChips"></div>' +
      '<div class="hm-line"><b>이럴 때</b><span id="hmWhen"></span></div>' +
      '<div class="hm-line"><b>주의</b><span id="hmWarn"></span></div>' +
      '<div class="hm-links"><a class="primary" id="hmGuide" href="guide.html">긴 설명 보기</a><a id="hmFile" href="#" target="_blank" rel="noopener">그림 파일 열기</a></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target.closest('[data-hm-close]')) close(); });
    document.addEventListener('keydown', function (e) {
      if (d.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      if (e.key === 'Tab') {
        var items = d.querySelectorAll('button, a[href]');
        if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items[items.length - 1].focus(); }
        if (!e.shiftKey && document.activeElement === items[items.length - 1]) { e.preventDefault(); items[0].focus(); }
      }
    }, true);
  }
  function close() {
    var d = document.getElementById('helpModal');
    if (!d || d.hidden) return;
    d.hidden = true;
    if (opener) { opener.setAttribute('aria-expanded', 'false'); if (opener.isConnected) opener.focus({preventScroll:true}); }
    opener = null;
  }
  function open(no, label, invoker) {
    var c = CARDS[no] || CARDS['00'];
    ensure();
    document.getElementById('hmTitle').textContent = label || c.t;
    var img = document.getElementById('hmImg');
    img.src = c.img; img.alt = c.t + ' 그림 설명';
    document.getElementById('hmCap').textContent = c.cap;
    document.getElementById('hmKey').textContent = KEY[no] || c.ex;
    document.getElementById('hmChips').innerHTML = (c.num || []).slice(0, 3).map(function (v) {
      return '<div class="hm-chip">' + esc(v) + '</div>';
    }).join('');
    document.getElementById('hmWhen').textContent = (c.when && c.when[0]) || '';
    document.getElementById('hmWarn').textContent = (c.when && (c.when[1] || c.when[c.when.length - 1])) || '';
    document.getElementById('hmGuide').href = 'guide.html#s' + no;
    document.getElementById('hmFile').href = c.img;
    var d = document.getElementById('helpModal'); d.hidden = false;
    opener = invoker || document.activeElement;
    if (opener) opener.setAttribute('aria-expanded', 'true');
    d.querySelector('.hm-card').scrollTop = 0;
    d.querySelector('.hm-close').focus({preventScroll:true});
  }

  function run() {
    /* 2026-12-12 UI·UX 2단계 #18 — 「?」는 섹션 제목(h2.l2-h) 한 곳에만 하나.
       카드·패널 제목마다 붙던 97개를 섹션당 1개로 줄이고, 이름은 제목과 분리해
       화면 낭독기가 제목을 두 번 읽지 않게 한다. */
    var heads = document.querySelectorAll('h2.l2-h');
    for (var i = 0; i < heads.length; i++) {
      var h = heads[i];
      if (h.querySelector('.sec-help')) continue;
      if (h.closest('.help-modal')) continue;
      var txt = (h.textContent || '').replace(/\s+/g, ' ').trim().replace(/^(\d{1,2})(?=[^\d\s])/, '$1 ');
      if (!txt) continue;
      var no = pick(txt);
      if (!no) {
        if (/\d{6}/.test(txt)) no = '06';
        else if (txt.length > 60 && /(쇼츠|영상|블로그|분석)/.test(txt)) no = '11';
        else no = '00';
      }
      var last = h.lastChild;
      if (last && last.nodeType === 3) last.nodeValue = last.nodeValue.replace(/\s*\?\s*$/, '');
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'sec-help';
      /* 보이는 글자는 '?', 읽히는 이름은 '이 섹션의 보는 법' — 제목 글자는 넣지 않는다 */
      b.title = txt.slice(0, 28) + ' — 보는 법';
      b.setAttribute('aria-label', '이 섹션의 보는 법');
      b.setAttribute('aria-haspopup', 'dialog');
      b.setAttribute('aria-expanded', 'false');
      b.textContent = '?';
      b.addEventListener('click', (function (n, l) {
        return function (e) {
          e.preventDefault();
          e.stopPropagation();  /* <summary> 안에서 눌러도 접히지 않게 */
          open(n, l, this);
        };
      })(no, txt));
      h.appendChild(document.createTextNode(' '));
      h.appendChild(b);
    }
    /* 예전 규칙이 붙여 둔 카드·패널 제목의 「?」는 지운다 */
    var old = document.querySelectorAll('h3 > .sec-help, .card h2 > .sec-help, .td-head .sec-help');
    for (var k = 0; k < old.length; k++) old[k].remove();
  }
  function a11y() {
    var m = document.querySelectorAll('.l2-more');
    for (var i = 0; i < m.length; i++) m[i].setAttribute('aria-hidden', 'true');
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest?.('button[data-metric-help]');
    if (!b) return;
    e.preventDefault();
    open(b.dataset.metricHelp, b.dataset.metricLabel, b);
  });
  function boot() { style(); run(); a11y(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  /* 지연 생성 섹션과 화면 전환만 따라간다(예전 1.5초 반복은 깜박임의 원인이었다). */
  setTimeout(run, 900);
  window.addEventListener('hashchange', function () { setTimeout(run, 120); });
})();
