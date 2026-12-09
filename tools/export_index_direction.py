"""Export directional analysis only; never serialize exchange levels or returns."""
import argparse,json,math,sqlite3
from datetime import date
from decimal import Decimal
from pathlib import Path

def snapshot(db):
    out={}
    uri=db.resolve(strict=True).as_uri()+"?mode=ro"
    with sqlite3.connect(uri,uri=True) as c:
        for symbol in ("KOSPI","KOSDAQ"):
            found=list(reversed(c.execute("""SELECT session,close FROM official_krx_index_daily_v1 WHERE symbol=? ORDER BY session DESC LIMIT 11""",(symbol,)).fetchall()))
            found=[(d,Decimal(str(p))) for d,p in found]
            if len(found)!=11 or any(date.fromisoformat(d).isoformat()!=d or not p.is_finite() or p<=0 for d,p in found):
                raise ValueError(f"incomplete index input: {symbol}")
            if len(set(d for d,_ in found))!=11:raise ValueError(f"duplicate session: {symbol}")
            out[symbol]=[[day, "상승" if val>prev else "하락" if val<prev else "보합"] for (_,prev),(day,val) in zip(found,found[1:])]
    if [x[0] for x in out['KOSPI']]!=[x[0] for x in out['KOSDAQ']]:raise ValueError("market session mismatch")
    return {"schema":"index_direction/v1","market_days":out}
def main():
    p=argparse.ArgumentParser();p.add_argument("db",type=Path);p.add_argument("output",type=Path);a=p.parse_args()
    payload=snapshot(a.db)
    a.output.write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
if __name__=="__main__":main()
