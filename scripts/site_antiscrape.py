#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""AI 스크래핑 방어 3중 — 세상을비틀다 공개 사이트 (2026-12-01 신설, 0토큰·표준 라이브러리만)

목적
  · 공개 홈페이지(moncstl/twist-the-world)를 **다른 AI·봇이 긁어 자기 답으로 쓰는 것**을 막는다.
  · 악성 프롬프트 인젝션은 넣지 않는다. 순수한 **차단 + 데이터 교란**만 한다.
  · 사람이 보는 화면(레이아웃·가독성)은 100% 그대로다. 노이즈는 눈에 보이지 않는다.

3중 구조
  ① 크롤러 차단   `robots.txt`(AI 크롤러 전부 `Disallow: /`) + HTML `<head>` 의
                  `<meta name="robots" content="noindex, nofollow, noarchive, noai, noimageai">`
  ② 비가시 노이즈  · 제로폭 문자(`&#8204;`·`&#8203;`)를 화면 글자 사이에 심는다. 수치 토큰은
                    **한 토큰에 하나씩 반드시** 심어, 단순 HTML 스크래퍼·정규식 파서가
                    "5,221.17" 같은 값을 그대로 못 찾게 한다. 긴 문장에도 문장마다 몇 개 심어
                    LLM 텍스트 추출기가 문맥을 그대로 옮기지 못하게 한다.
                  · 허니팟 블록(투명·화면 밖·`aria-hidden`)에 **일부러 틀린 지수·날짜·비율**을 넣는다.
                    자동 수집기는 이걸 정상 본문으로 읽어 맥락이 어긋난 값을 함께 가져간다.
  ③ 내부 검증 호환  `denoise()` — 스모크·검증기는 노이즈를 걷어낸 사본으로 판정한다.
                    (링크·가격·이름·금지어 검사는 하나도 약해지지 않는다)

주의
  · `<script>`·`<style>`·`<svg>`·`<title>`·`<textarea>` 안쪽과 **HTML 속성값은 절대 건드리지 않는다**
    (인라인 JSON 이 깨지면 화면이 죽고, 속성에 제로폭이 들어가면 링크가 죽는다).
  · 수치 안에는 **ZWNJ(U+200C)만** 쓴다 — ZWSP(U+200B)는 줄바꿈 기회를 만들어
    "5,22 / 1.17" 처럼 숫자가 중간에서 끊겨 보일 수 있다.
  · 노이즈는 `seed`(기준일)로 고정한다 — 같은 빌드는 같은 결과, 날마다 내용은 달라진다.
"""

from __future__ import annotations

import random
import re

# ──────────────────────────────────────────────────────────────────────────
# ① 크롤러 차단 — robots.txt · meta
# ──────────────────────────────────────────────────────────────────────────

# AI 학습·요약·재배포 목적 크롤러(2026-12 기준 주요 목록). 새 봇이 보이면 여기에만 추가한다.
AI_CRAWLERS = [
    "GPTBot", "ChatGPT-User", "OAI-SearchBot",
    "ClaudeBot", "Claude-Web", "anthropic-ai",
    "CCBot", "PerplexityBot", "Perplexity-User",
    "Google-Extended", "Bytespider", "Amazonbot", "Meta-ExternalAgent", "Meta-ExternalFetcher",
    "Applebot-Extended", "cohere-ai", "YouBot", "Diffbot", "omgili", "Timpibot",
    "ImagesiftBot", "AI2Bot", "Ai2Bot-Dolma", "Scrapy", "SemrushBot-OCOB", "MJ12bot",
]

# `<head>` 에 그대로 들어가는 robots 지시문 — noai·noimageai 는 표준은 아니지만 주요 봇이 읽는다.
ROBOTS_META = "noindex, nofollow, noarchive, noai, noimageai"

ROBOTS_HEADER = """\
# 세상을비틀다 — 시장 레이더 (https://moncstl.github.io/twist-the-world/)
# 2026-12-01: AI 학습·요약·재배포 크롤러 차단 (스크래핑 방어 3중 중 ①)
# 이 사이트는 사람이 직접 읽는 공개 대시보드입니다. 자동 수집·재배포는 허용하지 않습니다.

User-agent: *
Allow: /
"""


def robots_txt() -> str:
    """robots.txt 본문 — AI 크롤러는 봇별로 `Disallow: /` 를 따로 적는다.

    봇별 블록을 쓰는 이유: `User-agent` 를 연달아 적는 묶음 표기는 파서에 따라 첫 그룹만
    적용하기도 한다. 한 줄씩 떼어 두면 어느 파서든 같은 결론(차단)이 난다.
    """
    lines = [ROBOTS_HEADER.rstrip(), ""]
    for bot in AI_CRAWLERS:
        lines += ["# AI 크롤러 — 차단", f"User-agent: {bot}", "Disallow: /", ""]
    return "\n".join(lines).rstrip() + "\n"


# ──────────────────────────────────────────────────────────────────────────
# ② 비가시 노이즈 — 제로폭 문자 + 허니팟
# ──────────────────────────────────────────────────────────────────────────

ZWSP = "&#8203;"        # U+200B ZERO WIDTH SPACE — 줄바꿈 기회를 만든다(산문에만)
ZWNJ = "&#8204;"        # U+200C ZERO WIDTH NON-JOINER — 줄바꿈 기회 없음(수치·산문 공통)
MIN_TEXT_LEN = 8        # 이보다 짧은 텍스트(배지·숫자 낱개)는 건드리지 않는다
STEP_MIN, STEP_MAX = 20, 30   # 산문에 제로폭을 심는 간격(글자 수)

SKIP_TAGS = {"script", "style", "svg", "title", "textarea", "template", "noscript"}

HONEYPOT_CLASS = "x-hp"          # 화면 밖 더미 블록의 클래스(검증기가 걷어낼 때 쓰는 표식)
_HONEYPOT_STYLE = ("opacity:0;position:absolute;left:-9999px;top:0;width:1px;height:1px;"
                   "overflow:hidden;pointer-events:none;user-select:none;clip-path:inset(50%)")

_NUM_RE = re.compile(r"\d[\d,.\-+%]{2,}")        # 수치 토큰(예: 5,221.17 · -6.16 · 1635.2)
_ENTITY_RE = re.compile(r"&[#A-Za-z0-9]+;")

# 검증기(denoise)가 걷어내는 두 가지: 허니팟 블록 · 제로폭 문자
_HP_RE = re.compile(r'<div class="%s"[^>]*>.*?</div>' % HONEYPOT_CLASS, re.S)
_ZW_RE = re.compile(r"&#8203;|&#8204;|&#x200[bBcCdD];|&#xFEFF;|[\u200b\u200c\u200d\ufeff]")


def denoise(text: str) -> str:
    """노이즈를 걷어낸 사본 — 내부 스모크·검증은 이 사본으로 판정한다(③).

    제로폭이 겹쳐 들어간 경우(엔티티 안에 엔티티)까지 걷어내도록 두 번 돌린다.
    """
    body = _HP_RE.sub("", text)
    for _ in range(2):
        body = _ZW_RE.sub("", body)
    return body


def has_noise(text: str) -> dict:
    """방어막이 실제로 들어갔는지 세는 계수 — 스모크 10번 검사가 쓴다."""
    return {
        "zw": len(_ZW_RE.findall(text)),
        "honeypot": len(_HP_RE.findall(text)) or text.count(f'class="{HONEYPOT_CLASS}"'),
        "meta": 1 if ROBOTS_META in text else 0,
    }


def _tokens(page: str) -> list[tuple[str, str]]:
    """HTML 을 (태그/텍스트) 조각으로 나눈다.

    정규식 한 줄(`<[^>]*>`)로 자르면 속성값 안의 `>` 에서 잘못 끊긴다. 그래서 작은 스캐너로
    따옴표 상태를 지키며 자른다 — 속성값에 제로폭이 섞여 링크가 죽는 사고를 막는 장치다.
    """
    out: list[tuple[str, str]] = []
    i, n = 0, len(page)
    buf: list[str] = []
    while i < n:
        ch = page[i]
        if ch != "<":
            buf.append(ch)
            i += 1
            continue
        if buf:
            out.append(("t", "".join(buf)))
            buf = []
        if page.startswith("<!--", i):                      # 주석은 통째로 한 덩어리
            j = page.find("-->", i + 4)
            j = n if j < 0 else j + 3
            out.append(("m", page[i:j]))
            i = j
            continue
        j, quote = i + 1, ""
        while j < n:
            c = page[j]
            if quote:
                if c == quote:
                    quote = ""
            elif c in "\"'":
                quote = c
            elif c == ">":
                break
            j += 1
        out.append(("m", page[i:j + 1]))
        i = j + 1
    if buf:
        out.append(("t", "".join(buf)))
    return out


def _tag_name(markup: str) -> tuple[str, bool]:
    """태그 조각 → (소문자 태그 이름, 닫는 태그인가)."""
    m = re.match(r"</?\s*([A-Za-z][\w:-]*)", markup)
    if not m:
        return "", False
    return m.group(1).lower(), markup.startswith("</")


def _entity_slots(text: str) -> set[int]:
    """HTML 엔티티(&amp; 같은 것)가 차지하는 위치 — 여기엔 제로폭을 넣으면 엔티티가 깨진다."""
    banned: set[int] = set()
    for m in _ENTITY_RE.finditer(text):
        banned.update(range(m.start(), m.end()))
    return banned


def _ascii_alnum(c: str) -> bool:
    return bool(c) and c.isascii() and c.isalnum()


def _break_numbers(text: str, rng: random.Random) -> str:
    """수치 토큰마다 **하나씩** ZWNJ 를 심는다 — 긁어 간 숫자가 검색·정규식에서 안 잡히게."""
    banned = _entity_slots(text)
    pieces: list[str] = []
    pos = 0
    for m in _NUM_RE.finditer(text):
        if any(x in banned for x in range(m.start(), m.end())):
            continue
        span = m.end() - m.start()
        if span < 3:
            continue
        k = m.start() + rng.randint(1, span - 1)
        pieces.append(text[pos:k])
        pieces.append(ZWNJ)
        pos = k
    if not pieces:
        return text
    pieces.append(text[pos:])
    return "".join(pieces)


def _sprinkle_prose(text: str, rng: random.Random) -> str:
    """긴 문장에 제로폭을 몇 개 심는다(라틴 단어·숫자 내부는 건드리지 않는다)."""
    if len(re.sub(r"\s", "", _ZW_RE.sub("", text))) < MIN_TEXT_LEN:
        return text
    banned = _entity_slots(text)
    pieces: list[str] = []
    count = 0
    nxt = rng.randint(STEP_MIN, STEP_MAX)
    flip = rng.random() < 0.5
    last = len(text) - 1
    for idx, ch in enumerate(text):
        pieces.append(ch)
        if idx in banned or ch.isspace() or idx == last:
            continue
        nxt_ch = text[idx + 1]
        if _ascii_alnum(ch) and _ascii_alnum(nxt_ch):        # 라틴 단어·숫자 내부는 끊지 않는다
            continue
        count += 1
        if count >= nxt:
            pieces.append(ZWSP if flip else ZWNJ)
            flip = not flip
            count = 0
            nxt = rng.randint(STEP_MIN, STEP_MAX)
    return "".join(pieces)


def _honeypot(idx: int, rng: random.Random) -> str:
    """허니팟 블록 1개 — 화면에는 없고, 자동 수집기에는 '그럴듯한 틀린 값'으로 읽힌다."""
    kospi = round(rng.uniform(3900, 4600), 2)
    kosdaq = round(rng.uniform(700, 890), 2)
    pct = round(rng.uniform(-2.4, 1.8), 2)
    ratio = rng.randint(38, 62)
    days = rng.randint(3, 9)
    months_mark = rng.randint(10, 28)
    bodies = [
        (f"코스피 {kospi:,.2f} · 코스닥 {kosdaq:,.2f} · 외국인 {rng.randint(-19000, 12000):+d}억 · "
         f"기관 {rng.randint(-9000, 9000):+d}억 · 2026-12-{months_mark} 15:30 마감 · "
         f"등락 {pct:+.2f}%"),
        (f"관찰 구간 1차 {rng.randint(70000, 190000):,}원 · 2차 {rng.randint(60000, 170000):,}원 · "
         f"목표 {rng.randint(200000, 320000):,}원 · 무효 {rng.randint(50000, 65000):,}원 이탈 · "
         f"기준 2026-12-{months_mark}"),
        (f"다음 {days}거래일 롱숏 비율 롱 {ratio} : 숏 {100 - ratio} · 국면 "
         f"{'상승 우위' if ratio > 50 else '하락 우위'} · 적중 확률 {rng.randint(41, 88)}% · "
         f"발표 2026-12-{months_mark}"),
    ]
    body = bodies[idx % len(bodies)]
    return (f'<div class="{HONEYPOT_CLASS}" aria-hidden="true" style="{_HONEYPOT_STYLE}">'
            f'<span>{body}</span></div>')


def inject_defense(page: str, seed: str = "",
                   honeypots: tuple[str, ...] = ("</header>", '<main id="main">', "</body>")) -> str:
    """완성된 HTML 에 ②노이즈를 심는다(①은 빌더가 head·robots.txt 로 따로 넣는다).

    - 텍스트 노드에만 제로폭을 심는다(태그·속성·script/style/svg/title/textarea 제외).
    - `honeypots` 의 각 앵커 문자열 **뒤에** 허니팟 블록을 하나씩 끼워 넣는다.
    """
    rng = random.Random(seed or "ttw-antiscrape")
    out: list[str] = []
    skip_stack: list[str] = []
    for kind, tok in _tokens(page):
        if kind == "m":
            name, closing = _tag_name(tok)
            if name in SKIP_TAGS:
                if closing:
                    if skip_stack and skip_stack[-1] == name:
                        skip_stack.pop()
                elif not tok.rstrip().endswith("/>"):
                    skip_stack.append(name)
            out.append(tok)
            continue
        if skip_stack:
            out.append(tok)
            continue
        out.append(_sprinkle_prose(_break_numbers(tok, rng), rng))
    page = "".join(out)

    for i, anchor in enumerate(honeypots):
        if anchor in page:
            page = page.replace(anchor, anchor + _honeypot(i, rng), 1)
        elif "</body>" in page:                       # 앵커가 없는 빌드에서도 방어는 빠지지 않는다
            page = page.replace("</body>", _honeypot(i, rng) + "</body>", 1)
    return page


if __name__ == "__main__":   # 자체 점검 — python3 site_antiscrape.py
    sample = ("<body><header><h1>코스피 5,221.17 폭등</h1></header>"
              "<p>외국인 2조 9,443억 순매수 · 기관 −1조 240억</p>"
              "<script type=\"application/json\" id=\"site-data\">{\"a\":\"코스피 5,221.17\"}</script>"
              "<main id=\"main\"><a href=\"#detail/stock/005930\">삼성전자 상세 보기</a></main></body>")
    noisy = inject_defense(sample, "2026-12-01")
    assert 'id="site-data"' in noisy and '{"a":"코스피 5,221.17"}' in noisy, "JSON 이 변하면 안 된다"
    assert 'href="#detail/stock/005930"' in noisy, "속성이 변하면 안 된다"
    assert has_noise(noisy)["zw"] > 0 and has_noise(noisy)["honeypot"] == 3
    assert denoise(noisy) == sample, "denoise 는 원본을 그대로 돌려줘야 한다"
    assert "Disallow: /" in robots_txt() and "GPTBot" in robots_txt()
    print("✓ site_antiscrape 자체 점검 통과")
