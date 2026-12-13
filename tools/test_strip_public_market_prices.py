import json
import pathlib
import tempfile
import unittest

from check_public_source_labels import run as check_labels
from strip_public_market_prices import MIRRORS, run, scrub


class PublicSourceLabelTests(unittest.TestCase):
    """공개 화면·공개 JSON 에 원천 주소·내부 저장소·PR·브랜치명이 남지 않았는지(11-27 원칙).

    이 저장소 자체를 검사한다. 표기가 다시 들어오면 이 테스트가 먼저 멈춘다.
    """

    def test_repository_has_no_exposed_sources(self):
        root = pathlib.Path(__file__).resolve().parents[1]
        self.assertEqual(check_labels(root), 0)


class RedactionTests(unittest.TestCase):
    def test_quote_and_mirrored_fields(self):
        data = {
            "market": {"kr": {"KOSPI": {"close": 100.3, "diff": 0.5}}, "cards":[{"value":100.3}]},
            "details": {"stocks":{"005930":{"px":123456, "series":[1,2], "plan":{"entry":123456,"target":130000}}},
                        "indices":{"KOSPI":{"series":[{"d":"x","c":100.3,"up":18}]}}},
            "calendar":{"history":[{"close_raw":"100.30","close":100.3}]},
            "relay":{"regions":[{"items":[{"price":49.4}]}]},
            "league":{"closes":[["x", 4]]},
            "longshort":{"long":58,"short":42}, "sectors":{"strength":35},
            "schedule":[{"value":3.1,"name":"CPI"}],
        }
        scrub(data)
        self.assertEqual(data["market"]["kr"]["KOSPI"], {"close": None,"diff": None})
        self.assertIsNone(data["market"]["cards"][0]["value"])
        self.assertEqual(data["details"]["stocks"]["005930"],{"px":None,"series":[],"plan":{"entry":None,"target":130000}})
        self.assertEqual(data["details"]["indices"]["KOSPI"]["series"], [{"d":"x","up":18}])
        self.assertEqual(data["calendar"]["history"], [{"close_raw":None,"close":None}])
        self.assertEqual(data["relay"]["regions"][0]["items"], [{"price":None}])
        self.assertEqual(data["league"]["closes"], [])
        self.assertEqual(data["longshort"], {"long":58,"short":42})
        self.assertEqual(data["sectors"], {"strength":35})
        self.assertEqual(data["schedule"], [{"value":3.1,"name":"CPI"}])

    def test_futures_and_vix_are_external_only(self):
        data = {"market": {"cards": [{"key": "VIX", "value": 21.67, "pct": 17.39,
                                      "as_of": "2026-12-04", "spark": [20, 21], "state": "확정"}]},
                "relay": {"regions": [{"items": [{"symbol": "NQ=F", "price": 100, "pct": 1,
                                                   "as_of": "old", "status": "확정"}]}]},
                "macro": {"value": 4}}
        scrub(data)
        self.assertEqual(data["market"]["cards"][0], {"key": "VIX", "value": None, "pct": None,
                           "as_of": None, "spark": None, "state": "외부 위젯"})
        self.assertEqual(data["relay"]["regions"][0]["items"][0], {"symbol": "NQ=F",
                           "price": None, "pct": None, "as_of": None, "status": "외부 위젯"})
        self.assertEqual(data["macro"]["value"], 4)

    def test_owner_approved_bars_are_kept(self):
        approved = {"public_bars_approval": "owner-approved:2026-12-14:KRX daily bars",
                    "stocks": {"005930": {"px": 123456, "series": [100.0, 101.5]}},
                    "etfs": {"069500": {"series": [9000, 9100]}}}
        scrub(approved)
        self.assertEqual(approved["stocks"]["005930"]["series"], [100.0, 101.5])
        self.assertIsNone(approved["stocks"]["005930"]["px"])
        self.assertEqual(approved["etfs"]["069500"]["series"], [9000, 9100])

        unapproved = {"stocks": {"005930": {"series": [1, 2]}}}
        scrub(unapproved)
        self.assertEqual(unapproved["stocks"]["005930"]["series"], [])

    def test_approved_chart_file_survives_and_unapproved_is_removed(self):
        with tempfile.TemporaryDirectory() as dest:
            root = pathlib.Path(dest)
            (root / "data" / "charts").mkdir(parents=True)
            for name in MIRRORS:
                (root / "data" / name).write_text("{}", encoding="utf-8")
            kept = root / "data/charts/stock-005930.json"
            kept.write_text('{"source":"naver","public_bars_approval":"owner-approved:2026-12-14:KRX daily bars",'
                            '"daily":[["2026-03-01",1,1,1,1]]}', encoding="utf-8")
            gone = root / "data/charts/stock-000001.json"
            gone.write_text('{"source":"example","daily":[["2026-03-01",1,1,1,1]]}', encoding="utf-8")
            self.assertTrue(run(root, True))         # 마커 없는 차트 1건만 검출
            self.assertFalse(run(root, False))       # 적용: 마커 없는 것만 삭제
            self.assertTrue(kept.exists())
            self.assertFalse(gone.exists())
            self.assertFalse(run(root, True))        # 승인 마커 자료는 검사도 통과

    def test_check_catches_both_disk_and_html(self):
        with tempfile.TemporaryDirectory() as dest:
            root = pathlib.Path(dest)
            (root / "data" / "charts").mkdir(parents=True)
            for name in MIRRORS:
                (root / "data" / name).write_text('{"close":123}',encoding="utf-8")
            chart = root / "data/charts/stock-000001.json"
            chart.write_text('{"source":"example","daily":[["2026-03-01",1,1,1,1]]}',encoding="utf-8")
            page = root / "market-detail.html"
            page.write_text('<div>keep</div><script type="application/json" id="site-data">{"close":34,"longshort":{"long":56}}</script><div>also keep</div>',encoding="utf-8")
            self.assertTrue(run(root, True))
            self.assertTrue(chart.exists())
            self.assertFalse(run(root, False))
            self.assertFalse(chart.exists())
            self.assertEqual(json.loads((root / "data/core.json").read_text()),{"close":None})
            self.assertIn('{"close":null,"longshort":{"long":56}}', page.read_text())
            self.assertTrue(page.read_text().endswith("<div>also keep</div>"))
            self.assertFalse(run(root, True))
