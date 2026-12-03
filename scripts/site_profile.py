#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
도메인 독립 사이트 설정·i18n·로케일 포맷 — scripts/site_profile.py (2026-12-01 신설)
=====================================================================================

지시서 PICKLE-20261201-m1-content-studio-stack §10-4·§10-6 구현.
증시(`market`)·부동산(`real_estate`)·여행(`travel`) 홈페이지가 **같은 코드**를 쓰고,
사이트마다 다른 것은 아래 세 가지뿐이게 만든다.

  1) 사이트 설정   work/site_profiles/<site_domain>.json   (스키마 공통)
  2) 문구 카탈로그 work/i18n/<locale>.json                 (문자열 하드코딩 금지)
  3) 데이터 어댑터 profile["data_sources"]                  (공개 자료 출처 이름만)

원칙
----
  - 0토큰: 표준 라이브러리만.
  - 단위·통화·면적(㎡/평)·날짜 변환은 **이 파일 한 곳에서만** 한다(사이트별 복제 금지).
  - 미번역 키는 기본 언어 문구로 폴백한다(빈칸 금지). 기본 언어에도 없으면 키를 그대로 돌려
    누락이 화면에서 바로 보이게 한다.
  - 설정에는 비밀값을 두지 않는다(채널은 언어 코드만, Secrets 는 이름 규칙만).

사용
----
  python3 scripts/site_profile.py list
  python3 scripts/site_profile.py validate                 # 전 도메인 설정·카탈로그 검사
  python3 scripts/site_profile.py plan --site-domain real_estate [--json]
  python3 scripts/site_profile.py catalog-check            # 언어별 누락 키
  python3 scripts/site_profile.py --test
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date, datetime
from html import escape
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
PROFILE_DIR = REPO_ROOT / "work" / "site_profiles"
I18N_DIR = REPO_ROOT / "work" / "i18n"

# 도메인 ↔ Trace Code 도메인 밴드(지시서 §7-1·§10-6) — 여기서 어긋나면 원장 집계가 틀어진다
SITE_DOMAINS = {"market": "MK", "real_estate": "RE", "travel": "TR"}
SUPPORTED_LOCALES = ("ko", "en", "ja", "zh", "es")
RTL_LOCALES = ("ar", "he")  # 확장 대비 — dir 속성은 이 목록으로만 정한다
REQUIRED_KEYS = (
    "schema_version", "site_domain", "site_id", "site_name_key", "base_url", "status",
    "locales", "default_locale", "content_types", "nav", "a2ui_cards", "data_sources",
    "channels", "trace_domain",
)
# 1평 = 400/121 ㎡ (계량법 환산값) — 면적 변환은 이 상수 하나만 쓴다
PYEONG_M2 = 400 / 121
KM_PER_MILE = 1.609344
CURRENCY_DIGITS = {"KRW": 0, "JPY": 0, "USD": 2, "EUR": 2}
CURRENCY_SYMBOL = {"KRW": "₩", "JPY": "¥", "USD": "$", "EUR": "€"}


# ─────────────────────────────────────────────────────────── 설정 읽기·검증
def load_profile(site_domain: str, profile_dir: Path = PROFILE_DIR) -> dict:
    """도메인 이름으로 사이트 설정을 읽는다. 없으면 FileNotFoundError(조용히 기본값을 쓰지 않는다)."""
    if site_domain not in SITE_DOMAINS:
        raise ValueError(f"모르는 site_domain: {site_domain} (허용: {', '.join(SITE_DOMAINS)})")
    path = profile_dir / f"{site_domain}.json"
    return json.loads(path.read_text(encoding="utf-8"))


def load_catalogs(locales, i18n_dir: Path = I18N_DIR) -> dict:
    """언어별 문구 카탈로그를 읽는다. 파일이 없는 언어는 빈 사전(→ 폴백으로 처리)."""
    out = {}
    for loc in locales:
        p = i18n_dir / f"{loc}.json"
        out[loc] = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    return out


def validate_profile(profile: dict, catalogs: dict | None = None) -> list[str]:
    """설정 1개를 검사해 문제 목록을 돌려준다(빈 목록 = 통과)."""
    errs = []
    for k in REQUIRED_KEYS:
        if k not in profile:
            errs.append(f"필수 키 없음: {k}")
    dom = profile.get("site_domain")
    if dom not in SITE_DOMAINS:
        errs.append(f"site_domain 값 오류: {dom}")
    elif profile.get("trace_domain") != SITE_DOMAINS[dom]:
        # Trace 도메인 밴드가 어긋나면 사이트별 성과 비교가 깨진다
        errs.append(f"trace_domain 은 {SITE_DOMAINS[dom]} 이어야 함(현재 {profile.get('trace_domain')})")
    locales = profile.get("locales") or []
    if not locales:
        errs.append("locales 비어 있음")
    for loc in locales:
        if loc not in SUPPORTED_LOCALES and loc not in RTL_LOCALES:
            errs.append(f"지원하지 않는 언어: {loc}")
    if profile.get("default_locale") not in locales:
        errs.append("default_locale 이 locales 에 없음")
    if "en" not in locales:
        # 권우 님 지시(§10): 언어 장벽 금지 — 영어는 모든 사이트의 최소 공통어
        errs.append("locales 에 en 이 없음(글로벌 무장벽 원칙)")
    if profile.get("status") == "live" and not str(profile.get("base_url", "")).startswith("https://"):
        errs.append("live 사이트는 https base_url 필요")
    for ch, loc in (profile.get("channels") or {}).items():
        if loc not in locales:
            errs.append(f"채널 {ch} 의 언어 {loc} 가 locales 에 없음")
    # 설정 파일에 비밀값이 섞이는 실수를 막는다(이름 규칙만 허용)
    blob = json.dumps(profile, ensure_ascii=False).lower()
    for bad in ("secret\":", "token\":", "password", "api_key\":"):
        if bad in blob:
            errs.append(f"비밀값으로 보이는 키 포함: {bad.rstrip(':')}")
    if catalogs is not None:
        default = profile.get("default_locale")
        need = [profile.get("site_name_key", "")] + list(profile.get("nav") or [])
        for key in need:
            if key and key not in catalogs.get(default, {}):
                errs.append(f"기본 언어({default}) 카탈로그에 키 없음: {key}")
    return errs


def catalog_gaps(profile: dict, catalogs: dict) -> dict:
    """기본 언어 대비 언어별 누락 키(폴백으로 보이지만 번역은 필요한 목록)."""
    default = profile["default_locale"]
    base = set(catalogs.get(default, {}))
    need = base & ({profile["site_name_key"]} | set(profile["nav"]) | {k for k in base if k.startswith(("lang.", "footer."))})
    return {loc: sorted(need - set(catalogs.get(loc, {}))) for loc in profile["locales"] if loc != default}


# ─────────────────────────────────────────────────────────── 문구·라우팅
def t(key: str, locale: str, catalogs: dict, default_locale: str = "ko") -> str:
    """문구 조회: 요청 언어 → 기본 언어 → 키 그대로 순으로 폴백(빈칸이 생기지 않게)."""
    return catalogs.get(locale, {}).get(key) or catalogs.get(default_locale, {}).get(key) or key


def html_dir(locale: str) -> str:
    """<html dir> 값 — RTL 언어 확장 대비."""
    return "rtl" if locale in RTL_LOCALES else "ltr"


def locale_path(locale: str, path: str = "/") -> str:
    """언어별 경로 규칙: /ko/…, /en/… (모든 사이트 공통)."""
    return f"/{locale}/" + path.lstrip("/")


def hreflang_links(base_url: str, path: str, locales, default_locale: str) -> list[str]:
    """검색엔진용 hreflang <link> 태그 목록. x-default 는 기본 언어 페이지."""
    base = base_url.rstrip("/")
    tags = [f'<link rel="alternate" hreflang="{loc}" href="{escape(base + locale_path(loc, path))}">' for loc in locales]
    tags.append(f'<link rel="alternate" hreflang="x-default" href="{escape(base + locale_path(default_locale, path))}">')
    return tags


def lang_switcher(locales, current: str, path: str, catalogs: dict, default_locale: str) -> str:
    """모든 페이지 공통 헤더에 넣는 언어 전환 UI(문구는 카탈로그에서만)."""
    items = []
    for loc in locales:
        label = escape(t(f"lang.{loc}", current, catalogs, default_locale))
        cur = ' aria-current="true"' if loc == current else ""
        items.append(f'<a hreflang="{loc}" lang="{loc}" href="{escape(locale_path(loc, path))}"{cur}>{label}</a>')
    title = escape(t("lang.switch", current, catalogs, default_locale))
    return f'<nav class="lang-switch" aria-label="{title}">' + " · ".join(items) + "</nav>"


# ─────────────────────────────────────────────────────────── 로케일 포맷(유일한 변환 지점)
def _group(n: float, digits: int) -> str:
    """천 단위 쉼표 — ko·en·ja·zh 공통(es 는 아래에서 구분자 교체)."""
    return f"{n:,.{digits}f}"


def fmt_number(n: float, locale: str, digits: int = 0) -> str:
    """숫자 표기. es 는 천 단위 '.'·소수 ',' 로 바꾼다."""
    s = _group(n, digits)
    if locale == "es":
        s = s.replace(",", "\x00").replace(".", ",").replace("\x00", ".")
    return s


def fmt_currency(amount: float, currency: str, locale: str) -> str:
    """통화 표기. ko·KRW 는 '1,234원', 그 밖은 기호 앞붙임(₩1,234 / $12.50)."""
    digits = CURRENCY_DIGITS.get(currency, 2)
    num = fmt_number(amount, locale, digits)
    if locale == "ko" and currency == "KRW":
        return f"{num}원"
    if locale == "ja" and currency == "JPY":
        return f"{num}円"
    sym = CURRENCY_SYMBOL.get(currency)
    return f"{sym}{num}" if sym else f"{num} {currency}"


def fmt_area(m2: float, locale: str) -> str:
    """면적 표기. 한국어는 ㎡와 평을 함께(부동산 관행), 그 밖은 ㎡ 만."""
    if locale == "ko":
        return f"{fmt_number(m2, locale, 1)}㎡ ({fmt_number(m2 / PYEONG_M2, locale, 1)}평)"
    return f"{fmt_number(m2, locale, 1)} m²"


def fmt_distance(km: float, locale: str, unit: str = "km") -> str:
    """거리 표기. 설정이 mile 이면 변환한다(여행 사이트용)."""
    if unit == "mile":
        return f"{fmt_number(km / KM_PER_MILE, locale, 1)} mi"
    return f"{fmt_number(km, locale, 1)} km"


def fmt_date(d: date | datetime | str, locale: str) -> str:
    """날짜 표기. 문자열은 ISO(YYYY-MM-DD)로 받는다."""
    if isinstance(d, str):
        d = date.fromisoformat(d[:10])
    if locale in ("ko",):
        return f"{d.year}년 {d.month}월 {d.day}일"
    if locale in ("ja", "zh"):
        return f"{d.year}年{d.month}月{d.day}日"
    if locale == "es":
        return f"{d.day:02d}/{d.month:02d}/{d.year}"
    return d.strftime("%b ") + f"{d.day}, {d.year}"  # en: Dec 1, 2026


# ─────────────────────────────────────────────────────────── 빌드 계획(드라이런)
def build_plan(site_domain: str, profile_dir: Path = PROFILE_DIR, i18n_dir: Path = I18N_DIR) -> dict:
    """사이트 빌드 계획을 만든다 — 네트워크·DB 접근 없음. build_public_site.py --dry-run 이 부른다."""
    prof = load_profile(site_domain, profile_dir)
    cats = load_catalogs(prof.get("locales", []), i18n_dir)
    errs = validate_profile(prof, cats)
    pages = [locale_path(loc, "index.html") for loc in prof.get("locales", [])]
    return {
        "site_domain": site_domain,
        "site_id": prof.get("site_id"),
        "status": prof.get("status"),
        "trace_domain": prof.get("trace_domain"),
        "locales": prof.get("locales"),
        "default_locale": prof.get("default_locale"),
        "pages": pages,
        "content_types": prof.get("content_types"),
        "a2ui_cards": prof.get("a2ui_cards"),
        "data_sources": prof.get("data_sources"),
        "hreflang": hreflang_links(prof.get("base_url") or "https://example.invalid", "index.html",
                                   prof.get("locales", []), prof.get("default_locale", "ko")) if not errs else [],
        "catalog_gaps": catalog_gaps(prof, cats) if not errs else {},
        "errors": errs,
        "ok": not errs,
    }


def print_plan(plan: dict) -> None:
    """사람이 읽는 계획 출력."""
    print(f"[사이트 계획] {plan['site_domain']} ({plan['site_id']}, {plan['status']}) · Trace {plan['trace_domain']}")
    print(f"  언어 {', '.join(plan['locales'] or [])} (기본 {plan['default_locale']})")
    print(f"  페이지 {', '.join(plan['pages'])}")
    print(f"  콘텐츠 유형 {', '.join(plan['content_types'] or [])}")
    print(f"  카드 {', '.join(plan['a2ui_cards'] or [])}")
    for loc, keys in (plan.get("catalog_gaps") or {}).items():
        if keys:
            print(f"  ⚠️ {loc} 미번역 {len(keys)}건(기본 언어로 폴백): {', '.join(keys[:6])}")
    for e in plan["errors"]:
        print(f"  ❌ {e}")
    print("  ✅ 설정 검사 통과" if plan["ok"] else "  ❌ 설정 검사 실패")


# ─────────────────────────────────────────────────────────── 자체검사
def _selftest() -> int:
    """오프라인 자체검사 — 저장소 설정 3종 + 포맷 함수 + 폴백."""
    ok = fail = 0

    def check(name, cond):
        nonlocal ok, fail
        if cond:
            ok += 1
        else:
            fail += 1
            print(f"  FAIL {name}")

    # 저장소에 들어 있는 3개 도메인 설정이 모두 통과해야 한다
    for dom in SITE_DOMAINS:
        plan = build_plan(dom)
        check(f"plan {dom} ok ({plan['errors']})", plan["ok"])
        check(f"plan {dom} trace", plan["trace_domain"] == SITE_DOMAINS[dom])
        check(f"plan {dom} en", "en" in plan["locales"])
    # 검증기가 잘못된 설정을 잡는가
    bad = {"site_domain": "travel", "trace_domain": "MK", "locales": ["ko"], "default_locale": "en",
           "channels": {"youtube": "fr"}, "status": "live", "base_url": "http://x", "token": "x"}
    errs = validate_profile(bad)
    check("bad trace", any("trace_domain" in e for e in errs))
    check("bad en", any("en 이 없음" in e for e in errs))
    check("bad default", any("default_locale" in e for e in errs))
    check("bad channel", any("채널" in e for e in errs))
    check("bad https", any("https" in e for e in errs))
    check("bad secret", any("비밀값" in e for e in errs))
    try:
        load_profile("casino")
        check("unknown domain raises", False)
    except ValueError:
        check("unknown domain raises", True)
    # 폴백
    cats = {"ko": {"a": "가", "b": "나"}, "en": {"a": "A"}}
    check("t hit", t("a", "en", cats) == "A")
    check("t fallback", t("b", "en", cats) == "나")
    check("t key", t("zz", "en", cats) == "zz")
    # 포맷
    check("krw ko", fmt_currency(1234567, "KRW", "ko") == "1,234,567원")
    check("usd en", fmt_currency(12.5, "USD", "en") == "$12.50")
    check("eur es", fmt_currency(1234.5, "EUR", "es") == "€1.234,50")
    check("area ko", fmt_area(84.99, "ko") == "85.0㎡ (25.7평)")
    check("area en", fmt_area(84.99, "en") == "85.0 m²")
    check("dist mi", fmt_distance(16.09344, "en", "mile") == "10.0 mi")
    check("date ko", fmt_date("2026-12-01", "ko") == "2026년 12월 1일")
    check("date en", fmt_date("2026-12-01", "en") == "Dec 1, 2026")
    check("date ja", fmt_date("2026-12-01", "ja") == "2026年12月1日")
    # 라우팅·hreflang·전환 UI
    tags = hreflang_links("https://ex.com/s/", "index.html", ["ko", "en"], "ko")
    check("hreflang n", len(tags) == 3 and 'hreflang="x-default" href="https://ex.com/s/ko/index.html"' in tags[-1])
    sw = lang_switcher(["ko", "en"], "en", "index.html", {"ko": {"lang.ko": "한국어", "lang.switch": "언어"}, "en": {"lang.switch": "Language"}}, "ko")
    check("switcher", 'aria-label="Language"' in sw and 'href="/ko/index.html"' in sw and "한국어" in sw)
    check("dir", html_dir("ar") == "rtl" and html_dir("ko") == "ltr")
    print(f"site_profile self-test: {ok} PASS / {fail} FAIL")
    return 0 if fail == 0 else 1


def main(argv=None) -> int:
    """CLI 진입점."""
    ap = argparse.ArgumentParser(description="도메인 독립 사이트 설정·i18n 점검(0토큰)")
    ap.add_argument("--test", action="store_true", help="오프라인 자체검사")
    sub = ap.add_subparsers(dest="cmd")
    sub.add_parser("list", help="등록된 사이트 도메인")
    sub.add_parser("validate", help="전 도메인 설정·카탈로그 검사")
    p = sub.add_parser("plan", help="빌드 계획(드라이런)")
    p.add_argument("--site-domain", required=True, choices=sorted(SITE_DOMAINS))
    p.add_argument("--json", action="store_true")
    sub.add_parser("catalog-check", help="언어별 미번역 키")
    a = ap.parse_args(argv)

    if a.test:
        return _selftest()
    if a.cmd == "list":
        for dom, band in SITE_DOMAINS.items():
            exists = (PROFILE_DIR / f"{dom}.json").exists()
            print(f"{dom:12} Trace {band}  {'설정 있음' if exists else '설정 없음'}")
        return 0
    if a.cmd == "validate":
        bad = 0
        for dom in SITE_DOMAINS:
            plan = build_plan(dom)
            print(f"{'OK  ' if plan['ok'] else 'FAIL'} {dom}" + ("" if plan["ok"] else f" — {'; '.join(plan['errors'])}"))
            bad += 0 if plan["ok"] else 1
        return 1 if bad else 0
    if a.cmd == "plan":
        plan = build_plan(a.site_domain)
        if a.json:
            print(json.dumps(plan, ensure_ascii=False, indent=2))
        else:
            print_plan(plan)
        return 0 if plan["ok"] else 1
    if a.cmd == "catalog-check":
        for dom in SITE_DOMAINS:
            prof = load_profile(dom)
            gaps = catalog_gaps(prof, load_catalogs(prof["locales"]))
            for loc, keys in gaps.items():
                print(f"{dom:12} {loc}: 미번역 {len(keys)}건" + (f" — {', '.join(keys)}" if keys else ""))
        return 0
    ap.print_help()
    return 0


if __name__ == "__main__":
    sys.exit(main())
