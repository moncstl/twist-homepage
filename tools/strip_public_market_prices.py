#!/usr/bin/env python3
"""Remove market-quote material from the public website tree, not private storage.

Run on a reviewed working tree before publishing, then call with --check.
Does not rewrite Git history, purge CDN caches, or validate licences for remaining analyses.

승인 예외(2026-12-14 권우 님 직접 지시)
  - 종목 상세의 1년 일봉은 소유자 승인으로 공개 화면에 싣는다. 자료에
    `"public_bars_approval": "owner-approved:..."` 마커가 있으면 차트 파일의 가격 배열과
    종목·ETF `series` 를 남기고, 마커가 없으면 지금처럼 지운다. 그 밖의 시세 필드
    (`px`·`close`·`nav` 등)는 마커와 무관하게 계속 지운다.
"""
import argparse
import json
import pathlib
import re
import sys
from urllib.error import HTTPError
from urllib.request import urlopen

LIVE = "https://moncstl.github.io/twist-homepage/"
LIVE_ABSENT = ("stock-AAPL", "index-KOSPI", "index-KOSDAQ",
               "metric-VIX", "metric-NQ", "metric-BTC")
APPROVAL = "public_bars_approval"
APPROVAL_PREFIX = "owner-approved:"

MIRRORS = ("core.json", "site_data.json", "detail.json", "board.json")
RAW_SCALARS = frozenset("""close close_raw last_close next_close px price high52 low52
open_price high_price low_price close_price adjusted_close adjclose bid ask bid_price ask_price
last_price last_trade_price close_value current_price prev_close previous_close nav inav""".split())
RAW_ARRAYS = frozenset(("closes", "ohlc", "ohlcv", "candles"))

def approved(data):
    """소유자 승인 마커가 붙은 자료인지(붙은 자료만 일봉 가격을 남긴다)."""
    marker = data.get(APPROVAL) if isinstance(data, dict) else None
    return isinstance(marker, str) and marker.startswith(APPROVAL_PREFIX)


def scrub(data, path=(), keep_bars=False):
    if isinstance(data, dict):
        keep_bars = keep_bars or approved(data)
        # These cards and relay entries display the provider widget instead.
        # Remove both the quote and its cached as-of/return anywhere mirrored.
        code = data.get("key", data.get("symbol"))
        external = isinstance(code, str) and code.upper() in {"NQ", "NQ=F", "VIX", "^VIX", "CBOE:VIX", "CME_MINI:NQ1!"}
        if external and (path == ("market", "cards") or path[:3] == ("relay", "regions", "items")):
            for key in ("value", "price", "pct", "spark", "as_of", "source", "note", "live", "stale"):
                if key in data:
                    data[key] = None
            for key in ("state", "status"):
                if key in data:
                    data[key] = "외부 위젯"
        for k in list(data):
            value = data[k]
            p = path + (k,)
            if k in RAW_SCALARS and not isinstance(value, (list, dict)):
                data[k] = None
            elif k in RAW_ARRAYS and isinstance(value, (list, dict)):
                data[k] = [] if isinstance(value, list) else {}
            elif k == "series" and any(x in path for x in ("stocks", "indices", "etfs")):
                if keep_bars and isinstance(value, list) and value and all(
                        isinstance(x, (int, float)) and not isinstance(x, bool) for x in value):
                    pass  # 승인 마커가 붙은 종목·ETF 종가 흐름은 남긴다
                else:
                    # Preserve dated non-price index annotations.
                    data[k] = [{a:b for a,b in row.items() if a not in {"c", "open", "high", "low"}}
                               for row in value if isinstance(row, dict)] if isinstance(value, list) else []
                    scrub(data[k], p, keep_bars)
            elif k == "value" and any(x in path for x in ("cards", "us_refs")) and "market" in path:
                data[k] = None
            elif k == "diff" and path[:2] == ("market", "kr"):
                data[k] = None
            elif k == "usd" and path[:2] == ("extra", "chips"):
                data[k] = None
            elif k == "entry" and any(x in path for x in ("plan", "pick")):
                data[k] = None
            else:
                scrub(value, p, keep_bars)
    elif isinstance(data, list):
        for value in data:
            scrub(value, path, keep_bars)

def prices_in_chart(data):
    return any(bool(data.get(k)) for k in ("daily", "minute", "ohlc", "ohlcv", "closes", "candles"))

def run(root, check):
    data_root = root / "data"
    changed = []
    for name in MIRRORS:
        path = data_root / name
        original = path.read_text(encoding="utf-8")
        data = json.loads(original)
        if not isinstance(data, dict):
            raise ValueError(f"Expected object: {path}")
        old = json.dumps(data, ensure_ascii=False)
        scrub(data)
        if old != json.dumps(data, ensure_ascii=False):
            changed.append(path)
            if not check:
                path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"))+"\n", encoding="utf-8")
    embedded = re.compile(r'(<script\b[^>]*\bid=["\']site-data["\'][^>]*>)(.*?)(</script>)',
                          re.IGNORECASE | re.DOTALL)
    html_count = 0
    for path in sorted(root.glob("*.html")):
        before = path.read_text(encoding="utf-8")
        def sanitize(match):
            data = json.loads(match.group(2))
            prior = json.dumps(data, ensure_ascii=False)
            scrub(data)
            if prior == json.dumps(data, ensure_ascii=False):
                return match.group(0)
            payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
            return match.group(1) + payload + match.group(3)
        after = embedded.sub(sanitize, before)
        if after != before:
            changed.append(path)
            html_count += 1
            if not check:
                path.write_text(after, encoding="utf-8")
    for path in sorted((data_root / "charts").rglob("*.json")):
        obj = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(obj, dict) or (prices_in_chart(obj) and not approved(obj)):
            changed.append(path)
            if not check:
                path.unlink()
    print(json.dumps({"mode": "check" if check else "apply", "changed_or_detected": len(changed),
                      "mirrors": [p.name for p in changed if p.parent == data_root],
                      "embedded_html": html_count,
                      "charts": sum(data_root / "charts" in p.parents for p in changed)}, ensure_ascii=False))
    return bool(changed) if check else False

def verify_live(root):
    for name in ("market-detail.html", "index.html", "sw.js", *(f"data/{n}" for n in MIRRORS)):
        with urlopen(LIVE + name, timeout=15) as response:
            if response.url != LIVE + name or response.read() != (root / name).read_bytes():
                raise ValueError(f"Pages content does not match checkout: {name}")
    for stem in LIVE_ABSENT:
        url = LIVE + f"data/charts/{stem}.json"
        try:
            with urlopen(url, timeout=15) as response:
                raise ValueError(f"Raw chart still reachable: {stem} ({response.status})")
        except HTTPError as exc:
            if exc.code not in (404, 410):
                raise
    print(f"Pages: 7 matching entry-point/mirror files; {len(LIVE_ABSENT)} sampled raw endpoints absent")

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root", required=True, type=pathlib.Path)
    p.add_argument("--check", action="store_true")
    p.add_argument("--live", action="store_true", help="verify current Pages paths after deployment")
    a = p.parse_args()
    if a.live and not a.check:
        p.error("--live requires --check")
    fail = run(a.root, a.check)
    if a.live and not fail:
        verify_live(a.root)
    sys.exit(fail)
