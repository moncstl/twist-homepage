'use strict';
/* 기업 관계도 검사 (2026-12-11, relations.html)
 *
 * 원장(data/company-relations.json)과 화면(relations.html / relations.js)이 서로 어긋나지 않는지,
 * 그리고 공개해도 되는 것만 들어 있는지 확인한다.
 *  - 모든 관계는 양 끝 기업이 노드에 있어야 하고, 유형은 3종 안이어야 한다.
 *  - 출처는 1차 자료 도메인만 허용한다(공시·연차보고서·공식 보도자료).
 *  - 금액이 적힌 관계는 금액 근거 문구(amount_note)가 있어야 한다.
 *  - 개인정보·내부 용어·추정 표시가 들어가면 실패한다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');

const root = __dirname + '/..';
const data = JSON.parse(fs.readFileSync(root + '/data/company-relations.json', 'utf8'));
const html = fs.readFileSync(root + '/relations.html', 'utf8');
const js = fs.readFileSync(root + '/relations.js', 'utf8');

/* ── 1) 원장 구조 ─────────────────────────────────────── */
assert.equal(data.schema, 'company-relations/v1', '원장 스키마 표기');
assert.match(data.as_of, /^\d{4}-\d{2}-\d{2}$/, '기준일 형식');
assert.match(data.checked_on, /^\d{4}-\d{2}-\d{2}$/, '원문 확인일 형식');

const nodes = data.nodes || [];
const edges = data.edges || [];
assert.ok(nodes.length >= 8 && nodes.length <= 12, '노드는 8~12개: ' + nodes.length);
assert.ok(edges.length >= 12, '관계는 12건 이상: ' + edges.length);

const ids = new Set();
for (const n of nodes) {
  assert.ok(n.id && /^[a-z0-9-]+$/.test(n.id), '노드 id 형식: ' + n.id);
  assert.ok(!ids.has(n.id), '노드 id 중복: ' + n.id);
  ids.add(n.id);
  for (const key of ['name', 'name_en', 'country', 'role']) {
    assert.ok(typeof n[key] === 'string' && n[key].trim(), `노드 ${n.id} 의 ${key}`);
  }
}

const types = Object.keys(data.types || {});
assert.deepEqual(types.sort(), ['equity', 'order', 'supply'], '관계 유형은 3종');
const seen = new Set();
const edgeIds = new Set();
for (const e of edges) {
  assert.ok(e.id && !edgeIds.has(e.id), '관계 id 중복/누락: ' + e.id);
  edgeIds.add(e.id);
  assert.ok(types.includes(e.type), '알 수 없는 유형: ' + e.type);
  seen.add(e.type);
  assert.ok(ids.has(e.from), `관계 ${e.id} 의 from 이 노드에 없음: ${e.from}`);
  assert.ok(ids.has(e.to), `관계 ${e.id} 의 to 가 노드에 없음: ${e.to}`);
  assert.notEqual(e.from, e.to, '자기 자신과의 관계 금지: ' + e.id);
  assert.ok(typeof e.item === 'string' && e.item.trim(), '품목/내용 누락: ' + e.id);
  assert.ok(typeof e.period === 'string' && e.period.trim(), '기간 누락: ' + e.id);
  assert.ok(e.source && typeof e.source.url === 'string', '출처 누락: ' + e.id);
  assert.ok(e.source.publisher && e.source.title && e.source.date, '출처 표기 누락: ' + e.id);
  assert.ok(['direct', 'combined'].includes(e.evidence), '근거 수준 표기: ' + e.id);
  if (e.amount) {
    assert.ok(e.amount_note && e.amount_note.trim(), '금액이 있으면 근거 표기가 필요: ' + e.id);
  } else {
    assert.ok(e.amount_note && /비공개|없음/.test(e.amount_note), '금액이 없으면 비공개 표기: ' + e.id);
  }
}
for (const t of types) assert.ok(seen.has(t), '쓰이지 않는 유형: ' + t);

/* ── 2) 출처는 1차 자료 도메인만 ──────────────────────── */
const ALLOW = [
  'www.sec.gov', 'sec.gov', 'data.sec.gov',
  'dart.fss.or.kr',
  'pr.tsmc.com',
  'news.samsung.com',
  'news.skhynix.com',
  'investors.micron.com',
  'www.intc.com', 'intc.com',
  'www.yna.co.kr',
];
function checkSource(url, where) {
  let u;
  try { u = new URL(url); } catch { assert.fail(where + ': URL 형식 오류 ' + url); }
  assert.equal(u.protocol, 'https:', where + ': https 만 허용');
  assert.ok(ALLOW.includes(u.hostname), where + ': 허용되지 않은 출처 도메인 ' + u.hostname);
}
for (const e of edges) {
  checkSource(e.source.url, e.id);
  for (const s of e.extra_sources || []) checkSource(s.url, e.id + ' 보조출처');
}

/* ── 3) 개인정보·내부 용어·추정 금지 ──────────────────── */
const raw = JSON.stringify({ nodes: data.nodes, edges: data.edges });
const forbidden = [
  /(?<![\d-])\d{6}-\d{7}(?![\d-])/,   // 주민등록번호 형태
  /(?<![\d-])\d{3}-\d{2}-\d{6}(?![\d-])/, // 사업자/외국인등록 형태(EDGAR 접수번호는 제외)
  /계좌\s*번호/,
  /잔고/,
  /보유종목/,
  /pickle/i,
  /core\.json/,
  /대략|추정\s*[:：]|약\s*\d+\s*억/,
];
for (const re of forbidden) {
  assert.ok(!re.test(raw), '원장에 넣으면 안 되는 표현: ' + re);
}

/* ── 4) 화면이 원장을 실제로 읽는가 ───────────────────── */
assert.ok(js.includes("'data/company-relations.json'"), 'relations.js 가 원장을 읽어야 함');
assert.ok(fs.existsSync(root + '/data/company-relations.json'), '원장 파일 존재');
assert.ok(html.includes('<script defer src="vendor/cytoscape.min.js"></script>'), 'Cytoscape 로컬 사본');
assert.ok(!/cdn\.jsdelivr\.net\/npm\/cytoscape/.test(html), 'Cytoscape 는 CDN 이 아니라 로컬 사본');
assert.ok(html.includes('<script defer src="relations.js?v='), 'relations.js 로드');
assert.ok(html.includes('<link rel="stylesheet" href="relations.css?v='), 'relations.css 로드');
for (const id of ['rel-graph', 'rel-panel', 'rel-filters', 'rel-stats', 'rel-table-body', 'rel-fallback', 'rel-hint', 'rel-fit']) {
  assert.ok(html.includes('id="' + id + '"'), '화면에 #' + id + ' 가 필요');
  assert.ok(js.includes("'" + id + "'"), 'relations.js 가 #' + id + ' 를 찾아야 함');
}
const vendor = fs.readFileSync(root + '/vendor/cytoscape.min.js', 'utf8');
assert.ok(vendor.length > 100000, 'Cytoscape 사본이 비어 있지 않아야 함');
assert.ok(/cytoscape/i.test(vendor.slice(0, 400)), 'Cytoscape 사본 머리말');

/* 필터 3종이 화면 문구와 일치하는가 */
for (const label of ['납품·공급', '발주·계약', '투자·지분']) {
  assert.ok(data.types && Object.values(data.types).some((t) => t.label === label), '유형 이름: ' + label);
}

console.log(
  `기업 관계도: 노드 ${nodes.length} · 관계 ${edges.length} · 유형 ${types.length}종 · 출처 도메인 ${ALLOW.length}종 확인.`
);
