"""Build a draft, allowlisted public metadata index from reviewed official feeds."""
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
import json, os, re, sys, tempfile
from xml.etree.ElementTree import fromstring

KR={"005930":("00126380","삼성전자"),"000660":("00164779","SK하이닉스")}
US={"NVDA":"0001045810"}
IBM={
"IBM RELEASES THIRD-QUARTER RESULTS":("IBM 3분기 실적 발표","IBM third-quarter results",(2026,10,21),None),
"IBM CEO Urges Immediate Action on Post-Quantum Security, Points to Technology and Expertise Available Today":
 ("IBM 양자내성보안 발표","IBM post-quantum security release",(2026,12,3),"2026-12-03"),
}
def stamp(t):
    if t.utcoffset() is None: raise ValueError("timezone required")
    return t.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
def read(directory,name):
    path=directory/name
    if path.is_symlink() or not path.is_file() or not 0<path.stat().st_size<=5_000_000:
        raise ValueError("Expected local reviewed source")
    return path.read_bytes()
def xml(directory,name):
    b=read(directory,name)
    if re.search(rb"<!\s*(?:DOCTYPE|ENTITY)",b,re.I): raise ValueError("External declarations rejected")
    return fromstring(b)
def matching_report(title):
    for token,ko,en in [
        ("대량보유","대량보유 공시","Large shareholding filing"),("특정증권","임원·주요주주 증권 소유 공시","Insider or major shareholder filing"),
        ("분기보고","분기보고서 공시","Quarterly report filing"),("자기주식","자기주식 공시","Treasury share filing")]:
        if token in title:return ko,en
    return "전자공시 원문","Official disclosure"

def build(directory):
    data={}
    def add(symbol,event_id,time_kind,t,url,ko,en,candle=None):
        row={"id":event_id,"time_kind":time_kind,"utc":stamp(t),"url":url,
             "ko":ko,"en":en,"trading_day":candle}
        bucket=data.setdefault("stock-"+symbol,{})
        if event_id in bucket and bucket[event_id]!=row: raise ValueError("Conflicting event record")
        bucket[event_id]=row
    for symbol,(code,name) in KR.items():
        r=xml(directory,"dart-"+code+".rss")
        if "(유가)"+name+"의 공시" not in (r.findtext("channel/title") or ""):
            raise ValueError("DART issuer mismatch")
        for x in r.findall(".//item")[:12]:
            title=x.findtext("title") or ""
            if not title.startswith("(유가)"+name+" - "): raise ValueError("DART row mismatch")
            u=urlsplit(x.findtext("link"));i=parse_qs(u.query).get("rcpNo",[""])
            if (u.scheme,u.netloc,u.path)!=("https","dart.fss.or.kr","/api/link.jsp") or len(i)!=1 or not re.fullmatch("[0-9]{14}",i[0]):
                raise ValueError("Unexpected DART record locator")
            add(symbol,"dart:"+i[0],"dart_rss",parsedate_to_datetime(x.findtext("pubDate")),
                "https://dart.fss.or.kr/dsaf001/main.do?rcpNo="+i[0],*matching_report(title))
    for symbol,cik in US.items():
        doc=json.loads(read(directory,"sec-"+symbol.lower()+".json"))
        if str(doc["cik"]).zfill(10)!=cik or doc["tickers"]!=[symbol]:raise ValueError("SEC issuer mismatch")
        r=doc["filings"]["recent"]; count=0
        for i,form in enumerate(r["form"]):
            if form not in {"8-K","10-Q","10-K"}:continue
            a=r["accessionNumber"][i]; file=r["primaryDocument"][i]
            if not re.fullmatch(cik+r"-[0-9]{2}-[0-9]{6}",a) or not re.fullmatch(r"[A-Za-z0-9._-]+[.]htm",file):continue
            add(symbol,"sec:"+a.replace("-",""),"edgar_accepted",datetime.fromisoformat(r["acceptanceDateTime"][i]),
                "https://www.sec.gov/Archives/edgar/data/"+str(int(cik))+"/"+a.replace("-","")+"/"+file,
                "SEC "+form,"SEC "+form)
            count+=1
            if count>=5: break
    optional=directory/"reviewed-sec-catalog.json"
    if optional.exists():
        doc=json.loads(read(directory,optional.name))
        for symbol,v in doc["results"].items():
            if v["status"]!="issuer_verified":continue
            if not (symbol=="BRKb" or re.fullmatch("[A-Z]{1,6}",symbol)) or type(v["cik"]) is not int or not 1<=v["cik"]<=9999999999:raise ValueError("invalid SEC catalog identity")
            cik=v["cik"]
            if v["source"]!=f"https://data.sec.gov/submissions/CIK{cik:010d}.json" or not re.fullmatch("[a-f0-9]{64}",v["source_sha256"]):raise ValueError("missing source evidence")
            for e in v["latest_events"][:5]:
                u=urlsplit(e["url"]); path=re.fullmatch(r"/Archives/edgar/data/([0-9]+)/([0-9]{18})/([A-Za-z0-9._-]+[.]htm)",u.path)
                if (u.scheme,u.netloc,u.query,u.fragment)!=("https","www.sec.gov","","") or not path or int(path[1])!=cik or e["form"] not in ("8-K","10-Q","10-K","6-K","20-F","40-F") or e["first_published_at"] is not None:
                    raise ValueError("unsupported SEC catalog record")
                add(symbol,"sec:"+path[2],"edgar_accepted",datetime.fromisoformat(e["edgar_acceptance_at"]),e["url"],
                    "SEC "+e["form"],"SEC "+e["form"])
    for x in xml(directory,"ibm-corporate.xml").findall(".//item"):
        title=x.findtext("title")
        if title not in IBM:continue
        ko,en,expected,day=IBM[title]; link=x.findtext("link"); u=urlsplit(link)
        t=parsedate_to_datetime(x.findtext("pubDate"))
        if (u.scheme,u.netloc)!=("https","newsroom.ibm.com") or (t.year,t.month,t.day)!=expected:raise ValueError("IBM issue mismatch")
        us=t.astimezone(__import__("zoneinfo").ZoneInfo("America/New_York"))
        if (9*60+30<=us.hour*60+us.minute<16*60)!=(day is not None):raise ValueError("IBM session mismatch")
        add("IBM","ibm:"+t.date().isoformat(),"issuer_rss",t,link,ko,en,day)
    return {"schema":"official_disclosures/v1","by_security":{k:sorted(rows.values(),key=lambda r:(r["utc"],r["id"]),reverse=True) for k,rows in sorted(data.items())}}

def append_prior(current, previous):
    if previous.get("schema")!="official_disclosures/v1" or not isinstance(previous.get("by_security"),dict):raise ValueError("Unrecognized prior snapshot")
    for key,events in previous["by_security"].items():
        if not re.fullmatch(r"stock-[A-Za-z0-9]{1,12}",key) or not isinstance(events,list) or len(events)>120:
            raise ValueError("invalid prior segment or history cap reached")
        bucket={e["id"]:e for e in current["by_security"].get(key,[])}
        for row in events:
            if row["id"] in bucket and bucket[row["id"]]!=row:raise ValueError("Conflicting historical record requires review")
            bucket.setdefault(row["id"],row)
        if len(bucket)>120:raise ValueError("history cap reached; archive separately")
        current["by_security"][key]=sorted(bucket.values(),key=lambda r:(r["utc"],r["id"]),reverse=True)
    current["by_security"]=dict(sorted(current["by_security"].items()))
    return current

if __name__=="__main__":
    if len(sys.argv) not in (3,4):raise SystemExit("usage: reviewed-input-dir new-output.json [previous-output.json]")
    data=build(Path(sys.argv[1]))
    if len(sys.argv)==4: data=append_prior(data,json.loads(Path(sys.argv[3]).read_text()))
    dest=Path(sys.argv[2])
    if dest.suffix!=".json":raise ValueError("expected JSON output")
    with dest.open("x") as f:json.dump(data,f,ensure_ascii=False,indent=2);f.write("\n")
