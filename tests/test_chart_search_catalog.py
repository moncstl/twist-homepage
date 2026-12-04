import json
from pathlib import Path
import sys
import tempfile
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tools"))
from chart_search_catalog import make_catalog


class ChartSearchCatalogTest(unittest.TestCase):
    def test_join_type_fallback_and_idempotence(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)
            def put(path,val):
                target=p/path; target.parent.mkdir(parents=True,exist_ok=True)
                target.write_text(json.dumps(val),encoding="utf-8")
            put("search.json",{"as_of":"day","search_index":[{"t":"028300","n":"HLB","m":"KOSDAQ","nd":True},{"t":"001000","n":"ETF name","m":"ETF"},{"t":"005930","n":"삼성전자","m":"KOSPI"}]})
            put("detail.json",{"stocks":{"005930":{}}})
            put("master.json",{"master":{"instruments":{"001000":["회사","KOSPI","10"]}}})
            for code in ("000240","028300","001000","005930"):
                put(f"charts/stock-{code}.json",{"url":f"https://finance.yahoo.com/quote/{code}.KS"})
            obj,old,added=make_catalog(p)
            self.assertEqual((old,added),(1,2))
            self.assertEqual(obj["as_of"],"day")
            rows=obj["search_index"]
            self.assertTrue(rows[0]["chartOnly"])
            self.assertNotIn("chartOnly",rows[1])
            self.assertNotIn("chartOnly",rows[2])
            self.assertTrue(rows[3]["generatedChartOnly"])
            self.assertEqual((rows[3]["n"],rows[3]["m"]),("000240","KOSPI"))
            self.assertEqual(rows[4]["hs"],"ㅎㅅ")
            put("search.json",obj)
            self.assertEqual(make_catalog(p)[0],obj)
            (p/"charts/stock-000240.json").unlink()
            self.assertNotIn("000240",{r["t"] for r in make_catalog(p)[0]["search_index"]})

if __name__=="__main__":unittest.main()
