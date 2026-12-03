#!/usr/bin/env python3
"""Read-only check for the public price fixtures and, optionally, their live Pages copies."""
import argparse
from datetime import datetime
import hashlib
import json
import math
from pathlib import Path
import sys
from urllib.request import urlopen

LIVE = "https://moncstl.github.io/twist-homepage/"
LIMIT = 8 * 1024 * 1024
SAMPLES = {
    "stock-005930": ("daily", "5", "10", "15", "30", "60"),
    "index-KOSPI": ("daily",),
    "etf-069500": ("daily",),
    "metric-VIX": ("daily",),
}


def read(path, root, live=False):
    if live:
        with urlopen(LIVE + path, timeout=20) as response:
            if response.url != LIVE + path:
                raise ValueError("unexpected redirect")
            raw = response.read(LIMIT + 1)
    else:
        with (root / path).open("rb") as f:
            raw = f.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError("file exceeds validator limit")
    return raw


def series(raw, daily):
    if not isinstance(raw, list):
        raise ValueError("series not a list")
    prev = ""
    for row in raw:
        if not isinstance(row, list) or len(row) < 5 or not isinstance(row[0], str):
            raise ValueError("malformed candle")
        stamp = row[0]
        fmt = "%Y-%m-%d" if daily else "%Y-%m-%dT%H:%M"
        if datetime.strptime(stamp, fmt).strftime(fmt) != stamp or stamp <= prev:
            raise ValueError("invalid, duplicate or unordered timestamp")
        if type(row[4]) not in (int, float) or not math.isfinite(row[4]):
            raise ValueError("non-finite close")
        prev = stamp
    if not raw:
        return "0"
    return f"{len(raw)} ({raw[0][0]} ~ {raw[-1][0]}, unique days {len({x[0][:10] for x in raw})})"


def run(root, live):
    bad = 0
    for key, periods in SAMPLES.items():
        path = "data/charts/" + key + ".json"
        try:
            raw = read(path, root)
            obj = json.loads(raw)
            if not isinstance(obj, dict) or not obj.get("source"):
                raise ValueError("source label missing")
            sums = {}
            for period in periods:
                rows = obj.get("daily") if period == "daily" else (obj.get("minute") or {}).get(period)
                if not rows:
                    raise ValueError(f"{period}: required series missing")
                sums[period] = series(rows, period == "daily")
            digest = hashlib.sha256(raw).hexdigest()
            if live and hashlib.sha256(read(path, root, True)).hexdigest() != digest:
                raise ValueError("Pages bytes differ from checkout")
            print(key, json.dumps(sums), "sha256", digest[:12])
        except (OSError, TypeError, ValueError, AttributeError, OverflowError) as exc:
            print("FAIL", key, str(exc), file=sys.stderr)
            bad += 1
    if live:
        try:
            if read("chart.js", root, True) != read("chart.js", root):
                raise ValueError("Pages chart.js differs from checkout")
            if read("index.html", root, True) != read("index.html", root):
                raise ValueError("Pages index.html differs from checkout")
            print("Pages byte comparison: chart.js and index.html match")
        except (OSError, ValueError) as exc:
            print("FAIL live entry points:", str(exc), file=sys.stderr)
            bad += 1
    return 1 if bad else 0


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    cli.add_argument("--live", action="store_true", help="compare checkout against GitHub Pages")
    args = cli.parse_args()
    raise SystemExit(run(args.root, args.live))
