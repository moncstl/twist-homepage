import datetime as dt
import importlib.util
import json
from pathlib import Path
import unittest
from unittest import mock

SPEC = importlib.util.spec_from_file_location(
    'collector', Path(__file__).resolve().parents[1] / 'tools' / 'collect_bls_macro.py')
C = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(C)
NOW = dt.datetime(2026, 3, 1, 9, tzinfo=dt.timezone.utc)


def series(rows, series_id='CUUR0000SA0'):
    return json.dumps({'status': 'REQUEST_SUCCEEDED', 'Results': {
        'series': [{'seriesID': series_id, 'data': rows}]}}).encode()


def point(period, value, **extra):
    return {'year': '2026', 'period': period, 'value': value, 'footnotes': [], **extra}


def calendar(*rows):
    return ('BEGIN:VCALENDAR\r\n' + ''.join(
        'BEGIN:VEVENT\r\n' + block + '\r\nEND:VEVENT\r\n' for block in rows
    ) + 'END:VCALENDAR\r\n').encode()


def event(uid, start, seq=1, title='Consumer Price Index'):
    return f'UID:{uid}\r\nSEQUENCE:{seq}\r\nSUMMARY:{title}\r\nDTSTART{start}'


class TestCollector(unittest.TestCase):
    def test_missing_not_zero_and_annual_dropped(self):
        snapshot = C.parse_series(series([point('M01','310.10'), point('M02','-'), point('M13','320')]),
                                  'CUUR0000SA0', NOW, 24)
        self.assertEqual([(r['reference_month'], r['value']) for r in snapshot['observations']],
                         [('2026-02', None), ('2026-01', '310.10')])
        self.assertEqual(snapshot['vintage'], 'values_as_retrieved_not_first_release')

    def test_error_duplicate_future_wrong_series_each_abort(self):
        bad = [
            series([point('M01','310'), point('M01','314')]),
            series([point('M04','310')]),
            series([point('M01','310')], 'LNS14000000'),
            series([point('M01','nan')]),
            b'{"status":"REQUEST_NOT_PROCESSED"}',
        ]
        for response in bad:
            with self.subTest(response=response), self.assertRaises(ValueError):
                C.parse_series(response, 'CUUR0000SA0', NOW, 24)

    def test_utc_and_dst_and_no_actual_fabrication(self):
        res = C.parse_calendar(calendar(
            event('winter', ';TZID=US-Eastern:20260306T083000', title='Employment Situation'),
            event('summer', ';TZID=US-Eastern:20260313T083000', title='Consumer Price \r\n Index'),
            event('utc', ':20260320T123000Z', title='Job Openings and Labor Turnover Survey'),
        ), NOW)['events']
        self.assertEqual([x['scheduled_at_kst'] for x in res],
                         ['2026-03-06T22:30:00+09:00','2026-03-13T21:30:00+09:00','2026-03-20T21:30:00+09:00'])
        self.assertTrue(all(x['actual_released_at'] is None and x['reference_month'] is None for x in res))

    def test_revisions_preserve_uid(self):
        s = C.parse_calendar(calendar(event('a', ':20260302T133000Z', 1),
                                      event('a', ':20260303T133000Z', 2)), NOW)
        self.assertEqual(s['events'][0]['id'], 'bls-event:a')
        self.assertEqual(s['events'][0]['official_calendar_sequence'], 2)

    def test_ambiguous_event_or_floating_time_rejected(self):
        for entries in [
            [event('r', ':20260302T133000Z'), event('r', ':20260303T133000Z')],
            [event('f', ':20260302T083000')],
            [event('f', ';TZID=US-Eastern:20260308T023000')],
            [event('f', ';TZID=US-Eastern:20261101T013000')],
        ]:
            with self.subTest(entries=entries), self.assertRaises(ValueError):
                C.parse_calendar(calendar(*entries), NOW)

    def test_source_failure_fails_collection_instead_of_partial_success(self):
        def fake_fetch(url):
            sid = url.rsplit('/',1)[-1]
            if sid == 'LNS14000000':
                raise OSError('fixture source unavailable')
            return series([point('M01','310')], sid), NOW
        with mock.patch.object(C,'fetch', side_effect=fake_fetch), self.assertRaises(OSError):
            C.collect(24)


if __name__ == '__main__':
    unittest.main()
