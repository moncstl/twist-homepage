#!/usr/bin/env python3
"""빌드 산출물 UI 검증 — 지수 드릴다운·기술분석 토글·위험/수급 시계열 패널·연결관계 카드.

사용:
    python3 tools/test_ui_pass.py --root dist/private --shots /workspace/qa-index-flow/private
    python3 tools/test_ui_pass.py --root dist/public  --shots /workspace/qa-index-flow/public
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import socketserver
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve(root: Path):
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(root)))
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--root", default="dist/private")
    ap.add_argument("--shots", default="/workspace/qa-index-flow/private")
    args = ap.parse_args()
    root = Path(args.root).resolve()
    shots = Path(args.shots)
    shots.mkdir(parents=True, exist_ok=True)
    public = root.name == "public"
    httpd, port = serve(root)
    base = f"http://127.0.0.1:{port}"
    out = {"root": str(root), "public": public, "checks": [], "shots": []}

    def check(name, ok, detail=""):
        out["checks"].append({"name": name, "ok": bool(ok), "detail": str(detail)[:300]})

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--no-sandbox"])
            for width, height in ((1440, 900), (390, 844)):
                ctx = browser.new_context(viewport={"width": width, "height": height})
                page = ctx.new_page()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

                # ── 지수 상세
                page.goto(f"{base}/market-detail.html#detail/index/KOSPI", wait_until="domcontentloaded")
                page.wait_for_timeout(2200)
                state = page.locator("[data-chart]").first.get_attribute("data-price-state")
                meta = page.locator("[data-chart] .candle-meta").first.inner_text()
                expect_state = "official-price-unavailable" if public else "available"
                check(f"index chart {width}", state == expect_state, state + " / " + meta)
                if not public:
                    for key in ("breadth", "f", "i", "p"):
                        page.locator(f"[data-idx-drill='{key}']").first.click()
                        page.wait_for_timeout(500)
                        rows = page.evaluate("() => document.querySelectorAll('[data-idx-panel] .d-idx-table tbody tr').length")
                        check(f"index drill {key} {width}", rows == 7, f"{rows} rows")
                    page.screenshot(path=str(shots / f"index-drill-{width}.png"))
                    # 기술분석 오버레이 토글
                    page.evaluate("() => document.querySelector('[data-idx-panel] [data-idx-close]')?.click()")
                    page.wait_for_timeout(200)
                # ── 기술분석 오버레이 (지수·종목 공통)
                page.goto(f"{base}/market-detail.html#detail/stock/005930", wait_until="domcontentloaded")
                page.wait_for_timeout(2000)
                tech = page.locator("[data-chart] details.tech-controls").first
                was_open = tech.get_attribute("open") is not None
                tech.locator("summary").click()
                page.wait_for_timeout(400)
                now_open = tech.get_attribute("open") is not None
                check(f"tech overlay toggle {width}", now_open != was_open, f"{was_open}->{now_open}")
                overlays = page.evaluate("() => document.querySelectorAll('[data-chart] .candle-plot .tech-line').length")
                check(f"tech overlay draws {width}", overlays > 0, f"{overlays} lines")
                page.screenshot(path=str(shots / f"stock-tech-{width}.png"))
                overflow = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
                check(f"no h-overflow stock {width}", overflow <= 1, f"{overflow}px")
                errors_stock = list(errors)
                errors.clear()

                if not public:
                    # ── 데스크: 위험 지표 · 수급 행 → 시계열 패널
                    page.goto(f"{base}/market-detail.html#view/home", wait_until="domcontentloaded")
                    page.wait_for_timeout(2200)
                    risk_actions = page.locator(".td-row-act:visible")
                    check(f"risk rows clickable {width}", risk_actions.count() >= 4, f"{risk_actions.count()} rows")
                    if risk_actions.count():
                        risk_actions.first.click(force=True)
                        page.wait_for_timeout(700)
                        rows = page.evaluate("() => document.querySelectorAll('.ind-table tbody tr').length")
                        has_trend = page.locator(".ind-trend").count()
                        check(f"risk panel series {width}", rows >= 7 and has_trend > 0, f"{rows} rows, trend {has_trend}")
                        page.screenshot(path=str(shots / f"risk-panel-{width}.png"))
                        page.evaluate("() => document.querySelector('.ind-close')?.click()")
                        page.wait_for_timeout(200)
                    flow_rows = page.locator(".td-flow-act:visible")
                    check(f"flow rows clickable {width}", flow_rows.count() >= 5, f"{flow_rows.count()} rows")
                    stats = page.evaluate("() => [...document.querySelectorAll('.td-flow-stats')].map(x => x.textContent.trim()).filter(Boolean)")
                    check(f"flow stats filled {width}", any("20일 평균" in s and "—" not in s.split("·")[1] for s in stats) if stats else False, stats[:2])
                    if flow_rows.count():
                        flow_rows.nth(min(2, flow_rows.count()-1)).click(force=True)
                        page.wait_for_timeout(700)
                        frows = page.evaluate("() => document.querySelectorAll('.ind-table tbody tr').length")
                        check(f"flow panel series {width}", frows >= 7, f"{frows} rows")
                        page.screenshot(path=str(shots / f"flow-panel-{width}.png"))
                        page.evaluate("() => document.querySelector('.ind-close')?.click()")
                        page.wait_for_timeout(200)
                    # ── 연결 관계 카드
                    page.goto(f"{base}/market-detail.html#metric/CAT", wait_until="domcontentloaded")
                    page.wait_for_timeout(2200)
                    groups = page.locator(".relation-groups .relation-group").count()
                    width_pct = page.evaluate("""() => {
                        const g = document.querySelector('.relation-groups .relation-group');
                        const wrap = document.querySelector('.relation-groups');
                        if (!g || !wrap) return null;
                        return Math.round(g.getBoundingClientRect().width / wrap.getBoundingClientRect().width * 100);
                    }""")
                    check(f"relations single group full width {width}", groups == 0 or width_pct is None or width_pct > 90, f"groups={groups} width={width_pct}%")
                    keep = page.evaluate("() => getComputedStyle(document.querySelector('.relation-hub') || document.body).wordBreak")
                    check(f"relations keep-all {width}", keep in ("keep-all", ""), keep)
                    page.screenshot(path=str(shots / f"relations-{width}.png"))
                    ov = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
                    check(f"no h-overflow relations {width}", ov <= 1, f"{ov}px")
                # ── 공개/개인 지수 상세 문구
                page.goto(f"{base}/market-detail.html#detail/index/KOSDAQ", wait_until="domcontentloaded")
                page.wait_for_timeout(1800)
                body = page.inner_text("body")
                if public:
                    check(f"public build message {width}", "공개 가격 원본" in body)
                else:
                    check(f"private build no public message {width}", "공개 가격 원본" not in body)
                ov2 = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
                check(f"no h-overflow index {width}", ov2 <= 1, f"{ov2}px")

                # ── 경제 일정 미래 표기(공개 데스크)
                page.goto(f"{base}/market-summary.html#view/home", wait_until="domcontentloaded")
                page.wait_for_timeout(2400)
                rels = page.evaluate("""() => [...document.querySelectorAll('.td-panel.td-05 .td-row .td-meta, .td-panel.td-05 .td-row')].map(x=>x.textContent.replace(/\\s+/g,' ')).filter(t=>/D-|지난 일정/.test(t)).slice(0,8)""")
                check(f"event rel labels {width}", not any("D-" in r and "지난 일정" in r for r in rels), rels[:3])
                page.screenshot(path=str(shots / f"public-home-{width}.png"))
                out["shots"].extend([f"index-drill-{width}.png", f"stock-tech-{width}.png"])
                if not public:
                    out["shots"].extend([f"risk-panel-{width}.png", f"flow-panel-{width}.png", f"relations-{width}.png"])
                check(f"console errors {width}", not errors and not errors_stock, (errors + errors_stock)[:3])
                ctx.close()
            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()

    (shots / "ui-pass.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    fails = [c for c in out["checks"] if not c["ok"]]
    for c in out["checks"]:
        print(("  ✓ " if c["ok"] else "  ✗ ") + c["name"] + (" — " + c["detail"] if c["detail"] else ""))
    print(f"\n통과 {len(out['checks']) - len(fails)} · 실패 {len(fails)}")
    return 1 if fails else 0


if __name__ == "__main__":
    raise SystemExit(main())
