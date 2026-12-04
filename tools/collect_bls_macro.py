"""Collect official BLS revisions-aware snapshots; never writes DB/Pages."""

import argparse
import datetime as dt
from decimal import Decimal, InvalidOperation
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile
import urllib.request
from zoneinfo import ZoneInfo

API = 'https://api.bls.gov/publicAPI/v1/timeseries/data/'
CALENDAR = 'https://www.bls.gov/schedule/news_release/bls.ics'
EASTERN = ZoneInfo('America/New_York')
SERIES = {
    'CUUR0000SA0': ('US CPI-U, all items', 'index', False),
    'CUSR0000SA0': ('US CPI-U, all items', 'index', True),
    'CUSR0000SA0L1E': ('US CPI-U, less food and energy', 'index', True),
    'CES0000000001': ('US total nonfarm payroll employment level', 'thousands_of_jobs', True),
    'LNS14000000': ('US unemployment rate', 'percent', True),
}
EVENTS = {
    'consumer price index': 'cpi',
    'employment situation': 'employment_situation',
    'job openings and labor turnover survey': 'jolts',
}
LIMIT = 2 * 1024 * 1024


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def fetch(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'MarketEvidenceCollector/1.0'})
    with urllib.request.build_opener(NoRedirect).open(request, timeout=20) as response:
        content = response.read(LIMIT + 1)
    if len(content) > LIMIT:
        raise ValueError('Source response exceeded 2 MiB')
    return content, dt.datetime.now(dt.timezone.utc)


def parse_series(raw, expected_id, fetched_at, months):
    document = json.loads(raw)
    if document.get('status') != 'REQUEST_SUCCEEDED':
        raise ValueError('BLS returned a non-success status')
    rows = document['Results']['series']
    if len(rows) != 1 or rows[0]['seriesID'] != expected_id:
        raise ValueError('Unexpected BLS series identifier')
    label, unit, adjusted = SERIES[expected_id]
    periods = {}
    for item in rows[0]['data']:
        m = re.fullmatch(r'M(0[1-9]|1[0-2])', item['period'])
        if not m:  # M13 is annual average, never a monthly observation.
            continue
        month = dt.date(int(item['year']), int(m[1]), 1)
        if month > fetched_at.astimezone(EASTERN).date().replace(day=1):
            raise ValueError('Future reference month in observations')
        v = item['value'].strip()
        try:
            number = Decimal(v) if v not in {'', '-', '.', 'N/A'} else None
        except InvalidOperation as e:
            raise ValueError('Malformed numeric observation') from e
        value = str(number) if number is not None and number.is_finite() else None
        if number is not None and value is None:
            raise ValueError('Nonfinite observation')
        period = month.strftime('%Y-%m')
        if period in periods:
            raise ValueError('Duplicate observation month')
        periods[period] = {
            'id': f'bls:{expected_id}:{period}',
            'reference_month': period,
            'value': value,
            'status': 'available' if value is not None else 'unavailable',
            'footnotes': [f['text'][:600] for f in item.get('footnotes', []) if f.get('text')],
        }
    points = [periods[k] for k in sorted(periods, reverse=True)[:months]]
    if not points or not any(p['value'] is not None for p in points):
        raise ValueError('BLS returned no usable monthly data')
    return {
        'series_id': expected_id, 'label': label, 'unit': unit, 'seasonally_adjusted': adjusted,
        'source': 'U.S. Bureau of Labor Statistics', 'source_url': API + expected_id,
        'retrieved_at': fetched_at.isoformat(), 'source_sha256': hashlib.sha256(raw).hexdigest(),
        'vintage': 'values_as_retrieved_not_first_release',
        'observations': points,
    }


def start_at(value, attrs):
    if value.endswith('Z') and not attrs:
        return dt.datetime.strptime(value, '%Y%m%dT%H%M%SZ').replace(tzinfo=dt.timezone.utc)
    if attrs not in ({'TZID': 'US-Eastern'}, {'TZID': 'America/New_York'}):
        raise ValueError('Scheduled event lacks an authoritative timezone')
    naive = dt.datetime.strptime(value, '%Y%m%dT%H%M%S')
    local = naive.replace(tzinfo=EASTERN)
    if local.replace(fold=1).utcoffset() != local.utcoffset():
        raise ValueError('Ambiguous or nonexistent local time')
    return local


def parse_calendar(raw, fetched_at):
    data = re.sub(r'\r?\n[ \t]', '', raw.decode('utf-8-sig'))
    if not data.startswith('BEGIN:VCALENDAR') or not data.rstrip().endswith('END:VCALENDAR'):
        raise ValueError('Invalid calendar envelope')
    events = {}
    for block in re.findall(r'(?m)^BEGIN:VEVENT\r?\n(.*?)^END:VEVENT\r?$', data, flags=re.S):
        record = {}
        for line in block.splitlines():
            prop, sep, value = line.partition(':')
            if not sep:
                continue
            name, *params = prop.split(';')
            if name in {'SUMMARY','UID','SEQUENCE','DTSTART','STATUS'}:
                if name in record or any('=' not in x for x in params):
                    raise ValueError('Ambiguous iCalendar property')
                record[name] = (value, dict(x.split('=', 1) for x in params))
        title = record.get('SUMMARY', ('', {}))[0]
        code = EVENTS.get(title.strip().lower())
        if not code:
            continue
        uid = record['UID'][0]
        if not re.fullmatch(r'[A-Za-z0-9._@+-]{1,160}', uid):
            raise ValueError('Unrecognized iCalendar UID format')
        start = start_at(*record['DTSTART'])
        sequence = int(record.get('SEQUENCE', ('0', {}))[0])
        if sequence < 0:
            raise ValueError('Invalid calendar revision sequence')
        event = {
            'id': 'bls-event:' + uid, 'event_type': code, 'title': title,
            'scheduled_at': start.astimezone(dt.timezone.utc).isoformat(),
            'scheduled_at_kst': start.astimezone(ZoneInfo('Asia/Seoul')).isoformat(),
            'official_calendar_sequence': sequence,
            'calendar_status': record.get('STATUS', ('UNSPECIFIED', {}))[0],
            'actual_released_at': None, 'reference_month': None,
        }
        existing = events.get(uid)
        if existing and existing['official_calendar_sequence'] == sequence and existing != event:
            raise ValueError('Conflicting calendar revisions')
        if not existing or existing['official_calendar_sequence'] < sequence:
            events[uid] = event
    if not events:
        raise ValueError('No designated BLS calendar events found')
    lower = fetched_at - dt.timedelta(days=35)
    upper = fetched_at + dt.timedelta(days=90)
    relevant = [v for v in events.values() if lower <= dt.datetime.fromisoformat(v['scheduled_at']) <= upper]
    if not relevant:
        raise ValueError('No BLS events in collection window')
    return {
        'source': 'U.S. Bureau of Labor Statistics', 'source_url': CALENDAR,
        'retrieved_at': fetched_at.isoformat(), 'source_sha256': hashlib.sha256(raw).hexdigest(),
        'events': sorted(relevant, key=lambda e: (e['scheduled_at'], e['id'])),
    }


def collect(months):
    series = []
    for series_id in SERIES:
        raw, retrieved_at = fetch(API + series_id)
        series.append(parse_series(raw, series_id, retrieved_at, months))
    calendar = parse_calendar(*fetch(CALENDAR))
    return {
        'schema': 'bls_macro_snapshot/v1',
        'completed_at': dt.datetime.now(dt.timezone.utc).isoformat(),
        'observation_series': series,
        'release_calendar': calendar,
        'guarantees': {
            'scheduled_time_is_not_actual_release_time': True,
            'no_consensus_or_market_surprise': True,
            'not_point_in_time_historical_vintages': True,
            'events_not_automatically_joined_to_observations': True,
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--months', type=int, default=24, choices=range(1, 37), metavar='1..36')
    args = parser.parse_args()
    snapshot = collect(args.months)
    temp = None
    try:
        with tempfile.NamedTemporaryFile(dir=args.output.parent, prefix='.bls-macro-',
                                         delete=False, mode='w', encoding='utf-8') as f:
            temp = Path(f.name)
            json.dump(snapshot, f, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
            f.write('\n')
        os.replace(temp, args.output)
    finally:
        if temp is not None:
            temp.unlink(missing_ok=True)
    print('Collected', len(snapshot['observation_series']), 'series and',
          len(snapshot['release_calendar']['events']), 'official calendar entries')


if __name__ == '__main__':
    main()
