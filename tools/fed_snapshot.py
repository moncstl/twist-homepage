"""Build a static title/link-only release snapshot. No database or credentials."""
import argparse, datetime as dt, email.utils, json, pathlib, urllib.parse, urllib.request
import xml.etree.ElementTree as ET

FEED = "https://www.federalreserve.gov/feeds/press_monetary.xml"
def build(cutoff: dt.date) -> list[dict]:
    with urllib.request.urlopen(FEED, timeout=18) as response:
        if urllib.parse.urlsplit(response.url).hostname != 'www.federalreserve.gov':
            raise ValueError('Unexpected feed origin')
        payload = response.read(1_048_577)
    if len(payload) > 1_048_576 or b"<!DOCTYPE" in payload.upper():
        raise ValueError("Unexpected feed shape")
    rows = {}
    for row in ET.fromstring(payload).findall("./channel/item"):
        canonical = (row.findtext("link") or "").strip()
        url = urllib.parse.urlsplit(canonical)
        title = (row.findtext("title") or "").strip()
        at = email.utils.parsedate_to_datetime(row.findtext("pubDate"))
        if not title or not at or url.scheme != "https" or url.hostname != "www.federalreserve.gov" or at.date() > cutoff:
            continue
        rows[canonical] = {"id":canonical,"title":title,"url":canonical,"publishedAt":at.isoformat(),"lang":"en","source":"Federal Reserve","topic":"monetary-policy"}
    if not rows:
        raise ValueError("No verified feed results")
    return sorted(rows.values(), key=lambda x: x["publishedAt"],reverse=True)[:12]

if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--through", type=dt.date.fromisoformat,required=True)
    cli.add_argument("--output",type=pathlib.Path,required=True)
    a=cli.parse_args()
    records=build(a.through)
    out={"feed":FEED,"through":a.through.isoformat(),"items":records}
    tmp=a.output.with_suffix(".tmp")
    tmp.write_text(json.dumps(out,ensure_ascii=False,separators=(",",":")), encoding="utf-8")
    tmp.replace(a.output)
    print(f"{len(records)} title/link records; dated through {a.through}")
