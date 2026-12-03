#!/usr/bin/env python3
"""생성된 엔티티 주소·위임 배선·차트 자산을 검사한다."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re

from audit_site_views import ViewDocument
from build_public_site import ENTITY_TYPES, OUT

VENDOR = "lightweight-charts.standalone.production.js"
VENDOR_SHA256 = "bcdca2a528db7c9b386918c99c544bde3eda3f0204ec2d23a64411d4cb4686c9"


def result(name, ok, detail):
    """검사 상태·이름·근거를 기계와 사람이 같은 값으로 읽는다."""
    return {"state": "SKIP" if ok is None else "PASS" if ok else "FAIL", "name": name, "detail": detail}


def audit_actions(page, js):
    """정적 엔티티 링크의 주소 규약과 위임 서명을 확인한다."""
    counts = Counter()
    bad = 0
    for tag, attrs in ViewDocument(page).nodes:
        entity = attrs.get("data-entity")
        link = attrs.get("href") or ""
        if entity is None and not link.startswith("#e/"):
            continue
        kind, _, code = (entity or "").partition(":")
        counts[kind or "missing"] += 1
        pattern = ENTITY_TYPES.get(kind)
        if (tag != "a" or not pattern or not re.fullmatch(pattern, code)
                or link not in {f"#e/{kind}/{code}", f"#detail/{kind}/{code}"}):
            bad += 1
    return [
        result("13 엔티티 주소", bad == 0, {"types": dict(counts), "invalid": bad}),
        result("14 드로어 위임 서명", all(key in js for key in
               ("window.SiteCore", "[data-entity]", "bus.onEntitySelect", "var selected = h.match")),
               "정적 서명"),
    ]


def audit_vendor(path):
    """파일이 있으면 고정된 배포본 바이트와 비교한다."""
    if not path.is_file():
        return result("15 차트 자산", None, "chart: unavailable")
    payload = path.read_bytes()
    ok = len(payload) == 180427 and hashlib.sha256(payload).hexdigest() == VENDOR_SHA256
    return result("15 차트 자산", ok, f"{len(payload)} bytes")


def audit_locale(page):
    """영어 산출물의 헤더·메뉴·탭·드로어 헤더에서 한글 잔존을 센다."""
    if not re.search(r'<html lang="en"', page):
        return result("17 영어 크롬", None, "영어 산출물에서는 실행")
    segments = re.findall(
        r'<header class="topbar".*?</header>|<aside class="sidenav".*?</aside>|'
        r'<nav class="tabbar".*?</nav>|<div class="drawer-head".*?<div class="drawer-body"', page, re.S)
    count = sum(len(re.findall(r"[가-힣]+", segment)) for segment in segments)
    return result("17 영어 크롬", len(segments) == 4 and count == 0,
                  {"chrome_sections": len(segments), "korean_runs": count})


def audit_portfolio(js):
    """등록·저장 코드에서 전송 API와 별도 저장소를 정적으로 대조한다."""
    start = js.find("var pfDialog =")
    end = js.find("/* ── 6) 사용자 도구", start)
    if start < 0 or end < 0:
        return result("16 포트폴리오 저장·전송", False, "포트폴리오 코드 없음")
    scope = js[start:end]
    network = re.search(r"\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\b", scope)
    storage = re.findall(r"localStorage\.(?:getItem|setItem|removeItem)\(([^,)]+)", scope)
    valid = storage == ["pfKey", "pfKey", "pfKey"] and "'mr:pf'" in scope and not network
    return result("16 포트폴리오 저장·전송", valid, "정적 검사, 브라우저 요청 미측정")


def main():
    """산출물·자체검사·vendor 단독 검사를 실행한다."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir", type=Path, default=OUT)
    parser.add_argument("--test", action="store_true")
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--vendor", action="store_true")
    args = parser.parse_args()
    if args.test:
        good = '<a data-entity="theme:12" href="#e/theme/12">Theme</a>'
        js = "window.SiteCore [data-entity] bus.onEntitySelect var selected = h.match"
        rows = audit_actions(good, js)
        bad = audit_actions(good.replace("theme/12", "theme/13"), js)[0]
        rows.append(result("자체검사 잘못된 엔티티 주소", bad["state"] == "FAIL", bad["detail"]))
    elif args.vendor:
        rows = [audit_vendor(Path(__file__).resolve().parents[1] / "assets" / "vendor" / VENDOR)]
    else:
        try:
            page = (args.dir / "index.html").read_text(encoding="utf-8")
            js = (args.dir / "app.js").read_text(encoding="utf-8")
        except OSError:
            rows = [result("산출물", False, "index.html 또는 app.js 없음")]
        else:
            rows = audit_actions(page, js)
            rows.extend([
                audit_vendor(args.dir / "assets" / "vendor" / VENDOR),
                result("엔티티 왕복·오버레이 렌더", None, "정적 검사만 실행"),
                audit_portfolio(js),
                result("포트폴리오 종합 평가·브라우저 요청", None, "종합 점수 미구현, 브라우저 요청 미측정"),
                audit_locale(page),
            ])
    if args.json:
        print(json.dumps(rows, ensure_ascii=False))
    else:
        for row in rows:
            print(f'[{row["state"]}] {row["name"]} — {row["detail"]}')
    return 3 if any(row["state"] == "FAIL" for row in rows) else 0


if __name__ == "__main__":
    raise SystemExit(main())
