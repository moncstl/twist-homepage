/* 섹션 제목 옆 「?」 — 해당 섹션의 '보는 법' 카드로 연결 */
(function () {
  var MAP = [
    ['지수', '01'], ['매크로', '02'], ['위험', '03'], ['순매수', '04'],
    ['변수', '05'], ['일정', '05'], ['관찰', '06'], ['섹터', '07'],
    ['성적표', '08'], ['검증', '08'], ['스토리', '09'], ['글로벌', '10'],
    ['영상', '11'], ['데이터 기준', '12'], ['출처', '12']
  ];
  function pick(text) {
    for (var i = 0; i < MAP.length; i++) if (text.indexOf(MAP[i][0]) !== -1) return MAP[i][1];
    return null;
  }
  function run() {
    var heads = document.querySelectorAll('h2, h3, .l2-h, summary > h2, summary > h3');
    for (var i = 0; i < heads.length; i++) {
      var h = heads[i];
      if (h.querySelector('.sec-help')) continue;
      var txt = (h.textContent || '').replace(/\s+/g, ' ').trim();
      if (!txt) continue;
      var no = pick(txt);
      if (!no) continue;
      var a = document.createElement('a');
      a.className = 'sec-help';
      a.href = 'guide.html#s' + no;
      a.title = txt.slice(0, 24) + ' 보는 법';
      a.setAttribute('aria-label', txt.slice(0, 24) + ' 보는 법 열기');
      a.textContent = '?';
      h.appendChild(document.createTextNode(' '));
      h.appendChild(a);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
  // 화면이 다시 그려지는 경우를 대비해 가볍게 한 번 더
  setTimeout(run, 1200);
})();
