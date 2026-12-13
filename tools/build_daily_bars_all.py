#!/usr/bin/env python3
"""전 종목(주식 411 + ETF 250) 1년 일봉 → `data/charts/`·`data/detail.json` 반영 도구.

배경
  - 종목 상세 화면(`chart.js`)은 `data/charts/{stock|etf}-{code}.json` 의 `daily` 배열을 읽는다.
    그 파일이 없으면 "공개 시세 파일을 제공하지 않습니다"로 끝나 전 종목 차트가 그려지지 않는다.
  - `data/detail.json` 의 `series` 는 종목 카드의 종가 스파크라인(app.js `sparkPath`)이 읽는다.
  - 2026-12-14 권우 님 직접 지시("일봉차단? 다시 한번 그러면 그냥 반영해")로 전 종목 1년 일봉을
    공개 화면에 싣는다. 그 승인 사실을 파일 안 `public_bars_approval` 마커로 남기고,
    `tools/strip_public_market_prices.py` 는 이 마커가 있는 자료만 남기고 나머지는 지금처럼 지운다.

원천·규칙
  - 국내 전 종목(6자리 코드)·ETF 모두 공개 일별 시세 API 1년치를 쓴다(엔드포인트는 아래 BARS_URL).
  - 공개 화면과 공개 JSON 에는 원천명·내부 저장소·PR·브랜치명을 남기지 않는다(11-27 영업비밀
    비공개 원칙). `source` 표기는 중립 문구(`일별 시세 기준`)만 쓴다.
  - 완전한 봉(시·고·저·종·거래량, 양수·고가≥저가·종가∈[저가,고가])만 반영한다. 당일 미완 봉은 버린다.
  - 신규상장·거래정지 종목은 상장 이후 있는 봉만 남기고, 그 사실을 요약에 표시한다.

사용:
    python3 tools/build_daily_bars_all.py                     # 수집 + 반영
    python3 tools/build_daily_bars_all.py --reuse work/bars/raw  # 수집 캐시 재사용(네트워크 없음)
    python3 tools/build_daily_bars_all.py --check              # 반영 예정만 확인(쓰기 없음)
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import json
import pathlib
import re
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
CHARTS = DATA / "charts"
DETAIL = DATA / "detail.json"
KST = timezone(timedelta(hours=9))
UA = {"User-Agent": "Mozilla/5.0 (twist-homepage daily bars builder)"}
BARS_URL = ("https://api.finance.naver.com/siseJson.naver?symbol={sym}"
            "&requestType=1&startTime={s}&endTime={e}&timeframe=day")
ROW = re.compile(r'\["(\d{4})(\d{2})(\d{2})",\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*(\d+)')
SOURCE = "일별 시세 기준"
APPROVAL = "owner-approved:2026-12-14:KRX daily bars for stock+ETF public detail chart"
SPARK = 60          # detail.json 스파크라인에 넣는 최근 종가 개수


# ------------------------------------------------------------------ 수집
def fetch(sym: str, start: str, end: str) -> list[list]:
    url = BARS_URL.format(sym=sym, s=start, e=end)
    raw = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read()
    rows = []
    for m in ROW.finditer(raw.decode("utf-8", "ignore")):
        d = f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
        o, h, l, c = (float(m.group(i)) for i in (4, 5, 6, 7))
        rows.append([d, o, h, l, c, int(m.group(8))])
    return rows


def sanitise(rows: list[list]) -> list[list]:
    """완전한 봉만 남기고 날짜 오름차순·중복 제거."""
    keep = {}
    for r in rows:
        if not isinstance(r, list) or len(r) < 6:
            continue
        d, o, h, l, c, v = r
        if min(o, h, l, c) <= 0 or h < l or not (l - 1e-6 <= c <= h + 1e-6):
            continue
        keep[d] = [d, float(o), float(h), float(l), float(c), int(v)]
    return [keep[k] for k in sorted(keep)]


def collect(code: str, start: str, end: str, reuse: pathlib.Path | None) -> tuple[str, list[list], str]:
    if reuse:
        cached = reuse / f"{code}.json"
        if cached.exists():
            rows = sanitise(json.loads(cached.read_text(encoding="utf-8")).get("rows") or [])
            if rows:
                return code, rows, "cache"
    err = "empty"
    for attempt in range(3):
        try:
            rows = sanitise(fetch(code, start, end))
            if rows:
                return code, rows, "naver"
            err = "empty"
        except Exception as exc:  # noqa: BLE001 — 네트워크 실패는 모아서 보고
            err = f"{type(exc).__name__}: {exc}"
        time.sleep(1.5 * (attempt + 1))
    return code, [], err


# ------------------------------------------------------------------ 반영
def chart_doc(key: str, rows: list[list]) -> dict:
    return {"key": key, "source": SOURCE, "zone": "KST", "public_bars_approval": APPROVAL,
            "daily": rows, "minute": {}}


def dump(path: pathlib.Path, obj) -> int:
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return len(text.encode("utf-8"))


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--reuse", default=None, help="수집 캐시 폴더(예: work/bars/raw)")
    ap.add_argument("--check", action="store_true", help="쓰기 없이 예정만 확인")
    ap.add_argument("--as-of", default=None, help="기준일 YYYY-MM-DD(기본: 어제 KST)")
    args = ap.parse_args(argv)

    reuse = pathlib.Path(args.reuse).resolve() if args.reuse else None
    base = datetime.strptime(args.as_of, "%Y-%m-%d").replace(tzinfo=KST) if args.as_of \
        else datetime.now(KST) - timedelta(days=1)
    start = (base - timedelta(days=380)).strftime("%Y%m%d")
    end = base.strftime("%Y%m%d")

    detail = json.loads(DETAIL.read_text(encoding="utf-8"))
    targets = [("stock", c) for c in detail["stocks"]] + [("etf", c) for c in detail["etfs"]]

    got: dict[str, tuple[str, list[list]]] = {}
    fails: list[tuple[str, str]] = []
    with cf.ThreadPoolExecutor(max_workers=12) as pool:
        futs = [pool.submit(collect, code, start, end, reuse) for _, code in targets]
        for n, fut in enumerate(cf.as_completed(futs), 1):
            code, rows, how = fut.result()
            if rows:
                got[code] = (how, rows)
            else:
                fails.append((code, how))
            if n % 100 == 0:
                print(f"  ... {n}/{len(targets)}", flush=True)

    full = partial = 0
    written = 0
    bytes_written = 0
    for kind, code in targets:
        if code not in got:
            continue
        _, rows = got[code]
        key = f"{kind}-{code}"
        entry = detail[kind + "s"][code]
        closes = [r[4] for r in rows[-SPARK:]]
        if len(rows) >= 200:
            full += 1
        else:
            partial += 1
        if args.check:
            continue
        bytes_written += dump(CHARTS / f"{key}.json", chart_doc(key, rows))
        entry["series"] = closes
        written += 1

    if not args.check:
        detail["public_bars_approval"] = APPROVAL
        detail["public_bars_source"] = SOURCE
        bytes_written += dump(DETAIL, detail)

    print(json.dumps({"targets": len(targets), "collected": len(got), "failed": len(fails),
                      "full_year": full, "partial": partial, "charts_written": written,
                      "bytes": bytes_written, "mode": "check" if args.check else "write"},
                     ensure_ascii=False))
    for code, err in fails[:20]:
        print("FAIL", code, err, file=sys.stderr)
    return 1 if fails else 0


if __name__ == "__main__":
    raise SystemExit(main())
