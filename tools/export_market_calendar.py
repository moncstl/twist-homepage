#!/usr/bin/env python3
"""Read the existing SQLite calendar; publish only independently verified official facts."""
import argparse
import csv
from datetime import date, datetime, time
import json
from pathlib import Path
import re
import sqlite3
from zoneinfo import ZoneInfo

KST = ZoneInfo("Asia/Seoul")
REGIONS = {"KR": "South Korea", "US": "United States", "JP": "Japan", "EU": "Europe",
           "CN": "China", "TW": "Taiwan", "SG": "Singapore", "IN": "India", "GB": "United Kingdom"}
SOURCES = {
    "mods": ("KR", "국가데이터처", "https://mods.go.kr/newsPln.es?mid=a10305000000&oa_mm=12"),
    "bok": ("KR", "한국은행", "https://www.bok.or.kr/portal/bbs/B0000502/view.do?menuNo=200690&nttId=11066075"),
    "bls": ("US", "미국 노동통계국", "https://www.bls.gov/schedule/2026/12_sched.htm"),
    "fed": ("US", "미 연준", "https://www.federalreserve.gov/newsevents/2026-december.htm"),
    "boj": ("JP", "일본은행", "https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm"),
    "bojstats": ("JP", "일본은행", "https://www.boj.or.jp/en/about/calendar/"),
    "ecb": ("EU", "유럽중앙은행", "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html"),
    "nbs": ("CN", "중국 국가통계국", "https://www.stats.gov.cn/english/PressRelease/ReleaseCalendar/202512/t20251226_1962154.html"),
    "mas": ("SG", "싱가포르 통화청", "https://www.mas.gov.sg/monetary-policy/advance-release-calendar"),
    "cbc": ("TW", "대만 중앙은행", "https://www.cbc.gov.tw/en/cp-448-189515-f1342-2.html"),
    "rbi": ("IN", "인도 중앙은행", "https://www.rbi.org.in/Scripts/FS_PressRelease.aspx?prid=62422"),
    "boe": ("GB", "영란은행", "https://www.bankofengland.co.uk/monetary-policy-summary-and-minutes/2026/december-2026"),
}
CATEGORIES = {"rates", "prices", "jobs", "growth", "liquidity"}


def inspect_db(path):
    """Open strictly read-only; return counts, not licensed DB rows or connection details."""
    from contextlib import closing
    with closing(sqlite3.connect(Path(path).resolve().as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("PRAGMA query_only=ON")
        total = db.execute("SELECT count(*),count(distinct country_code),min(event_date),max(event_date),max(updated_at) FROM economic_calendar").fetchone()
        counts = dict(db.execute("SELECT country_code,count(*) FROM economic_calendar GROUP BY country_code"))
        region_counts = {k: counts.get(v, 0) + counts.get(k, 0) for k, v in REGIONS.items()}
        return dict(zip(("rows", "country_labels", "first", "last", "last_ingested"), total),
                    covered_regions=region_counts)


def build(path, checked_on):
    """Official schedule only: scheduled_at is not actual released_at or a market return."""
    date.fromisoformat(checked_on)
    records = []
    seen = set()
    with Path(path).open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file):
            k, region, label = row["id"], row["region"], row["label"]
            if k in seen or not re.fullmatch(r"[a-z0-9.-]+", k) or not label:
                raise ValueError("empty label or invalid/duplicate calendar identity")
            seen.add(k)
            market, agency, url = SOURCES[row["source"]]
            if market != region or row["category"] not in CATEGORIES:
                raise ValueError("invalid market/category for " + k)
            local = date.fromisoformat(row["local_date"])
            tz = ZoneInfo(row["zone"])
            precision, clock = row["precision"], row["local_time"]
            if precision not in ("time", "date", "deadline") or bool(clock) != (precision == "time"):
                raise ValueError("inconsistent precision for " + k)
            kst = None
            if clock:
                if not re.fullmatch(r"\d{2}:\d{2}", clock):
                    raise ValueError("invalid clock for " + k)
                kst = datetime.combine(local, time.fromisoformat(clock), tz).astimezone(KST)
            records.append(dict(id=k, region=region, category=row["category"], label=label,
                                local_date=local.isoformat(), zone=tz.key, precision=precision,
                                scheduled_kst=kst.isoformat(timespec="minutes") if kst else None,
                                display_date=kst.date().isoformat() if kst else local.isoformat(),
                                source=agency, source_url=url))
    records.sort(key=lambda row: (row["display_date"], row["scheduled_kst"] or "~", row["id"]))
    return {"schema": "market_calendar/v1", "checked_on": checked_on, "events": records}


# Exact metric names paired with official release identities. Different units/periods
# remain distinct (e.g. CPI YoY vs MoM, or headline vs core).
METRIC_NAMES = {
    "kr.mods.cpi.2026-11": ("한국 소비자물가지수 (YoY) (11월)", "한국 소비자물가지수 (MoM) (11월)"),
    "us.bls.jobs.2026-11": ("비농업고용지수 (11월)", "실업률 (11월)"),
    "cn.nbs.cpi.2026-11": ("중국 소비자물가지수 (YoY) (11월)", "중국 소비자물가지수 (MoM) (11월)"),
    "cn.nbs.ppi.2026-11": ("중국 생산자물가지수 (YoY) (11월)",),
    "us.fed.fomc.2026-12": ("금리결정",),
    "us.bls.cpi.2026-11": ("소비자물가지수 (YoY) (11월)", "소비자물가지수 (MoM) (11월)"),
}


def metric_matches(path, event):
    """Internal reconciliation only. Report match counts, never individual licensed rows."""
    from contextlib import closing
    scheduled = event["scheduled_kst"]
    if not scheduled:
        return {"status": "official_time_unconfirmed", "matched": 0}
    aliases = METRIC_NAMES.get(event["id"], ())
    if not aliases:
        return {"status": "no_verified_metric_mapping", "matched": 0}
    with closing(sqlite3.connect(Path(path).resolve().as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("PRAGMA query_only=ON")
        rows = db.execute("""SELECT event_name FROM economic_calendar
            WHERE event_date=? AND event_time=? AND country_code IN (?,?)""",
            (event["display_date"], scheduled[11:16], event["region"], REGIONS[event["region"]])).fetchall()
    counts = {alias: sum(" ".join(row[0].split()) == alias for row in rows) for alias in aliases}
    status = ("ambiguous" if any(n > 1 for n in counts.values()) else
              "matched" if all(n == 1 for n in counts.values()) else
              "partial" if any(counts.values()) else "no_db_match")
    return {"status": status, "matched": sum(n == 1 for n in counts.values())}


def krx_session_for(instant, sessions, start, end):
    """Map a verified clock to the first regular session with time left; not attribution.
    The caller supplies a gap-free official calendar manifest with session-specific closes.
    Missing/out-of-range manifests and unconfirmed timestamps must not be guessed.
    """
    if instant is None or instant.utcoffset() is None:
        return None
    local = instant.astimezone(KST)
    if not start <= local.date() <= end:
        return None
    for day, close in sorted(sessions.items()):
        if local.date() <= day <= end and local < datetime.combine(day, close, KST):
            return day
    return None


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--db", type=Path, help="Existing SQLite file; audit only, never included in public JSON")
    p.add_argument("--seed", type=Path, default=Path(__file__).with_name("market_calendar_sources.csv"))
    p.add_argument("--checked-on", required=True, help="Official-source verification date (KST YYYY-MM-DD)")
    p.add_argument("--output", required=True, type=Path)
    a = p.parse_args()
    snapshot = build(a.seed, a.checked_on)
    if a.db:
        import sys
        if a.db.resolve() == a.output.resolve():
            p.error("output must never be the source DB")
        diagnostics = inspect_db(a.db)
        diagnostics["official_reconciliation"] = {
            event["id"]: metric_matches(a.db, event) for event in snapshot["events"]}
        print(json.dumps(diagnostics, ensure_ascii=False), file=sys.stderr)
    a.output.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
