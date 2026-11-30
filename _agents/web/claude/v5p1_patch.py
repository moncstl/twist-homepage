#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v5 P1(2026-11-30) 정적 HTML 치환 — index.html 한 파일만 바꾼다.

생성기(pickle-quant-ops/scripts/build_public_site.py)에 같은 변경을 옮길 때 이 파일의 규칙을
그대로 따라가면 된다. 치환마다 기대 건수를 assert 로 확인한다(빠짐·과치환 방지).
이미 적용된 파일에 다시 돌리면 첫 assert 에서 멈춘다(두 번 적용 방지).

  1) 히어로: 알약·h1 을 위로, L1 3질문 상황판을 h1 바로 아래에 넣고,
     기존 지수 4장·게이지·미국장 참고는 '지수·매크로 상세' 접기(L2)로 옮긴다(삭제 없음).
  2) 10개 섹션: 섹션 제목(h2)을 <summary> 로 올리고, 나머지 본문 전부를 <details class="l2-fold"> 로 감싼다.
  3) 용어 툴팁 '?' 버튼: 화면에 실제로 있는 용어 옆에만 붙인다(정의는 app.js GLOSSARY 한 곳).
  4) CSS·JS 버전 꼬리표 → 20261129-v5p1

사용: python3 _agents/web/claude/v5p1_patch.py index.html
"""
import re
import sys
from pathlib import Path

path = Path(sys.argv[1] if len(sys.argv) > 1 else 'index.html')
html = path.read_text(encoding='utf-8')
assert 'l1-board' not in html, '이미 v5 P1 이 적용된 파일입니다'


def sub_n(pattern, repl, s, n, flags=0, label=''):
    """정규식 치환 — 실제 치환 건수가 n 과 다르면 멈춘다."""
    out, k = re.subn(pattern, repl, s, flags=flags)
    assert k == n, f'{label or pattern}: 기대 {n}건, 실제 {k}건'
    return out


def rep_n(old, new, s, n, label=''):
    k = s.count(old)
    assert k == n, f'{label or old[:40]}: 기대 {n}건, 실제 {k}건'
    return s.replace(old, new)


def gq(key, label):
    """용어 '?' 버튼 — 정의 문구는 넣지 않는다(app.js GLOSSARY 에서 읽음)."""
    return (f'<button type="button" class="gl-q" data-gloss="{key}" aria-label="{label} 뜻 보기" '
            f'aria-expanded="false" aria-controls="glTip">?</button>')


# ── 1) 히어로 재배치 + L1 상황판 ────────────────────────────────────
m = re.search(r'(<section class="hero" id="top">\n  <div class="hero-bg" aria-hidden="true"></div>\n  <div class="wrap">\n)'
              r'(    <div class="hero-grid">\n      <div class="hero-main">\n)'
              r'(        <div class="hero-pills">.*?</div>\n)'
              r'(        <div class="ds-strip".*?</div></div>\n)'
              r'(        <h1>.*?</h1>\n)', html, flags=re.S)
assert m, '히어로 앵커를 찾지 못했습니다'
pills, ds, h1 = m.group(3), m.group(4), m.group(5)

L1 = '''    <!-- v5 P1-1 L1 상황판: 세 질문의 답을 첫 화면에. 값은 app.js(paintBoard)가 site-data 필드에서만 채운다(정적 값 없음, 없으면 '—') -->
    <div class="l1-board" role="group" aria-label="첫 화면 상황판 — 장 분위기·위험 신호·확인할 것">
      <article class="l1-card l1-mood" aria-labelledby="l1h-mood">
        <div class="l1-head"><h2 id="l1h-mood"><span class="l1-n" aria-hidden="true">1</span>오늘 장 분위기</h2><span class="l1-asof" data-l1="mood-asof">—</span></div>
        <p class="l1-verdict" data-l1="mood-head">—</p>
        <div class="l1-nums" data-l1="mood-nums"></div>
        <p class="l1-sub" data-l1="mood-sub">—</p>
        <div class="l1-links"><a href="#scorecard">성적표 →</a><a href="#global">글로벌 →</a></div>
      </article>
      <article class="l1-card l1-risk" aria-labelledby="l1h-risk">
        <div class="l1-head"><h2 id="l1h-risk"><span class="l1-n" aria-hidden="true">2</span>내 계좌 위험도</h2><span class="l1-tag">공개 지표로 본 시장 위험 · 계좌 정보 미포함</span></div>
        <p class="l1-verdict" data-l1="risk-head">—</p>
        <div class="l1-nums rows" data-l1="risk-nums"></div>
        <div class="l1-links"><a href="#flow">수급·공매도 →</a><a href="#whale">유동성 →</a></div>
      </article>
      <article class="l1-card l1-check" aria-labelledby="l1h-check">
        <div class="l1-head"><h2 id="l1h-check"><span class="l1-n" aria-hidden="true">3</span>오늘 확인할 것</h2><span class="l1-tag">권유 아님 · 확인 항목</span></div>
        <p class="l1-verdict" data-l1="check-head">—</p>
        <div class="l1-nums rows" data-l1="check-nums"></div>
        <div class="l1-links"><a href="#calendar">일정 →</a><a href="#watch">관심 →</a><a href="#scorecard">성적표 →</a></div>
      </article>
    </div>
'''

HERO_FOLD_OPEN = ('    <details class="l2-fold hero-fold" id="fold-top">\n'
                  '      <summary class="l2-sum"><h2 class="l2-h">지수 4종 · 매크로 방향 점수</h2>'
                  '<span class="l2-line" data-l2="top">—</span><span class="l2-more" aria-hidden="true"></span></summary>\n'
                  '      <div class="l2-body">\n')
new_head = (m.group(1) + pills.replace('        ', '    ', 1) + h1.replace('        ', '    ', 1) + L1 + HERO_FOLD_OPEN
            + m.group(2) + ds)
html = html[:m.start()] + new_head + html[m.end():]

# 히어로 끝: hero-grid / wrap / section 닫힘 사이에 details 닫기
html = rep_n('    </aside>\n      </div>\n    </div>\n  </div>\n</section><section class="section g30" id="guide">',
             '    </aside>\n      </div>\n    </div>\n      </div>\n    </details>\n  </div>\n</section><section class="section g30" id="guide">',
             html, 1, '히어로 닫기')

# ── 2) L2 접기 — 10개 섹션 ──────────────────────────────────────────
SECTIONS = ['guide', 'scorecard', 'global', 'calendar', 'picks', 'sectors', 'flow', 'etf', 'content', 'watch']
for sid in SECTIONS:
    sm = re.search(r'<section class="section([^"]*)" id="' + sid + r'">', html)
    assert sm, sid
    end = html.index('</section>', sm.end())
    body = html[sm.end():end]
    assert '<section' not in body, f'{sid}: 섹션 안에 섹션이 있습니다'
    w0 = body.index('<div class="wrap">\n') + len('<div class="wrap">\n')
    w1 = body.rindex('</div>')          # 섹션 마지막 </div> = .wrap 닫기
    inner = body[w0:w1]
    hm = re.search(r'<h2>(.*?)</h2>', inner, flags=re.S)
    assert hm, f'{sid}: h2 없음'
    inner = inner[:hm.start()] + inner[hm.end():]
    summary = ('<summary class="l2-sum"><h2 class="l2-h">' + hm.group(1) + '</h2>'
               '<span class="l2-line" data-l2="' + sid + '">—</span><span class="l2-more" aria-hidden="true"></span></summary>')
    inner = ('    <!-- v5 P1-1 L2: 제목+요약 1줄만 보이고 본문은 접힘(삭제 없음). 해시·메뉴·검색·뒤로가기로 들어오면 app.js 가 연다 -->\n'
             '    <details class="l2-fold" id="fold-' + sid + '">\n      ' + summary + '\n      <div class="l2-body">\n'
             + inner + '      </div>\n    </details>\n  ')
    body = body[:w0] + inner + body[w1:]
    html = (html[:sm.start()] + '<section class="section' + sm.group(1) + ' l2" id="' + sid + '">'
            + body + html[end:])

# ── 3) 용어 툴팁 '?' (화면에 실제로 있는 용어만) ─────────────────────────
html = rep_n('<em>EV +0.68% · MDD <span data-bind="mdd-kospi100">',
             '<em>EV' + gq('ev', 'EV(기대값)') + ' +0.68% · MDD' + gq('mdd', 'MDD') + ' <span data-bind="mdd-kospi100">',
             html, 1, '성적표 타일 EV·MDD')
html = sub_n(r'<span class="sc-label">수급 이상 T\+1 방향 적중</span>',
             '<span class="sc-label">수급 이상 T+1' + gq('tn', 'T+1·T+5') + ' 방향 적중</span>', html, 1, label='T+1')
html = rep_n('<th>EV</th><th>코스피 대비 초과</th><th>MDD</th>',
             '<th>EV' + gq('ev', 'EV(기대값)') + '</th><th>코스피 대비 초과' + gq('alpha', 'α(초과수익률)') + '</th><th>MDD' + gq('mdd', 'MDD') + '</th>',
             html, 1, '성적표 표 머리')
html = rep_n('<h3>매크로 방향 점수</h3>', '<h3>매크로 방향 점수' + gq('macro', '매크로 방향 점수') + '</h3>', html, 1)
html = rep_n('<span>순유동성</span>', '<span>순유동성' + gq('netliq', '순유동성') + '</span>', html, 1)
html = rep_n('<span>신용 스트레스</span>', '<span>신용 스트레스' + gq('stress', '신용 스트레스') + '</span>', html, 1)
html = rep_n('<span>풋 / 콜 비율</span>', '<span>풋 / 콜 비율' + gq('pcr', '풋/콜 비율') + '</span>', html, 1)
html = rep_n('<span>투자자 예탁금</span>', '<span>투자자 예탁금' + gq('deposit', '투자자 예탁금') + '</span>', html, 1)
html = rep_n('<span>신용융자</span>', '<span>신용융자' + gq('credit', '신용융자') + '</span>', html, 1)
html = rep_n('<div class="sh-sub">숏커버 상위 — ', '<div class="sh-sub">숏커버' + gq('cover', '숏커버') + ' 상위 — ', html, 1)
html = rep_n('<span>무효가 · 신호가 깨지는 가격</span>',
             '<span>무효가' + gq('stop', '무효가') + ' · 신호가 깨지는 가격</span>', html, 5, '무효가(TOP5)')
html = rep_n('<span>손익비 · 진입가·무효가 기준</span>',
             '<span>손익비' + gq('rr', '손익비') + ' · 진입가·무효가 기준</span>', html, 5, '손익비(TOP5)')
# 배지 뒤(배지 글자 안이 아니라 바로 옆)에 붙인다 — 배지 모양을 깨지 않게
html = sub_n(r'(<span class="badge atr-badge"[^>]*>[^<]*</span>)', r'\1' + gq('atr', 'ATR 손절밴드').replace('\\', '\\\\'),
             html, 5, label='ATR 배지')
html = sub_n(r'(<span class="badge sh-badge [a-z]+" title="시장 평균[^"]*">[^<]*</span>)',
             r'\1' + gq('short', '공매도 비중'), html, 5, label='공매도 비중 배지')

# ── 4) 캐시 꼬리표 ────────────────────────────────────────────────
html = rep_n('styles.css?v=20261129-v5p0', 'styles.css?v=20261129-v5p1', html, 1)
html = rep_n('app.js?v=20261129-v5p0', 'app.js?v=20261129-v5p1', html, 1)

path.write_text(html, encoding='utf-8')
print('ok', path, len(html))
