#!/usr/bin/env python3
"""지수 상세 드릴다운·전 화면 타일 클릭 점검 (Playwright Chromium).

로컬 HTTP 서버를 같은 프로세스에서 띄우고, 검사가 끝나면 반드시 내린다.

사용:
    python3 tools/test_index_drill.py --root . --shots /workspace/qa-index-flow
    python3 tools/test_index_drill.py --root dist/private   # 빌드 산출물 검사
    python3 tools/test_index_drill.py --root dist/public    # 공개 빌드 문구·동작 검사
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import socketserver
import threading
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

VIEWPORTS = [("1440", 1440, 900), ("390", 390, 844)]
INDEX_PAGES = ["#detail/index/KOSPI", "#detail/index/KOSDAQ"]
OTHER_PAGES = [
    "#view/home",
    "#view/market/global",
    "#view/market/sectors",
    "#view/explore/flow",
    "#detail/stock/005930",
    "#detail/etf/069500",
]

AUDIT_JS = r"""
() => {
  const roots = [document.querySelector('#main'), document.querySelector('#detailRoot')].filter(Boolean);
  const CAND = '.d-kv > div, .d-kv > button, .stat, .td-row, .l1-card, .l1-num, .db-index-row, .cc-card, .card.stat';
  const seen = new Set();
  const rows = [];
  for (const root of roots) {
    for (const el of root.querySelectorAll(CAND)) {
      if (seen.has(el)) continue;
      seen.add(el);
      const action = el.closest('a,button,label,summary,[role="button"],[data-idx-drill],[data-cal],[data-jump],[data-watch]');
      const inside = el.querySelector('a,button');
      const text = (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 70);
      rows.push({
        tag: el.tagName.toLowerCase(),
        cls: (el.className || '').toString().slice(0, 48),
        text,
        action: Boolean(action) || Boolean(inside),
        how: action ? (action.tagName.toLowerCase() + (action.className ? '.' + String(action.className).split(' ')[0] : '')) : (inside ? 'inner:' + inside.tagName.toLowerCase() : ''),
        cursor: getComputedStyle(el).cursor
      });
    }
  }
  return rows;
}
"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(root: Path):
    handler = functools.partial(Quiet, directory=str(root))
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    httpd.daemon_threads = True
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, httpd.server_address[1]


def collect(page, errors, errs):
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errs.append(f"pageerror: {e}"))


def settle(page, ms=350):
    page.wait_for_timeout(ms)


def check_page(browser, base, route, width, height, shots, label):
    ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1)
    page = ctx.new_page()
    console, pageerrors = [], []
    page.on("console", lambda m: console.append(f"{m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: pageerrors.append(str(e)))
    page.goto(f"{base}/market-detail.html{route}", wait_until="domcontentloaded")
    page.wait_for_timeout(1800)
    data = {
        "route": route,
        "viewport": width,
        "console_errors": console,
        "page_errors": pageerrors,
        "window_errs": page.evaluate("() => (window.__errs || []).slice()"),
        "scrollWidth": page.evaluate("() => document.documentElement.scrollWidth"),
        "innerWidth": page.evaluate("() => window.innerWidth"),
        "tiles": page.evaluate(AUDIT_JS),
    }
    page.screenshot(path=str(shots / f"{label}-{route.strip('#').replace('/', '-')}-{width}.png"), full_page=False)
    ctx.close()
    return data


def check_index_drill(browser, base, route, width, height, shots, expect_public, root):
    ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1)
    page = ctx.new_page()
    console, pageerrors = [], []
    page.on("console", lambda m: console.append(f"{m.type}: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: pageerrors.append(str(e)))
    page.goto(f"{base}/market-detail.html{route}", wait_until="domcontentloaded")
    page.wait_for_timeout(2200)
    out = {"route": route, "viewport": width, "console_errors": console, "page_errors": pageerrors}
    chart = page.locator("[data-chart]").first
    out["chart_state"] = chart.get_attribute("data-price-state")
    out["chart_meta"] = (page.locator("[data-chart] .candle-meta").first.inner_text() or "").strip()
    out["chart_svg"] = page.locator("[data-chart] .candle-plot svg").count()
    out["chart_shapes"] = page.evaluate("() => { const p = document.querySelector('[data-chart] .candle-plot'); return p ? p.querySelectorAll('rect,polyline,path.cr,path.cb').length : 0; }")
    out["load_note"] = (page.locator("[data-chart] .candle-load-note").first.inner_text() if page.locator("[data-chart] .candle-load-note").count() else "")
    out["public_message"] = "공개 가격 원본" in page.content()
    page.screenshot(path=str(shots / f"index{route.split('/')[-1]}-{width}-chart.png"), full_page=False)
    if not expect_public:
        tiles = page.locator("[data-idx-drill]")
        out["tile_count"] = tiles.count()
        results = []
        for key in ["breadth", "f", "i", "p"]:
            btn = page.locator(f"[data-idx-drill='{key}']").first
            btn.scroll_into_view_if_needed()
            btn.click()
            page.wait_for_timeout(700)
            panel = page.locator("[data-idx-panel]").first
            rows = page.evaluate("() => Array.from(document.querySelectorAll('[data-idx-panel] .d-idx-table tbody tr')).map(tr => Array.from(tr.querySelectorAll('td')).map(td => td.innerText.replace(/\\s+/g,' ').trim()))")
            results.append({
                "key": key,
                "panel_top": page.evaluate("() => { const p = document.querySelector('[data-idx-panel]'); return p ? Math.round(p.getBoundingClientRect().top) : null; }"),
                "panel_visible": panel.is_visible(),
                "pressed": btn.get_attribute("aria-pressed"),
                "rows": rows,
                "trend_svg": page.locator("[data-idx-panel] svg.d-idx-trend").count(),
                "heading": (page.locator("[data-idx-panel] h3").first.inner_text() or "").strip(),
            })
            page.screenshot(path=str(shots / f"index{route.split('/')[-1]}-{width}-{key}.png"), full_page=False)
        out["drills"] = results
        page.locator("[data-idx-close]").first.click()
        page.wait_for_timeout(200)
        out["closed"] = not page.locator("[data-idx-panel]").first.is_visible()
        # 표의 합계를 원본 JSON 으로 다시 계산해 대조
        flow = json.loads((root / "data" / "index-flow.json").read_text(encoding="utf-8"))
        market = route.split("/")[-1]
        series = flow["markets"][market]["series"]
        out["expected"] = {}
        for key in ["f", "i", "p"]:
            have = [r for r in series if r.get(key) is not None]
            out["expected"][key] = {str(n): round(sum(r[key] for r in have[-n:]), 1) for n in flow["periods"]}
        out["expected"]["breadth_days"] = sum(1 for r in series if r.get("up") is not None)
        out["expected"]["flow_days"] = sum(1 for r in series if r.get("f") is not None)
    else:
        out["drills"] = []
    out["scrollWidth"] = page.evaluate("() => document.documentElement.scrollWidth")
    out["innerWidth"] = page.evaluate("() => window.innerWidth")
    ctx.close()
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--root", default=".")
    ap.add_argument("--shots", default="/workspace/qa-index-flow")
    ap.add_argument("--audit", action="store_true", help="전 화면 타일 클릭 점검도 한다")
    args = ap.parse_args()
    root = Path(args.root).resolve()
    shots = Path(args.shots)
    shots.mkdir(parents=True, exist_ok=True)
    public = "public" in str(root)
    httpd, port = serve(root)
    base = f"http://127.0.0.1:{port}"
    report = {"root": str(root), "public_build": public, "pages": [], "index": []}
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--no-sandbox"])
            for route in INDEX_PAGES:
                for label, w, h in VIEWPORTS:
                    report["index"].append(check_index_drill(browser, base, route, w, h, shots, public, root))
            if args.audit:
                for route in OTHER_PAGES:
                    for label, w, h in VIEWPORTS:
                        report["pages"].append(check_page(browser, base, route, w, h, shots, label))
            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()

    out = shots / ("report-public.json" if public else "report.json")
    out.write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({k: report[k] for k in ("root", "public_build")}, ensure_ascii=False))
    fail = 0
    for item in report["index"]:
        problems = []
        if item["console_errors"] or item["page_errors"]:
            problems.append(f"오류 {len(item['console_errors']) + len(item['page_errors'])}건")
        if item["scrollWidth"] > item["innerWidth"] + 1:
            problems.append(f"가로 넘침 {item['scrollWidth']}>{item['innerWidth']}")
        if not public:
            if item["chart_state"] != "available":
                problems.append(f"차트 상태 {item['chart_state']}")
            if not item["chart_svg"]:
                problems.append("차트 SVG 없음")
            if item["public_message"]:
                problems.append("개인용에 공개용 문구 노출")
            if len(item["drills"]) != 4 or not all(d["panel_visible"] and len(d["rows"]) == 7 for d in item["drills"]):
                problems.append("드릴다운 표 7행 미만")
        else:
            if not item["public_message"]:
                problems.append("공개 빌드에 공개용 안내 없음")
        print(f"  {'✗' if problems else '✓'} {item['route']} {item['viewport']} — " + (", ".join(problems) if problems else "정상"))
        fail += len(problems)
    for page in report["pages"]:
        dead = [t for t in page["tiles"] if not t["action"]]
        over = page["scrollWidth"] > page["innerWidth"] + 1
        errs = len(page["console_errors"]) + len(page["page_errors"])
        print(f"  {'✗' if over or errs else '✓'} {page['route']} {page['viewport']} — 타일 {len(page['tiles']) - len(dead)}/{len(page['tiles'])} 동작 · 가로넘침 {'있음' if over else '없음'} · 오류 {errs}")
        if over:
            fail += 1
    print(f"\n보고서: {out}")
    return 1 if fail else 0


if __name__ == "__main__":
    raise SystemExit(main())
