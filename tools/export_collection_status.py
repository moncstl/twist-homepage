"""Export only verified date metadata, no ticker lists, prices or DB location."""
import argparse, json, sqlite3
from contextlib import closing
from datetime import date,datetime,timedelta,timezone
from pathlib import Path

def verified(db):
    with closing(sqlite3.connect(db.resolve(strict=True).as_uri()+'?mode=ro',uri=True,timeout=6)) as c:
        c.execute('PRAGMA query_only=ON')
        kr=c.execute("""select session,count(*) from official_krx_regular_close_v1
          where market in ('KOSPI','KOSDAQ','ETF') group by session
          having count(distinct market)=3 order by session desc limit 1""").fetchone()
        us=c.execute("""select day,count(*) from official_us_equity_daily_v1
          where basis='usd_unadjusted_daily' group by day order by day desc limit 1""").fetchone()
    for row in (kr,us):
        if not row or type(row[1]) is not int or row[1]<1 or date.fromisoformat(row[0]).isoformat()!=row[0]:
            raise ValueError('Latest verified trade day missing')
    now=datetime.now(timezone(timedelta(hours=9)))
    stamp=now.replace(minute=now.minute//15*15,second=0,microsecond=0).isoformat()
    return {'version':1,'checked_quarter_hour_kst':stamp,
            'krx_latest_complete_category_date':kr[0],'us_latest_observed_reference_date':us[0]},kr,us

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('db',type=Path);p.add_argument('output',type=Path)
    a=p.parse_args()
    payload,kr,us=verified(a.db)
    a.output.write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':'))+'\n')
    print('verified row counts',kr,us)
