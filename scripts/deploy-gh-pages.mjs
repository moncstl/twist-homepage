#!/usr/bin/env node
/**
 * 상업용(dist/public) 산출물만 gh-pages 브랜치로 내보낸다 — 2단계 공개 배포 전환용.
 *
 *   node scripts/deploy-gh-pages.mjs              # 이원 빌드(검사 포함) 후 gh-pages 푸시
 *   node scripts/deploy-gh-pages.mjs --no-build   # 이미 만든 dist/public 으로 푸시
 *   node scripts/deploy-gh-pages.mjs --dry-run    # 푸시 없이 브랜치 커밋만 만들고 내용 확인
 *
 * gh-pages 브랜치에는 소스가 아니라 빌드 산출물만 들어간다(notes.html·vendor·개발 노트 없음).
 * 공개 주소가 이 브랜치를 보도록 바꾸는 마지막 한 단계는 저장소 Pages 설정 변경이라
 * pages=write 권한이 필요하다(아래 PUT). 그 전까지 라이브는 main 을 계속 본다.
 *
 *   gh api -X PUT repos/moncstl/twist-homepage/pages \
 *     -f 'source[branch]=gh-pages' -f 'source[path]=/'
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const NO_BUILD = argv.includes('--no-build');
const DRY = argv.includes('--dry-run');
const SRC = path.join(ROOT, 'dist', 'public');
const BRANCH = 'gh-pages';

const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const walk = (dir, base = dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p, base) : [path.relative(base, p)];
  });
const copyTree = (from, to) => {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) copyTree(a, b);
    else fs.copyFileSync(a, b);
  }
};

if (!NO_BUILD) {
  console.log('이원 빌드·검사 실행…');
  execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-dual.mjs')], { cwd: ROOT, stdio: 'inherit' });
}
if (!fs.existsSync(SRC)) {
  console.error('dist/public 이 없습니다 — 먼저 node scripts/build-dual.mjs 를 실행하세요.');
  process.exit(1);
}
if (fs.existsSync(path.join(SRC, 'notes.html')) || fs.existsSync(path.join(SRC, 'implementation.html'))) {
  console.error('상업용 산출물에 개인 전용 화면이 남아 있습니다 — 배포를 중단합니다.');
  process.exit(1);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'twist-gh-pages-'));
copyTree(SRC, tmp);
fs.writeFileSync(path.join(tmp, '.nojekyll'), '');

const files = walk(tmp);
const bytes = files.reduce((n, f) => n + fs.statSync(path.join(tmp, f)).size, 0);
const source = (() => { try { return run('git', ['rev-parse', '--short', 'HEAD'], ROOT); } catch { return 'unknown'; } })();

run('git', ['init', '-q'], tmp);
run('git', ['checkout', '-q', '-B', BRANCH], tmp);
run('git', ['add', '-A'], tmp);
run('git', ['-c', 'user.name=moncstl', '-c', 'user.email=34707519+moncstl@users.noreply.github.com',
  'commit', '-q', '-m', `build(public): 상업용 산출물 배포 — 소스 ${source}`], tmp);

console.log(`gh-pages 준비: ${files.length} files · ${(bytes / 1048576).toFixed(1)} MB · 소스 ${source}`);
console.log(`  notes.html ${files.includes('notes.html') ? '있음(중단)' : '없음'} · .nojekyll ${files.includes('.nojekyll') ? '있음' : '없음'}`);

if (DRY) {
  console.log(`푸시 생략(--dry-run). 임시 폴더: ${tmp}`);
} else {
  const url = run('git', ['remote', 'get-url', 'origin'], ROOT);
  run('git', ['push', '-q', '--force', url, `HEAD:${BRANCH}`], tmp);
  const sha = run('git', ['rev-parse', '--short', 'HEAD'], tmp);
  console.log(`푸시 완료: ${url} ${BRANCH} (${sha})`);
  console.log('남은 단계(1회, pages=write 권한 필요):');
  console.log("  gh api -X PUT repos/moncstl/twist-homepage/pages -f 'source[branch]=gh-pages' -f 'source[path]=/'");
  fs.rmSync(tmp, { recursive: true, force: true });
}
