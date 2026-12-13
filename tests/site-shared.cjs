'use strict';
/* 공통 출처(site-shared.js) 검사 — 메뉴·숫자 표기·신호 배지 (2026-12-13)
 *
 * 화면 파일마다 다시 적지 않도록 옮긴 한 목록이 실제로 같은 값을 내는지, 값이 없을 때 배지를
 * 만들지 않는지, 실제 data/core.json 으로 확정·관찰이 갈리는지 확인한다.
 */
const assert = require('node:assert/strict');
global.window = {};
require('../site-shared.js');
const { SiteNav, SiteFmt, SiteSignal } = window;

/* 1) 메뉴 — 6개(리서치 포함), 모바일 하단 탭 5개 */
assert.equal(SiteNav.MENU.length, 6, '상단 메뉴 6개');
assert.deepEqual(SiteNav.MENU.map((m) => m.key), ['today', 'market', 'stocks', 'research', 'verify', 'my']);
assert.deepEqual(SiteNav.TABS, ['today', 'market', 'stocks', 'verify', 'my'], '모바일 탭 5개');
assert.deepEqual(SiteNav.tabs().map((m) => m.tab), ['today', 'market', 'stocks', 'verify', 'board']);
assert.equal(SiteNav.byKey('research').href, 'reports/index.html');
assert.equal(SiteNav.byKey('research').tab, null, '리서치는 하단 탭에 넣지 않는다');
assert.equal(SiteNav.byKey('my').desk, 'board');
/* 공통 머리글(site-chrome) 목록도 같은 메뉴에서 나온다 — 6개·같은 순서·같은 키 */
assert.deepEqual(SiteNav.CHROME.map((m) => m.key), SiteNav.MENU.map((m) => m.key), '머리글도 메뉴 6개와 같은 순서');
assert.equal(SiteNav.CHROME[3].path, 'reports/index.html');
assert.equal(SiteNav.activeKey('verify/content'), 'research');
assert.equal(SiteNav.activeKey('explore/picks'), 'stocks');
assert.equal(SiteNav.activeKey('home'), 'today');

/* 2) 숫자 — 부호 −(U+2212), 조·억, 손익비·퍼센트 */
assert.equal(SiteFmt.pc(-5.36), '−5.36%');
assert.equal(SiteFmt.pc(1.9), '+1.90%');
assert.equal(SiteFmt.pp(0.7566666), '+0.76%p');
assert.equal(SiteFmt.num(-0.8), '−0.8');
assert.equal(SiteFmt.signed(1.185), '+1.19');
assert.equal(SiteFmt.price(0), '—');
assert.equal(SiteFmt.price(194500), '194,500');
assert.equal(SiteFmt.eok(6103.5), '+6,104억');
assert.equal(SiteFmt.eok(12345), '+1조 2,345억');
assert.equal(SiteFmt.eok(null), '—');
assert.equal(SiteFmt.ratio(21, 30), '21/30 (70%)');
assert.equal(SiteFmt.ratio(0, 0), '—');
assert.equal(SiteFmt.fixed(2.386, 2), '2.39');
assert.equal(SiteFmt.col(-1), 'var(--dn)');

/* 3) 신호 배지 — 실제 scorecard.picks 기준, 값이 없으면 생략 */
const badge = SiteSignal.pickBadge({ n: 30, graded: 30, hit: 21, avg: 1.9416666, bench: 1.185, period: '2026-11-25 ~ 2026-12-02' });
assert.equal(badge.on, true);
assert.equal(badge.short, '적중 21/30 (70%)');
assert.match(badge.text, /평균 \+1\.94%/);
assert.match(badge.text, /초과 \+0\.76%p/);
assert.match(badge.title, /2026-11-25 ~ 2026-12-02 기준 · 30건/);
assert.equal(SiteSignal.pickBadge(null).on, false);
assert.equal(SiteSignal.pickBadge({}).on, false);
assert.equal(SiteSignal.pickBadge({ graded: 0, hit: 0 }).on, false, '채점 0건이면 만들지 않는다');
assert.equal(SiteSignal.pickBadge({ graded: 5, hit: 9 }).on, false, '적중이 채점보다 클 수 없다');
assert.ok(!/원|price|null|NaN/.test(badge.text), '공개 화면에 가격·결측 표기를 넣지 않는다');

/* 4) 순환매 2단계 — 연속·주도는 확정, 약한 1일차는 관찰, 강한 1일차는 확정 */
const tier = (x) => SiteSignal.sectorTier(x).label;
assert.equal(tier({ state: '주도 지속', score: 80 }), '확정');
assert.equal(tier({ state: '유입 2일차', score: 70 }), '확정');
assert.equal(tier({ state: '유입 1일차', score: 93.4, breadth: 69.8, value_eok: 6103.5 }), '확정');
assert.equal(tier({ state: '유입 1일차', score: 91.1, breadth: 88.9, value_eok: 827.3 }), '관찰');
assert.equal(tier({ state: '유입 1일차(약)', score: 83.2, breadth: 58.4, value_eok: 6183.1 }), '관찰');
assert.equal(SiteSignal.sectorTier(null), null);

/* 5) 실제 공개 자료와 대조 — data/core.json (가격 필드는 쓰지 않는다) */
const core = require('../data/core.json');
const realBadge = SiteSignal.pickBadge(core.scorecard.picks);
assert.equal(realBadge.short, '적중 ' + core.scorecard.picks.hit + '/' + core.scorecard.picks.graded +
  ' (' + Math.round(core.scorecard.picks.hit / core.scorecard.picks.graded * 100) + '%)');
const tiers = SiteSignal.sectorTiers(core.sectors.inflow);
const labels = core.sectors.inflow.map((x) => SiteSignal.sectorTier(x).label);
assert.equal(tiers.confirmed, labels.filter((x) => x === '확정').length);
assert.equal(tiers.watch, labels.filter((x) => x === '관찰').length);
assert.ok(tiers.confirmed >= 1 && tiers.watch >= 1, '실제 유입 목록이 확정·관찰 두 단계로 갈린다');
console.log('공통 출처: 메뉴 6/5 · 숫자 · 신호 배지 · 순환매 2단계 확인.', labels.join(' '));
