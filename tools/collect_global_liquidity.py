#!/usr/bin/env python3
"""Create a private cross-market research snapshot. Never updates the DB or Pages."""
import argparse
import csv
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
import hashlib
import io
import json
from pathlib import Path
import tempfile
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

# Stable economic areas and provider aliases. XM is the euro area, not Europe.
AREAS={
 "CN":("중국","CN","CHN","CNY"),"JP":("일본","JP","JPN","JPY"),
 "TW":("대만","TW",None,"TWD"),"SG":("싱가포르","SG","SGP","SGD"),
 "IN":("인도","IN","IND","INR"),"EA":("유로존","XM","EMU","EUR"),
 "US":("미국","US","USA","USD"),"KR":("한국","KR","KOR","KRW"),
}
BIS="https://stats.bis.org/api/v1/data/"
WB="https://api.worldbank.org/v2/country/"
ECB="https://data-api.ecb.europa.eu/service/data/BSI/"
BOJ="https://www.stat-search.boj.or.jp/api/v1/getDataCode"
ECB_KEY="M.U2.Y.V.M30.X.I.U2.2300.Z01.A"
BOJ_CODE="MAM1YAM2M2MO"
WB_CODE="FM.LBL.BMNY.ZG"
ALLOWED={"stats.bis.org","api.worldbank.org","data-api.ecb.europa.eu","www.stat-search.boj.or.jp"}
CAP=3_000_000


class NoRedirect(HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs): return None


def fetch(url):
 """One read per fixed endpoint. Refuse redirects and unusually large replies."""
 parts=urlsplit(url)
 if parts.scheme!="https" or parts.hostname not in ALLOWED or parts.username or parts.password:
  raise ValueError("endpoint outside the approved official sources")
 with build_opener(NoRedirect).open(Request(url,headers={"User-Agent":"CrossMarketResearch/1.0"}),timeout=20) as response:
  raw=response.read(CAP+1)
 if len(raw)>CAP: raise ValueError("oversize data response")
 return raw,datetime.now(timezone.utc).isoformat()


def urls(today):
 day=(today-timedelta(days=75)).isoformat()
 bis_keys="+".join(a[1] for a in AREAS.values())
 fx_keys="+".join(a[1] for k,a in AREAS.items() if k!="US")
 wb_codes=";".join(a[2] for a in AREAS.values() if a[2])
 return {
  "bis_policy":BIS+"WS_CBPOL/D."+bis_keys+"?"+urlencode({"startPeriod":day,"format":"csvfile"}),
  "bis_fx":BIS+"WS_XRU/D."+fx_keys+"..A?"+urlencode({"startPeriod":day,"format":"csvfile"}),
  "wb_money":WB+wb_codes+"/indicator/"+WB_CODE+"?"+urlencode({"date":f"{today.year-9}:{today.year}","format":"json","per_page":100}),
  "ecb_m3":ECB+ECB_KEY+"?"+urlencode({"startPeriod":f"{today.year-2}-01","format":"csvdata"}),
  "boj_m2":BOJ+"?"+urlencode({"format":"json","lang":"EN","db":"MD02","startDate":f"{today.year-2}01","endDate":today.strftime("%Y%m"),"code":BOJ_CODE}),
 }


def number(raw):
 if raw is None or isinstance(raw,bool) or str(raw).strip() in ("","NA","."):return None
 try: x=Decimal(str(raw))
 except InvalidOperation: raise ValueError("unexpected numeric value")
 if not x.is_finite(): raise ValueError("non-finite value")
 return str(x)


def regular(period,frequency,today):
 try:
  if frequency=="day":return len(period)==10 and date.fromisoformat(period)<=today
  if frequency=="month":return len(period)==7 and date.fromisoformat(period+"-01")<=today
  return len(period)==4 and date(int(period),1,1)<=today
 except (ValueError,TypeError):return False


def rows(raw,need):
 reader=csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
 if not need.issubset(reader.fieldnames or ()):raise ValueError("CSV schema changed")
 return list(reader)


def normalize(key,raw,today):
 """Do not forward-fill. Keep reported periods, even if different across areas."""
 result={k:[] for k in AREAS}
 if key in ("bis_policy","bis_fx","ecb_m3"):
  required={"TIME_PERIOD","OBS_VALUE"}|({"KEY","FREQ"} if key=="ecb_m3" else {"FREQ","REF_AREA","UNIT_MULT"}|({"CURRENCY","COLLECTION"} if key=="bis_fx" else {"UNIT_MEASURE"}))
  for r in rows(raw,required):
   if key=="ecb_m3":
    if r["KEY"]!="BSI."+ECB_KEY or r["FREQ"]!="M" or r.get("UNIT_MULT") not in (None,"0"): continue
    area,f="EA","month"
   else:
    if r["FREQ"]!="D" or r["UNIT_MULT"]!="0":continue
    area=next((k for k,v in AREAS.items() if v[1]==r["REF_AREA"]),None)
    if not area:continue
    if key=="bis_fx" and (area=="US" or r["CURRENCY"]!=AREAS[area][3] or r["COLLECTION"]!="A"):continue
    if key=="bis_policy" and (area in ("SG","TW") or r["UNIT_MEASURE"]!="368"):continue
    f="day"
   at=r["TIME_PERIOD"]
   # BIS publishes NaN for missing (M); never coerce it to zero.
   if r.get("OBS_STATUS")=="M":continue
   value=number(r["OBS_VALUE"])
   if value is None or not regular(at,f,today):continue
   item={"period":at,"value":value,"status":r.get("OBS_STATUS") or None}
   if key=="bis_policy":
    item["definition"]=r.get("COMPILATION") or None
    item["reporter"]=r.get("SOURCE_REF") or None
   result[area].append(item)
 elif key=="wb_money":
  payload=json.loads(raw)
  if not isinstance(payload,list) or len(payload)!=2 or not isinstance(payload[1],list) or int(payload[0].get("pages",0))!=1:
   raise ValueError("unexpected or paginated World Bank response")
  for r in payload[1]:
   if r.get("indicator",{}).get("id")!=WB_CODE:raise ValueError("wrong World Bank indicator")
   area=next((k for k,v in AREAS.items() if v[2]==r.get("countryiso3code") and v[2]),None)
   v=number(r.get("value"))
   if area and v is not None and regular(r.get("date"),"year",today):
    result[area].append({"period":r["date"],"value":v,"status":r.get("obs_status") or None})
 elif key=="boj_m2":
  payload=json.loads(raw)
  if payload.get("STATUS")!=200 or payload.get("NEXTPOSITION") is not None:
   raise ValueError("unexpected or paginated BOJ response")
  for r in payload.get("RESULTSET",[]):
   if r.get("SERIES_CODE")!=BOJ_CODE or r.get("UNIT")!="%" or r.get("FREQUENCY")!="MONTHLY":
    raise ValueError("unexpected Bank of Japan series")
   values=r["VALUES"]
   for point,value in zip(values["SURVEY_DATES"],values["VALUES"],strict=True):
    code=str(point);period=code[:4]+"-"+code[4:];val=number(value)
    if val is not None and regular(period,"month",today):
     result["JP"].append({"period":period,"value":val,"status":None})
 else:raise ValueError("unknown source series")
 for group in result.values():
  group.sort(key=lambda x:x["period"])
  if len(group)!=len({x["period"] for x in group}): raise ValueError("duplicate observations")
 if not any(result.values()):raise ValueError("source returned no valid observations")
 return result


META={
 "bis_policy":("policy_rate","percent_per_year","day","BIS WS_CBPOL: instruments differ by economy"),
 "bis_fx":("fx_usd","local_currency_per_USD","day","BIS daily average FX: a price, not a capital flow"),
 "wb_money":("broad_money_growth","annual_growth_percent","year","World Bank / IMF IFS: annual structural baseline, not a timing signal"),
 "ecb_m3":("broad_money_m3_yoy","yoy_percent","month","ECB: euro-area M3, not identical to M2"),
 "boj_m2":("broad_money_m2_yoy","yoy_percent","month","BOJ: average M2 outstanding; retain local methodology"),
}


def build(today,fetcher=fetch):
 """Sources fail independently; gaps remain explicit instead of silently filled."""
 by_url=urls(today)
 domains={}
 for source,url in by_url.items():
  try:
   raw,received=fetcher(url)
   value=normalize(source,raw,today)
  except Exception as e:
   domains[source]={"state":"failed","source_url":url,"error_class":type(e).__name__}
   continue
  domains[source]={"state":"ok","source_url":url,"retrieved_at":received,"sha256":hashlib.sha256(raw).hexdigest(),"series":value}
 markets={}
 for area,(name,_,__,currency) in AREAS.items():
  entry={"name":name,"currency":currency,"series":{}}
  for key,(family,unit,freq,note) in META.items():
   if key=="boj_m2" and area!="JP" or key=="ecb_m3" and area!="EA":continue
   info=domains[key]
   records=info.get("series",{}).get(area,[])
   reason=("exchange_rate_policy" if area=="SG" and key=="bis_policy" else
    "official_domestic_adapter_needed" if area=="TW" and key in ("bis_policy","wb_money") else
    "reference_currency" if area=="US" and key=="bis_fx" else
    "observed" if records else "source_failed" if info["state"]=="failed" else "not_reported")
   depth={"day":20,"month":24,"year":10}[freq]
   group={"state":reason,"source_id":key,"unit":unit,"frequency":freq,"definition_note":note,
          "published_at":None,"latest":records[-1] if records else None,"history":records[-depth:]}
   entry["series"][family]=group
  markets[area]=entry
 return {"schema":"global_liquidity_snapshot/v1","snapshot_date_utc":str(today),
         "sources":{k:{x:y for x,y in v.items() if x!="series"} for k,v in domains.items()},
         "markets":markets,"notes":[
          "Observation period, source retrieval and first public availability are distinct.",
          "No forward filling, forecast or attribution of flows. Annual broad money is not a trading-timing signal.",
          "Equity/sector, foreign-investor flows, net subscriptions and exchange-session alignment are separate inputs; not collected here."
         ]}


def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument("--output",type=Path,required=True)
 a=p.parse_args()
 model=build(datetime.now(timezone.utc).date())
 if all(x["state"]=="failed" for x in model["sources"].values()):
  raise SystemExit("all official sources failed; no snapshot replaced")
 with tempfile.NamedTemporaryFile(dir=a.output.parent,mode="w",encoding="utf-8",delete=False) as f:
  json.dump(model,f,ensure_ascii=False,sort_keys=True,allow_nan=False,separators=(",",":"))
  tmp=Path(f.name)
 tmp.replace(a.output)
 print("markets",len(model["markets"]),"official sources responding",sum(x["state"]=="ok" for x in model["sources"].values()))


if __name__=="__main__":
 main()
