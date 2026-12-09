#!/usr/bin/env python3
"""Render allowlisted public-source charts from the collected, read-only macro DB.

Takes no audience, holdings, index-price or generic SQL arguments. Drafting these
graphics does not change the database or publish the site.
"""
from argparse import ArgumentParser
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET
import json
import re
import sqlite3

SPECS = (
    ("ECB.KRW_PER_USD_CROSS", "KRW_per_USD_ECB_reference", "www.ecb.europa.eu", "/stats/eurofxref/eurofxref-hist-90d.xml", 31, 16, "won-usd", "원·달러 환율", False),
    ("UST.10Y", "percent_pa", "home.treasury.gov", "/resource-center/data-chart-center/interest-rates/pages/xml", 31, 16, "us-ten-year", "미국 10년물 금리", False),
    ("CFTC.NASDAQ_MINI_TFF.NET", "contracts", "publicreporting.cftc.gov", "/resource/gpe5-46if.json", 56, 6, "nasdaq-mini-position", "나스닥 미니 선물 레버리지 펀드 순포지션", True),
)

def approved_source(series, source, digest, host, path):
    sha = lambda value: isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value)
    def exact(raw, wanted_host, paths):
        u = urlsplit(raw)
        return u.scheme == "https" and u.netloc == wanted_host and u.path in paths
    if series == "ECB.KRW_PER_USD_CROSS":
        if source.startswith("["):
            urls, digests = json.loads(source), json.loads(digest)
            expected = [
                {"/service/data/EXR/D.USD.EUR.SP00.A"},
                {"/service/data/EXR/D.KRW.EUR.SP00.A"},
            ]
            return (len(urls) == len(digests) == 2 and all(sha(x) for x in digests)
                    and all(exact(url, "data-api.ecb.europa.eu", e) for url,e in zip(urls,expected)))
        return sha(digest) and exact(source, host, {path, "/stats/eurofxref/eurofxref-hist.xml"})
    if series == "UST.10Y" and source.startswith("{"):
        record = json.loads(source)
        return (sha(digest) and record.get("method") == "reviewed_official_treasury_homepage_indexed_snapshot"
                and record.get("digest_kind") == "review_receipt_sha256"
                and exact(record.get("url", ""), host, {"/"}))
    return sha(digest) and exact(source, host, {path})

def read_rows(db, spec, day):
    series, unit, host, path, days, minimum, *_ = spec
    start = day - timedelta(days=days)
    rows = db.execute("""SELECT day, value, unit, source, source_sha
        FROM official_market_v1 WHERE series=? AND day BETWEEN ? AND ? ORDER BY day""",
        (series, start.isoformat(), day.isoformat())).fetchall()
    if len(rows) < minimum:
        raise ValueError("insufficient observations")
    result = []
    for when, raw, found_unit, source, digest in rows:
        x = Decimal(raw)
        if (found_unit != unit or not approved_source(series,source,digest,host,path)
            or not x.is_finite() or abs(x)>10**9):
            raise ValueError("source or unit failed verification")
        result.append((date.fromisoformat(when), x))
    if day - result[-1][0] > timedelta(days=14 if spec[-1] else 7):
        raise ValueError("latest observation outside the publication window")
    return result

def graphic(title, rows, positions):
    svg = ET.Element("svg", xmlns="http://www.w3.org/2000/svg", viewBox="0 0 320 102", role="img")
    ET.SubElement(svg, "title").text = title
    ET.SubElement(svg, "desc").text = f"{rows[0][0]}부터 {rows[-1][0]}까지의 관측치"
    vals = [v for _,v in rows]
    lo, hi = min(vals+([Decimal(0)] if positions else [])), max(vals+([Decimal(0)] if positions else []))
    if hi == lo:
        hi += Decimal(1)
        lo -= Decimal(1)
    def y(v): return 10+float((hi-v)/(hi-lo))*66
    span=max(1,(rows[-1][0]-rows[0][0]).days)
    xs=[13+(when-rows[0][0]).days*294/span for when,_ in rows]
    for v in [max(vals),min(vals)]+([Decimal(0)] if positions else []):
        h=f"{y(v):.1f}"
        ET.SubElement(svg,"path",d=f"M 13 {h} H 307",stroke="#cbdadf",fill="none")
    points=" ".join(f"{x:.1f},{y(v):.1f}" for x,v in zip(xs,vals))
    ET.SubElement(svg,"polyline",attrib={"points":points,"fill":"none","stroke":"#006459","stroke-width":"3","stroke-linejoin":"round","stroke-linecap":"round"})
    ET.SubElement(svg,"circle",cx=f"{xs[-1]:.1f}",cy=f"{y(vals[-1]):.1f}",r="3.5",fill="#006459")
    for px,when,anchor in ((13,rows[0][0],"start"),(307,rows[-1][0],"end")):
        ET.SubElement(svg,"text",attrib={"x":str(px),"y":"96","text-anchor":anchor,"font-family":"system-ui","font-size":"13","fill":"#4a6074"}).text=f"{when.month:02d}/{when.day:02d}"
    return ET.tostring(svg, encoding="unicode")+"\n"

def main():
    p=ArgumentParser(description=__doc__)
    p.add_argument("--db",type=Path,required=True)
    p.add_argument("--as-of",type=date.fromisoformat,required=True)
    p.add_argument("--out",type=Path,required=True)
    a=p.parse_args()
    with sqlite3.connect(a.db.resolve().as_uri()+"?mode=ro",uri=True) as db:
        db.execute("PRAGMA query_only=ON")
        payload=[(spec,read_rows(db,spec,a.as_of)) for spec in SPECS]
    a.out.mkdir(exist_ok=True,parents=True)
    for spec,rows in payload:
        slug,title,positions=spec[-3:]
        target=a.out/(slug+".svg")
        target.write_text(graphic(title,rows,positions),encoding="utf-8")
        print(slug,len(rows),rows[0][0],rows[-1][0])

if __name__=="__main__":
    main()
