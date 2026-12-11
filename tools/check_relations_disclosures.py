#!/usr/bin/env python3
"""기업 관계도 원장(data/company-relations.json)의 신규 공시 후보 감지기 — 읽기 전용.

SEC(EDGAR)와 DART(전자공시)의 **공식 공시**만 조회해서, 원장이 다루는 10개 기업에
수주·공급·지분 관계로 이어질 만한 새 공시가 있는지 찾아 JSON 후보를 뽑는다.

원칙
  - 원장은 읽기만 한다. 어떤 경우에도 data/company-relations.json 을 덮어쓰지 않는다.
    (자동 병합 금지 — 후보는 사람이 1차 출처로 확인한 뒤에만 원장에 들어간다.)
  - 후보에는 항상 원문 URL·공시일·매칭된 문구를 붙인다. 근거 없는 추정은 넣지 않는다.
  - 한국(DART)은 인증키(DART_API_KEY)가 있어야 조회된다. 없으면 그 사실을 결과에 적고 넘어간다.

사용
  python3 tools/check_relations_disclosures.py                  # 기본: 원장 기준일부터 오늘까지, 요약 출력
  python3 tools/check_relations_disclosures.py --days 14 --out work/relations-disclosure-candidates.json
  DART_API_KEY=... python3 tools/check_relations_disclosures.py  # 한국 공시까지 조회

출력 JSON 구조 (schema: company-relations-disclosure-candidates/v1)
  {schema, generated_at, ledger: {path, checked_on, as_of}, window: {from, to},
   sources: {sec: {...}, dart: {status, note}}, candidates: [...], counts: {...}}
"""
from __future__ import annotations

import argparse
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEDGER = ROOT / "data" / "company-relations.json"
KST = timezone(timedelta(hours=9))

# SEC CIK — 2026-12-11 data.sec.gov/submissions 응답의 기업명으로 대조 확인한 값만 둔다.
SEC_ISSUERS = {
    "asml": ("ASML Holding N.V.", "0000937966"),
    "tsmc": ("Taiwan Semiconductor Manufacturing Co., Ltd.", "0001046179"),
    "nvidia": ("NVIDIA Corp.", "0001045810"),
    "amd": ("Advanced Micro Devices, Inc.", "0000002488"),
    "broadcom": ("Broadcom Inc.", "0001730168"),
    "micron": ("Micron Technology, Inc.", "0000723125"),
    "intel": ("Intel Corp.", "0000050863"),
}
# DART 고유번호 — SK하이닉스·삼성전자는 기존 도구(tools/build_official_disclosures.py)와 같은 값.
DART_ISSUERS = {
    "samsung": ("삼성전자", "00126380"),
    "skhynix": ("SK하이닉스", "00164779"),
    "hanmi": ("한미반도체", "00161383"),
}
# 신규 관계 후보로 볼 만한 SEC 서식 — 지분·계약·분기/연차 보고만.
SEC_FORMS = {"8-K", "6-K", "20-F", "10-K", "10-Q", "SC 13D", "SC 13D/A", "SC 13G", "SC 13G/A", "S-4"}
# 1차 문서 본문에서 관계 유형을 가르는 문구. (영문 공시)
SEC_KEYWORDS = {
    "supply": [
        "supply agreement", "supply contract", "purchase agreement", "master agreement",
        "long-term agreement", "strategic agreement", "foundry agreement", "capacity reservation",
        "wafer supply", "hbm supply", "cowos",
    ],
    "order": [
        "purchase order", "backlog", "awarded", "customer agreement", "delivery agreement",
        "manufacturing agreement",
    ],
    "equity": [
        "equity interest", "joint venture", "ownership interest", "shares of common stock",
        "share purchase", "equity investment", "stake in",
    ],
}
# 정기보고서는 늘 같은 위험문구("we have entered into supply agreements")를 담는다.
# 새 관계는 8-K·6-K(수시공시)와 지분보고서에서 나오므로, 정기보고서는 후보로 올리지 않는다.
SEC_PERIODIC_FORMS = {"10-Q", "10-K", "20-F"}
# 문장 안에 다른 기업 이름이 함께 나오면 '상대방이 확인된 신호'로 본다.
PARTY_ALIASES = {
    "asml": ["asml"], "tsmc": ["tsmc", "taiwan semiconductor"], "nvidia": ["nvidia"],
    "samsung": ["samsung electronics", "samsung"], "skhynix": ["sk hynix", "skhynix", "하이닉스"],
    "hanmi": ["hanmi", "한미반도체"], "micron": ["micron"], "amd": ["advanced micro devices", "amd "],
    "broadcom": ["broadcom"], "intel": ["intel"],
}
# DART 보고서명에서 관계 유형을 가르는 문구. (국문 공시)
DART_KEYWORDS = {
    "order": ["단일판매", "공급계약", "수주"],
    "supply": ["공급계약", "납품"],
    "equity": ["대량보유", "주요주주", "지분", "특정증권등소유"],
}
# SEC 는 연락처가 담긴 User-Agent 를 요구한다(URL 만 있으면 403). 환경변수로 바꿀 수 있다.
SEC_UA = os.environ.get(
    "SEC_USER_AGENT",
    "twist-homepage relations-check relations-check@moncstl.dev",
)
DART_BASE = "https://opendart.fss.or.kr/api"
MAX_DOC_BYTES = 2_000_000


# ── 공통 ──────────────────────────────────────────────────────────────
def fetch(url: str, *, headers: dict | None = None, timeout: int = 25) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": SEC_UA, "Accept": "*/*", **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as res:  # noqa: S310 - 공식 공시 도메인만 호출
        data = res.read(MAX_DOC_BYTES + 1)
    if len(data) > MAX_DOC_BYTES:
        raise ValueError(f"응답이 너무 큽니다: {url}")
    return data


def html_to_text(raw: bytes) -> str:
    text = raw.decode("utf-8", "replace")
    text = re.sub(r"(?is)<(script|style)\b.*?</\1>", " ", text)
    text = re.sub(r"(?s)<[^>]+>", " ", text)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?。])\s+", text) if s.strip()]


def first_hit(text: str, keywords: list[str]) -> tuple[str, str]:
    """(매칭된 키워드, 그 키워드가 들어간 문장) — 없으면 ("","")."""
    low = text.lower()
    for kw in keywords:
        idx = low.find(kw.lower())
        if idx < 0:
            continue
        for s in sentences(text):
            if kw.lower() in s.lower():
                return kw, s[:280]
        return kw, text[max(0, idx - 120): idx + 160]
    return "", ""


# ── 원장 ──────────────────────────────────────────────────────────────
def _rel(path: Path) -> str:
    """저장소 안 경로는 상대경로로, 밖이면 절대경로로 적는다."""
    try:
        return str(path.relative_to(ROOT))
    except ValueError:
        return str(path)


def load_ledger(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("schema") != "company-relations/v1":
        raise SystemExit(f"원장 스키마가 company-relations/v1 이 아닙니다: {path}")
    return data


# ── SEC ──────────────────────────────────────────────────────────────
def sec_recent(cik: str, since: date) -> list[dict]:
    """data.sec.gov submissions 에서 since 이후 접수된 공시 목록."""
    doc = json.loads(fetch(f"https://data.sec.gov/submissions/CIK{cik}.json"))
    if str(doc.get("cik")).zfill(10) != cik:
        raise ValueError(f"CIK 불일치: {cik}")
    rows = []
    # 최근 공시 묶음(recent)만 본다 — 지난 연도 묶음(filings.files)은 이 감지 범위(최근 2주) 밖이다.
    for block in [doc["filings"]["recent"]]:
        for i, form in enumerate(block["form"]):
            filed = block["filingDate"][i]
            if filed < since.isoformat() or form not in SEC_FORMS:
                continue
            accession = block["accessionNumber"][i]
            primary = block["primaryDocument"][i] or ""
            if not re.fullmatch(r"\d{10}-\d{2}-\d{6}", accession):
                continue
            url = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/{primary}" if primary else \
                f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/"
            rows.append({
                "form": form,
                "filed": filed,
                "accepted": block.get("acceptanceDateTime", [None] * len(block["form"]))[i],
                "accession": accession,
                "doc_url": url,
                "index_url": f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/",
                "description": block.get("primaryDocDescription", [""] * len(block["form"]))[i],
            })
    return rows


def sec_candidates(node_id: str, cik: str, since: date) -> tuple[list[dict], list[dict]]:
    found, seen = [], []
    for row in sec_recent(cik, since):
        time.sleep(0.15)  # SEC 권고: 초당 10회 미만
        text = ""
        try:
            text = html_to_text(fetch(row["doc_url"]))
        except (urllib.error.URLError, ValueError, TimeoutError) as exc:
            row["doc_error"] = str(exc)[:160]
        best = {"type": "", "keyword": "", "quote": ""}
        for rel_type, keywords in SEC_KEYWORDS.items():
            kw, quote = first_hit(text, keywords)
            if kw and not best["keyword"]:
                best = {"type": rel_type, "keyword": kw, "quote": quote}
        counterparties = []
        if best["quote"]:
            low = best["quote"].lower()
            counterparties = [nid for nid, aliases in PARTY_ALIASES.items()
                              if nid != node_id and any(a in low for a in aliases)]
        if not best["keyword"]:
            status = "no_relation_signal"
        elif row["form"] in SEC_PERIODIC_FORMS:
            status = "periodic_report"   # 정기보고서의 상시 문구 — 새 관계로 보지 않는다
        elif counterparties:
            status = "needs_primary_review"
        else:
            status = "needs_counterparty_check"
        item = {**row, "company": node_id, "system": "sec", "relation_type": best["type"] or None,
                "matched_keyword": best["keyword"] or None, "quote": best["quote"] or None,
                "counterparties": counterparties, "status": status}
        (found if status.startswith("needs_") else seen).append(item)
    return found, seen


# ── DART ─────────────────────────────────────────────────────────────
def dart_candidates(node_id: str, corp_code: str, since: date, until: date, key: str) -> list[dict]:
    url = (f"{DART_BASE}/list.json?crtfc_key={key}&corp_code={corp_code}"
           f"&bgn_de={since:%Y%m%d}&end_de={until:%Y%m%d}&page_count=100&sort=date&sort_mth=desc")
    doc = json.loads(fetch(url))
    status = str(doc.get("status", ""))
    if status == "013":  # 조회 결과 없음
        return []
    if status != "000":
        raise ValueError(f"DART 오류 {status}: {doc.get('message')}")
    out = []
    for row in doc.get("list", []):
        name = row.get("report_nm", "")
        rel_type = next((t for t, kws in DART_KEYWORDS.items() if any(k in name for k in kws)), "")
        rcept = row.get("rcept_no", "")
        out.append({
            "company": node_id, "system": "dart", "form": name, "filed": row.get("rcept_dt", ""),
            "accession": rcept,
            "doc_url": f"https://dart.fss.or.kr/dsaf001/main.do?rcpNo={rcept}",
            "index_url": "https://dart.fss.or.kr/",
            "description": row.get("corp_name", ""), "relation_type": rel_type or None,
            "matched_keyword": next((k for kws in DART_KEYWORDS.values() for k in kws if k in name), None),
            "quote": None,
            "status": "needs_primary_review" if rel_type else "no_relation_signal",
        })
    return out


# ── 실행 ─────────────────────────────────────────────────────────────
def main() -> int:
    ap = argparse.ArgumentParser(description="기업 관계도 원장 신규 공시 후보 감지기(읽기 전용)")
    ap.add_argument("--ledger", default=str(LEDGER))
    ap.add_argument("--days", type=int, default=14, help="기준일이 오래됐을 때 되짚어 볼 최대 일수")
    ap.add_argument("--out", default=None, help="후보 JSON 저장 경로 (기본: 출력만)")
    ap.add_argument("--since", default=None, help="조회 시작일 YYYY-MM-DD (지정하면 원장 확인일 대신 사용)")
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args()

    ledger_path = Path(args.ledger).resolve()
    ledger = load_ledger(ledger_path)
    if args.out and Path(args.out).resolve() == ledger_path:
        raise SystemExit("원장 경로에는 쓸 수 없습니다 — 이 도구는 읽기 전용입니다.")

    today = datetime.now(KST).date()
    checked_on = date.fromisoformat(ledger["checked_on"])
    # 조회 시작일: 원장 확인일 다음부터가 원칙이고, 확인일이 오래됐으면 --days 까지만 되짚는다.
    lookback = min(max(0, (today - checked_on).days), args.days)
    window_from = date.fromisoformat(args.since) if args.since else today - timedelta(days=lookback)

    known_urls = set()
    for edge in ledger.get("edges", []):
        src = edge.get("source") or {}
        if src.get("url"):
            known_urls.add(src["url"])
        for extra in edge.get("extra_sources") or []:
            if extra.get("url"):
                known_urls.add(extra["url"])

    node_ids = {n["id"] for n in ledger.get("nodes", [])}
    candidates: list[dict] = []
    no_signal: list[dict] = []
    sources: dict = {}

    # SEC
    sec_errors = []
    for node_id, (name, cik) in SEC_ISSUERS.items():
        if node_id not in node_ids:
            continue
        try:
            hit, miss = sec_candidates(node_id, cik, window_from)
        except (urllib.error.URLError, ValueError, TimeoutError) as exc:
            sec_errors.append(f"{node_id}: {exc}")
            continue
        candidates.extend(hit)
        no_signal.extend(miss)
    sources["sec"] = {
        "status": "ok" if not sec_errors else "partial",
        "issuers": {k: v[1] for k, v in SEC_ISSUERS.items() if k in node_ids},
        "errors": sec_errors,
    }

    # DART
    dart_key = os.environ.get("DART_API_KEY", "").strip()
    if not dart_key:
        sources["dart"] = {
            "status": "unavailable",
            "issuers": {k: v[1] for k, v in DART_ISSUERS.items() if k in node_ids},
            "note": "DART_API_KEY 없음 — 한국 공시(삼성전자·SK하이닉스·한미반도체)는 조회하지 못했습니다.",
        }
    else:
        dart_errors = []
        for node_id, (name, corp) in DART_ISSUERS.items():
            if node_id not in node_ids:
                continue
            try:
                rows = dart_candidates(node_id, corp, window_from, today, dart_key)
            except (urllib.error.URLError, ValueError, TimeoutError) as exc:
                dart_errors.append(f"{node_id}: {exc}")
                continue
            for row in rows:
                (candidates if row["relation_type"] else no_signal).append(row)
        sources["dart"] = {"status": "ok" if not dart_errors else "partial", "errors": dart_errors}

    for item in candidates + no_signal:
        item["already_in_ledger"] = item["doc_url"] in known_urls or item["index_url"] in known_urls

    report = {
        "schema": "company-relations-disclosure-candidates/v1",
        "generated_at": datetime.now(KST).isoformat(timespec="seconds"),
        "ledger": {"path": _rel(ledger_path), "checked_on": checked_on.isoformat(),
                   "as_of": ledger.get("as_of")},
        "window": {"from": window_from.isoformat(), "to": today.isoformat()},
        "sources": sources,
        "candidates": sorted(candidates, key=lambda r: (r["status"] == "needs_primary_review", r["filed"], r["company"]), reverse=True),
        "no_signal": sorted(no_signal, key=lambda r: (r["filed"], r["company"]), reverse=True),
        "counts": {
            "candidates": len(candidates),
            "candidate_companies": sorted({c["company"] for c in candidates}),
            "no_signal": len(no_signal),
            "already_in_ledger": sum(1 for c in candidates if c["already_in_ledger"]),
        },
    }

    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if not args.quiet:
        print(f"기업 관계도 신규 공시 후보 — 원장 확인일 {checked_on} · 조회 {window_from}~{today}")
        print(f"  SEC: {sources['sec']['status']} · DART: {sources['dart']['status']}")
        if sources["dart"].get("note"):
            print(f"  ! {sources['dart']['note']}")
        if not candidates:
            print("  관계 신호가 잡힌 신규 공시 없음.")
        for c in report["candidates"]:
            tag = c["relation_type"] or "-"
            done = " (원장에 이미 있음)" if c["already_in_ledger"] else ""
            parties = f" ↔ {','.join(c['counterparties'])}" if c.get("counterparties") else ""
            print(f"  · [{tag}] {c['company']}{parties} {c['form']} {c['filed']} — {c['matched_keyword']}{done}")
            print(f"      {c['doc_url']}")
            if c.get("quote"):
                print(f"      “{c['quote'][:160]}”")
        print(f"  후보 {report['counts']['candidates']}건 / 신호 없음 {report['counts']['no_signal']}건")
        if args.out:
            print(f"  저장: {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
