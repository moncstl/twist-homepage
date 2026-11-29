#!/usr/bin/env python3
"""WEB-20261129-v5-p0 — 데이터·정적 HTML 일괄 패치 (P0-1).

왜 스크립트로 하나: index.html 은 저장소 밖 생성기(build_public_site.py)가 만든 정적 산출물이라
같은 패턴이 종목 카드 5장·타임라인 5벌·일정표·우측 패널에 반복된다. 손으로 고치면 빠지는 곳이 생기므로
치환마다 기대 건수를 assert 로 확인한다. 한 번만 실행한다(두 번 실행하면 assert 에서 멈춘다).

순서: data/site_data.json 수정 → 같은 객체로 인라인 사본(thumbs 제외) 재생성 → 정적 HTML 치환.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else '.').resolve()
DATA_P = ROOT / 'data' / 'site_data.json'
HTML_P = ROOT / 'index.html'
DOW = '월화수목금토일'


def md(iso: str) -> str:
    """'2026-11-30' → '11/30(월)' — 화면 기존 표기와 같은 꼴로 맞춘다."""
    d = dt.date.fromisoformat(iso)
    return f'{d.month}/{d.day}({DOW[d.weekday()]})'


def prev_weekday(iso: str) -> str:
    """반영일 직전 평일 — 생성기가 15:30 이후 발표를 '다음 한국 거래일'로 민 규칙을 거꾸로 푼다."""
    d = dt.date.fromisoformat(iso) - dt.timedelta(days=1)
    while d.weekday() >= 5:
        d -= dt.timedelta(days=1)
    return d.isoformat()


def announce(ev: dict) -> dict:
    """예정 이벤트 한 건의 발표 시각 원천(announce_at)과 표시 문구를 만든다.

    - date 는 '한국장 반영일'로만 쓴다(생성기 기존 의미 그대로).
    - time 은 원천(경제 일정) KST 발표 시각. 15:30(한국장 마감) 이후 발표는 생성기가 반영일을 다음 거래일로
      밀었으므로 발표일 = 반영일의 직전 평일. 장 시작 전(15:30 이전) 발표는 발표일 = 반영일.
    - 시각이 원천에 없으면 날짜만(announce_at='YYYY-MM-DD') + '시각 미확인'. 추정 시각을 채우지 않는다.
    - 일자 자체가 미확인이면 announce_at=None → 화면에서 ＋일정 버튼을 숨긴다.
    """
    date = ev.get('date') or ev.get('iso') or ''
    time = (ev.get('time') if 'time' in ev else ev.get('t')) or ''
    name = ev.get('name') or ev.get('n') or ''
    if not date or '일자 미확인' in name:
        return {'announce_at': None, 'announce_basis': '일자 미확인 — 일정 저장 불가',
                'announce_label': (md(date) + ' · 일자 미확인') if date else '일자 미확인'}
    if not re.match(r'^\d{2}:\d{2}$', time):
        return {'announce_at': date, 'announce_basis': '원천에 발표 시각 없음 — 날짜만',
                'announce_label': md(date) + ' · 시각 미확인'}
    if time >= '15:30':
        a_date = prev_weekday(date)
        basis = '원천 KST 시각 · 한국장 마감 뒤 발표라 반영일의 직전 평일이 발표일'
        tail = '한국장 반영 ' + md(date)
    else:
        a_date = date
        basis = '원천 KST 시각 · 한국장 개장 전 발표라 반영일과 같은 날'
        tail = '한국장 반영 같은 날'
    return {'announce_at': f'{a_date}T{time}+09:00', 'announce_basis': basis,
            'announce_label': f'{md(a_date)} {time} 발표 · {tail}'}


def patch_data(d: dict) -> dict:
    """데이터 원천 수정 — 발표 시각 필드 추가, 2주 일정표 기준시각 교정. 기존 키는 지우지 않는다."""
    # 2-6③ 기준시각: 13:16 은 장중 갱신 시각이었으나 카드의 11/27 값은 15:30 종가(+4.34%, 4,915.68)다.
    assert d['calendar']['as_of'] == '2026-11-27(금) 13:16', d['calendar']['as_of']
    last = d['calendar']['history'][-1]
    assert last['iso'] == '2026-11-27' and last['close'] == 4915.68
    d['calendar']['as_of'] = '2026-11-27(금) 15:30 종가'

    n = 0
    lists = [d['schedule']] + [t.get('future') or [] for t in d['timelines'].values()]
    lists += [(p.get('timeline') or {}).get('future') or [] for p in d['picks']]
    for lst in lists:
        for ev in lst:
            ev.update(announce(ev))
            n += 1
    # 달력 칸 이벤트(cal_days[].events: t/n/tag) 는 짧은 키를 쓰므로 at/al 로 붙인다.
    for day in d['cal_days']:
        if day.get('kind') == 'past':
            continue
        for ev in day.get('events') or []:
            a = announce({'date': day['iso'], 't': ev.get('t'), 'n': ev.get('n')})
            ev['at'] = a['announce_at']
            ev['al'] = a['announce_label']
            n += 1
    print('announce_at 추가:', n, '건')
    return d


def sub_count(pat: str, repl, s: str, expect: int, flags=0) -> str:
    """정규식 치환 + 기대 건수 확인(빠짐·과치환을 막는다)."""
    out, k = re.subn(pat, repl, s, flags=flags)
    assert k == expect, f'{pat[:60]} → {k}건(기대 {expect})'
    return out


def rep_count(old: str, new: str, s: str, expect: int) -> str:
    """문자열 치환 + 기대 건수 확인."""
    k = s.count(old)
    assert k == expect, f'{old[:60]} → {k}건(기대 {expect})'
    return s.replace(old, new)


def patch_picks(s: str, d: dict) -> str:
    """2-4·2-5 종목 카드 — 손익비를 (값, 기준) 쌍으로, 무효가·ATR 손절밴드를 이름으로 구분한다."""
    for p in d['picks']:
        code, a = p['ticker'], p['atr']
        m = re.search(r'<article class="pick reveal" id="pick-' + code + r'">.*?</article>', s, re.S)
        assert m, code
        card = m.group(0)
        # 카드 손익비 = (참고 목표 − 1차 관찰가) ÷ (1차 관찰가 − 무효가) — 포지션 계산기와 같은 기준.
        rr = round((p['target'] - p['entry1']) / (p['entry1'] - p['stop']), 2)
        assert abs(rr - p['rr']) < 0.006, (code, rr, p['rr'])
        rr_html = f'<div class="cell rr"><span>손익비</span><b>{p["rr"]}</b><em>백테스트 기준</em></div>'
        card = rep_count(rr_html,
                         f'<div class="cell rr"><span>손익비 · 진입가·무효가 기준</span><b>{p["rr"]:.2f}</b>'
                         f'<em>ATR 밴드 기준 손익비 {a["rr"]:.2f}</em></div>', card, 1)
        # 무효가 이름 + ATR 대비 배수(무효 폭 ÷ 20일 ATR%) — 좁은 손절인지 한눈에 보이게 한다.
        stop_pct = abs(p['stop'] / p['entry1'] - 1) * 100
        ratio = stop_pct / a['atr_pct']
        card = sub_count(r'<div class="cell stop"><span>무효 기준</span>\s*<b>([^<]*)</b><em>([^<]*)</em></div>',
                         lambda mm: (f'<div class="cell stop"><span>무효가 · 신호가 깨지는 가격</span>\n            '
                                     f'<b>{mm.group(1)}</b><em>{mm.group(2)} · ATR 대비 {ratio:.2f}배</em></div>'),
                         card, 1)
        card = sub_count(r'<span class="badge atr-badge" title="20일 ATR · 변동성 기준 손절 참고폭">📐 ATR ([0-9.]+)% · 손절밴드 ',
                         r'<span class="badge atr-badge" title="20일 ATR · 변동성 기준 참고폭(무효가와 다른 값)">📐 ATR \1% · ATR 손절밴드 ',
                         card, 1)
        # 계산기 — data-stop 이 카드 무효가와 같은지 확인하고, 어느 기준을 쓰는지 문장으로 적는다.
        assert f'data-entry="{p["entry1"]}" data-stop="{p["stop"]}"' in card, code
        card = rep_count('<span>백테스트 기준 · 권유 아님</span>', '<span>무효가 기준 · 권유 아님</span>', card, 1)
        card = sub_count(r'<span class="pc-note">20일 ATR ([0-9.]+)% · 변동성 기준 손절 참고폭 ([^<]*)</span>',
                         lambda mm: (f'<span class="pc-note">20일 ATR {mm.group(1)}% · ATR 손절밴드(변동성 기준 참고폭) '
                                     f'{mm.group(2)} · ATR 밴드 기준 손익비 {a["rr"]:.2f} — 수량 계산에는 쓰지 않습니다</span>'),
                         card, 1)
        card = sub_count(r'<p class="pc-note">진입 ([0-9,]+)원 · 무효 ([0-9,]+)원 기준\. 1회 허용 손실을 넘지 않는 수량만 계산합니다\(수수료·세금 제외\)\.</p>',
                         r'<p class="pc-note">1회 허용 손실은 <b>무효가</b> 기준입니다 — 진입 \1원 · 무효가 \2원. 허용 손실을 넘지 않는 수량만 계산합니다(수수료·세금 제외).</p>',
                         card, 1)
        s = s[:m.start()] + card + s[m.end():]
    return s


def patch_events(s: str, d: dict) -> str:
    """2-6① 예정 이벤트 표시 — 발표 시각과 한국장 반영일을 함께 적고, ＋일정 버튼은 announce_at 으로 만든다."""
    evs = d['schedule']
    by_key = {}
    for ev in evs:
        by_key.setdefault((md(ev['date']) + ((' ' + ev['time']) if ev['time'] else ''), html.escape(ev['name'], quote=False)), ev)

    def label_for(text: str, after: str):
        # 같은 표시 문자열(날짜+시각) 뒤 600자 안에 이벤트 이름이 나오면 그 이벤트로 본다.
        for (k, nm), ev in by_key.items():
            if k == text.strip() and nm in after[:900]:
                return ev
        return None

    cnt = {'sched-when': 0, 'tlp-date': 0, 'rev-d': 0}

    def repl(mm):
        kind = mm.group('k1') or mm.group('k2')
        ev = label_for(mm.group('t'), s[mm.end():])
        if not ev:
            return mm.group(0)
        cnt[kind] += 1
        lab = html.escape(ev['announce_label'], quote=False)
        if mm.group('k1'):
            return f'<td class="sched-when">{lab}</td>'
        return f'<span class="{kind}">{lab}</span>'

    s = re.sub(r'<td class="(?P<k1>sched-when)">(?P<t>[^<]*)</td>|<span class="(?P<k2>tlp-date|rev-d)">(?P<t2>[^<]*)</span>',
               lambda mm: repl(_norm(mm)), s)
    print('예정 이벤트 표시 교체:', cnt)
    # 일정표 14 + 타임라인 5종목×10 + 우측 패널 4
    assert cnt == {'sched-when': 14, 'tlp-date': 50, 'rev-d': 4}, cnt

    # ＋일정 버튼 — data-ics-date/time(반영일·시각 섞임) → data-ics-at(발표 시각 원천). 없으면 버튼 제거.
    def btn(mm):
        name = html.unescape(mm.group(1))
        ev = next(e for e in evs if e['name'] == name)
        if not ev['announce_at']:
            return ''
        return (f'<button class="ics-btn" type="button" data-ics-name="{mm.group(1)}" '
                f'data-ics-at="{ev["announce_at"]}" aria-label="일정 파일로 저장">＋일정</button>')
    s = sub_count(r'<button class="ics-btn" type="button" data-ics-name="([^"]*)" data-ics-date="[^"]*" data-ics-time="[^"]*" aria-label="일정 파일로 저장">＋일정</button>',
                  btn, s, 4)
    return s


class _M:
    """re.Match 두 갈래(td/span)를 한 모양으로 다루기 위한 얇은 감싸개."""
    def __init__(self, m):
        self.m = m
    def group(self, k=0):
        if k == 't':
            return self.m.group('t') if self.m.group('t') is not None else self.m.group('t2')
        return self.m.group(k)
    def end(self):
        return self.m.end()


def _norm(m):
    return _M(m)


def patch_html(s: str, d: dict) -> str:
    """정적 HTML 치환 — 성적표·표기·카드·이벤트·기준시각·모바일 기준시각 칩."""
    # 2-1 MDD: 타일이 표와 같은 필드(scorecard.bench kospi100·T1 corrected_mdd_pct)를 쓰게 한다.
    row = next(r for r in d['scorecard']['bench']['rows'] if r['strategy'] == 'kospi100' and r['horizon'] == 'T1')
    mdd = row['corrected_mdd_pct']
    mdd_txt = ('−' if mdd < 0 else '+') + f'{abs(mdd):.2f}%' if mdd is not None else '—'
    assert mdd_txt == '−1.84%', mdd_txt
    s = rep_count('<span class="sc-label">코스피100 실제 매매 (경로)</span>',
                  '<span class="sc-label">코스피100 가상 체결 (경로)</span>', s, 1)
    s = rep_count('<em>EV +0.68% · MDD 0.00%</em>',
                  f'<em>EV +0.68% · MDD <span data-bind="mdd-kospi100">{mdd_txt}</span></em>', s, 1)
    s = rep_count('<td class="num up">+0.68%</td><td class="num down">−1.63%<em>α</em></td><td class="num">−1.84%</td>',
                  f'<td class="num up">+0.68%</td><td class="num down">−1.63%<em>α</em></td><td class="num" data-bind="mdd-kospi100">{mdd_txt}</td>',
                  s, 1)
    # MDD 정의: 실제 산출(−1.84%)은 건별 가상 체결 수익률을 신호 순서대로 누적한 곡선의 최대 낙폭이다.
    # 신호일별 평균으로 묶으면 두 날 모두 플러스라 0.00% 가 나와 타일과 표가 갈렸다.
    s = rep_count('MDD는 신호일별 누적 수익률의 최대 낙폭입니다.',
                  'MDD는 건별 가상 체결 수익률을 신호 순서대로 누적했을 때의 최대 낙폭입니다(신호일별 평균으로 묶지 않습니다).',
                  s, 1)
    # 성적표 표의 손익비는 종목 카드 손익비와 다른 지표(평균 이익 ÷ 평균 손실)라 이름에 기준을 넣는다.
    s = rep_count('<th>MDD</th><th>손익비</th>',
                  '<th>MDD</th><th title="이긴 건 평균 수익 ÷ 진 건 평균 손실">평균 손익비</th>', s, 1)

    # 2-3 근거 없는 '백테스트 기준' — 실제 계산 기준(신호 가격·무효가)으로 바꾼다.
    s = rep_count('무효 기준을 백테스트 기준으로 정리했고', '무효 기준을 신호 가격 기준으로 정리했고', s, 2)
    s = patch_picks(s, d)
    assert '백테스트' not in s

    # 2-6 이벤트 표시·버튼
    s = patch_events(s, d)

    # 2-6③ 2주 일정표 기준시각 — 하드코딩 대신 calendar.as_of 한 필드에 묶는다(app.js 가 같은 값으로 다시 채움).
    s = rep_count('<span class="asof-chip">기준 2026-11-27(금) 13:16</span>',
                  '<span class="asof-chip" data-bind="calendar.as_of">기준 ' + html.escape(d['calendar']['as_of']) + '</span>', s, 1)

    # 3-3(a) 모바일 첫 화면 기준시각 — 한 줄 칩 + 펼치기. 목록은 지우지 않고 .ds-list 로 감싼다.
    m = re.search(r'<div class="ds-strip" role="group" aria-label="지표별 데이터 기준 시각">(.*?)<p>(.*?)</p></div>', s, re.S)
    assert m
    first = re.search(r'코스피 <b>(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2}) 마감</b>', m.group(1))
    chip = f'기준 {int(first.group(2))}/{int(first.group(3))} {first.group(4)} 마감'
    new = ('<div class="ds-strip" role="group" aria-label="지표별 데이터 기준 시각">'
           f'<button class="ds-toggle" type="button" aria-expanded="false" aria-controls="dsList">{chip} '
           '<span class="ds-i" aria-hidden="true">ⓘ</span><span class="sr-only">지표별 기준 시각 펼치기</span></button>'
           f'<div class="ds-list" id="dsList">{m.group(1)}<p>{m.group(2)}</p></div></div>')
    s = s[:m.start()] + new + s[m.end():]
    return s


def main() -> None:
    d = json.loads(DATA_P.read_text(encoding='utf-8'))
    d = patch_data(d)
    # data/site_data.json — 기존 서식(indent=1, ensure_ascii=False, 끝 줄바꿈 없음) 유지
    DATA_P.write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')

    s = HTML_P.read_text(encoding='utf-8')
    lines = s.split('\n')
    idx = next(i for i, l in enumerate(lines) if l.startswith('<script type="application/json" id="site-data">'))
    body = '\n'.join(lines[:idx]), '\n'.join(lines[idx + 1:])
    head = patch_html(body[0], d)
    tail = patch_html_tail(body[1])
    inline = {k: v for k, v in d.items() if k != 'thumbs'}
    js = json.dumps(inline, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    out = head + '\n<script type="application/json" id="site-data">' + js + '</script>\n' + tail
    HTML_P.write_text(out, encoding='utf-8')
    print('완료')


def patch_html_tail(s: str) -> str:
    """인라인 JSON 뒤쪽(스크립트 태그) — 캐시 무효화를 위해 app.js 버전 꼬리표만 올린다."""
    return s


if __name__ == '__main__':
    main()
