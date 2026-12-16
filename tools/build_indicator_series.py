#!/usr/bin/env python3
"""위험·수급 지표의 누적 시계열 파일 생성 — `data/indicator-series.json`.

쓰임: v3 데스크(03 위험 지표 · 04 수급) 행을 눌렀을 때
      5·10·15·30·60·120·240일 누적/평균 표 + 최근 일별 이력 + 추세 차트를 그린다.

원천(모두 읽기 전용 조회 — 값을 만들지 않는다)
  · 미 하이일드 OAS        credit_risk_daily.hy_oas
  · 국내 신용융자·고객예탁금 daily_market_liquidity
  · 코스피 공매도 비중      daily_industry_short (시장별 거래량 가중)
  · 코스피 프로그램 순매수   daily_program_flow.total_net_eok
  · VIX·미10년·원달러·나스닥·반도체 daily_macro
  · 투자자별 순매수·상승 비율  daily_market_index (+ 같은 DB 의 대체 자료, index-flow 생성기와 같은 규칙)

사용:
    python3 tools/build_indicator_series.py [--check]
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import sqlite3
import sys
from datetime import date

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "indicator-series.json"
FLOW = ROOT / "data" / "index-flow.json"
DB = pathlib.Path(os.environ.get("TWIST_MARKET_DB", ROOT.parent / "work" / "market_data.db"))


def weekday(iso: str) -> bool:
    try:
        return date.fromisoformat(iso).weekday() < 5
    except ValueError:
        return False


def n(v, digits=4):
    return None if v is None else round(float(v), digits)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    if not DB.exists():
        sys.exit(f"원천 DB 가 없습니다: {DB}")
    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    series: dict[str, dict] = {}
    missing: dict[str, str] = {}

    def add(key, label, unit, kind, rows):
        rows = [{"d": d, "v": v} for d, v in rows if v is not None and weekday(d)]
        rows.sort(key=lambda r: r["d"])
        if rows:
            series[key] = {"label": label, "unit": unit, "kind": kind, "rows": rows}
        else:
            missing[key] = label + " — 시계열 없음"

    try:
        # 위험 지표
        add("hy_oas", "미 하이일드 스프레드", "%", "level",
            con.execute("select trade_date, hy_oas from credit_risk_daily order by trade_date"))
        add("credit_loan", "국내 신용융자 잔고", "억원", "level",
            con.execute("select trade_date, credit_loan_eok from daily_market_liquidity order by trade_date"))
        add("deposit", "고객예탁금", "억원", "level",
            con.execute("select trade_date, customer_deposit_eok from daily_market_liquidity order by trade_date"))
        add("short_ratio_kospi", "코스피 공매도 비중(거래량)", "%", "level",
            con.execute("""select trade_date, round(100.0*sum(short_volume)/sum(total_volume),3)
                from daily_industry_short where market='KOSPI' and total_volume>0 group by trade_date order by trade_date"""))
        add("program_net_kospi", "코스피 프로그램 순매수", "억원", "flow",
            con.execute("select trade_date, total_net_eok from daily_program_flow where market='KOSPI' order by trade_date"))

        # 거시(대체·맥락 지표)
        for key, ind, label, unit in (
            ("vix", "VIX", "VIX 변동성", "pt"),
            ("us10y", "US10Y", "미 10년물 국채금리", "%"),
            ("usdkrw", "USDKRW", "원·달러 환율", "원"),
            ("nasdaq", "NASDAQ", "나스닥 종합", "pt"),
            ("sox", "SOX", "필라델피아 반도체", "pt"),
            ("sp500", "SP500", "S&P 500", "pt"),
        ):
            add(key, label, unit, "level",
                con.execute("select trade_date, close_value from daily_macro where indicator=? order by trade_date", (ind,)))
    finally:
        con.close()

    # 투자자별 순매수·시장 폭 — index-flow.json(같은 DB 에서 만든 것)을 그대로 옮긴다
    if FLOW.exists():
        flow = json.loads(FLOW.read_text(encoding="utf-8"))
        for market in ("KOSPI", "KOSDAQ"):
            rows = ((flow.get("markets") or {}).get(market) or {}).get("series") or []
            name = "코스피" if market == "KOSPI" else "코스닥"
            for key, label, kind in (("f", "외국인 순매수", "flow"), ("i", "기관 순매수", "flow"),
                                     ("p", "개인 순매수", "flow"), ("pair", "외국인+기관 합계", "flow")):
                data = []
                for r in rows:
                    v = r.get(key)
                    if key == "pair":
                        v = (r["f"] + r["i"]) if r.get("f") is not None and r.get("i") is not None else None
                    data.append((r["d"], v))
                add(f"{market}_flow_{key}", f"{name} {label}", "억원", kind, data)
            breadth = []
            for r in rows:
                if r.get("up") is not None and r.get("down") is not None and (r["up"] + r["down"]):
                    breadth.append((r["d"], round(100.0 * r["up"] / (r["up"] + r["down"]), 2)))
            add(f"{market}_breadth", f"{name} 상승 비율", "%", "level", breadth)

    for key, why in (("pcr", "풋·콜 비율 — 일별 시계열이 수집되지 않았습니다(최신 1건만 공개 스냅샷에 있음)"),):
        missing.setdefault(key, why)

    as_of = max((r["d"] for s in series.values() for r in s["rows"]), default=None)
    payload = {"schema": "indicator_series/v1", "as_of": as_of, "series": series, "missing": missing}
    text = json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n"
    summary = {k: {"unit": v["unit"], "kind": v["kind"], "days": len(v["rows"]),
                   "from": v["rows"][0]["d"], "to": v["rows"][-1]["d"]} for k, v in series.items()}
    print(json.dumps({"mode": "check" if args.check else "apply", "as_of": as_of,
                      "series": summary, "missing": list(missing), "bytes": len(text)},
                     ensure_ascii=False, indent=1))
    if not args.check:
        OUT.write_text(text, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
