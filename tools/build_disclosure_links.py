#!/usr/bin/env python3
"""금융감독원 DART 공시 원문 링크 → 종목별 화면 자료(`data/disclosures/`) 생성 도구.

원천
  - `twist-studio` PR #158(브랜치 `handoff/verified-dart-disclosures-20261214`)의
    `handoff/dart-disclosure-links/links.json` (닷이 DART 접수번호로 생성·재확인한 자료).
    구조: {"schema":"dart_chart_links_v1","through":"2026-12-11",
           "events_by_stock_code":{"005930":[{"id":"dart:20261204000637","day":"2026-12-04",
           "kind":"filing","original":"https://dart.fss.or.kr/dsaf001/main.do?rcpNo=...",
           "time_precision":"date_only"}]}}
  - 공시 제목·본문·가격은 원천에 없다. 날짜만 확인된 자료이므로 발표 시각이나 가격 변동의
    원인으로 쓰지 않는다(`time_kind: "dart_date"`, 화면도 "접수일"로만 표시).

산출
  - `data/disclosures/{code}.json` — 종목별 전체 목록(최신순). 화면(chart.js)은 최근 20건만 그린다.
  - `data/disclosures/index.json` — 코드별 건수·기간 요약(작음).

사용:
    python3 tools/build_disclosure_links.py --source /path/to/links.json
    python3 tools/build_disclosure_links.py --source ... --check
"""
from __future__ import annotations

import argparse
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "disclosures"
SCHEMA = "dart_chart_links/v1"
INDEX_SCHEMA = "dart_chart_links_index/v1"
ORIGIN = "twist-studio PR #158 handoff/dart-disclosure-links (DART rcpNo, 검수본)"
LABELS = {
    "filing": ("전자공시 원문", "DART filing"),
    "substantial_shareholding": ("대량보유 공시", "Large stake filing"),
}
URL_PREFIX = "https://dart.fss.or.kr/dsaf001/main.do?rcpNo="


def entry(ev: dict) -> dict | None:
    day = ev.get("day")
    url = ev.get("original")
    if not isinstance(day, str) or len(day) != 10 or not isinstance(url, str):
        return None
    if not url.startswith(URL_PREFIX) or len(url.rsplit("rcpNo=", 1)[-1]) != 14:
        return None
    ko, en = LABELS.get(ev.get("kind"), LABELS["filing"])
    return {"time_kind": "dart_date", "utc": day + "T00:00:00Z", "url": url, "ko": ko, "en": en}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", required=True, help="links.json 경로")
    ap.add_argument("--check", action="store_true", help="쓰기 없이 요약만")
    args = ap.parse_args(argv)

    src = json.loads(pathlib.Path(args.source).read_text(encoding="utf-8"))
    if src.get("schema") != "dart_chart_links_v1" or not isinstance(src.get("events_by_stock_code"), dict):
        raise SystemExit("unexpected source schema")
    through = src.get("through")

    by_code, dropped = {}, 0
    for code, events in src["events_by_stock_code"].items():
        if not isinstance(events, list):
            continue
        rows, seen = [], set()
        for ev in events:
            e = entry(ev) if isinstance(ev, dict) else None
            if not e or e["url"] in seen:
                dropped += 1
                continue
            seen.add(e["url"])
            rows.append(e)
        rows.sort(key=lambda r: (r["utc"], r["url"]), reverse=True)
        if rows:
            by_code[code] = rows

    index = {"schema": INDEX_SCHEMA, "through": through, "source": ORIGIN,
             "by_code": {c: {"n": len(v), "first": v[-1]["utc"][:10], "last": v[0]["utc"][:10]}
                         for c, v in sorted(by_code.items())}}
    total = sum(len(v) for v in by_code.values())
    if args.check:
        import statistics
        sizes = [len(json.dumps({"schema": SCHEMA, "through": through, "code": c, "source": ORIGIN, "events": v},
                                ensure_ascii=False, separators=(",", ":")).encode()) for c, v in by_code.items()]
        print(json.dumps({"stocks": len(by_code), "entries": total, "dropped": dropped, "through": through,
                          "file_kb_median": round(statistics.median(sizes) / 1024, 1),
                          "file_kb_max": round(max(sizes) / 1024, 1),
                          "total_kb": round(sum(sizes) / 1024, 1), "mode": "check"}, ensure_ascii=False))
        return 0

    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.json"):
        old.unlink()
    written = 0
    for code, rows in by_code.items():
        (OUT / f"{code}.json").write_text(json.dumps(
            {"schema": SCHEMA, "through": through, "code": code, "source": ORIGIN, "events": rows},
            ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        written += 1
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n",
                                    encoding="utf-8")
    print(json.dumps({"stocks": written, "entries": total, "dropped": dropped, "through": through,
                      "mode": "write"}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
