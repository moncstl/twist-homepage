#!/usr/bin/env node
/**
 * 단일 소스 이원 빌드 — dist/private(개인용) · dist/public(상업용)
 *
 * 같은 소스 한 벌에서 두 산출물을 만들고, 둘 다 tests/dual-build.cjs 검사를 통과해야 성공으로 본다.
 *   node scripts/build-dual.mjs            # 빌드 + 검사
 *   node scripts/build-dual.mjs --no-test  # 빌드만
 *   node scripts/build-dual.mjs --out dist # 산출 폴더 지정(기본 dist)
 *
 * 상업용(public)에서 하는 일
 *  - notes.html·implementation.html 파일째 제외, 전 페이지의 '공지·개발 노트' 링크 제거(data-private-only)
 *  - vendor/*.js 를 페이지별 단일 번들 assets/app.<hash>.js 로 합치고 라이선스 고지는 THIRD-PARTY-LICENSES.txt 한 파일로
 *  - _headers(보안·불필요 헤더 정리)·robots.txt 생성
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const outArg = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : null;
const OUT = path.resolve(ROOT, outArg || 'dist');
const RUN_TEST = !argv.includes('--no-test');

/* 소스 한 벌에서 두 산출물 모두에 넣지 않는 것(개발·운영 부산물) */
const SKIP_TOP = new Set([
  '.git', '.github', 'dist', 'node_modules', '__pycache__', '.cache', '.tmp', '.DS_Store',
  'scripts', 'tests', 'tools', '_agents', 'docs',
  'AGENTS.md', 'CLAUDE.md', 'README.md', 'pr3.md', 'work_pr2.md', 'public-calendar.test.cjs', '.gitignore',
]);
/* 상업용에서만 빼는 것 */
const PRIVATE_ONLY_FILES = new Set(['notes.html', 'implementation.html']);
const PRIVATE_ONLY_DIRS = new Set(['vendor']);
/* 상업용에서 빠져야 하는 경로(폴더 중첩 표기). data/private 은 지수 일별 원본처럼
   공개 화면에 싣지 않는 자료를 두는 곳이다(홈 정책: 현물 지수 원본 가격 차트 미표시). */
const PRIVATE_ONLY_PATHS = ['data/private'];
const TEXT_EXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest', '.txt', '.xml']);

const log = (...a) => console.log(...a);
const sha = (buf) => crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10);
const walk = (dir, base = dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : [path.relative(base, p)];
  });

function copyTree(src, dest, skip = new Set()) {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    const from = path.join(src, e.name), to = path.join(dest, e.name);
    if (e.isDirectory()) copyTree(from, to, new Set());
    else fs.copyFileSync(from, to);
  }
}

/* @private-only:start / :end 줄 사이를 지운다 (HTML 주석·#·// 어느 표기든) */
function stripLineBlocks(text) {
  const out = [];
  let skip = false;
  for (const line of text.split('\n')) {
    if (/^\s*(?:\/\*|#|\/\/)\s*@private-only:start/.test(line)) { skip = true; continue; }
    if (/^\s*(?:\/\*|#|\/\/)\s*@private-only:end/.test(line)) { skip = false; continue; }
    if (!skip) out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}

/* 페이지 공통 정리: 개인 전용 링크·블록 제거 */
function stripPrivate(html) {
  let out = stripLineBlocks(html)
    .replace(/\/\* @private-only:start \*\/[\s\S]*?\/\* @private-only:end \*\//g, '')
    .replace(/<a\b[^>]*\bdata-private-only\b[^>]*>[\s\S]*?<\/a>/g, '');
  // 링크를 빼고 남은 구분자(·) 정리
  out = out.replace(/(?:\s*·\s*){2,}/g, ' · ').replace(/\s*·\s*(?=<\/(?:nav|footer|div|p)>)/g, '');
  return out;
}

/* 앞머리 라이선스 주석과 소스맵 참조만 제거(코드 안의 문자열은 건드리지 않는다) */
function stripComments(code) {
  let out = code.replace(/^\uFEFF?/, '');
  const lead = out.match(/^\s*\/\*[\s\S]*?\*\/\s*/);
  if (lead) out = out.slice(lead[0].length);
  out = out.replace(/\/\/[#@]\s*sourceMappingURL=\S+\s*$/gm, '');
  return out.trim() + '\n';
}

/* 상업용에서 라이브러리 파일명이 드러나지 않게 바꾼다(코드가 쓰는 전역 이름은 그대로 둔다) */
const SCRUB = [
  [/vendor\/(?:cytoscape\.min|react-dom|react)\.js/g, 'assets/app.js'],
  [/cytoscape\.min\.js/g, 'assets/app.js'],
  [/react-dom\.js/g, 'assets/app.js'],
  [/\breact\.js/g, 'assets/app.js'],
];
const scrub = (s) => SCRUB.reduce((a, [re, to]) => a.replace(re, to), s);

/* 어느 빌드인지 페이지에 남긴다 — 개인용 전용 링크를 런타임에 가르는 기준 */
function tagBuild(html, build) {
  let out = html.replace(/<html\b([^>]*)>/i, (m, attrs) => `<html${attrs} data-build="${build}">`);
  if (!/name="twist-build"/.test(out)) {
    out = out.replace(/<head>/i, `<head>\n<meta name="twist-build" content="${build}">`);
  }
  return out;
}

function writeFile(p, content) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}

/* vendor/*.js 를 한 파일로 합치고, 같은 조합은 같은 번들을 재사용한다 */
function bundleVendor(distPublic, htmlFiles, stats) {
  const cache = new Map(); // key: vendor paths joined -> bundle rel path
  for (const rel of htmlFiles) {
    const file = path.join(distPublic, rel);
    let html = fs.readFileSync(file, 'utf8');
    const tags = [...html.matchAll(/[ \t]*<script\b[^>]*\bsrc="((?:\.\/)?vendor\/[^"]+\.js)"[^>]*><\/script>\s*\n?/g)];
    if (!tags.length) continue;
    const deps = tags.map((m) => m[1].replace(/^\.\//, ''));
    const key = deps.join('|');
    let bundleRel = cache.get(key);
    if (!bundleRel) {
      const body = deps
        .map((d) => stripComments(fs.readFileSync(path.join(ROOT, d), 'utf8')))
        .join('\n;\n');
      const name = `app.${sha(body)}.js`;
      bundleRel = `assets/${name}`;
      writeFile(path.join(distPublic, bundleRel), body);
      cache.set(key, bundleRel);
      stats.bundles.push({ bundle: bundleRel, bytes: Buffer.byteLength(body), from: deps });
    }
    // 첫 vendor 태그 자리에 번들 하나만 남기고 나머지 태그는 지운다
    let first = true;
    html = html.replace(/[ \t]*<script\b[^>]*\bsrc="((?:\.\/)?vendor\/[^"]+\.js)"[^>]*><\/script>\s*\n?/g, (m) => {
      if (!first) return '';
      first = false;
      return `<script defer src="${bundleRel}"></script>\n`;
    });
    fs.writeFileSync(file, html);
  }
}

const HEADERS = `# Cloudflare Pages 응답 헤더 — 상업용(공개) 산출물
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), camera=(), microphone=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
  X-Permitted-Cross-Domain-Policies: none
  ! Server
  ! X-Powered-By
  ! X-AspNet-Version

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/data/chart-layers/*
  Cache-Control: public, max-age=3600

/data/*
  Cache-Control: public, max-age=600
`;

function licenses(distPublic) {
  const parts = [
    ['Cytoscape.js (MIT)', 'vendor/CYTOSCAPE-LICENSE.txt'],
    ['React (MIT)', 'vendor/REACT-LICENSE.txt'],
    ['Pretendard (SIL Open Font License 1.1)', 'vendor/PRETENDARD-OFL.txt'],
  ];
  const body = parts
    .map(([name, f]) => {
      const p = path.join(ROOT, f);
      return `============================================================\n${name}\n============================================================\n\n${fs.existsSync(p) ? fs.readFileSync(p, 'utf8').trim() : '(license text unavailable)'}\n`;
    })
    .join('\n');
  writeFile(
    path.join(distPublic, 'THIRD-PARTY-LICENSES.txt'),
    `세상을비틀다 — 상업용 산출물에 포함된 오픈소스 고지\n\n` +
      `이 사이트는 아래 오픈소스를 사용합니다. 각 라이선스 전문은 해당 저작권자의 것입니다.\n\n${body}`
  );
}

function build() {
  fs.rmSync(OUT, { recursive: true, force: true });
  const priv = path.join(OUT, 'private');
  const pub = path.join(OUT, 'public');
  const stats = { bundles: [], stripped: {} };

  /* 1) 개인용 — 소스 전체(개발 부산물 제외) */
  copyTree(ROOT, priv, SKIP_TOP);
  for (const rel of walk(priv).filter((f) => f.endsWith('.html'))) {
    const file = path.join(priv, rel);
    fs.writeFileSync(file, tagBuild(fs.readFileSync(file, 'utf8'), 'private'));
  }
  /* 2) 상업용 — 같은 소스에서 개인 전용 파일·폴더만 빼고 */
  copyTree(ROOT, pub, new Set([...SKIP_TOP, ...PRIVATE_ONLY_FILES, ...PRIVATE_ONLY_DIRS]));

  /* 3) 상업용 페이지 정리 */
  const pubFiles = walk(pub).filter((f) => TEXT_EXT.has(path.extname(f)));
  const htmlFiles = pubFiles.filter((f) => f.endsWith('.html'));
  for (const rel of pubFiles) {
    const file = path.join(pub, rel);
    let s = fs.readFileSync(file, 'utf8');
    const before = s;
    if (rel.endsWith('.html')) {
      s = tagBuild(stripPrivate(s), 'public');
    } else {
      if (rel === 'sw.js') s = s.replace(/'\.\/vendor\/[^']+',?\s*/g, '');
      if (TEXT_EXT.has(path.extname(rel))) s = stripPrivate(s);
      if (rel === 'robots.txt') {
        // 상업용에 존재하지 않는 개인 전용 파일은 robots.txt 에서도 이름을 남기지 않는다
        s = s
          .split('\n')
          .filter((l) => !/개인용 전용 화면/.test(l) && !/^\s*Disallow:\s*\/(?:notes|implementation)\.html\s*$/i.test(l))
          .join('\n')
          .replace(/\n{3,}/g, '\n\n');
      }
      if (rel.endsWith('.css')) s = s.replace(/[^}\n]*\.sdn-link[^{]*\{[^}]*\}\s*/g, '');
      if (TEXT_EXT.has(path.extname(rel))) s = scrub(s);
    }
    if (s !== before) {
      fs.writeFileSync(file, s);
      stats.stripped[rel] = (stats.stripped[rel] || 0) + 1;
    }
  }
  /* 4) vendor 번들 + 라이선스 */
  for (const rel of PRIVATE_ONLY_PATHS) fs.rmSync(path.join(pub, rel), { recursive: true, force: true });
  bundleVendor(pub, htmlFiles, stats);
  fs.rmSync(path.join(pub, 'vendor'), { recursive: true, force: true });
  licenses(pub);
  writeFile(path.join(pub, '_headers'), HEADERS);
  // GitHub Pages(브랜치 서빙)에서 Jekyll 전처리를 끄고 산출물을 그대로 내보낸다
  writeFile(path.join(pub, '.nojekyll'), '');

  /* 5) 산출물 기록 */
  const report = {
    built_at: new Date().toISOString(),
    private_only_paths: PRIVATE_ONLY_PATHS,
    source: { main: (() => { try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); } catch { return null; } })() },
    private: { files: walk(priv).length, bytes: walk(priv).reduce((n, f) => n + fs.statSync(path.join(priv, f)).size, 0) },
    public: { files: walk(pub).length, bytes: walk(pub).reduce((n, f) => n + fs.statSync(path.join(pub, f)).size, 0) },
    bundles: stats.bundles,
  };
  writeFile(path.join(OUT, 'build-report.json'), JSON.stringify(report, null, 1) + '\n');

  log(`개인용  ${path.relative(ROOT, priv)}  ${report.private.files} files  ${(report.private.bytes / 1048576).toFixed(1)} MB`);
  log(`상업용  ${path.relative(ROOT, pub)}  ${report.public.files} files  ${(report.public.bytes / 1048576).toFixed(1)} MB`);
  for (const b of stats.bundles) log(`  bundle ${b.bundle}  ${(b.bytes / 1024).toFixed(0)} KB  ← ${b.from.join(', ')}`);
  return report;
}

const report = build();
if (RUN_TEST) {
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'tests', 'dual-build.cjs'), '--dist', path.relative(ROOT, OUT)], { cwd: ROOT, stdio: 'inherit' });
    report.checks = 'passed';
  } catch {
    report.checks = 'failed';
    writeFile(path.join(OUT, 'build-report.json'), JSON.stringify(report, null, 1) + '\n');
    console.error('검사 실패 — 산출물을 배포하지 않습니다.');
    process.exit(1);
  }
}
