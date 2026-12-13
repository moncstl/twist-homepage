#!/usr/bin/env python3
"""공개 저장소에 실리는 파일에 원천 주소·내부 저장소·PR·브랜치명이 남아 있는지 검사한다.

배경 (11-27 영업비밀 비공개 원칙)
  - 공개 화면(`*.html`·`*.js`)과 공개 JSON(`data/`)에는 결과 수치와 활용법만 두고
    계산식·가중치·원천 주소·내부 저장소·PR·브랜치명·내부 담당 표기를 감춘다.
  - 2026-12-14: `data/charts/*.json`·`data/disclosures/*.json`·`data/detail.json` 의 `source`
    표기에 원천 API 주소와 내부 PR·브랜치명이 그대로 실려 차트 아래에 노출됐다. 표기를 중립
    문구(`일별 시세 기준`·`공식 공시 기준`)로 바꾸고, 다시 들어오지 않도록 이 검사를 둔다.

검사 범위
  - 내부 저장소·PR·브랜치 표기: 공개 저장소의 문서·코드·JSON 전체(`_agents/` 내부 작업기록 제외).
  - 원천 주소(`siseJson`·`api.finance.naver.com`): 화면에 실리는 `data/**`·`*.html`·`*.js`·`*.css`.
    수집 도구(`tools/*.py`)는 호출에 필요한 엔드포인트를 코드 상수로 두므로 화면 노출만 막는다.

사용:
    python3 tools/check_public_source_labels.py --root .

종료 코드: 위반 0건이면 0, 한 건이라도 있으면 1.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import re
import sys

# 어디에도 남기지 않는 내부 표기 — (정규식, 설명)
FORBIDDEN_ANY = (
    (re.compile(r"twist-studio", re.IGNORECASE), "내부 저장소명"),
    (re.compile(r"handoff/"), "내부 핸드오프 경로"),
    (re.compile(r"\bPR\s*#\d+"), "내부 PR 번호"),
)
# 공개 화면·공개 데이터에만 적용하는 원천 주소 표기
FORBIDDEN_WEB = (
    (re.compile(r"siseJson"), "원천 API 요청 경로"),
    (re.compile(r"api\.finance\.naver\.com"), "원천 API 주소"),
)
WEB_SUFFIXES = (".html", ".js", ".css", ".webmanifest", ".xml")
ANY_SUFFIXES = WEB_SUFFIXES + (".json", ".py", ".md", ".txt", ".yml", ".yaml")
SKIP_DIRS = {".git", "node_modules", "__pycache__", "work", "_agents"}
SKIP_NAMES = {".DS_Store", "check_public_source_labels.py"}


def is_web(path: pathlib.Path, root: pathlib.Path) -> bool:
    """방문자 브라우저가 그대로 내려받는 화면·데이터인지."""
    rel = path.relative_to(root)
    return rel.parts[0] == "data" or path.suffix.lower() in WEB_SUFFIXES


def targets(root: pathlib.Path):
    """공개 저장소에서 실제로 열리는 문서·코드·JSON 만 모은다(Git·캐시 제외)."""
    for path in root.rglob("*"):
        if not path.is_file() or path.suffix.lower() not in ANY_SUFFIXES:
            continue
        if path.name in SKIP_NAMES or any(part in SKIP_DIRS for part in path.relative_to(root).parts):
            continue
        yield path


def scan(path: pathlib.Path, web: bool) -> list[str]:
    try:
        text = path.read_text(encoding="utf-8")
    except (UnicodeDecodeError, OSError):
        return []
    rules = FORBIDDEN_ANY + (FORBIDDEN_WEB if web else ())
    hits: list[str] = []
    for pattern, label in rules:
        match = pattern.search(text)
        if match:
            hits.append(f"{label}: {match.group(0)!r}")
    return hits


def missing_source_labels(root: pathlib.Path) -> list[str]:
    """차트 JSON 의 `source` 표기가 비어 있으면 화면에 출처 없이 수치가 남는다."""
    gaps: list[str] = []
    for path in sorted((root / "data" / "charts").rglob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        source = data.get("source") if isinstance(data, dict) else None
        if not isinstance(source, str) or not source.strip():
            gaps.append(f"{path.relative_to(root)}: source 표기 없음")
    return gaps


def run(root: pathlib.Path) -> int:
    bad: list[str] = []
    scanned = 0
    for path in sorted(targets(root)):
        scanned += 1
        for hit in scan(path, is_web(path, root)):
            bad.append(f"{path.relative_to(root)}: {hit}")
    bad.extend(missing_source_labels(root))
    if bad:
        for line in bad:
            print("FAIL", line, file=sys.stderr)
        print(json.dumps({"scanned": scanned, "violations": len(bad), "mode": "check"}, ensure_ascii=False))
        return 1
    print(json.dumps({"scanned": scanned, "violations": 0, "mode": "check"}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--root", required=True, type=pathlib.Path)
    ap.add_argument("--check", action="store_true", help="검사만 한다(기본 동작과 같음)")
    args = ap.parse_args()
    raise SystemExit(run(args.root))
