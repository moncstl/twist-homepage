#!/usr/bin/env python3
"""Merge already-published chart IDs into search, without collecting data."""
import argparse
import json
from pathlib import Path
import re
from urllib.parse import urlsplit
import tempfile

SYMBOL = re.compile(r"[A-Za-z0-9][A-Za-z0-9._=-]{0,24}")
CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"


def initials(text):
    return "".join(CHO[(ord(c)-0xAC00)//588] if 0xAC00 <= ord(c) <= 0xD7A3 else c.lower() for c in text)


def chart_market(file):
    meta = json.loads(file.read_text(encoding="utf-8"))
    url = urlsplit(meta.get("url") or "")
    if not (url.scheme == "https" and url.hostname == "finance.yahoo.com"):
        return "시장 미확인"
    symbol = url.path.rsplit("/",1)[-1]
    if symbol.endswith(".KS"):
        return "KOSPI"
    if symbol.endswith(".KQ"):
        return "KOSDAQ"
    if meta.get("zone") == "뉴욕" and meta.get("unit") == "USD" and meta.get("daily"):
        return "US"
    return "시장 미확인"


def make_catalog(data_dir):
    read=lambda name: json.loads((data_dir/name).read_text(encoding="utf-8"))
    index=read("search.json")
    details=read("detail.json")["stocks"]
    master=read("master.json")["master"]["instruments"]
    catalog={}
    for path in sorted((data_dir/"charts").glob("stock-*.json")):
        code=path.stem[6:]
        if not path.is_symlink() and path.is_file() and SYMBOL.fullmatch(code) and code not in details:
            catalog[code]=path
    seen=set()
    enriched=[]
    for item in index["search_index"]:
        if item.get("generatedChartOnly"):
            continue
        item=dict(item)
        item.pop("chartOnly",None)
        code=item.get("t")
        if code in catalog and item.get("k") in (None,"stock") and item.get("m") != "ETF":
            item["chartOnly"]=True
            seen.add(code)
        enriched.append(item)
    for code in sorted(set(catalog)-seen):
        hint=master.get(code)
        label=hint[0] if isinstance(hint,list) and hint and isinstance(hint[0],str) and hint[0].strip() else code
        market=hint[1] if isinstance(hint,list) and len(hint)>1 and hint[1] in ("US","KOSPI","KOSDAQ") else chart_market(catalog[code])
        enriched.append({"t":code,"n":label,"m":market,"hs":initials(label),"nd":True,
                         "chartOnly":True,"generatedChartOnly":True})
    return {**index,"search_index":enriched},len(seen),len(catalog)-len(seen)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir",type=Path,default=Path("data"))
    parser.add_argument("--output",type=Path,required=True)
    args=parser.parse_args()
    value,existing,added=make_catalog(args.data_dir)
    with tempfile.NamedTemporaryFile(mode="w",encoding="utf-8",dir=args.output.parent,delete=False) as fh:
        json.dump(value,fh,ensure_ascii=False,separators=(",",":"),allow_nan=False)
        f=Path(fh.name)
    f.replace(args.output)
    print(f"chart-only: {existing} existing search entries, {added} added; no data collection")


if __name__=="__main__":
    main()
