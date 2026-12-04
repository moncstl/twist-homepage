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
           "CN": "China", "TW": "Taiwan", "SG": "Singapore", "IN": "India", "GB": "United Kingdom", "NO": "Norway"}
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
    "krx-index": ("KR", "한국거래소 보도자료(한국금융연구원)", "https://www.kif.re.kr/KIF/Publication/OthersDetail.aspx?ControlNo=369925&NodeID=402"),
    "krx-option": ("KR", "한국거래소", "https://global.krx.co.kr/contents/GLB/02/0201/0201040202/GLB0201040202.jsp"),
    "jpx-option": ("JP", "일본거래소그룹", "https://www.jpx.co.jp/english/derivatives/products/domestic/225options/01.html"),
    "cboe-option": ("US", "Cboe", "https://www.cboe.com/tradable_products/sp_500/spx_weekly_options/specifications"),
    "russell": ("US", "FTSE Russell", "https://www.lseg.com/en/insights/ftse-russell/what-you-need-to-know-about-the-december-2026-russell-reconstitution"),
    "nasdaq": ("US", "Nasdaq", "https://www.nasdaq.com/press-release/anthropic-pbc-join-nasdaq-100-indexr-inclusion-coincide-annual-december"),
    "nbim": ("NO", "노르웨이 국부펀드", "https://www.nbim.no/en/news-and-insights/calendar/"),
    "sec": ("US", "미국 SEC", "https://www.sec.gov/rules-regulations/staff-guidance/frequently-asked-questions-about-form-13f"),
    "nps": ("KR", "국민연금 기금운용본부", "https://fund.nps.or.kr/impa/edwmpblnt/getOHEF0001M0.do?cat=YEA"),
    "krx-holidays": ("KR", "한국거래소", "https://regulation.krx.co.kr/contents/RGL/03/03010100/RGL03010100T1.jsp"),
    "nyse-holidays": ("US", "NYSE", "https://www.nyse.com/trade/hours-calendars"),
    "jpx-holidays": ("JP", "일본거래소그룹", "https://www.jpx.co.jp/english/corporate/about-jpx/calendar/"),
    "ktb": ("KR", "재정경제부", "https://ktb.moef.go.kr/mnbyIsuCldr.do"),
    "ust": ("US", "미국 재무부", "https://home.treasury.gov/system/files/221/Tentative-Auction-Schedule.pdf"),
    "avgo": ("US", "브로드컴 IR", "https://investors.broadcom.com/news-releases/news-release-details/broadcom-inc-announce-fourth-quarter-and-fiscal-year-2026"),
    "orcl": ("US", "오라클 IR", "https://investor.oracle.com/faq/default.aspx"),
    "mu": ("US", "마이크론 IR", "https://investors.micron.com/news/press-release/2026/Micron-Technology-to-Report-Fiscal-First-Quarter-Results-on-December-17-2026/default.aspx"),
    "spacex": ("US", "SpaceX SEC 투자설명서", "https://www.sec.gov/Archives/edgar/data/1181412/000162828026042639/spaceexplorationtechnologi.htm"),
    "boe": ("GB", "영란은행", "https://www.bankofengland.co.uk/monetary-policy-summary-and-minutes/2026/december-2026"),
}
CATEGORIES = {"rates", "prices", "jobs", "growth", "liquidity", "rebalance", "holdings", "options", "session", "auction", "earnings", "lockup"}
PHASES = {
    "session": {"holiday", "early_close"},
    "auction": {"auction", "settlement"},
    "earnings": {"report", "call"},
    "lockup": {"restriction_ends"},
    "rebalance": {"announced", "close", "effective"},
    "holdings": {"published", "deadline"},
    "options": {"last_trade", "am_settlement", "pm_settlement", "sq_settlement", "cash_settlement"},
}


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
            category = row["category"]
            phase, group = row.get("phase") or None, row.get("group") or None
            period_end = row.get("period_end") or None
            if category in PHASES:
                if phase not in PHASES[category] or not re.fullmatch(r"[a-z0-9.-]+", group or ""):
                    raise ValueError("invalid market mechanics phase or group for " + k)
                if (phase == "deadline") != (precision == "deadline"):
                    raise ValueError("filing deadline must not be a release for " + k)
                if bool(period_end) != (category == "holdings"):
                    raise ValueError("only holdings reports have a holdings reference date for " + k)
                if period_end and date.fromisoformat(period_end) >= local:
                    raise ValueError("reference date must precede disclosure for " + k)
            elif any((phase, group, period_end)):
                raise ValueError("unexpected mechanics fields for " + k)
            scope = row.get("scope") or None
            if (category in {"session", "auction", "earnings", "lockup"}) != bool(scope):
                raise ValueError("scope required for market/issuer events only: " + k)
            if phase in {"holiday", "early_close"} and ((phase == "early_close") != (precision == "time")):
                raise ValueError("market closure precision mismatch: " + k)
            records.append(dict(id=k, region=region, category=category, label=label,
                                **({"phase": phase, "group": group} if group else {}),
                                **({"holdings_as_of": period_end} if period_end else {}),
                                **({"scope": scope} if scope else {}),
                                **({"calendar_status": "tentative"} if row["source"] in {"ust", "ktb"} else {}),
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
