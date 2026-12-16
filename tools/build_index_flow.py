#!/usr/bin/env python3
"""지수 일봉 원본·기간별 수급 자료 생성 도구.

만드는 것
  1. `data/private/charts/index-KOSPI.json` · `index-KOSDAQ.json`
     지수 상세 '가격 차트'가 읽는 일별 원본. 거래일(평일)만 넣는다.
  2. `data/index-flow.json`
     지수 상세의 `상승·하락·상승 비율` · `외국인·기관·개인` 타일을 눌렀을 때
     `5·10·15·30·60·120·240`일 누적·추세를 계산할 수 있는 일별 시계열.
  3. `data/detail.json` 의 `indices` 갱신 — 기준일·종가·등락·시장 폭·수급 최신값과
     '최근 몇 거래일' 표에 들어갈 마지막 행들.

원천·규칙
  - 원천은 우리 시장 DB 의 `daily_market_index`(지수 종가·등락·상승/하락 종목 수·투자자별 순매수)다.
    수급이 비어 있는 날은 같은 DB 의 `flow_divergence_market_daily` → `kr_investor_detail_daily`
    순서로 채운다. 세 자료는 겹치는 날 값이 1% 안에서 일치하는 것을 확인했다(2026-12-15 확인).
  - 그 표의 날짜 칸에는 토·일요일이 아닌 평일만 남긴다. 원래 행에는 일요일 행이 48개(앞 거래일
    종가를 그대로 복사한 값) 들어 있어, 그대로 쓰면 같은 값이 두 번 찍히고 날짜도 틀어진다.
  - 값이 없는 칸은 만들지 않는다(0 으로 채우지 않는다). 120·240일 창은 자료가 모자라면
    화면이 '확인 N일'로 표시한다.
  - 공개 화면에는 지수 포인트 원본을 싣지 않는다(홈 '현물 지수 원본 가격 차트는 표시하지 않습니다').
    그래서 일봉 원본은 `data/private/` 에 두고, 이원 빌드가 상업용 산출물에서 이 폴더를 뺀다.

사용:
    python3 tools/build_index_flow.py              # 생성(파일 쓰기)
    python3 tools/build_index_flow.py --check      # 만들 내용만 확인(쓰기 없음)
    TWIST_MARKET_DB=/path/to/market_data.db python3 tools/build_index_flow.py

메모: 원천 파일 이름(`market_data.db`)은 공개 산출물 문구에 남기지 않는다.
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
DATA = ROOT / "data"
PRIVATE_CHARTS = DATA / "private" / "charts"
DETAIL = DATA / "detail.json"
FLOW = DATA / "index-flow.json"
DB = pathlib.Path(os.environ.get("TWIST_MARKET_DB", ROOT.parent / "work" / "market_data.db"))
MARKETS = ("KOSPI", "KOSDAQ")
PERIODS = (5, 10, 15, 30, 60, 120, 240)
INDEX_NAMES = {"KOSPI": "코스피", "KOSDAQ": "코스닥"}
SERIES_ROWS = 6  # detail.json 의 '최근 거래일' 표 행 수


def is_weekday(iso: str) -> bool:
    try:
        return date.fromisoformat(iso).weekday() < 5
    except ValueError:
        return False


def num(v, digits=None):
    if v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    if digits is not None:
        f = round(f, digits)
    return f


def read_db(path: pathlib.Path):
    if not path.exists():
        sys.exit(f"원천 DB 가 없습니다: {path}")
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        index_rows = {}
        for market in MARKETS:
            rows = con.execute(
                "select trade_date, close_price, change_pct, up_cnt, down_cnt,"
                " foreign_net_eok, inst_net_eok, indiv_net_eok"
                " from daily_market_index where market=? order by trade_date",
                (market,),
            ).fetchall()
            index_rows[market] = [
                {
                    "d": r[0],
                    "c": num(r[1], 2),
                    "chg": num(r[2], 2),
                    "up": r[3],
                    "down": r[4],
                    "f": num(r[5], 1),
                    "i": num(r[6], 1),
                    "p": num(r[7], 1),
                }
                for r in rows
            ]

        # 수급 대체 자료 ① 시장 단위 순매수·등락
        diverge = {}
        for d, market, chg, f, i, p in con.execute(
            "select trade_date, market, change_pct, foreign_net_eok, inst_net_eok, indiv_net_eok"
            " from flow_divergence_market_daily order by trade_date"
        ):
            diverge.setdefault((d, market), {"chg": num(chg, 2), "f": num(f, 1), "i": num(i, 1), "p": num(p, 1)})

        # 수급 대체 자료 ② 투자자별 상세(백만원 → 억원)
        detail = {}
        for d, market, kind, value in con.execute(
            "select trade_date, market, investor_type, net_buy_krw_m from kr_investor_detail_daily"
        ):
            key = {"외국인": "f", "기관계": "i", "개인": "p"}.get(kind)
            if not key or value is None:
                continue
            detail.setdefault((d, market), {})[key] = round(float(value) / 100.0, 1)
        return index_rows, diverge, detail
    finally:
        con.close()


def build_flow(index_rows, diverge, detail):
    """시장별 일별 시계열 — 수급이 있는 날만. 값이 있는 칸만 남긴다(0 으로 채우지 않는다)."""
    markets = {}
    coverage = {}
    for market in MARKETS:
        base = {r["d"]: r for r in index_rows[market] if r["c"] is not None}
        # 수급 자료가 있는 구간만 남긴다. 그 안에서는 등락만 있는 날도 날짜를 남겨
        # 표·추세의 시간축이 끊기지 않게 한다(빠진 수급은 '값 없음'으로 보인다).
        known = []
        for iso in sorted(base):
            if not is_weekday(iso):
                continue
            if base[iso]["f"] is not None or diverge.get((iso, market), {}).get("f") is not None or detail.get((iso, market), {}).get("f") is not None:
                known.append(iso)
        first, last = (known[0], known[-1]) if known else (None, None)
        rows = {}
        for iso in sorted(base):
            if not is_weekday(iso) or first is None or not (first <= iso <= last):
                continue
            row = {}
            chg = base[iso]["chg"]
            if chg is not None:
                row["chg"] = chg
            flows = None
            if base[iso]["f"] is not None:
                flows = {"f": base[iso]["f"], "i": base[iso]["i"], "p": base[iso]["p"]}
            elif diverge.get((iso, market), {}).get("f") is not None:
                alt = diverge[(iso, market)]
                flows = {"f": alt.get("f"), "i": alt.get("i"), "p": alt.get("p")}
                if row.get("chg") is None and alt.get("chg") is not None:
                    row["chg"] = alt["chg"]
            elif detail.get((iso, market), {}).get("f") is not None:
                alt = detail[(iso, market)]
                flows = {"f": alt.get("f"), "i": alt.get("i"), "p": alt.get("p")}
            if flows:
                row.update({k: v for k, v in flows.items() if v is not None})
            if base[iso]["up"] is not None and base[iso]["down"] is not None:
                row["up"] = base[iso]["up"]
                row["down"] = base[iso]["down"]
            if row:  # 등락만 있는 날도 날짜는 남긴다(수급 값은 비어 있다)
                row["d"] = iso
                rows[iso] = row
        series = [rows[k] for k in sorted(rows)]
        markets[market] = {"name": INDEX_NAMES[market], "series": series}
        flow_days = [r["d"] for r in series if r.get("f") is not None]
        breadth_days = [r["d"] for r in series if r.get("up") is not None]
        coverage[market] = {
            "flow": {"from": flow_days[0] if flow_days else None, "to": flow_days[-1] if flow_days else None, "days": len(flow_days)},
            "breadth": {"from": breadth_days[0] if breadth_days else None, "to": breadth_days[-1] if breadth_days else None, "days": len(breadth_days)},
        }
    return {"markets": markets, "coverage": coverage}


def build_charts(index_rows):
    charts = {}
    for market in MARKETS:
        bars = []
        for r in index_rows[market]:
            if r["c"] is None or not is_weekday(r["d"]):
                continue
            # 종가만 확인된 지수라 시·고·저는 비워 둔다(만들지 않는다).
            bars.append([r["d"], None, None, None, r["c"]])
        charts[market] = {
            "key": f"index-{market}",
            "source": "지수 일별 확정 종가",
            "zone": "KST",
            "unit": "pt",
            "daily": bars,
            "minute": {},
        }
    return charts


def update_detail(text: str, index_rows, flow):
    """detail.json 의 indices 블록만 바꾼다(나머지 바이트는 그대로)."""
    data = json.loads(text)
    indices = data.get("indices") or {}
    for market in MARKETS:
        rows = [r for r in index_rows[market] if r["c"] is not None and is_weekday(r["d"])]
        if not rows:
            continue
        last = rows[-1]
        entry = indices.setdefault(market, {"c": market, "n": INDEX_NAMES[market]})
        entry["d"] = last["d"]
        entry["px"] = last["c"]
        entry["chg"] = last["chg"]
        entry["up"] = last["up"]
        entry["down"] = last["down"]
        entry["f"] = last["f"]
        entry["i"] = last["i"]
        entry["p"] = last["p"]
        series = flow["markets"][market]["series"][-SERIES_ROWS:]
        entry["series"] = series
        cov = flow["coverage"][market]
        entry["flow"] = {
            "from": cov["flow"]["from"],
            "to": cov["flow"]["to"],
            "days": cov["flow"]["days"],
            "breadth_days": cov["breadth"]["days"],
            "path": "data/index-flow.json",
            "periods": list(PERIODS),
        }
    new_block = json.dumps(indices, ensure_ascii=False, separators=(",", ":"))
    head = text.index('"indices":')
    open_at = text.index("{", head)
    depth = 0
    end = None
    in_str = False
    esc = False
    for i in range(open_at, len(text)):
        ch = text[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                end = i
                break
    if end is None:
        sys.exit("detail.json 의 indices 블록 끝을 찾지 못했습니다.")
    return text[:open_at] + new_block + text[end + 1:]


def dump(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check", action="store_true", help="만들 내용만 확인하고 쓰지 않는다")
    args = ap.parse_args()

    index_rows, diverge, detail_rows = read_db(DB)
    flow = build_flow(index_rows, diverge, detail_rows)
    charts = build_charts(index_rows)

    payload = {
        "schema": "index_flow/v1",
        "as_of": max((r["d"] for m in MARKETS for r in index_rows[m] if r["c"] is not None), default=None),
        "periods": list(PERIODS),
        "unit": {"flow": "억원", "breadth": "종목"},
        "basis": "확정 종가·시장 집계. 값이 없는 날은 비워 두고 기간 계산에서 뺀다.",
        "markets": flow["markets"],
        "coverage": flow["coverage"],
    }

    detail_text = DETAIL.read_text(encoding="utf-8")
    next_detail = update_detail(detail_text, index_rows, flow)

    summary = {
        "mode": "check" if args.check else "apply",
        "as_of": payload["as_of"],
        "charts": {m: len(charts[m]["daily"]) for m in MARKETS},
        "flow_rows": {m: len(flow["markets"][m]["series"]) for m in MARKETS},
        "coverage": flow["coverage"],
        "detail_changed": next_detail != detail_text,
        "flow_bytes": len(dump(payload)),
    }
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    if args.check:
        return 0

    PRIVATE_CHARTS.mkdir(parents=True, exist_ok=True)
    for market in MARKETS:
        (PRIVATE_CHARTS / f"index-{market}.json").write_text(dump(charts[market]), encoding="utf-8")
    FLOW.write_text(dump(payload), encoding="utf-8")
    if next_detail != detail_text:
        DETAIL.write_text(next_detail, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
