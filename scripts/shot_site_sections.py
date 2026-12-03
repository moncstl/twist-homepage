#!/usr/bin/env python3
"""새 섹션만 골라 스크린샷 — 30초 가이드 · 글로벌 연결 · 수급 역행 · 타임라인(펼침).

`build_public_site.py`가 만든 `work/public_site_preview/index.html`을 Chromium으로 열어
섹션별 PNG를 남긴다(배포·업로드 없음, 읽기만). 육안 검수용.

실행: python3 shot_site_sections.py
결과: public_site_preview/sec_*.png · m_*.png
"""

import os
from pathlib import Path

_LOCAL_LIBS = "/workspace/.local/chromium-libs/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_LOCAL_LIBS):
    os.environ["LD_LIBRARY_PATH"] = _LOCAL_LIBS + ":" + os.environ.get("LD_LIBRARY_PATH", "")

from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parent / "public_site_preview"
URL = (OUT / "index.html").as_uri()


def shoot(page, selector, name, pad=8):
    el = page.query_selector(selector)
    if not el:
        print(f"! {selector} 없음")
        return
    el.scroll_into_view_if_needed()
    page.wait_for_timeout(320)
    el.screenshot(path=str(OUT / f"{name}.png"))
    print(f"{name}.png 저장")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        pc = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        pc.goto(URL, wait_until="load")
        pc.wait_for_timeout(600)
        pc.evaluate("document.documentElement.setAttribute('data-theme','dark')")
        shoot(pc, "#guide", "sec_guide30")
        shoot(pc, "#global", "sec_global")
        shoot(pc, "#global-link", "sec_glink")
        shoot(pc, "#flow", "sec_flow")

        # TOP5 카드 1번의 타임라인을 펼친 상태
        pc.evaluate("document.querySelector('.tl-fold').open = true")
        pc.wait_for_timeout(300)
        shoot(pc, "#picks .pick", "sec_timeline", pad=0)

        # 가이드 하나를 펼친 화면
        pc.evaluate("document.getElementById('g-flow').open = true")
        pc.wait_for_timeout(250)
        shoot(pc, "#g-flow", "sec_guide_open")
        pc.close()

        mb = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                        is_mobile=True, has_touch=True)
        mb.goto(URL, wait_until="load")
        mb.wait_for_timeout(600)
        mb.evaluate("document.documentElement.setAttribute('data-theme','dark')")
        shoot(mb, "#guide", "m_guide30")
        shoot(mb, "#global-link", "m_glink")
        shoot(mb, "#flow", "m_flow")
        mb.evaluate("document.querySelector('.tl-fold').open = true")
        mb.wait_for_timeout(250)
        shoot(mb, "#picks .pick", "m_timeline", pad=0)
        mb.close()
        b.close()


if __name__ == "__main__":
    main()
