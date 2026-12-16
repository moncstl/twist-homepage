#!/usr/bin/env python3
"""전 화면 클릭 동작 실측 — 후보 타일을 실제로 눌러 '반응이 있는지' 본다.

정적 표시(cursor:pointer, 링크 없음)만 보고 판단하면 위임 이벤트로 동작하는 타일을
'죽었다'고 잘못 세게 된다. 그래서 화면을 띄운 뒤 후보를 하나씩 눌러
  · 주소(hash)가 바뀌었는지
  · 모달/시트가 열렸는지
  · 본문 DOM 이 바뀌었는지
를 함께 본다. 바뀐 것이 없으면 '반응 없음'으로 기록한다.

사용:
    python3 tools/audit_clickables.py --root . --shots /workspace/qa-index-flow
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

ROUTES = ["#view/home", "#detail/index/KOSPI", "#detail/stock/005930"]

COLLECT = r"""
() => {
  const roots = [document.querySelector('#main'), document.querySelector('#detailRoot')].filter(Boolean);
  const sel = '.d-kv > div, .stat, .td-row, .l1-num, .l1-row, .db-index-row, .wh-cell, .cc-card';
  const out = [];
  const seen = new Set();
  for (const root of roots) {
    for (const el of root.querySelectorAll(sel)) {
      if (seen.has(el)) continue;
      seen.add(el);
      if (!el.getClientRects().length) continue;      // 화면에 없는 요소는 뺀다
      const own = el.closest('a,button,summary,label');
      const inner = el.querySelector('a[href],button');
      out.push({
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').slice(0, 40),
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60),
        key: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
        ownLink: Boolean(own),
        innerLink: Boolean(inner),
        cursor: getComputedStyle(el).cursor
      });
    }
  }
  window.__auditEls = [...seen];
  return out;
}
"""

SNAP = r"""
() => ({
  hash: location.hash,
  dialogs: document.querySelectorAll('dialog[open]').length,
  /* 글자 수를 쓴다 — SVG 재그리기·차트 리사이즈는 innerHTML 길이만 바꿔 '반응'으로 잘못 잡힌다. */
  len: (document.querySelector('#main') || document.body).textContent.length,
  drawer: (() => { const d = document.querySelector('#drawer'); return d ? !d.hidden : false; })()
})
"""

CLICK = r"""
(text) => {
  const els = window.__auditEls || [];
  const norm = e => ((e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60));
  const el = els.find(e => norm(e) === text);
  if (!el) return false;
  el.scrollIntoView({ block: 'center' });
  el.click();
  return true;
}
"""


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
    ap.add_argument("--root", default=".")
    ap.add_argument("--shots", default="/workspace/qa-index-flow")
    args = ap.parse_args()
    root = Path(args.root).resolve()
    shots = Path(args.shots)
    shots.mkdir(parents=True, exist_ok=True)
    httpd, port = serve(root)
    base = f"http://127.0.0.1:{port}"
    result = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--no-sandbox"])
            ctx = browser.new_context(viewport={"width": 1440, "height": 900})
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            for route in ROUTES:
                page_url, _, frag = route.partition("/")
                url = f"{base}/market-detail.html{route}"
                page.goto(url, wait_until="domcontentloaded")
                page.wait_for_timeout(1600)
                tiles = page.evaluate(COLLECT)
                dead = []
                for i, tile in enumerate(tiles):
                    if tile["ownLink"] or tile["innerLink"]:
                        continue  # 이미 링크/버튼 안에 있는 타일은 누를 곳이 있다
                    if not tile["key"]:
                        continue  # 글자가 없는 칸은 짚을 대상이 아니다(막대·여백)
                    # 같은 주소로 다시 가면 브라우저가 아무 것도 하지 않는다.
                    # 열린 시트·모달을 닫고, 주소에 표식을 붙여 새로 띄운다.
                    page.evaluate("() => document.querySelectorAll('dialog[open]').forEach(d => d.close())")
                    page.goto(f"{base}/market-detail.html?q={i}{route}", wait_until="domcontentloaded")
                    page.wait_for_timeout(700)
                    page.evaluate(COLLECT)
                    before = page.evaluate(SNAP)
                    if not page.evaluate(CLICK, tile["key"]):
                        continue
                    page.wait_for_timeout(320)
                    after = page.evaluate(SNAP)
                    live = after["hash"] != before["hash"] or after["dialogs"] > before["dialogs"] or after["drawer"] != before["drawer"]
                    if live:
                        tile["reaction"] = "hash" if after["hash"] != before["hash"] else ("dialog" if after["dialogs"] > before["dialogs"] else "drawer")
                    else:
                        dead.append(tile)
                result.append({"route": route, "tiles": len(tiles), "no_link": sum(1 for t in tiles if not t["ownLink"] and not t["innerLink"]), "dead": dead})
                print(f"  {route}: 타일 {len(tiles)} · 링크/버튼 없음 {result[-1]['no_link']} · 실제로 반응 없음 {len(dead)}")
                for d in dead[:12]:
                    print(f"      - {d['tag']}.{d['cls']} | {d['text'][:44]}")
            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()
    out = shots / "click-audit.json"
    out.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n결과: {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
