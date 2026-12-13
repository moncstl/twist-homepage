'use strict';
/* 공개 페이지 공통 머리글 검사 (2026-12-10, hp-common-header)
 *
 * 모든 공개 HTML 이 같은 로고·같은 6개 메뉴·같은 목적지·같은 전역 기준 시각을 쓰는지 확인한다.
 * 기준 시각은 페이지에 박지 않고 data/search.json 한 값에서 읽으므로, 머리글 안에 날짜가 적혀 있으면 실패한다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');

const MENU = [
  ['오늘', 'index.html'],
  ['시장', 'market-summary.html'],
  ['종목', 'market-detail.html#view/explore/picks'],
  ['리서치', 'reports/index.html'],
  ['검증', 'market-detail.html#view/verify/scorecard'],
  ['내 보드', 'market-detail.html#view/my/watch'],
];

/* [파일, 머리글 루트, 이 페이지가 속한 메뉴] */
const PAGES = [
  ['market-briefing.html', '', '리서치'],
  ['etf-filings.html', '', '시장'],
  ['source-guide.html', '', null],
  ['implementation.html', '', null],
  ['chart.html', '', null],
  ['news.html', '', null],
  ['heatmap.html', '', null],
  ['relations.html', '', null],
  ['guide.html', '', '검증'],
  ['glossary/index.html', '../', '리서치'],
  ['reports/index.html', '../', '리서치'],
  ['reports/market-qa.html', '../', '리서치'],
  ['reports/2026-12-08-autozone.html', '../', '리서치'],
  ['reports/2026-12-08-lig.html', '../', '리서치'],
  ['reports/2026-12-10-fomc-after.html', '../', '리서치'],
];

for (const [file, root, current] of PAGES) {
  const html = fs.readFileSync(file, 'utf8');
  const headers = html.match(/<header class="site-chrome[^"]*"[^>]*>/g) || [];
  assert.equal(headers.length, 1, file + ': 공통 머리글은 페이지당 하나여야 합니다');
  const start = html.indexOf(headers[0]);
  const block = html.slice(start, html.indexOf('</header>', start));
  assert.ok(/data-sc-root="[^"]*"/.test(block), file + ': data-sc-root 가 없습니다');
  assert.ok(block.includes('href="' + root + 'index.html" aria-label="세상을비틀다 홈"'), file + ': 로고 홈 링크');
  assert.ok(block.includes('data-sc-date'), file + ': 전역 기준 시각 자리가 없습니다');
  assert.ok(!/20\d\d-\d\d-\d\d/.test(block.replace(/data-sc-[a-z-]+/g, '')),
    file + ': 머리글에 날짜를 박으면 안 됩니다(전역 값은 data/search.json)');
  const links = [...block.matchAll(/<a href="([^"]+)"[^>]*>(오늘|시장|종목|리서치|검증|내 보드)<\/a>/g)]
    .map((m) => [m[2], m[1]]);
  assert.deepEqual(links, MENU.map(([label, href]) => [label, root + href]), file + ': 6개 메뉴·순서·목적지');
  const currents = [...block.matchAll(/<a href="([^"]+)" aria-current="page">(오늘|시장|종목|리서치|검증|내 보드)<\/a>/g)]
    .map((m) => m[2]);
  assert.deepEqual(currents, current ? [current] : [], file + ': aria-current');
  assert.ok(html.includes('<link rel="stylesheet" href="' + root + 'site-chrome.css?v='),
    file + ': site-chrome.css');
  assert.ok(html.includes('<script defer src="' + root + 'site-chrome.js?v='),
    file + ': site-chrome.js');
}

/* 시장 홈·시장 상세는 자체 앱 머리글(v3)이 같은 6개 메뉴를 그린다. */
const deskView = fs.readFileSync('v3-desk-view.js', 'utf8');
assert.ok(deskView.includes("['오늘', 'top'], ['시장', 'sector'], ['종목', 'top5'], ['리서치', 'research'], ['검증', 'verify'], ['내 보드', 'board']"),
  'v3-desk-view.js: 시장 홈 6개 메뉴');
assert.ok(deskView.includes("d[1] === 'research'"), 'v3-desk-view.js: 리서치 탭 목적지');
assert.ok(deskView.includes('verifyVisible: s.nav===4'), 'v3-desk-view.js: 검증 탭 위치(5번째)');

const deskTemplate = fs.readFileSync('v3-desk.template.html', 'utf8');
assert.ok(!deskTemplate.includes('v3-market-briefing-link'), 'v3-desk.template.html: 리서치 탭과 겹치는 링크 제거');
assert.ok(!deskTemplate.includes('v3-our-reports-link'), 'v3-desk.template.html: 리서치 탭과 겹치는 링크 제거');

const deskNav = fs.readFileSync('v3-desk.js', 'utf8');
/* 2026-12-12 UI·UX 1단계 #2: 상단 내비는 v3-desk.js 가 아니라 한 목록(site-menu)이 그린다. */
assert.ok(!deskNav.includes("desktopNav=el('nav','td-top-nav')"), 'v3-desk.js: 상단 내비를 따로 만들지 않는다');
const menuSource = fs.readFileSync('ui-phase1.js', 'utf8');
for (const label of ['오늘', '시장', '종목', '리서치', '검증', '내 보드']) {
  assert.ok(menuSource.includes("label: '" + label + "'"), 'ui-phase1.js: 메뉴 정의에 ' + label);
}
assert.ok(menuSource.includes("href: 'reports/index.html'"), 'ui-phase1.js: 리서치 목적지');
assert.ok(menuSource.includes("const TABS = ['today', 'market', 'stocks', 'verify', 'my']"), 'ui-phase1.js: 모바일 하단 탭 5개');

const detail = fs.readFileSync('market-detail.html', 'utf8');
assert.ok(detail.includes('class="tabbar"'), 'market-detail.html: 모바일 탭 자리(JS가 한 목록으로 그린다)');
assert.ok(detail.includes('ui-phase1.js'), 'market-detail.html: 메뉴·기준일 배지 스크립트');
/* 2026-12-12 UI·UX 2단계(중간·낮음 #8~#24) */
assert.ok(detail.includes('ui-phase2.js'), 'market-detail.html: 2단계 UI 마감 스크립트');
assert.ok(detail.includes('ui-phase2.css'), 'market-detail.html: 2단계 스타일');
assert.equal((detail.match(/<footer class="footer">/g) || []).length, 1, 'market-detail.html: 푸터는 페이지당 하나');
assert.ok(!/&#8204;|&#8203;|[\u200b-\u200d]/.test(detail), 'market-detail.html: 숫자 사이 제로폭 문자 없음');
const phase2 = fs.readFileSync('ui-phase2.js', 'utf8');
assert.ok(phase2.includes("'#scorecard': '#view/verify/scorecard'"), 'ui-phase2.js: 옛 해시 → #view 경로');
assert.ok(phase2.includes('calc-details'), 'ui-phase2.js: 성적표 계산 방법 접기');
const help = fs.readFileSync('section-help.js', 'utf8');
assert.ok(/querySelectorAll\('h2\.l2-h'\)/.test(help), 'section-help.js: 「?」는 섹션 제목 하나에만');
assert.ok(!/setInterval\(run/.test(help), 'section-help.js: 반복 재그리기(깜박임) 없음');
const notice = fs.readFileSync('site-development-notice.js', 'utf8');
assert.ok(!notice.includes('showModal'), 'site-development-notice.js: 모달 창을 쓰지 않는다(상단 한 줄 공지)');
assert.ok(notice.includes('다시 보지 않기'), 'site-development-notice.js: 다시 보지 않기 저장');
const css = fs.readFileSync('styles.css', 'utf8');
assert.equal((css.match(/grid-template-columns:repeat\(6,1fr\)/g) || []).length, 0, 'styles.css: 하단 탭 6칸 규칙은 5칸으로 바꾼다');
assert.ok(css.includes('grid-template-columns:repeat(5,minmax(0,1fr))'), 'styles.css: 하단 탭 5칸');

/* 시장 홈·데스크톱 대시보드는 같은 파일이어야 한다(tests/home-routing.cjs 와 같은 전제). */
assert.equal(fs.readFileSync('market-summary.html', 'utf8'), fs.readFileSync('desktop-dashboard.html', 'utf8'));

console.log('공통 머리글: 6개 메뉴·전역 기준 시각·앱 머리글 정합 확인.');
