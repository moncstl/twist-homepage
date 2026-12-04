#!/usr/bin/env python3
"""읽기 전용 정책·공식 속보 수집 샘플. DB/발행/주문은 하지 않는다."""
import argparse
import json
import re
from datetime import date, datetime, timezone
from email.utils import parsedate_to_datetime
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

FED = "https://www.federalreserve.gov/feeds/press_all.xml"
FR = "https://www.federalregister.gov/api/v1/documents/2026-01052.json"
FED_DID = "did:plc:d3vmaxc5ytftnf4gwdwptupg"  # 연준 본문에서 연결한 공식 프로필
BSKY = ("https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed"
        "?actor=did%3Aplc%3Ad3vmaxc5ytftnf4gwdwptupg&limit=15&filter=posts_no_replies")
MAX = 2 * 1024 * 1024


def allowed(url, hosts):
    try:
        p = urlsplit(url)
        return p.scheme == "https" and p.netloc in hosts and not p.fragment
    except (TypeError, ValueError):
        return False


def read(url):
    req = Request(url, headers={"User-Agent": "Twist Market Research/1.0 (public evidence; manual pilot)"})
    with urlopen(req, timeout=14) as response:
        if not allowed(response.geturl(), {urlsplit(url).netloc}):
            raise ValueError("unexpected origin")
        data = response.read(MAX + 1)
    if len(data) > MAX:
        raise ValueError("response too large")
    return data


def utc(value):
    if value.tzinfo is None:
        return None
    return value.astimezone(timezone.utc).isoformat()


def valid_day(value):
    try:
        return date.fromisoformat(value).isoformat() if isinstance(value, str) and len(value) == 10 else None
    except ValueError:
        return None


def feed_rows(data):
    # XML 본문은 렌더링하지 않는다. 게시/정정/수신 날짜를 합치지 않는다.
    if re.search(br"<!\s*(DOCTYPE|ENTITY)", data, re.I):
        raise ValueError("unsafe XML declarations")
    root = ElementTree.fromstring(data)
    if root.find("channel") is None:
        raise ValueError("not an RSS channel")
    rows = {}
    for x in root.findall("./channel/item"):
        url = (x.findtext("link") or "").strip()
        title = (x.findtext("title") or "").strip()
        if not title or not allowed(url, {"www.federalreserve.gov"}):
            continue
        try:
            published = utc(parsedate_to_datetime(x.findtext("pubDate") or ""))
        except (TypeError, ValueError):
            published = None
        rows.setdefault(url, {"id": url, "source_kind": "official_release", "url": url,
                              "title_original": title[:500], "published_at": published,
                              "title_ko": None, "coverage": "monetary_policy_source", "entities": []})
    return list(rows.values())


def parse_time(value):
    try:
        return utc(datetime.fromisoformat(value.replace("Z", "+00:00")))
    except (ValueError, AttributeError, TypeError):
        return None


def social_rows(data):
    feed = json.loads(data).get("feed")
    if not isinstance(feed, list):
        raise ValueError("missing author feed")
    rows = {}
    for item in feed:
        post = item.get("post") or {}
        uri = post.get("uri") or ""
        m = re.fullmatch(r"at://" + re.escape(FED_DID) + r"/app\.bsky\.feed\.post/([a-z0-9]+)", uri)
        if item.get("reason") or post.get("author", {}).get("did") != FED_DID or not m:
            continue
        rows[uri] = {"id": uri, "source_kind": "official_social", "url":
                     "https://bsky.app/profile/" + FED_DID + "/post/" + m[1],
                     "source_created_at": parse_time((post.get("record") or {}).get("createdAt")),
                     "indexed_at": parse_time(post.get("indexedAt")),
                     "content_version": post.get("cid"), "title_ko": None, "entities": [],
                     "confirming_document": None}
    return list(rows.values())



def policy_row(data):
    doc = json.loads(data)
    url = doc.get("pdf_url")
    if doc.get("document_number") != "2026-01052" or not allowed(url, {"www.govinfo.gov"}):
        raise ValueError("unexpected document")
    published = valid_day(doc.get("publication_date"))
    if not published:
        raise ValueError("missing publication date")
    return {"id": "US-FR-2026-01052", "source_kind": "official_document", "url": url,
            "title_original": doc["title"], "stage": "document_published", "publication_date": published,
            "published_at": None, "effective_date": valid_day(doc.get("effective_on")),
            "market_effect": None, "entities": []}


def run(sources):
    results = {}
    for name, (url, parse) in sources.items():
        observed_at = utc(datetime.now(timezone.utc))
        try:
            result = parse(read(url))
            results[name] = {"status": "ok", "observed_at": observed_at, "data": result}
        except Exception as exc:
            results[name] = {"status": "unavailable", "observed_at": observed_at, "error": type(exc).__name__}
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    sources = {"fed": (FED, feed_rows), "federal_register": (FR, policy_row),
               "fed_bluesky": (BSKY, social_rows)}
    result = run(sources)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if all(r["status"] == "ok" for r in result.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
