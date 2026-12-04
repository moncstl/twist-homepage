#!/usr/bin/env python3
"""Stage vetted public schedule rows in a copy of the existing market DB."""
import argparse
from contextlib import closing
import json
from pathlib import Path
import sqlite3

try:
    from .export_market_calendar import build
except ImportError:
    from export_market_calendar import build


def stage(connection, snapshot):
    """Only our extension is writable. Older economic_calendar consumers are unaffected."""
    with connection:
        if not connection.execute("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='economic_calendar'").fetchone():
            raise ValueError("the existing economic_calendar is required")
        connection.execute("BEGIN IMMEDIATE")
        connection.execute("""CREATE TABLE IF NOT EXISTS economic_calendar_official (
            event_key TEXT PRIMARY KEY NOT NULL,
            region TEXT NOT NULL, category TEXT NOT NULL, local_date TEXT NOT NULL,
            scheduled_kst TEXT, checked_on TEXT NOT NULL,
            event_json TEXT NOT NULL
        )""")
        connection.execute("""CREATE INDEX IF NOT EXISTS idx_econ_official_local_date
            ON economic_calendar_official(region, local_date)""")
        connection.executemany("""INSERT INTO economic_calendar_official
            VALUES(?,?,?,?,?,?,?)
            ON CONFLICT(event_key) DO UPDATE SET region=excluded.region,
              category=excluded.category, local_date=excluded.local_date,
              scheduled_kst=excluded.scheduled_kst, checked_on=excluded.checked_on,
              event_json=excluded.event_json
            WHERE economic_calendar_official.checked_on <= excluded.checked_on""", [
            (event["id"], event["region"], event["category"], event["local_date"], event["scheduled_kst"],
             snapshot["checked_on"], json.dumps(event, ensure_ascii=False, sort_keys=True))
            for event in snapshot["events"]])
    return connection.execute("SELECT count(*) FROM economic_calendar_official").fetchone()[0]


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--source-db", type=Path, required=True)
    p.add_argument("--checked-on", required=True)
    p.add_argument("--seed", type=Path, default=Path(__file__).with_name("market_calendar_sources.csv"))
    a = p.parse_args()
    official = build(a.seed, a.checked_on)
    # In-memory copy prevents accidental modification of a live DB or copying it to a shared path.
    with closing(sqlite3.connect(a.source_db.resolve().as_uri() + "?mode=ro", uri=True)) as source:
        with closing(sqlite3.connect(":memory:")) as scratch:
            source.backup(scratch)
            before = scratch.execute("SELECT count(*) FROM economic_calendar").fetchone()[0]
            first = stage(scratch, official)
            second = stage(scratch, official)
            after = scratch.execute("SELECT count(*) FROM economic_calendar").fetchone()[0]
            assert before == after and first == second
            print(json.dumps({"existing_calendar_rows": after, "official_rows_staged": second,
                              "repeat_import_same_count": True, "source_db_written": False}))
