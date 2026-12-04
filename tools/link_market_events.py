#!/usr/bin/env python3
"""Join a public core.json schedule and macro scorecard without guessing timestamps.

Run: python3 link_market_events.py data/core.json --as-of 2026-12-04T09:00:00+09:00
Optional --sessions accepts a verified exchange-calendar JSON array of ISO dates.
The input is read-only; output is JSON on stdout, with no DB or network access.
"""
import argparse
from collections import Counter, defaultdict
from datetime import date, datetime, time, timezone
import hashlib
import json
import math
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

KST = ZoneInfo("Asia/Seoul")
UTC = timezone.utc
PERIOD = re.compile(r"\s*\(((?:[1-9]|1[0-2])월|[1-4]분기)\)\s*$")
BREAK = re.compile(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}")


def aware(value):
    if not isinstance(value, str) or not BREAK.match(value):
        return None
    try:
        parsed = datetime.fromisoformat(value)
        return parsed.astimezone(UTC) if parsed.utcoffset() is not None else None
    except (ValueError, OverflowError):
        return None


def iso_day(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


def name(value):
    if not isinstance(value, str):
        return "", None
    value = " ".join(unicodedata.normalize("NFKC", value).split())
    period = PERIOD.search(value)
    return (value[:period.start()] if period else value).casefold(), period[1] if period else None


def stamp(value):
    return value.isoformat().replace("+00:00", "Z") if value else None


def macro_time(row):
    day = iso_day(row.get("event_date"))
    clock = row.get("event_time_kst")
    if not day or not isinstance(clock, str) or not re.fullmatch(r"\d{2}:\d{2}(?::\d{2})?", clock):
        return None
    try:
        return datetime.combine(day, time.fromisoformat(clock), KST).astimezone(UTC)
    except ValueError:
        return None


def safe_url(value):
    if not isinstance(value, str):
        return None
    try:
        url = urlsplit(value)
        if url.scheme == "https" and url.hostname and url.username is None and url.password is None:
            return value
    except (ValueError, UnicodeError):
        pass
    return None


def series_key(value):
    url = urlsplit(safe_url(value) or "")
    return (url.hostname, url.path.rstrip("/")) if url.hostname else None


def compatible(calendar_row, macro):
    ids = calendar_row.get("series_id"), macro.get("series_id")
    if all(isinstance(v, str) and v for v in ids):
        return ids[0] == ids[1]
    urls = series_key(calendar_row.get("url")), series_key(macro.get("url"))
    return not all(urls) or urls[0] == urls[1]


def event_id(row, release):
    normalized_name, period = name(row.get("name"))
    # Query/fragment are not part of the public series identity.
    url = urlsplit(safe_url(row.get("url")) or "")
    series = url.hostname + url.path if url.hostname else [normalized_name, row.get("src") or ""]
    when = stamp(release) if release else [row.get("announce_at"), row.get("date")]
    blob = json.dumps([series, period, when], ensure_ascii=False, separators=(",", ":"))
    return "event:" + hashlib.sha256(blob.encode()).hexdigest()[:24]


def join(core, as_of, sessions=None):
    if as_of.utcoffset() is None:
        raise ValueError("as_of must include a UTC offset")
    schedule = core.get("schedule", [])
    scorecard = core.get("scorecard", {}).get("macro", {}).get("rows", [])
    if not isinstance(schedule, list) or not isinstance(scorecard, list):
        raise ValueError("schedule and scorecard.macro.rows must be arrays")
    calendar = [r for r in schedule if isinstance(r, dict)]
    macros = [r for r in scorecard if isinstance(r, dict)]
    macro_by_key = defaultdict(list)
    for i, row in enumerate(macros):
        label, period = name(row.get("event_name"))
        release = macro_time(row)
        if label and release:
            macro_by_key[(label, release)].append((i, period))
    candidates = []
    for row in calendar:
        label, period = name(row.get("name"))
        release = aware(row.get("announce_at"))
        candidates.append([i for i, p in macro_by_key[(label, release)] if (not p or not period or p == period) and compatible(row, macros[i])])
    use_count = Counter(i for indices in candidates for i in indices)
    ids = [event_id(row, aware(row.get("announce_at"))) for row in calendar]
    id_count = Counter(ids)
    counts = Counter()
    selected = set()
    output = []
    for row, indices, eid in zip(calendar, candidates, ids):
        release = aware(row.get("announce_at"))
        impact = iso_day(row.get("date"))
        local_release = release.astimezone(KST) if release else None
        if not impact or not release:
            impact_status = "unverified"
        elif impact < local_release.date():
            impact_status = "inconsistent"
        elif sessions is None:
            impact_status = "declared_only"
        else:
            impact_status = "calendar_member" if impact in sessions else "not_trading_session"
        status = ("ambiguous" if id_count[eid] > 1 or len(indices) > 1 or any(use_count[i] > 1 for i in indices)
                  else "unknown_release_time" if release is None
                  else "exact" if indices else "unmatched")
        macro = macros[indices[0]] if status == "exact" else {}
        if status == "exact":
            selected.add(indices[0])
        evidence = {}
        for kind, field, cutoff_field in (
            ("consensus", "consensus_val", "consensus_observed_at"),
            ("actual", "actual_val", "actual_available_at"),
        ):
            val = macro.get(field)
            known = aware(macro.get(cutoff_field))
            if kind == "actual" and (macro.get("revision") is not None or "revision_available_at" in macro):
                original = known
                revision = aware(macro.get("revision_available_at"))
                known = max(original, revision) if original and revision else None
            valid_val = isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(val)
            if not valid_val:
                value, state = None, "missing"
            elif not known:
                value, state = None, "availability_unverified"
            elif known > as_of:
                value, state = None, "not_available_at_cutoff"
            elif (kind == "consensus" and known >= release) or (kind == "actual" and (known < release or release > as_of)):
                value, state = None, "availability_inconsistent"
            else:
                value, state = val, "available"
            evidence[kind] = {"value": value, "status": state, "available_at_utc": stamp(known) if value is not None else None}
        actual, consensus = (evidence[k]["value"] for k in ("actual", "consensus"))
        counts[status] += 1
        output.append({
            "event_id": eid,
            "name": row.get("name"),
            "scheduled_release_at_utc": stamp(release),
            "scheduled_release_at_kst": local_release.isoformat() if local_release else None,
            "scheduled_release_date_only": str(iso_day(row.get("announce_at")) or "") or None,
            "release_basis": row.get("announce_basis"),
            "declared_krx_impact_date": str(impact) if impact else None,
            "impact_date_validation": impact_status,
            "calendar_source": {"label": row.get("src"), "url": safe_url(row.get("url"))},
            "calendar_forecast_unverified": str(row["forecast"]) if row.get("forecast") is not None else None,
            "join_status": status,
            "scorecard_status": macro.get("status"),
            "evidence": evidence,
            "unit": macro.get("unit"),
            "point_in_time_surprise": actual - consensus if actual is not None and consensus is not None else None,
            "actual_revision": macro.get("revision") if actual is not None else None,
        })
    return {
        "schema": "market.event_link.v1",
        "as_of_utc": stamp(as_of.astimezone(UTC)),
        "notes": [
            "Scheduled release is not actual publication; KRX date is a declared impact session, not causal attribution.",
            "Join uses exact UTC release time and normalized name; only a terminal reporting month/quarter is optional. Multiple candidates are withheld.",
            "Scorecard values without source availability times are withheld. Revised actuals require a revision availability time.",
            "Current calendar metadata and unverified forecasts are not point-in-time evidence; historical replays need dated source snapshots.",
            "A verified session list checks exchange-day membership only; it does not establish which session reacted.",
        ],
        "counts": {"schedule": len(calendar), "scorecard": len(macros), "unlinked_scorecard": len(macros) - len(selected), **counts},
        "events": output,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("core", type=Path)
    parser.add_argument("--as-of", required=True, type=aware)
    parser.add_argument("--sessions", type=Path)
    args = parser.parse_args()
    if args.as_of is None:
        parser.error("--as-of requires an ISO timestamp with a UTC offset")
    sessions = None
    if args.sessions:
        raw = json.loads(args.sessions.read_text(encoding="utf-8"))
        if not isinstance(raw, list) or not raw or any(iso_day(v) is None for v in raw):
            parser.error("--sessions must contain a nonempty ISO date array")
        sessions = {iso_day(v) for v in raw}
    core = json.loads(args.core.read_text(encoding="utf-8"))
    print(json.dumps(join(core, args.as_of, sessions), ensure_ascii=False, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
