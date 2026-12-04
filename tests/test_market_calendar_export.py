from datetime import date, datetime, time
from pathlib import Path
import sqlite3
import tempfile
import unittest
from tools.export_market_calendar import build, inspect_db, krx_session_for, metric_matches

SEED = Path("tools/market_calendar_sources.csv")


class CalendarTest(unittest.TestCase):
    def setUp(self):
        self.snapshot = build(SEED, "2026-12-04")
        self.events = {row["id"]: row for row in self.snapshot["events"]}

    def test_ten_markets_and_unique_ids(self):
        self.assertEqual({row["region"] for row in self.events.values()}, set("KR US JP EU CN TW SG IN GB NO".split()))
        self.assertEqual(len(self.events), len(self.snapshot["events"]))

    def test_rollover_and_local_time(self):
        self.assertEqual(self.events["us.fed.fomc.2026-12"]["scheduled_kst"], "2026-12-10T04:00+09:00")
        self.assertEqual(self.events["cn.nbs.cpi.2026-11"]["scheduled_kst"], "2026-12-09T10:30+09:00")

    def test_unconfirmed_clock_not_invented(self):
        self.assertIsNone(self.events["jp.boj.mpm.2026-12"]["scheduled_kst"])
        self.assertEqual(self.events["sg.mas.mps.2027-01"]["precision"], "deadline")
        self.assertTrue(all("actual" not in row and "forecast" not in row for row in self.events.values()))

    def test_mechanics_dates_remain_distinct(self):
        nps = self.events["kr.nps.holdings.2025"]
        self.assertEqual(nps["phase"], "published")
        self.assertEqual(nps["holdings_as_of"], "2025-12-31")
        self.assertEqual(nps["display_date"], "2026-08-11")
        sec = self.events["us.sec.13f.2026-q4"]
        self.assertEqual((sec["phase"],sec["precision"]), ("deadline","deadline"))
        japan = self.events["jp.jpx.nk225opt.2026-12.sq"]
        last = self.events["jp.jpx.nk225opt.2026-12.last"]
        self.assertEqual(japan["group"],last["group"])
        self.assertGreater(japan["display_date"],last["display_date"])
        us = self.events["us.cboe.spxw.2026-12.pm"]
        self.assertEqual(us["scheduled_kst"], "2026-12-19T06:00+09:00")
        self.assertEqual(us["local_date"], "2026-12-18")

    def test_read_only_and_exact_db_match(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "db?#.sqlite"
            db = sqlite3.connect(path)
            db.execute("CREATE TABLE economic_calendar(country_code,event_date,event_time,event_name,updated_at)")
            db.executemany("INSERT INTO economic_calendar VALUES(?,?,?,?,?)", [
                ("United States","2026-12-04","22:30","비농업고용지수  (11월)","2026-12-02"),
                ("US","2026-12-04","22:30","실업률 (11월)","2026-12-02"),
                ("US","2026-12-04","22:30","U6 실업률 (11월)","2026-12-02"),
                ("US","2026-12-04","23:30","실업률 (11월)","2026-12-02"),
            ])
            db.commit()
            original = path.read_bytes()
            self.assertEqual(inspect_db(path)["covered_regions"]["US"], 4)
            event = self.events["us.bls.jobs.2026-11"]
            self.assertEqual(metric_matches(path, event), {"status": "matched", "matched": 2})
            self.assertEqual(original, path.read_bytes())
            db.execute("INSERT INTO economic_calendar SELECT * FROM economic_calendar WHERE event_name='실업률 (11월)' AND event_time='22:30'")
            db.commit()
            self.assertEqual(metric_matches(path, event)["status"], "ambiguous")
            db.close()
            with self.assertRaises(sqlite3.OperationalError):
                inspect_db(Path(folder) / "absent")
            self.assertFalse((Path(folder) / "absent").exists())

    def test_collected_trading_sessions_only(self):
        start, end = date(2026,12,4), date(2026,12,8)
        sessions = {start: time(15,30), end: time(15,30)}
        self.assertEqual(krx_session_for(datetime.fromisoformat("2026-12-04T08:00+09:00"),sessions,start,end),start)
        self.assertEqual(krx_session_for(datetime.fromisoformat("2026-12-04T15:30+09:00"),sessions,start,end),end)
        self.assertIsNone(krx_session_for(datetime.fromisoformat("2026-12-03T21:00+09:00"),sessions,start,end))
        self.assertIsNone(krx_session_for(datetime(2026,12,4,8),sessions,start,end))


if __name__ == "__main__":
    unittest.main()
