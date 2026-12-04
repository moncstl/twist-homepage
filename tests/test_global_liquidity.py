import csv
from datetime import date
import io
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tools"))
from collect_global_liquidity import build, normalize, urls

TODAY=date(2026,12,4)

def csv_text(records):
 out=io.StringIO()
 writer=csv.DictWriter(out,fieldnames=records[0].keys())
 writer.writeheader()
 writer.writerows(records)
 return out.getvalue().encode()

class Contract(unittest.TestCase):
 def test_singapore_rate_not_silently_pooled(self):
  def row(area,d,v,status="A"):
   return {"FREQ":"D","REF_AREA":area,"UNIT_MULT":"0","UNIT_MEASURE":"368","TIME_PERIOD":d,"OBS_VALUE":v,"OBS_STATUS":status}
  source=csv_text([row("US","2026-12-01","3.5"),row("US","2026-12-02","NaN","M"),row("SG","2026-12-01","1.1")])
  data=normalize("bis_policy",source,TODAY)
  self.assertEqual(data["US"][0]["period"],"2026-12-01")
  self.assertFalse(data["SG"])
 def test_fx_wrong_quote_and_future_excluded(self):
  def row(cc,d,v):
   return {"FREQ":"D","REF_AREA":"TW","CURRENCY":cc,"COLLECTION":"A","UNIT_MULT":"0","TIME_PERIOD":d,"OBS_VALUE":v}
  data=normalize("bis_fx",csv_text([row("JPY","2026-12-01","55"),row("TWD","2026-12-15","32"),row("TWD","2026-12-01","33")]),TODAY)
  self.assertEqual([x["value"] for x in data["TW"]],["33"])
 def test_rate_duplicates_never_silently_overwritten(self):
  row={"FREQ":"D","REF_AREA":"US","UNIT_MULT":"0","UNIT_MEASURE":"368","TIME_PERIOD":"2026-12-01","OBS_VALUE":"3.5"}
  with self.assertRaisesRegex(ValueError,"duplicate"):
   normalize("bis_policy",csv_text([row,row]),TODAY)
 def test_source_failure_does_not_become_zero(self):
  def fail(_): raise TimeoutError
  result=build(TODAY,fail)
  self.assertEqual(result["markets"]["US"]["series"]["policy_rate"]["state"],"source_failed")
  self.assertIsNone(result["markets"]["US"]["series"]["policy_rate"]["latest"])
  self.assertEqual(result["markets"]["SG"]["series"]["policy_rate"]["state"],"exchange_rate_policy")
 def test_wdi_keep_only_published_annual_period(self):
  payload=[{"pages":1},[
   {"indicator":{"id":"FM.LBL.BMNY.ZG"},"countryiso3code":"CHN","date":"2025","value":None},
   {"indicator":{"id":"FM.LBL.BMNY.ZG"},"countryiso3code":"CHN","date":"2024","value":2.1}
  ]]
  data=normalize("wb_money",json.dumps(payload).encode(),TODAY)
  self.assertEqual(data["CN"][0],{"period":"2024","value":"2.1","status":None})
 def test_boj_nonfinal_months_remain_missing(self):
  p={"STATUS":200,"NEXTPOSITION":None,"RESULTSET":[{"SERIES_CODE":"MAM1YAM2M2MO","UNIT":"%","FREQUENCY":"MONTHLY","VALUES":{"SURVEY_DATES":[202610,202611],"VALUES":[1.7,None]}}]}
  self.assertEqual(normalize("boj_m2",json.dumps(p).encode(),TODAY)["JP"],[{"period":"2026-10","value":"1.7","status":None}])

if __name__=="__main__":unittest.main(verbosity=2)
