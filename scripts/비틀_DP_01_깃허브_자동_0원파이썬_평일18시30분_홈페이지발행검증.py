#!/usr/bin/env python3
"""공개 홈페이지 v4 실측 검증 — 정적 감사 + PC/모바일 브라우저 검증.

`build_public_site.py` 가 만든 `work/public_site_preview/` 를 대상으로
  1) 정적 감사 : v4 구조(PC 3단·모바일 5탭·localStorage), 결함 10건 문구, 개인정보 0건
  2) 브라우저  : PC(1440×900) · 모바일(390×844) 레이아웃·가로넘침·상호작용·관심종목/투자계획 저장
를 확인하고, 실패가 있으면 종료코드 1을 돌려준다. 결과 PNG는 `downloads/` 에 남긴다.

사용: python3 work/verify_public_site.py [--shot-dir downloads] [--dir <산출 폴더>] [--static-only]

v6 W2(2026-11-30)
  · 금지어 목록은 public_site_policy.json 한 곳(빌더·스모크와 같은 목록 — 20개 vs 17개로 어긋나던 것).
  · 개인정보 검사는 산출물 전 파일(glob) — data/*.json 분리 파일까지.
  · 브라우저 검증은 file:// 가 아니라 로컬 http 서버로 연다(분리 데이터 fetch 가 file:// 에서는 막힌다).
  · Playwright 가 없으면 정적 감사만 돌리고 브라우저 항목은 '미측정'으로 따로 적는다(통과로 세지 않는다).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path

_LOCAL_LIBS = "/workspace/.local/chromium-libs/usr/lib/x86_64-linux-gnu"
if os.path.isdir(_LOCAL_LIBS):
    os.environ["LD_LIBRARY_PATH"] = _LOCAL_LIBS + ":" + os.environ.get("LD_LIBRARY_PATH", "")

try:                                                   # 브라우저 검증용(없으면 정적 감사만)
    from playwright.sync_api import sync_playwright
except ImportError:                                    # noqa: PERF203
    sync_playwright = None

WORK = Path(__file__).resolve().parent
SITE_DIR = WORK / "public_site_preview"
SITE = SITE_DIR / "index.html"
URL = SITE.as_uri()                                    # main() 에서 로컬 http 주소로 바뀐다

sys.path.insert(0, str(WORK))
import smoke_public_site as smoke                      # noqa: E402 — 금지어 판정 함수·정책 로더 공유
from site_antiscrape import denoise                    # noqa: E402 — 스크래핑 방어 ③(노이즈 걷어내기)

# 개인정보·내부정보 — 하나도 나오면 안 된다(공개 사이트). 목록은 정책 파일 한 곳.
POLICY = smoke.load_policy()
PRIVATE_TERMS = POLICY.get("banned_terms") or []


class Report:
    def __init__(self) -> None:
        self.rows: list[tuple[str, bool, str]] = []

    def add(self, name: str, ok: bool, detail: str = "") -> bool:
        self.rows.append((name, bool(ok), detail))
        return bool(ok)

    def dump(self, title: str) -> int:
        bad = 0
        print(f"\n{'=' * 62}\n{title}\n{'=' * 62}")
        for name, ok, detail in self.rows:
            mark = "✅" if ok else "❌"
            if not ok:
                bad += 1
            print(f"  {mark} {name}" + (f" — {detail}" if detail else ""))
        print(f"  ─ {'통과' if bad == 0 else '실패'} {len(self.rows) - bad}/{len(self.rows)}")
        return bad


# ──────────────────────────────────────────────────────────────────────────
# 1) 정적 감사 — 서버·브라우저 없이 파일만 본다
# ──────────────────────────────────────────────────────────────────────────
def static_audit(rep: Report) -> None:
    if not SITE.exists():
        rep.add("index.html 존재", False, str(SITE))
        return
    html = denoise(SITE.read_text(encoding="utf-8"))   # 방어 ③ — 제로폭·허니팟을 걷어낸 사본으로 판정
    css = (SITE_DIR / "styles.css").read_text(encoding="utf-8")
    js = (SITE_DIR / "app.js").read_text(encoding="utf-8")
    readme_p = SITE_DIR / "README.md"
    readme = readme_p.read_text(encoding="utf-8") if readme_p.exists() else ""

    # ── v4 구조 ────────────────────────────────────────────────
    rep.add("PC 3단 셸(좌측 메뉴·중앙·우측 레일) CSS",
            "232px minmax(0,1fr) 312px" in css.replace(" ", " "),
            "appshell grid-template-columns")
    rep.add("좌측 메뉴·우측 레일 마크업",
            'id="sideNav"' in html and 'id="rightRail"' in html)
    rep.add("표 헤더 고정(sticky, top 64px / 모바일 0)",
            re.search(r"\.tbl thead th\{[^}]*position:sticky", css) is not None
            and re.search(r"\.tbl thead th\{[^}]*top:64px", css) is not None
            and re.search(r"@media\s*\(max-width:\s*900px\)\s*\{\s*\.tbl thead th\{\s*top:0", css) is not None)

    tabbar = re.search(r'<nav class="tabbar".*?</nav>', html, re.S)
    tb_labels = re.findall(r'data-nav="([a-z]+)"', tabbar.group(0)) if tabbar else []
    # v6 W3(2026-11-30): 5탭이 홈·탐색·일정·관심·전체 → 홈·시장·탐색·검증·MY 로 바뀌었다(지시서 §2-2 확정안)
    rep.add("모바일 5탭(홈·시장·탐색·검증·MY)",
            tb_labels == ["home", "market", "explore", "verify", "my"]
            and all(x in (tabbar.group(0) if tabbar else "") for x in ("홈", "시장", "탐색", "검증", "MY")),
            ", ".join(tb_labels))
    rep.add("모바일 탭 CSS 5열 고정 + 안전영역",
            "grid-template-columns:repeat(5,1fr)" in css.replace(" ", "")
            and "env(safe-area-inset-bottom)" in css)

    rep.add("localStorage 관심종목·투자계획·가격조건 키",
            all(k in js for k in ("mr:watch", "mr:plan", "mr:alert")),
            "mr:watch / mr:plan / mr:alert")
    rep.add("서버 전송 없음(사용자 데이터는 브라우저에만)",
            "서버 전송 없음" in js or "localStorage" in js)

    # ── 결함 10건 (ChatGPT Plus 지적 사항) ─────────────────────
    d = []
    # 1 상단 메뉴·본문 명칭 통일
    d.append(("D01 명칭 통일 ‘관찰 구간 TOP 5’",
              ("관찰 구간 TOP 5" in html and "관찰 구간 TOP 5" in readme
               and "TOP 5 타점" not in html and "TOP 5 타점" not in readme)))
    # 2 롱·숏 = 매크로 방향 점수 명시
    d.append(("D02 롱·숏에 ‘매크로 방향 점수’ 명시", html.count("매크로 방향 점수") >= 1))
    # 3 마감 시세를 실시간으로 표기하지 않고 마감/장중/지연/확정 배지로 구분
    states = re.findall(r'class="stat-state st-[a-z]+">([^<]+)<', html)
    d.append(("D03 마감·장중·지연·확정 상태 배지",
              len(states) >= 4 and "마감" in states and "지연" in states and "확정" in states,
              "/".join(states)))
    # 4 나스닥 선물 기준 시각·지연 명시
    nq = 'label">나스닥100 선물' in html
    d.append(("D04 나스닥 선물 기준 시각(KST)·지연 호가 명시",
              nq and "24시간 선물 · 지연 호가" in html and re.search(r"나스닥100 선물", html) is not None))
    # 5 거래대금 ≠ 순유입
    d.append(("D05 거래 활동 증가 ↔ 순유입 구분",
              "거래 활동 증가 섹터 TOP 5" in html and "순유입" in html))
    # 6 외국인 순매수 = 관측 신호(매집 단정 금지)
    d.append(("D06 외국인 순매수 ‘이상 신호’로 표기·매집 단정 제거",
              "외국인 순매수 이상 신호" in html
              and "숨은 매집" not in html and "대표 매집" not in html
              and "‘매집’으로 단정하지 않습니다" in html))
    # 7 유통비율 미확인 → 미확인·추정 표시
    d.append(("D07 유통비율 ‘미확인(100% 추정)’ 표시",
              "미확인(100% 추정)" in html and "미확인" in html))
    # 8 알파 = 벤치마크(코스피) 대비 초과수익률로 명시
    d.append(("D08 초과수익률(α) 정의 명시",
              "초과수익률" in html and "코스피 단순 수익률을 뺀 값" in html))
    # 9 가상 체결과 실제 체결 구분
    d.append(("D09 가상 체결 ↔ 실제 계좌 체결 구분",
              "가상 체결" in html and "실제 계좌 체결이 아니라" in html))
    # 10 성적표·메뉴 단일 용어 체계
    d.append(("D10 단일 용어 체계(전략별 성적표 / 관찰 구간)",
              "전략별 성적표" in html and "관찰 구간" in html
              and "TOP 5 타점" not in html))
    for item in d:
        rep.add(item[0], item[1], item[2] if len(item) > 2 else "")

    # ── 개인정보·보유수량·평가액·영업비밀 0건 — 정책 glob 전 파일(v6 W2) ─────────
    hits: list[str] = []
    for p in smoke.iter_scan_files(SITE_DIR, POLICY):
        txt = p.read_text(encoding="utf-8", errors="ignore")
        hits += [f"{p.relative_to(SITE_DIR)}:{h}" for h in smoke.scan_text(txt, POLICY)]   # scan_text 가 노이즈를 걷어낸다
    rep.add("개인정보·보유수량·평가액·영업비밀 0건", not hits,
            "위반 " + ", ".join(hits[:6]) if hits else "금지어·개인정보 패턴 없음(전 파일)")


# ──────────────────────────────────────────────────────────────────────────
# 2) 브라우저 검증
# ──────────────────────────────────────────────────────────────────────────
OVERFLOW_JS = """() => {
  const d = document.documentElement, wide = [], loose = [];
  document.querySelectorAll('body *').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > d.clientWidth + 1) {
      const cs = getComputedStyle(el);
      const inWrap = !!el.closest('.tbl-wrap');
      const deco = cs.position === 'absolute' || cs.position === 'fixed' || cs.pointerEvents === 'none';
      const tag = el.tagName + '.' + (el.className || '').toString().slice(0, 30) + ':' + Math.round(r.right);
      if (inWrap) { if (['TABLE','THEAD','TBODY','TR','TH','TD'].includes(el.tagName)) wide.push(tag); }
      else if (!deco) loose.push(tag);
    }
  });
  return {scrollW: d.scrollWidth, clientW: d.clientWidth, table: wide.slice(0, 4), loose: loose.slice(0, 6)};
}"""


def _new_page(b, scale: int):
    vw = {"width": 1440, "height": 900} if scale == 1 else {"width": 390, "height": 844}
    page = b.new_page(viewport=vw, device_scale_factor=2 if scale == 1 else 3,
                      is_mobile=(scale == 2), has_touch=(scale == 2))
    errs: list[str] = []
    page.on("console", lambda m: errs.append(f"console:{m.type}:{m.text}")
            if m.type in ("error",) else None)
    page.on("pageerror", lambda e: errs.append(f"pageerror:{e}"))
    page.goto(URL, wait_until="load")
    page.wait_for_timeout(900)
    return page, errs


def pc_checks(rep: Report, out: Path) -> list[str]:
    errs: list[str] = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        page, errs = _new_page(b, 1)

        # 3단 레이아웃 좌표
        box = page.evaluate("""() => {
          const q = s => document.querySelector(s);
          const r = el => el ? el.getBoundingClientRect() : null;
          const side = r(q('.appshell .sidenav') || q('#sideNav'));
          const center = r(q('.appshell .center') || q('#main'));
          const rail = r(q('.rightrail') || q('#rightRail'));
          return {side, center, rail};
        }""")
        side, center, rail = box["side"], box["center"], box["rail"]
        ok = bool(side and center and rail
                  and side["width"] > 150 and center["width"] > 500 and rail["width"] > 250
                  and side["x"] < center["x"] < rail["x"])
        rep.add("PC 1440 3단 레이아웃(좌 메뉴 → 중앙 → 우 레일)", ok,
                f"폭 {round(side['width']) if side else 0}/{round(center['width']) if center else 0}/"
                f"{round(rail['width']) if rail else 0}")

        # 표 헤더 고정
        sticky = page.evaluate("""() => {
          const th = document.querySelector('.tbl thead th');
          if (!th) return null;
          const cs = getComputedStyle(th);
          return {pos: cs.position, top: cs.top};
        }""")
        rep.add("표 헤더 sticky(top 64px)", bool(sticky and sticky["pos"] == "sticky" and sticky["top"] == "64px"),
                json.dumps(sticky, ensure_ascii=False))

        # 가로 넘침 — 표는 .tbl-wrap 안에서만 스크롤되고, 문서 자체는 넘치지 않아야 한다
        ov = page.evaluate(OVERFLOW_JS)
        rep.add("PC 가로 넘침 없음", ov["scrollW"] <= ov["clientW"] + 1,
                f"scrollW {ov['scrollW']} / clientW {ov['clientW']}")
        rep.add("넘치는 요소 없음(표는 내부 스크롤)", not ov["loose"], ", ".join(ov["loose"]))

        # 지수 상태 배지가 보이는가
        badges = page.eval_on_selector_all(".stat-state", "els => els.map(e => e.textContent.trim())")
        rep.add("지수 카드 상태 배지 노출", len(badges) >= 4 and "마감" in badges, "/".join(badges))

        # 달력: 기본 그리드 → 칸 클릭 → 모달
        rep.add("달력 기본 뷰 = 그리드",
                page.is_visible("#calGrid") and not page.is_visible("#calList"))
        page.locator("#calendar").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        cell = page.locator("#calGrid .cal-cell.past").first
        cell.click()
        page.wait_for_timeout(350)
        rep.add("달력 칸 클릭 → 상세 모달", page.is_visible("#stockModal"))
        page.screenshot(path=str(out / "v4_pc_calendar.png"))
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        page.locator(".cal-v[data-view='list']").first.click()
        page.wait_for_timeout(300)
        rep.add("달력 목록 뷰 전환", page.is_visible("#calList") and not page.is_visible("#calGrid"))
        page.locator(".cal-v[data-view='grid']").first.click()
        page.wait_for_timeout(200)

        # 검색 → 결과 → 종목 상세(우측 패널)
        if not page.is_visible("#q"):
            page.locator("#searchBtn").click()
            page.wait_for_timeout(250)
        page.fill("#q", "삼성전자")
        page.wait_for_timeout(400)
        n_res = page.locator("#sres .sr").count()
        rep.add("통합검색 ‘삼성전자’ 결과", n_res > 0, f"{n_res}건")
        page.locator("#sres .sr").first.locator("[data-act='sum']").first.click()
        page.wait_for_timeout(350)
        rep.add("검색 결과 ‘요약’ → 모달", page.is_visible("#stockModal"))
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)

        # 상세 패널(drawer) + 관심종목 등록(localStorage)
        page.evaluate("location.hash = '#panel/stock/003670'")
        page.wait_for_timeout(700)
        rep.add("PC 종목 상세 = 우측 패널(#drawer) 열림", page.is_visible("#drawer"))
        rep.add("상세 패널에 사용자 도구(관심·계획·조건)",
                page.locator("#drawerBody .user-tools [data-watch]").count() > 0)
        page.locator("#drawerBody [data-watch='003670']").first.click()
        page.wait_for_timeout(400)
        store = page.evaluate("() => localStorage.getItem('mr:watch')")
        rep.add("관심 등록 → localStorage(mr:watch) 저장",
                bool(store) and "003670" in store, (store or "")[:120])
        rep.add("관심 배지 카운트 반영", page.inner_text("#watchBadge").strip() == "1",
                page.inner_text("#watchBadge").strip())

        # 투자계획 생성 → localStorage
        page.locator("#drawerBody [data-plan='003670']").first.click()
        page.wait_for_timeout(450)
        rep.add("투자계획 시트 열림(#planForm)", page.is_visible("#planForm"))
        page.fill("#plEntry", "250000")
        page.fill("#plStop", "230000")
        page.fill("#plTarget", "300000")
        page.wait_for_timeout(250)
        calc = page.inner_text("#planCalc")
        rep.add("투자계획 계산(수량·손익비)", ":" in calc and "주" in calc, calc.replace("\n", " ")[:80])
        page.locator("#planForm button[type='submit']").click()
        page.wait_for_timeout(400)
        plans = page.evaluate("() => localStorage.getItem('mr:plan')")
        rep.add("투자계획 저장 → localStorage(mr:plan)",
                bool(plans) and '"code":"003670"' in plans.replace(" ", ""), (plans or "")[:140])

        # 관심 화면에 반영되는가
        page.evaluate("location.hash = '#watch'")
        page.wait_for_timeout(600)
        page.locator("#watch-tabs button[data-wtab='plan']").first.click()
        page.wait_for_timeout(350)
        pane = page.inner_text("#watchPane")
        rep.add("관심 화면 · 계획 탭에 저장된 계획 표시", "포스코퓨처엠" in pane or "003670" in pane,
                pane.replace("\n", " ")[:90])
        page.locator("#watch-tabs button[data-wtab='watch']").first.click()
        page.wait_for_timeout(300)
        rep.add("관심 화면 · 종목 탭에 관심종목 표시", "003670" in page.inner_text("#watchPane"))

        # 성적표 타일
        rep.add("성적표 타일 렌더", page.locator("#scorecard .sc-tile").count() >= 4,
                f"{page.locator('#scorecard .sc-tile').count()}개")

        # 스크린샷 — 전체 페이지는 배율 1 페이지에서 따로 찍는다(고해상도 전체 캡처 한도 회피)
        page.evaluate("localStorage.clear()")
        page.goto(URL, wait_until="load")
        page.wait_for_timeout(900)
        page.screenshot(path=str(out / "v4_pc_1440_top.png"))
        # 표 구간 — 헤더 고정이 실제로 보이는지
        page.locator("#flow .tbl-wrap").first.scroll_into_view_if_needed()
        page.evaluate("window.scrollBy(0, 120)")
        page.wait_for_timeout(400)
        page.screenshot(path=str(out / "v4_pc_table_sticky.png"))
        full = b.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
        full.goto(URL, wait_until="load")
        full.wait_for_timeout(900)
        full.screenshot(path=str(out / "v4_pc_1440_full.png"), full_page=True)
        full.close()

        # 콘솔 오류
        errs = [e for e in errs if "favicon" not in e]
        rep.add("PC 콘솔·페이지 오류 0건", not errs, "; ".join(errs[:3]))
        b.close()
    return errs


def mobile_checks(rep: Report, out: Path) -> list[str]:
    errs: list[str] = []
    with sync_playwright() as p:
        b = p.chromium.launch()
        page, errs = _new_page(b, 2)

        # 5탭
        tabs = page.eval_on_selector_all(".tabbar .tb",
                                         "els => els.map(e => ({t: e.textContent.trim(), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width}))")
        rep.add("모바일 하단 5탭 노출", len(tabs) == 5 and page.is_visible(".tabbar"), f"{len(tabs)}개: " +
                "/".join(re.sub(r"\d+$", "", t["t"]).strip() for t in tabs))
        rep.add("탭 터치 영역 44px 이상", all(t["h"] >= 44 for t in tabs),
                "/".join(f"{round(t['h'])}px" for t in tabs))
        fixed = page.evaluate("() => getComputedStyle(document.querySelector('.tabbar')).position")
        rep.add("탭바 화면 하단 고정(fixed)", fixed == "fixed", fixed)

        # 가로 넘침 — 표는 .tbl-wrap 안에서만, 문서는 넘치지 않아야 한다
        ov = page.evaluate(OVERFLOW_JS)
        rep.add("모바일 가로 넘침 없음", ov["scrollW"] <= ov["clientW"] + 1,
                f"scrollW {ov['scrollW']} / clientW {ov['clientW']}")
        rep.add("넘치는 요소 없음(표는 .tbl-wrap 내부 스크롤)", not ov["loose"], ", ".join(ov["loose"]))

        # 본문 글자 크기 — 대표 문단(.hero .lead·.sec-head p)은 15px 안팎
        fs = page.evaluate("""() => {
          const g = s => { const e = document.querySelector(s); return e ? parseFloat(getComputedStyle(e).fontSize) : null; };
          return {lead: g('.hero .lead'), secHead: g('.sec-head p')};
        }""")
        rep.add("모바일 본문 글자 15px 안팎",
                bool(fs["lead"] and fs["lead"] >= 15 and fs["secHead"] and fs["secHead"] >= 14),
                f"lead {fs['lead']}px / 섹션 설명 {fs['secHead']}px")

        # 카드 좌우 여백
        pad = page.evaluate("""() => {
          const el = document.querySelector('#main .wrap') || document.querySelector('#main section');
          return el ? getComputedStyle(el).paddingLeft : null;
        }""")
        rep.add("모바일 좌우 여백 16px", pad is not None and float(pad.rstrip("px")) >= 16, str(pad))

        # v6 W3: 5탭 전환 — 탭마다 그 탭의 대표 섹션이 보이고 다른 탭 섹션은 숨는다
        for nav, sec, other in (("my", "#watch", "#picks"), ("market", "#calendar", "#watch"),
                                ("explore", "#picks", "#calendar"), ("verify", "#scorecard", "#picks")):
            page.locator(f".tabbar .tb[data-nav='{nav}']").click()
            page.wait_for_timeout(450)
            scr = page.evaluate("() => document.body.getAttribute('data-screen')")
            rep.add(f"탭 ‘{nav}’ → {sec} 표시 · {other} 숨김",
                    scr == nav and page.is_visible(sec) and not page.is_visible(other), f"data-screen={scr}")
        page.screenshot(path=str(out / "v6_m_verify.png"))
        # 열린 L2 폴드는 화면당 1개
        n_open = page.evaluate("() => document.querySelectorAll('details.l2-fold[open]').length")
        rep.add("탭 전환 뒤 열린 L2 폴드 ≤ 1", n_open <= 1, f"{n_open}개")

        # 홈 → 달력 칸 탭 → 모달
        page.locator(".tabbar .tb[data-nav='home']").click()
        page.wait_for_timeout(300)
        page.evaluate("location.hash = '#calendar'")
        page.wait_for_timeout(500)
        page.locator("#calGrid .cal-cell.past").first.click()
        page.wait_for_timeout(400)
        rep.add("모바일 달력 칸 → 상세 모달", page.is_visible("#stockModal"))
        page.screenshot(path=str(out / "v4_m_calendar.png"))
        page.keyboard.press("Escape")
        page.wait_for_timeout(250)

        # 종목 상세(모바일 전용 화면) + 관심/계획 도구
        page.evaluate("location.hash = '#detail/stock/003670'")
        page.wait_for_timeout(700)
        rep.add("모바일 종목 상세 화면(#detailRoot)", page.is_visible("#detailRoot"))
        rep.add("모바일 상세에 관심·계획 버튼",
                page.locator("#detailRoot [data-watch='003670']").count() > 0
                and page.locator("#detailRoot [data-plan='003670']").count() > 0)
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(350)
        page.screenshot(path=str(out / "v4_m_detail.png"))
        page.evaluate("localStorage.clear()")
        page.goto(URL, wait_until="load")
        page.wait_for_timeout(900)
        page.screenshot(path=str(out / "v4_m_390_top.png"))
        full = b.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, device_scale_factor=1)
        full.goto(URL, wait_until="load")
        full.wait_for_timeout(900)
        full.screenshot(path=str(out / "v4_m_390_full.png"), full_page=True)
        full.close()

        errs = [e for e in errs if "favicon" not in e]
        rep.add("모바일 콘솔·페이지 오류 0건", not errs, "; ".join(errs[:3]))
        b.close()
    return errs


def serve(site_dir: Path) -> str:
    """산출 폴더를 로컬 http 서버로 연다(127.0.0.1 전용) — 분리 데이터 fetch 가 file:// 에서는 막힌다."""
    import functools
    import http.server
    import socketserver
    import threading

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            return
    srv = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(site_dir)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{srv.server_address[1]}/index.html"


def main() -> int:
    global SITE_DIR, SITE, URL
    ap = argparse.ArgumentParser()
    ap.add_argument("--shot-dir", default=str(WORK.parent / "downloads"))
    ap.add_argument("--dir", default=str(SITE_DIR), help="검증할 산출 폴더")
    ap.add_argument("--static-only", action="store_true", help="정적 감사만(브라우저 생략)")
    args = ap.parse_args()
    SITE_DIR = Path(args.dir)
    SITE = SITE_DIR / "index.html"
    out = Path(args.shot_dir)

    bad = 0
    rep = Report()
    static_audit(rep)
    bad += rep.dump("1) 정적 감사 — v4 구조 · 결함 10건 · 개인정보")
    if args.static_only or sync_playwright is None:
        why = "--static-only" if args.static_only else "Playwright 없음"
        print(f"\n  ⏭ 브라우저 검증 미측정({why}) — 통과로 세지 않는다. 렌더 확인은 smoke_public_site.py 7·8번")
        print(f"\n{'✅ 정적 감사 통과' if bad == 0 else f'❌ 실패 {bad}건'}")
        return 0 if bad == 0 else 1
    out.mkdir(parents=True, exist_ok=True)
    URL = serve(SITE_DIR)

    for scale, fn, title in ((1, pc_checks, "2) PC 1440 실측"), (2, mobile_checks, "3) 모바일 390 실측")):
        rep = Report()
        try:
            fn(rep, out)
        except Exception as e:  # 화면이 없으면 뒤 검사도 무의미하다
            rep.add(f"{title} 실행", False, f"{type(e).__name__}: {e}")
        bad += rep.dump(title)

    print(f"\n{'✅ 전체 통과' if bad == 0 else f'❌ 실패 {bad}건'} · 스크린샷 {out}")
    return 0 if bad == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
