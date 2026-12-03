#!/bin/bash
# ──────────────────────────────────────────────────────────────────────────
# install_site_builder.sh — 공개 사이트 생성기 정본(저장소 scripts/) → 실행 사본(work/) 동기화 (0토큰)
#
# 왜: M1 이 18:30 에 돌리는 것은 work/ 의 사본이다. 저장소만 고치면 발행은 옛 코드로 돈다(v6 W2 §4-8).
#     이 스크립트는 복사만 한다 — 빌드·발행은 하지 않는다. work/ 를 고치는 것은 사람이 --apply 로 한다.
#
# 사용:
#   bash scripts/install_site_builder.sh --check [--work-dir ~/work]   # 드리프트가 있으면 종료코드 1
#   bash scripts/install_site_builder.sh --apply [--work-dir ~/work]   # 복사(덮어쓰기 전 .bak 사본)
#   bash scripts/install_site_builder.sh --help
#
# 종료코드: 0 일치/복사 완료 · 1 드리프트·대상 폴더 없음 · 2 사용법 오류
# ──────────────────────────────────────────────────────────────────────────
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
WORK_DIR="${HOME}/work"
MODE=""

# 동기화 대상 — 생성기·발행기·검증기·스모크·정책·스크래핑 방어 모듈(없으면 빌드·검증기가 임포트 실패로 멈춘다)
FILES=(build_public_site.py publish_public_site.py verify_public_site.py smoke_public_site.py public_site_policy.json site_antiscrape.py)

usage() {
  sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'
}

# 인자 해석 — 모르는 인자는 사용법 오류(2)
while [ $# -gt 0 ]; do
  case "$1" in
    --check) MODE="check" ;;
    --apply) MODE="apply" ;;
    --work-dir) shift; WORK_DIR="${1:-}" ;;
    --work-dir=*) WORK_DIR="${1#*=}" ;;
    -h|--help) usage; exit 0 ;;
    *) echo "알 수 없는 인자: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

if [ -z "$MODE" ]; then
  echo "--check 또는 --apply 를 고르세요" >&2; usage >&2; exit 2
fi

# 대상 폴더가 없으면 만들지 않는다 — 경로 오타로 엉뚱한 곳에 사본이 생기는 것을 막는다
if [ ! -d "$WORK_DIR" ]; then
  echo "대상 폴더 없음: $WORK_DIR — 실제 work/ 경로를 --work-dir 로 주세요(폴더를 새로 만들지 않습니다)" >&2
  exit 1
fi

# DB 는 확인만 한다(열지 않는다) — 없으면 빌드가 'DB 없음'으로 멈추므로 미리 알린다
if [ ! -f "$WORK_DIR/market_data.db" ]; then
  echo "⚠️  $WORK_DIR/market_data.db 없음 — 동기화는 하지만 빌드는 실패합니다" >&2
fi

drift=0
for f in "${FILES[@]}"; do
  src="$HERE/$f"; dst="$WORK_DIR/$f"
  if [ ! -f "$src" ]; then
    echo "정본 없음: $src" >&2; exit 2
  fi
  if [ -f "$dst" ] && cmp -s "$src" "$dst"; then
    echo "  = $f"
    continue
  fi
  drift=$((drift + 1))
  if [ "$MODE" = "check" ]; then
    if [ -f "$dst" ]; then echo "  ≠ $f (사본이 정본과 다름)"; else echo "  + $f (사본 없음)"; fi
  else
    # 덮어쓰기 전 원본을 남긴다 — 되돌릴 때 그대로 복사하면 된다
    if [ -f "$dst" ]; then cp -p "$dst" "$dst.bak"; fi
    cp -p "$src" "$dst" && echo "  → $f 복사"
  fi
done

# 흡수(v6 W2)로 더 이상 읽지 않는 옛 패치층 — 지우지 않고 알리기만 한다(사람이 판단)
for old in site_v4.css site_v4.js site_v5p1.css site_v5p1.js; do
  [ -f "$WORK_DIR/$old" ] && echo "  · $old — v6 생성기는 이 파일을 읽지 않습니다(남겨 둬도 무방)"
done

if [ "$MODE" = "check" ]; then
  if [ "$drift" -gt 0 ]; then echo "드리프트 ${drift}건 — --apply 로 맞추세요"; exit 1; fi
  echo "드리프트 0 — 정본과 사본이 같습니다"; exit 0
fi
echo "복사 ${drift}건 완료 — 다음: cd $WORK_DIR && python3 build_public_site.py --offline --quiet"
exit 0
