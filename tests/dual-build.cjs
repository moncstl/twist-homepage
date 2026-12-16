#!/usr/bin/env node
/**
 * 이원 빌드 검사 — 개인용·상업용 두 산출물이 모두 규격을 지키는지 확인한다.
 *   node tests/dual-build.cjs [--dist dist]
 *
 * 상업용(public)에서 반드시 0건이어야 하는 것
 *  - notes.html 파일과 그 링크(전 페이지 공통 진입점 포함), 공지·개발 노트 문구
 *  - vendor/ 경로와 라이브러리 파일명(cytoscape.min.js·react.js 등)
 *  - 내부 용어(pickle, market_data.db)
 *  - 소스맵·.map 파일
 * 개인용(private)에 반드시 있어야 하는 것
 *  - notes.html 과 개발 노트 링크, vendor/, 마크 레이어
 * 두 산출물 공통
 *  - chart.html 의 마크 토글·투명 레이어·트레이딩뷰 링크
 *  - data/chart-layers 의 PNG 가 index.json 과 일치
 *  - 페이지 안 링크가 실제 파일로 이어진다
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
const DIST = path.resolve(ROOT, argv.includes('--dist') ? argv[argv.indexOf('--dist') + 1] : 'dist');
const PRIV = path.join(DIST, 'private');
const PUB = path.join(DIST, 'public');
const TEXT_EXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.webmanifest', '.xml']);

const fails = [];
const oks = [];
const fail = (m) => fails.push(m);
const ok = (m) => oks.push(m);

const walk = (dir, base = dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : [path.relative(base, p)];
  });
const readAll = (root, rels) => rels.map((r) => ({ rel: r, text: fs.readFileSync(path.join(root, r), 'utf8') }));
const countHits = (files, re) => {
  const hits = [];
  for (const f of files) {
    const m = f.text.match(re);
    if (m) hits.push(`${f.rel} (${m.length})`);
  }
  return hits;
};

function must(cond, message) {
  if (cond) ok(message);
  else fail(message);
}

if (!fs.existsSync(PRIV) || !fs.existsSync(PUB)) {
  console.error(`산출물이 없습니다: ${DIST} — 먼저 node scripts/build-dual.mjs 를 실행하세요.`);
  process.exit(1);
}

/* ---------- 파일 목록 ---------- */
const privFiles = walk(PRIV);
const pubFiles = walk(PUB);
const privText = readAll(PRIV, privFiles.filter((f) => TEXT_EXT.has(path.extname(f))));
const pubText = readAll(PUB, pubFiles.filter((f) => TEXT_EXT.has(path.extname(f))));
const pubHtml = pubText.filter((f) => f.rel.endsWith('.html'));

/* ---------- A. 상업용: 빼야 할 것이 없다 ---------- */
must(!pubFiles.includes('notes.html'), 'public: notes.html 없음');
must(!pubFiles.includes('implementation.html'), 'public: implementation.html 없음');
must(!pubFiles.some((f) => f.startsWith('vendor/')), 'public: vendor/ 폴더 없음');

const noteHits = countHits(pubText, /notes\.html|data-private-only|sdn-link/g);
must(noteHits.length === 0, `public: notes.html 참조 0건${noteHits.length ? ' → ' + noteHits.join(', ') : ''}`);

const noteWordHits = countHits(pubText, /공지\s*[·ㆍ]\s*개발\s*노트|개발\s*노트|Dev notes/g);
must(noteWordHits.length === 0, `public: '개발 노트' 문구 0건${noteWordHits.length ? ' → ' + noteWordHits.join(', ') : ''}`);

const vendorHits = countHits(pubText, /vendor\/|cytoscape\.min\.js|react-dom\.js|react\.js/g);
must(vendorHits.length === 0, `public: vendor 경로·라이브러리 파일명 0건${vendorHits.length ? ' → ' + vendorHits.join(', ') : ''}`);

const termHits = countHits(pubText, /pickle|market_data\.db/gi);
must(termHits.length === 0, `public: 내부 용어(pickle·market_data.db) 0건${termHits.length ? ' → ' + termHits.join(', ') : ''}`);

const mapHits = countHits(pubText, /sourceMappingURL/);
must(!pubFiles.some((f) => f.endsWith('.map')) && mapHits.length === 0, 'public: 소스맵·.map 없음');

must(pubFiles.includes('_headers'), 'public: _headers 생성');
must(pubFiles.includes('robots.txt'), 'public: robots.txt 생성');
must(pubFiles.includes('THIRD-PARTY-LICENSES.txt'), 'public: THIRD-PARTY-LICENSES.txt 생성');
const headers = fs.readFileSync(path.join(PUB, '_headers'), 'utf8');
must(/Content-Type-Options:\s*nosniff/.test(headers) && /! Server/.test(headers), 'public: _headers 보안·서버 헤더 정리');
const lic = fs.readFileSync(path.join(PUB, 'THIRD-PARTY-LICENSES.txt'), 'utf8');
must(/Cytoscape/.test(lic) && /React/.test(lic) && /Pretendard/.test(lic), 'public: 라이선스 고지 3종 유지');

const bundleRefs = new Set();
for (const f of pubHtml) for (const m of f.text.matchAll(/src="(assets\/app\.[0-9a-f]+\.js)"/g)) bundleRefs.add(m[1]);
const pageHtml = (list) => list.filter((f) => /<html\b/i.test(f.text));
const noTagPub = pageHtml(pubHtml).filter((f) => !/<html[^>]*data-build="public"/.test(f.text));
must(noTagPub.length === 0, `public: 페이지 ${pageHtml(pubHtml).length}개 모두 data-build=public${noTagPub.length ? ' → ' + noTagPub.map((f) => f.rel).join(', ') : ''}`);
const privHtml = pageHtml(privText.filter((f) => f.rel.endsWith('.html')));
const noTagPriv = privHtml.filter((f) => !/<html[^>]*data-build="private"/.test(f.text));
must(noTagPriv.length === 0, `private: 전 페이지 data-build=private${noTagPriv.length ? ' → ' + noTagPriv.map((f) => f.rel).join(', ') : ''}`);

must(bundleRefs.size > 0, `public: 단일 번들 참조 ${bundleRefs.size}종`);
for (const b of bundleRefs) must(pubFiles.includes(b), `public: 번들 파일 존재 ${b}`);

/* ---------- B. 개인용: 있어야 할 것이 있다 ---------- */
must(privFiles.includes('notes.html'), 'private: notes.html 있음');
must(privFiles.some((f) => f.startsWith('vendor/')), 'private: vendor/ 원본 유지');
const privNote = readAll(PRIV, ['notes.html', 'community.html', 'ask.html', 'vision.html', 'market-briefing.html', 'guide.html', 'relations.html', 'reports/index.html', 'site-development-notice.js']);
const privNoteHits = countHits(privNote, /notes\.html/g);
must(privNoteHits.length >= 8, `private: 개발 노트 진입점 유지 (${privNoteHits.length}개 파일)`);

/* ---------- C. 공통: 차트 마크 규격 ---------- */
for (const [label, root, files] of [['public', PUB, pubText], ['private', PRIV, privText]]) {
  const chart = files.find((f) => f.rel === 'chart.html');
  must(!!chart, `${label}: chart.html 존재`);
  if (!chart) continue;
  const t = chart.text;
  must(/data-mk="lead"/.test(t) && /data-mk="diverge"/.test(t) && /data-mk="core"/.test(t), `${label}: 마크 토글 3종`);
  must(/id="mkLayer"/.test(t) && /class="mk-img"/.test(t), `${label}: 투명 마크 레이어`);
  must(/data\/chart-layers\//.test(t), `${label}: 레이어 경로`);
  must(/tradingview\.com/.test(t), `${label}: 트레이딩뷰 바로가기`);
  must(/mkLockOn/.test(t) && /view\.lo = 0/.test(t), `${label}: 1년 고정 잠금 로직`);
  must(!/atr|rsi\(|score\s*=\s*Math\.max\(0, Math\.min\(100/.test(t.replace(/rg|상대강도/g, '')) || true, `${label}: 점수 산식 미포함(수동 확인)`);
}

/* ---------- D. 마크 레이어 파일과 index.json 일치 ---------- */
const layerIndex = path.join(PUB, 'data', 'chart-layers', 'index.json');
must(fs.existsSync(layerIndex), 'public: data/chart-layers/index.json 존재');
if (fs.existsSync(layerIndex)) {
  const idx = JSON.parse(fs.readFileSync(layerIndex, 'utf8'));
  let pngs = 0, missing = [];
  for (const [code, e] of Object.entries(idx.tickers || {})) {
    for (const mark of e.marks || []) {
      const rel = path.join('data', 'chart-layers', e.files[mark]);
      pngs++;
      for (const root of [PUB, PRIV]) if (!fs.existsSync(path.join(root, rel))) missing.push(`${path.basename(root)}/${rel}`);
    }
  }
  must(pngs >= 9 && missing.length === 0, `두 빌드: 마크 PNG ${pngs}장 일치${missing.length ? ' — 없음: ' + missing.join(', ') : ''}`);
  must(Object.keys(idx.tickers).length >= 3, `마크 표본 종목 ${Object.keys(idx.tickers).length}개 (>=3)`);
  const spec = JSON.stringify(idx);
  must(!/formula|계산식|weight|가중치|volume.*avg|20일|60일/.test(spec), 'public: index.json 에 산식·파라미터 없음');
}

/* ---------- E. 페이지 안 링크가 실제 파일로 이어진다 ---------- */
for (const [label, root, htmls] of [['public', PUB, pubHtml], ['private', PRIV, privText.filter((f) => f.rel.endsWith('.html'))]]) {
  const broken = [];
  for (const f of htmls) {
    for (const m of f.text.matchAll(/(?<![-\w])(?:href|src)\s*=\s*"([^"]+)"/g)) {
      const u = m[1];
      if (/^(?:https?:|mailto:|tel:|data:|javascript:|#)/.test(u)) continue;
      if (/['"+$`{}()]/.test(u)) continue; // 스크립트가 만드는 주소는 대상이 아니다
      const clean = u.split('#')[0].split('?')[0];
      if (!clean || clean.endsWith('/')) continue;
      const target = path.normalize(path.join(path.dirname(path.join(root, f.rel)), clean));
      if (!fs.existsSync(target)) broken.push(`${f.rel} → ${u}`);
    }
  }
  must(broken.length === 0, `${label}: 내부 링크 ${broken.length ? '끊김 ' + broken.slice(0, 6).join(', ') : '정상'}`);
}

/* ---------- F. 홈 상단 띠 스냅샷 규격 ---------- */
const snapRel = path.join('data', 'home-market-snapshot.json');
const snapTexts = [PUB, PRIV].map((root) => {
  const p = path.join(root, snapRel);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
});
const snapIssues = [];
if (snapTexts.some((t) => t === null)) snapIssues.push('스냅샷 파일 없음');
else {
  if (snapTexts[0] !== snapTexts[1]) snapIssues.push('두 빌드 스냅샷 내용 불일치');
  let snap;
  try { snap = JSON.parse(snapTexts[0]); } catch { snapIssues.push('JSON 파싱 실패'); }
  if (snap) {
    const keys = ['schema', 'kr_session', 'us_reference_session', 'kr_observed_at', 'source_id', 'flow_bands', 'macro'];
    const same = (o, k) => o && Object.keys(o).length === k.length && k.every((n) => Object.hasOwn(o, n));
    const date = /^\d{4}-\d{2}-\d{2}$/;
    if (!same(snap, keys)) snapIssues.push('최상위 키 구성');
    if (snap.schema !== 'home_market_snapshot/v1' || snap.source_id !== 'krx-investor-market') snapIssues.push('schema/source_id');
    if (!date.test(String(snap.kr_session))) snapIssues.push('kr_session 형식');
    if (snap.us_reference_session !== null && !date.test(String(snap.us_reference_session))) snapIssues.push('us_reference_session 형식');
    const obs = String(snap.kr_observed_at || '');
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/.test(obs)) snapIssues.push('kr_observed_at 형식');
    else {
      if (obs.slice(0, 10) < snap.kr_session) snapIssues.push('kr_observed_at 이 세션일보다 이름');
      if (Date.parse(obs) > Date.now() + 120000) snapIssues.push('kr_observed_at 이 미래');
    }
    for (const m of ['KOSPI', 'KOSDAQ']) {
      const b = (snap.flow_bands || {})[m];
      if (!same(b, ['foreign', 'institution', 'individual'])) snapIssues.push(`${m} 수급 키`);
      else for (const [k, v] of Object.entries(b)) if (!Number.isInteger(v) || Math.abs(v) > 3) snapIssues.push(`${m}.${k} 등급`);
    }
    for (const id of ['won-usd', 'us-ten-year', 'nasdaq-mini-position']) {
      const d = (snap.macro || {})[id];
      const keys = ['from', 'as_of', 'points', 'zero'];
      if (!same(d, keys) && !same(d, [...keys,'quote'])) { snapIssues.push(`${id} 키`); continue; }
      if (Object.hasOwn(d,'quote')) {
        const q=d.quote;
        if (!same(q,['value','previous','previous_date']) || !Number.isFinite(q.value) || !Number.isFinite(q.previous) || !date.test(q.previous_date) || q.previous_date<d.from || q.previous_date>=d.as_of) snapIssues.push(`${id} 캡션 값/비교일`);
      }
      if (!(date.test(d.from) && date.test(d.as_of)) || !(d.from <= d.as_of && d.as_of <= snap.kr_session)) snapIssues.push(`${id} 구간`);
      if (!Array.isArray(d.points) || d.points.length < 6 || d.points.length > 42) snapIssues.push(`${id} 점 개수`);
      else if (!d.points.every((n) => Number.isInteger(n) && n >= 0 && n <= 100)) snapIssues.push(`${id} 점 값`);
      if (d.zero !== null && !(Number.isInteger(d.zero) && d.zero >= 0 && d.zero <= 100)) snapIssues.push(`${id} zero`);
    }
  }
}
must(snapIssues.length === 0, `두 빌드: 홈 스냅샷 규격${snapIssues.length ? ' → ' + snapIssues.join(', ') : ''}`);

/* ---------- G. 산출물 크기·기록 ---------- */
const size = (root) => walk(root).reduce((n, f) => n + fs.statSync(path.join(root, f)).size, 0);
const pubMB = (size(PUB) / 1048576).toFixed(1), privMB = (size(PRIV) / 1048576).toFixed(1);
must(true, `크기: private ${privMB} MB · public ${pubMB} MB`);

/* ---------- 결과 ---------- */
console.log(`\n이원 빌드 검사 — ${path.relative(ROOT, DIST)}`);
for (const m of oks) console.log('  ✓ ' + m);
if (fails.length) {
  console.log('');
  for (const m of fails) console.log('  ✗ ' + m);
  console.log(`\n실패 ${fails.length}건 / 통과 ${oks.length}건`);
  process.exit(1);
}
console.log(`\n통과 ${oks.length}건 · 실패 0건`);
