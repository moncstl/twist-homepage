#!/usr/bin/env python3
"""data/daily 일봉·지수 JSON 최신화 도구.

chart.html 이 읽는 `data/daily/{ticker}.json`(시가·고가·저가·종가·거래량)과
`data/daily/indices.json`(KOSPI·KOSDAQ)을 **기존 스키마 그대로** 최신 거래일까지 잇는다.

마지막에 `tools/update_home_snapshot.py` 를 불러 홈 상단 띠 `data/home-market-snapshot.json`
(한국장 마감 기준일·투자자 수급 강도·원·달러/미 10년/나스닥 미니 미니 추이)도 같은 거래일로 맞춘다.
`--no-snapshot` 으로 끄고, `--check` 에서는 쓰기가 없으므로 건너뛴다.

원칙
  - 이미 들어 있는 봉은 절대 고치지 않는다(앞부분은 손대지 않고 뒤에만 덧붙인다).
  - 국내 종목(6자리 코드)은 네이버 금융 일별 시세(siseJson)로, 해외 종목은 Yahoo Finance
    일봉(chart API)으로 받는다. 완전한 봉(시·고·저·종·거래량)만 반영한다.
  - 지수는 우리 DB(market_data.db daily_market_index)를 먼저 쓰고, 비어 있으면 네이버로 채운다.
  - 결과는 압축 JSON(구분자 ',')으로 원자적 교체하고, data/daily/index.json 요약을 함께 갱신한다.

사용:
    python3 tools/update_daily_market.py --check          # 반영 예정 내용만 확인(쓰기 없음)
    python3 tools/update_daily_market.py                  # 전체 종목·지수 최신화
    python3 tools/update_daily_market.py 005930 NVDA       # 지정 종목만
    python3 tools/update_daily_market.py --as-of 2026-12-11  # 기준일 지정(기본: 오늘 KST)
    python3 tools/update_daily_market.py --no-snapshot        # 상단 띠 스냅샷은 건너뛴다
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import subprocess
import sys
import tempfile
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DAILY = ROOT / "data" / "daily"
WORK_DB = Path(os.environ.get("TWIST_MARKET_DB", ROOT.parent / "work" / "market_data.db"))
KST = timezone(timedelta(hours=9))
UA = {"User-Agent": "Mozilla/5.0 (twist-homepage daily updater)"}
NAVER_SISE = ("https://api.finance.naver.com/siseJson.naver?symbol={sym}"
              "&requestType=1&startTime={s}&endTime={e}&timeframe=day")
YAHOO = ("https://query1.finance.yahoo.com/v8/finance/chart/{sym}"
         "?range=1mo&interval=1d&includePrePost=false")
KR_RE = re.compile(r"^\d{6}$")


# ---------------------------------------------------------------- 파일 입출력
def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_atomic(path: Path, obj) -> None:
    """압축 JSON 으로 원자적 교체(부분 기록으로 파일이 깨지지 않게)."""
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n"
    fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=path.name + ".", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


# ---------------------------------------------------------------- 시세 조회
def fetch_naver(ticker: str, start: datetime, end: datetime) -> list[list]:
    """네이버 일별 시세 → [[d, open, high, low, close, volume], ...]"""
    url = NAVER_SISE.format(sym=ticker, s=start.strftime("%Y%m%d"), e=end.strftime("%Y%m%d"))
    raw = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read()
    text = raw.decode("utf-8", "ignore")
    rows = []
    for m in re.finditer(
        r'\["(\d{4})(\d{2})(\d{2})",\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*(\d+)',
        text,
    ):
        d = f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
        o, h, l, c = (float(m.group(i)) for i in (4, 5, 6, 7))
        rows.append([d, o, h, l, c, int(m.group(8))])
    return rows


def fetch_yahoo(ticker: str, start: datetime, end: datetime) -> list[list]:
    """Yahoo 일봉 → [[d, open, high, low, close, volume], ...] (당일 미완 봉은 버린다)"""
    url = YAHOO.format(sym=ticker)
    payload = json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read())
    res = (payload.get("chart") or {}).get("result") or []
    if not res:
        return []
    res = res[0]
    off = ((res.get("meta") or {}).get("gmtoffset") or 0)
    ts = res.get("timestamp") or []
    q = ((res.get("indicators") or {}).get("quote") or [{}])[0]
    rows = []
    for i, t in enumerate(ts):
        d = datetime.fromtimestamp(t + off, tz=timezone.utc).strftime("%Y-%m-%d")
        o, h, l, c = (q.get(k, [])[i] if i < len(q.get(k) or []) else None for k in ("open", "high", "low", "close"))
        v = q.get("volume", [])[i] if i < len(q.get("volume") or []) else None
        if None in (o, h, l, c):          # 휴장·미완 봉
            continue
        rows.append([d, float(o), float(h), float(l), float(c), int(v or 0)])
    return rows


def fetch_index(ticker: str, start: datetime, end: datetime) -> list[tuple]:
    """지수 종가 → [(d, close, change_pct)] — 우리 DB 우선, 없으면 네이버."""
    out = []
    if WORK_DB.exists():
        try:
            con = sqlite3.connect(f"file:{WORK_DB}?mode=ro", uri=True)
            rows = con.execute(
                "select trade_date, close_price, change_pct from daily_market_index "
                "where market=? and trade_date>? and trade_date<=? order by trade_date",
                (ticker, start.strftime("%Y-%m-%d"), end.strftime("%Y-%m-%d")),
            ).fetchall()
            con.close()
            out = [(d, float(c), float(ch) if ch is not None else None) for d, c, ch in rows]
        except sqlite3.Error:
            out = []
    have = {r[0] for r in out}
    url = NAVER_SISE.format(sym=ticker, s=start.strftime("%Y%m%d"), e=end.strftime("%Y%m%d"))
    try:
        text = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read().decode("utf-8", "ignore")
        for m in re.finditer(r'\["(\d{4})(\d{2})(\d{2})",\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)', text):
            d = f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
            if d in have:
                continue
            close = float(m.group(7))
            prev_close = None
            out.append((d, close, None))
        out.sort(key=lambda r: r[0])
    except Exception:  # noqa: BLE001 — 공개 시세가 없으면 DB 값만 쓴다
        pass
    return out


# ---------------------------------------------------------------- 병합 규칙
def keyed(existing: list[list]) -> dict[str, list]:
    return {r[0]: r for r in existing}


def merge_rows(existing: list[list], fresh: list[list], label: str) -> tuple[list[list], list[list]]:
    """기존 봉은 그대로 두고, 기존 마지막 날짜 뒤의 완전한 봉만 덧붙인다."""
    if not existing:
        raise SystemExit(f"{label}: 기존 봉이 없습니다 — 새로 만들 파일은 이 도구 범위가 아닙니다")
    last = existing[-1][0]
    known = keyed(existing)
    added, skipped = [], []
    for r in sorted(fresh, key=lambda x: x[0]):
        if len(r) < 6 or r[0] <= last or r[0] in known:
            continue
        o, h, l, c, v = r[1], r[2], r[3], r[4], r[5]
        # 건전성: 가격은 양수, 고가≥저가, 종가가 [저가, 고가] 안에 있어야 한다
        if min(o, h, l, c) <= 0 or h < l or not (l - 1e-6 <= c <= h + 1e-6):
            skipped.append(r)
            continue
        if KR_RE.match(label):
            r = [r[0], float(o), float(h), float(l), float(c), int(v)]
        added.append(r)
        known[r[0]] = r
    return existing + added, skipped


def summarise(rows: list[list]) -> dict:
    return {"from": rows[0][0], "to": rows[-1][0], "n": len(rows)}


# ---------------------------------------------------------------- 본체
def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("tickers", nargs="*", help="지정 종목만 처리(기본: data/daily/index.json 전체)")
    ap.add_argument("--check", action="store_true", help="쓰기 없이 반영 예정만 출력")
    ap.add_argument("--as-of", default=None, help="기준일 YYYY-MM-DD (기본: 오늘 KST)")
    ap.add_argument("--no-index", action="store_true", help="지수는 건너뛴다")
    ap.add_argument("--no-snapshot", action="store_true", help="홈 상단 띠 스냅샷(home-market-snapshot.json)은 건너뛴다")
    args = ap.parse_args(argv)

    today = datetime.strptime(args.as_of, "%Y-%m-%d").replace(tzinfo=KST) if args.as_of \
        else datetime.now(KST)
    today = today.replace(hour=0, minute=0, second=0, microsecond=0)

    manifest_path = DAILY / "index.json"
    manifest = read_json(manifest_path)
    targets = args.tickers or list(manifest)
    failures, changed = [], 0

    for t in targets:
        path = DAILY / f"{t}.json"
        if not path.exists():
            failures.append(f"{t}: 파일 없음")
            continue
        doc = read_json(path)
        rows = doc.get("rows") or []
        if not rows:
            failures.append(f"{t}: rows 비어 있음")
            continue
        start = datetime.strptime(rows[-1][0], "%Y-%m-%d").replace(tzinfo=KST)
        try:
            fresh = fetch_naver(t, start, today) if KR_RE.match(t) else fetch_yahoo(t, start, today)
        except Exception as exc:  # noqa: BLE001 — 네트워크 실패는 보고하고 계속
            failures.append(f"{t}: 조회 실패 {exc}")
            continue
        merged, skipped = merge_rows(rows, fresh, t)
        added = merged[len(rows):]
        if skipped:
            print(f"  ! {t}: 불완전 봉 {len(skipped)}건 제외 {[r[0] for r in skipped]}")
        if not added:
            print(f"{t}: 이미 최신 ({rows[-1][0]}, {len(rows)}봉)")
        else:
            print(f"{t}: +{len(added)}봉 {added[0][0]}~{added[-1][0]} "
                  f"종가 {added[-1][4]:g} (n {len(rows)}→{len(merged)})")
            if not args.check:
                doc["rows"] = merged
                write_atomic(path, doc)
            changed += 1
        s = summarise(merged)
        old = manifest.get(t, {})
        entry = {"from": s["from"], "to": s["to"], "n": s["n"],
                 "events": len(doc.get("events") or [])}
        if old != entry and not args.check:
            manifest[t] = entry

    if not args.check:
        write_atomic(manifest_path, manifest)

    # ---------------- 지수 ----------------
    if not args.no_index:
        ipath = DAILY / "indices.json"
        idx = read_json(ipath)
        last = idx[-1]["d"] if idx else "2000-01-01"
        start = datetime.strptime(last, "%Y-%m-%d").replace(tzinfo=KST)
        fresh = {m: fetch_index(m, start, today) for m in ("KOSPI", "KOSDAQ")}
        added = []
        for m in ("KOSPI", "KOSDAQ"):
            for d, c, ch in fresh[m]:
                if d <= last:
                    continue
                if ch is None:                      # 변동률 미제공 → 직전 종가로 계산
                    prev = [r["c"] for r in idx if r["m"] == m]
                    prev = prev[-1] if prev else None
                    if prev:
                        ch = round((c - prev) / prev * 100, 2)
                added.append({"d": d, "m": m, "c": c, "ch": ch})
        added.sort(key=lambda r: (r["d"], 0 if r["m"] == "KOSPI" else 1))
        if added:
            print("indices: +", ", ".join(f"{r['d']} {r['m']} {r['c']:g} ({r['ch']:+g}%)" for r in added))
            if not args.check:
                write_atomic(ipath, idx + added)
            changed += 1
        else:
            print(f"indices: 이미 최신 ({last})")

    # ---------------- 홈 상단 띠 스냅샷 ----------------
    # 일봉·지수와 같은 거래일 기준으로 상단 띠(종가·수급·거시 미니 추이)도 함께 맞춘다.
    # 값은 전부 공식 원천 실측치이고, 규칙·검증은 tools/update_home_snapshot.py 가 갖는다.
    if not args.no_snapshot and not args.check:
        snapshot = Path(__file__).with_name("update_home_snapshot.py")
        proc = subprocess.run([sys.executable, str(snapshot), "--db", str(WORK_DB)],
                              capture_output=True, text=True)
        print(proc.stdout.rstrip())
        if proc.returncode:
            print("  ! 스냅샷 갱신 실패:", proc.stderr.strip(), file=sys.stderr)
            failures.append("home-market-snapshot.json 갱신 실패")

    if failures:
        print("\n실패:", *failures, sep="\n  - ")
    print(f"\n{'확인 모드' if args.check else '완료'} · 갱신 {changed}건 · 실패 {len(failures)}건")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
