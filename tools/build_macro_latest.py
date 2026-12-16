#!/usr/bin/env python3
"""공개 거시·선물 최신값 파일 생성 — `data/macro-latest.json`.

쓰임
  - 홈 상단 카드 중 값이 비어 있던 `나스닥100 선물`·`VIX 변동성` 칸
  - '주요 시장 차트' 캡션의 최신 수치·등락

원천
  - `finviz_rates_futures`(지표별 마지막 관측행) 를 먼저 쓰고,
  - 비어 있으면 `daily_macro`(지수·환율·금리) 로 채운다.
  - 값·등락률·기준일만 남긴다. 계산·추정은 하지 않는다.

사용:
    python3 tools/build_macro_latest.py            # 생성
    python3 tools/build_macro_latest.py --check    # 확인만
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import sqlite3
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "macro-latest.json"
DB = pathlib.Path(os.environ.get("TWIST_MARKET_DB", ROOT.parent / "work" / "market_data.db"))

# 화면 키 → (finviz 이름, daily_macro 지표, 표시 이름, 단위)
SPECS = (
    ("NQ", "Nasdaq 100", None, "나스닥100 선물", "pt"),
    ("VIX", "VIX", "VIX", "VIX 변동성", "pt"),
    ("ES", "S&P 500", "SP500", "S&P500 선물", "pt"),
    ("USDKRW", None, "USDKRW", "원·달러 환율", "원"),
    ("US10Y", "10-Year Treasury", "US10Y", "미 10년물 금리", "%"),
    ("NASDAQ", None, "NASDAQ", "나스닥 종합", "pt"),
    ("SP500", None, "SP500", "S&P 500", "pt"),
    ("SOX", None, "SOX", "필라델피아 반도체", "pt"),
    ("DOW", None, "DOW", "다우존스", "pt"),
    ("GOLD", "Gold", "GOLD", "금 선물", "USD"),
    ("WTI", "Crude Oil", "WTI", "WTI 유가", "USD"),
)


def fmt(v):
    if v is None:
        return None
    return round(float(v), 4)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    if not DB.exists():
        sys.exit(f"원천 DB 가 없습니다: {DB}")
    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    items, missing = {}, {}
    as_of = None
    try:
        for key, fv_name, dm_name, label, unit in SPECS:
            row = None
            if fv_name:
                row = con.execute(
                    "select trade_date, last_val, change_pct from finviz_rates_futures where name=? order by trade_date desc limit 1",
                    (fv_name,),
                ).fetchone()
                if row and row[1] is not None:
                    items[key] = {"label": label, "value": fmt(row[1]), "chg": fmt(row[2]),
                                  "as_of": row[0], "unit": unit, "source": "선물·금리 최신 확정치"}
            if key in items:
                continue
            if dm_name:
                row = con.execute(
                    "select trade_date, close_value, change_pct from daily_macro where indicator=? order by trade_date desc limit 1",
                    (dm_name,),
                ).fetchone()
                if row and row[1] is not None:
                    items[key] = {"label": label, "value": fmt(row[1]), "chg": fmt(row[2]),
                                  "as_of": row[0], "unit": unit, "source": "일별 시세 기준"}
            if key not in items:
                missing[key] = {"label": label, "reason": "수집된 최신값이 없습니다"}
        as_of = max((v["as_of"] for v in items.values()), default=None)
    finally:
        con.close()
    payload = {"schema": "macro_latest/v1", "as_of": as_of, "items": items, "missing": missing}
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n"
    print(json.dumps({"mode": "check" if args.check else "apply", "as_of": as_of,
                      "items": {k: (v["value"], v["chg"], v["as_of"]) for k, v in items.items()},
                      "missing": list(missing)}, ensure_ascii=False, indent=1))
    if not args.check:
        OUT.write_text(text, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
