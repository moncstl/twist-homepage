from datetime import date
from pathlib import Path
import json
import unittest

from link_market_events import aware, join

DAY = "2026-12-04"
E = {"date": DAY, "announce_at": "2026-12-03T23:45+09:00", "name": "서비스 구매관리자지수",
     "forecast": "54.7", "src": "일정", "url": "https://example.org/services"}
M = {"event_date": "2026-12-03", "event_time_kst": "23:45", "event_name": "서비스 구매관리자지수  (11월)",
     "consensus_val": 54.7, "actual_val": 55.0, "consensus_observed_at": "2026-12-03T23:40+09:00",
     "actual_available_at": "2026-12-03T23:46+09:00", "status": "evaluated", "unit": "num"}
AFTER = aware("2026-12-04T08:00+09:00")


def cut(events, macros, at=AFTER, sessions=None):
    return join({"schedule": events, "scorecard": {"macro": {"rows": macros}}}, at, sessions)


class TestLink(unittest.TestCase):
    def test_prior_evening_release_not_same_as_impact_day(self):
        e = cut([E], [M], sessions={date.fromisoformat(DAY)})["events"][0]
        self.assertEqual(e["scheduled_release_at_utc"], "2026-12-03T14:45:00Z")
        self.assertEqual(e["declared_krx_impact_date"], DAY)
        self.assertEqual(e["impact_date_validation"], "calendar_member")
        self.assertEqual(e["join_status"], "exact")
        self.assertAlmostEqual(e["point_in_time_surprise"], .3)

    def test_before_release_and_after_release_before_collection(self):
        for when in ("2026-12-03T23:44+09:00", "2026-12-03T23:45+09:00"):
            e = cut([E], [M], aware(when))["events"][0]
            self.assertEqual(e["evidence"]["consensus"]["value"], 54.7)
            self.assertIsNone(e["evidence"]["actual"]["value"])
            self.assertIsNone(e["point_in_time_surprise"])

    def test_naive_or_date_only_holds(self):
        for time in ("2026-12-03", "2026-12-03T23:45"):
            e = cut([dict(E, announce_at=time)], [M])["events"][0]
            self.assertEqual(e["join_status"], "unknown_release_time")
            self.assertIsNone(e["scheduled_release_at_utc"])
            self.assertIsNone(e["evidence"]["actual"]["value"])

    def test_reject_close_names_and_conflicting_period(self):
        for label in ("ISM 비제조업구매자지수", "서비스 구매관리자지수 (10월)", "서비스 구매관리자지수 (YoY)"):
            e = cut([dict(E, name=label)], [M])["events"][0]
            self.assertEqual(e["join_status"], "unmatched")

    def test_multiple_candidates_and_two_schedules_for_one_row(self):
        out = cut([E], [M, dict(M, actual_val=54.9)])
        self.assertEqual(out["counts"]["ambiguous"], 1)
        out = cut([E, dict(E, url="https://example.org/different")], [M])
        self.assertEqual(out["counts"]["ambiguous"], 2)

    def test_no_available_timestamp_means_no_value(self):
        e = cut([E], [dict(M, actual_available_at=None, consensus_observed_at=None)])["events"][0]
        self.assertEqual(e["evidence"]["actual"]["status"], "availability_unverified")
        self.assertEqual(e["evidence"]["consensus"]["status"], "availability_unverified")
        self.assertEqual(e["calendar_forecast_unverified"], "54.7")

    def test_release_metadata_stable_across_offset_order_and_query(self):
        x = cut([E], [M])["events"][0]
        y = cut([dict(E, announce_at="2026-12-03T14:45Z", url=E["url"]+"?tracking=1")], [M])["events"][0]
        self.assertEqual(x["event_id"], y["event_id"])

    def test_does_not_invent_trading_session(self):
        x = cut([E], [M], sessions={date.fromisoformat("2026-12-03")})["events"][0]
        self.assertEqual(x["impact_date_validation"], "not_trading_session")
        x = cut([E], [M])["events"][0]
        self.assertEqual(x["impact_date_validation"], "declared_only")

    def test_revision_needs_known_timestamp(self):
        for row in (dict(M, revision=2), dict(M, revision=2, revision_available_at="2026-12-04T08:30+09:00")):
            e = cut([E], [row])["events"][0]
            self.assertIsNone(e["evidence"]["actual"]["value"])
        e = cut([E], [dict(M, revision=2, revision_available_at="2026-12-04T07:30+09:00")])["events"][0]
        self.assertEqual(e["actual_revision"], 2)

    def test_opposing_explicit_ids_or_urls_hold(self):
        for e, m in ((dict(E, series_id="P1"), dict(M, series_id="P2")), (E, dict(M, url="https://example.org/not-services"))):
            self.assertEqual(cut([e], [m])["events"][0]["join_status"], "unmatched")


if __name__ == "__main__":
    unittest.main(verbosity=2)
