#!/usr/bin/env python3
"""data/home-market-snapshot.json 최신화 도구 — 홈페이지 상단 '한국장 마감·투자자 수급' 띠.

이 파일은 차트 이미지가 아니라 **숫자 스냅샷**이다. `home-market-snapshot.js` 가 읽어
  - 한국장 마감 기준일(kr_session)과 투자자 수급 강도(flow_bands)
  - 원·달러·미 10년·나스닥 미니 레버리지 순포지션의 미니 추이(macro, 0~100 정규화)
를 그린다. 값은 전부 **공식 원천에서 실제로 받은 것만** 쓴다(임의 생성 금지).

원천
  - 한국장 종가·투자자 순매수: 로컬 market_data.db `daily_market_index`(KRX 집계, 읽기 전용)
  - 원·달러: ECB 기준환율(eurofxref-hist-90d.xml). EUR/USD·EUR/KRW 교차로 환산
  - 미 10년물: 미국 재무부 일별 국채수익률 CSV(10 Yr)
  - 나스닥 미니 순포지션: CFTC TFF(Traders in Financial Futures) 레버리지 펀드 long-short

정규화 규칙(기존 파일과 동일 — 2026-12-09 스냅샷을 그대로 재현해 확인함)
  points[i] = round((v[i] - min) / (max - min) * 100)   (구간 from~as_of 안에서)
  zero      = round((0 - min) / (max - min) * 100)      (순포지션처럼 0선이 의미 있는 계열만)

투자자 수급 강도(flow_bands) 규칙 — 표시용 등급이며 원본 금액은 아니다
  |순매수 금액| 이 시장별 구간을 넘을 때 1·2·3, 방향은 부호를 따른다(0 = 중립)
    코스피: 1,000억 / 3,000억 / 9,000억
    코스닥:   300억 / 1,500억 / 3,000억
  (2026-12-09 값 -9,201 / -3,709 / +3,420억, 코스닥 -1,273 / +797 / +643억이
   기존 파일의 -3 / -2 / +2, -1 / +1 / +1 과 같아지도록 맞춘 구간이다.)

사용
    python3 tools/update_home_snapshot.py --check       # 쓰기 없이 결과만 확인
    python3 tools/update_home_snapshot.py               # data/home-market-snapshot.json 갱신
    python3 tools/update_home_snapshot.py --db work/market_data.db --us-reference 2026-12-10
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import math
import os
import re
import sqlite3
import sys
import tempfile
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "home-market-snapshot.json"
DAILY = ROOT / "data" / "daily"
KST = timezone(timedelta(hours=9))
UA = {"User-Agent": "Mozilla/5.0 (twist-homepage snapshot updater)"}

ECB_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml"
UST_URL = ("https://home.treasury.gov/resource-center/data-chart-center/interest-rates/"
           "daily-treasury-rates.csv/{year}/all"
           "?type=daily_treasury_yield_curve&field_tdr_date_value={year}&page&_format=csv")
CFTC_URL = ("https://publicreporting.cftc.gov/resource/gpe5-46if.json"
            "?$where=market_and_exchange_names%20like%20%27%25NASDAQ%20MINI%25%27"
            "&$order=report_date_as_yyyy_mm_dd%20DESC&$limit=16")

# 미니 추이 창 시작(바꾸면 과거 구간이 함께 다시 정규화된다). 점이 42개를 넘으면 자동으로 밀어낸다.
WINDOW_START = {"won-usd": "2026-11-09", "us-ten-year": "2026-11-09", "nasdaq-mini-position": "2026-10-20"}
MAX_POINTS = 42

# 표시용 수급 강도 구간(억원) — 시장별 1·2·3단계 경계
BAND_EDGES = {"KOSPI": (1000, 3000, 9000), "KOSDAQ": (300, 1500, 3000)}
ROLES = (("foreign", "foreign_net_eok"), ("institution", "inst_net_eok"), ("individual", "indiv_net_eok"))


# ---------------------------------------------------------------- helpers
def fetch(url: str, timeout: int = 40) -> bytes:
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout).read()


def band(value: float, market: str) -> int:
    """순매수 금액 → -3~3 강도 등급(부호 유지, 0 = 중립)."""
    size, grade = abs(float(value)), 0
    for step, edge in enumerate(BAND_EDGES[market], start=1):
        if size >= edge:
            grade = step
    if not grade:
        return 0
    return grade if float(value) >= 0 else -grade


def normalise(series: list[tuple[str, float]], zero_line: bool) -> dict:
    """(날짜, 값) 목록 → {from, as_of, points, zero} — 0~100 정수 정규화."""
    if len(series) < 6:
        raise ValueError(f"관측치가 너무 적습니다({len(series)}건)")
    values = [v for _, v in series]
    lo, hi = min(values), max(values)
    if hi == lo:
        raise ValueError("모든 값이 같아 정규화할 수 없습니다")
    scale = lambda v: int(round((v - lo) / (hi - lo) * 100))
    return {
        "from": series[0][0],
        "as_of": series[-1][0],
        "points": [scale(v) for v in values],
        "zero": scale(0) if zero_line else None,
        "quote": {"value": values[-1], "previous": values[-2], "previous_date": series[-2][0]},
    }


def trim(series: list[tuple[str, float]]) -> list[tuple[str, float]]:
    """점이 42개를 넘으면 뒤에서 42개만 남긴다(정규화 창도 함께 이동)."""
    return series[-MAX_POINTS:]


# ---------------------------------------------------------------- 원천 파싱
def fetch_won_usd(day: str) -> list[tuple[str, float]]:
    """ECB 기준환율 → 원·달러(KRW per USD) 교차환율. EUR/USD·EUR/KRW 둘 다 있는 날만."""
    text = fetch(ECB_URL).decode("utf-8", "ignore")
    rows = {}
    for m in re.finditer(r'<Cube time="(\d{4}-\d{2}-\d{2})">(.*?)</Cube>', text, re.S):
        rows[m.group(1)] = dict(re.findall(r'currency="([A-Z]{3})" rate="([\d.]+)"', m.group(2)))
    out = []
    for when in sorted(rows):
        cur = rows[when]
        if not (WINDOW_START["won-usd"] <= when <= day):
            continue
        if "USD" in cur and "KRW" in cur:
            out.append((when, float(cur["KRW"]) / float(cur["USD"])))
    return trim(out)


def fetch_us_ten_year(day: str) -> list[tuple[str, float]]:
    """미 재무부 일별 국채수익률 → 10 Yr(%)."""
    out = []
    for year in {WINDOW_START["us-ten-year"][:4], day[:4]}:
        text = fetch(UST_URL.format(year=year)).decode("utf-8", "ignore")
        for row in csv.DictReader(io.StringIO(text)):
            try:
                when = datetime.strptime(row["Date"], "%m/%d/%Y").date().isoformat()
                value = float(row["10 Yr"])
            except (KeyError, ValueError, TypeError):
                continue
            if WINDOW_START["us-ten-year"] <= when <= day:
                out.append((when, value))
    return trim(sorted({d: (d, v) for d, v in out}.values()))


def fetch_nasdaq_position(day: str) -> list[tuple[str, float]]:
    """CFTC TFF 나스닥 미니 — 레버리지 펀드 net(long-short) 계약 수. 주 1회(화요일 기준)."""
    payload = json.loads(fetch(CFTC_URL))
    out = []
    for rec in payload:
        when = str(rec.get("report_date_as_yyyy_mm_dd") or "")[:10]
        if not when or not (WINDOW_START["nasdaq-mini-position"] <= when <= day):
            continue
        try:
            net = float(rec["lev_money_positions_long"]) - float(rec["lev_money_positions_short"])
        except (KeyError, TypeError, ValueError):
            continue
        out.append((when, net))
    return trim(sorted({d: (d, v) for d, v in out}.values()))


# ---------------------------------------------------------------- 한국장
def read_kr_session(db: Path, now: datetime | None = None) -> dict:
    """market_data.db 에서 투자자 수급 3종이 모두 있는 가장 최근 거래일을 읽는다.

    오늘 날짜의 행은 장 마감 집계(15:40 KST 이후) 전까지 인정하지 않는다 —
    장중 부분 집계를 '마감'으로 올리지 않기 위해서다.
    """
    if not db.exists():
        raise SystemExit(f"시장 DB 가 없습니다: {db} (--db 로 지정)")
    now = now or datetime.now(KST)
    con = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    try:
        rows = con.execute(
            "select trade_date, market, close_price, change_pct, foreign_net_eok, inst_net_eok, indiv_net_eok "
            "from daily_market_index where foreign_net_eok is not null "
            "order by trade_date desc, market limit 40"
        ).fetchall()
    finally:
        con.close()
    if not rows:
        raise SystemExit("daily_market_index 에 투자자 수급 행이 없습니다")
    dates = sorted({r[0] for r in rows}, reverse=True)
    latest = dates[0]
    if latest == now.date().isoformat() and now.time() < datetime.strptime("15:40", "%H:%M").time():
        latest = dates[1] if len(dates) > 1 else latest
        print(f"  ! {now.date()} 장 마감 집계 전 — 직전 확정일 {latest} 를 씁니다", file=sys.stderr)
    today = [r for r in rows if r[0] == latest]
    if {r[1] for r in today} != {"KOSPI", "KOSDAQ"}:
        raise SystemExit(f"{latest} 에 코스피·코스닥 수급이 모두 있지 않습니다: {[r[1] for r in today]}")
    bands, detail = {}, {}
    for _, market, close, chg, f, i, p in today:
        bands[market] = {name: band(amount, market) for name, amount in
                         (("foreign", f), ("institution", i), ("individual", p))}
        detail[market] = {"close": close, "change_pct": chg, "foreign_eok": f, "inst_eok": i, "indiv_eok": p}
    return {"kr_session": latest, "flow_bands": bands, "detail": detail}


def read_us_reference() -> str | None:
    """data/daily 의 미국 종목 마지막 완전 봉 날짜 = 마지막으로 마감된 정규장."""
    if not DAILY.exists():
        return None
    latest = None
    for path in DAILY.glob("*.json"):
        if not re.fullmatch(r"[A-Z]{1,5}", path.stem):
            continue
        try:
            rows = json.loads(path.read_text(encoding="utf-8")).get("rows") or []
        except (ValueError, OSError):
            continue
        if rows:
            last = rows[-1][0]
            latest = last if latest is None or last > latest else latest
    return latest


# ---------------------------------------------------------------- 검증(JS 규칙과 동일)
def validate(doc: dict) -> list[str]:
    problems = []
    expect = ["schema", "kr_session", "us_reference_session", "kr_observed_at", "source_id", "flow_bands", "macro"]
    if list(doc) != expect:
        problems.append(f"top-level keys 순서/구성 불일치: {list(doc)}")
    if doc.get("schema") != "home_market_snapshot/v1":
        problems.append("schema 불일치")
    if doc.get("source_id") != "krx-investor-market":
        problems.append("source_id 불일치")
    date_re = re.compile(r"^\d{4}-\d{2}-\d{2}$")
    kr = str(doc.get("kr_session") or "")
    if not date_re.match(kr):
        problems.append("kr_session 형식 오류")
    us = doc.get("us_reference_session")
    if us is not None and not date_re.match(str(us)):
        problems.append("us_reference_session 형식 오류")
    obs = str(doc.get("kr_observed_at") or "")
    if not re.match(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$", obs):
        problems.append("kr_observed_at 형식 오류(+09:00 ISO)")
    else:
        if obs[:10] < kr:
            problems.append("kr_observed_at 이 세션일보다 이릅니다")
        if datetime.fromisoformat(obs) > datetime.now(KST) + timedelta(minutes=2):
            problems.append("kr_observed_at 이 미래입니다")
    bands = doc.get("flow_bands") or {}
    if set(bands) != {"KOSPI", "KOSDAQ"}:
        problems.append("flow_bands 시장 구성 오류")
    for market, values in bands.items():
        if set(values) != {"foreign", "institution", "individual"}:
            problems.append(f"{market} 투자자 구성 오류")
        for name, g in values.items():
            if not isinstance(g, int) or abs(g) > 3:
                problems.append(f"{market}.{name} 등급 오류({g})")
    macro = doc.get("macro") or {}
    if set(macro) != {"won-usd", "us-ten-year", "nasdaq-mini-position"}:
        problems.append("macro 계열 구성 오류")
    for name, series in macro.items():
        if set(series) not in ({"from", "as_of", "points", "zero"}, {"from", "as_of", "points", "zero", "quote"}):
            problems.append(f"{name} 키 구성 오류")
            continue
        if not (date_re.match(series["from"]) and date_re.match(series["as_of"])):
            problems.append(f"{name} 날짜 형식 오류")
        elif not (series["from"] <= series["as_of"] <= kr):
            problems.append(f"{name} 구간이 세션일을 넘습니다")
        if "quote" in series:
            q = series["quote"]
            if not isinstance(q, dict) or set(q) != {"value", "previous", "previous_date"} or not all(
                    type(q[k]) in (float, int) and math.isfinite(q[k]) for k in ("value", "previous")) or not (
                    isinstance(q["previous_date"], str) and date_re.fullmatch(q["previous_date"]) and
                    series["from"] <= q["previous_date"] < series["as_of"]):
                problems.append(f"{name} quote 오류")
        pts = series["points"]
        if not isinstance(pts, list) or not (6 <= len(pts) <= MAX_POINTS):
            problems.append(f"{name} 점 개수 오류({len(pts)})")
        elif not all(isinstance(p, int) and 0 <= p <= 100 for p in pts):
            problems.append(f"{name} 점 값 오류")
        zero = series["zero"]
        if zero is not None and not (isinstance(zero, int) and 0 <= zero <= 100):
            problems.append(f"{name} zero 오류")
    return problems


# ---------------------------------------------------------------- 본체
def build(db: Path, us_reference: str | None = None, now: datetime | None = None) -> dict:
    now = now or datetime.now(KST)
    kr = read_kr_session(db, now)
    session = kr["kr_session"]
    macro = {
        "won-usd": normalise(fetch_won_usd(session), zero_line=False),
        "us-ten-year": normalise(fetch_us_ten_year(session), zero_line=False),
        "nasdaq-mini-position": normalise(fetch_nasdaq_position(session), zero_line=True),
    }
    # 미국 기준일은 '마지막으로 봉이 닫힌 정규장'만 쓴다. 진행 중인 정규장을 마감으로 적지 않는다.
    us_ref = us_reference if us_reference is not None else read_us_reference()
    doc = {
        "schema": "home_market_snapshot/v1",
        "kr_session": session,
        "us_reference_session": us_ref,
        "kr_observed_at": now.replace(microsecond=0).isoformat(),
        "source_id": "krx-investor-market",
        "flow_bands": kr["flow_bands"],
        "macro": macro,
    }
    return doc


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--db", type=Path, default=Path(os.environ.get("TWIST_MARKET_DB") or ROOT.parent / "work" / "market_data.db"))
    ap.add_argument("--us-reference", default=None, help="미국 마지막 마감 거래일 YYYY-MM-DD (기본: data/daily 에서 계산)")
    ap.add_argument("--check", action="store_true", help="쓰기 없이 결과만 확인")
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args(argv)

    doc = build(args.db, args.us_reference)
    problems = validate(doc)
    if problems:
        print("검증 실패:", *problems, sep="\n  - ", file=sys.stderr)
        return 1
    if not args.quiet:
        print(f"kr_session {doc['kr_session']} · us_reference {doc['us_reference_session']} · observed {doc['kr_observed_at']}")
        for market, detail in read_kr_session(args.db)["detail"].items():
            b = doc["flow_bands"][market]
            print(f"  {market} {detail['close']:g} ({detail['change_pct']:+g}%) "
                  f"외국인 {detail['foreign_eok']:+,.0f}억[{b['foreign']:+d}] "
                  f"기관 {detail['inst_eok']:+,.0f}억[{b['institution']:+d}] "
                  f"개인 {detail['indiv_eok']:+,.0f}억[{b['individual']:+d}]")
        for name, series in doc["macro"].items():
            print(f"  {name}: {series['from']}~{series['as_of']} {len(series['points'])}점 "
                  f"끝값 {series['points'][-1]}" + (f" zero {series['zero']}" if series["zero"] is not None else ""))
    if len(doc["macro"]["nasdaq-mini-position"]["points"]) < 6:  # normalise 가 이미 막지만 안전망
        print("나스닥 미니 관측치 부족", file=sys.stderr)
        return 1

    text = json.dumps(doc, ensure_ascii=False) + "\n"
    if args.check:
        print("\n--check: 쓰기 없음. 결과 JSON 미리보기:")
        print(text.strip())
        return 0
    fd, tmp = tempfile.mkstemp(dir=str(OUT.parent), prefix=OUT.name + ".", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
        os.replace(tmp, OUT)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    print(f"갱신 완료: {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
