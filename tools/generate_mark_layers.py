#!/usr/bin/env python3
"""투명 마크 레이어 생성기 (비공개 빌드 전용 도구).

`chart.html`의 '일봉 1년' 고정 뷰와 같은 축(날짜=봉 인덱스, 가격=선형)에 맞춘
투명 배경 PNG 마크 레이어를 만든다. 레이어에는 글자·숫자·산식이 들어가지 않는다.
계산은 이 스크립트(공개 산출물에 포함되지 않음)에서만 하고, 웹에는 PNG만 내려간다.

축 규격 (chart.html draw()와 동일)
  x = (i - i0) / (i1 - i0)       i0=0, i1=len(rows)-1  → 이미지 폭 0..W
  y = 1 - (v - lo) / (hi - lo)  hi = max(high) + 0.06*span, lo = min(low) - 0.06*span
  → 이미지 높이 0..H

사용:
    python3 tools/generate_mark_layers.py                 # data/daily/index.json 의 전체 차트 종목
    python3 tools/generate_mark_layers.py 005930 NVDA     # 지정 종목만(기존 항목은 유지)
"""

# NOTE: 표본 5종목이 아니라 차트 페이지가 제공하는 전 종목을 기본 대상으로 한다.
from __future__ import annotations

import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
DAILY = ROOT / "data" / "daily"
OUT = ROOT / "data" / "chart-layers"

W, H = 1000, 560          # 레이어 기준 크기(브라우저에서 플롯 영역에 맞춰 늘려 그린다)
S = 3                     # 슈퍼샘플링 배율(안티에일리어싱)
KST = timezone(timedelta(hours=9))

SAMPLE_TICKERS = ["005930", "000500", "247540", "NVDA", "AAPL"]


def chart_tickers():
    """차트 페이지(data/daily/index.json)가 제공하는 전 종목 — 없으면 표본."""
    manifest = DAILY / "index.json"
    if manifest.exists():
        try:
            meta = json.loads(manifest.read_text(encoding="utf-8"))
            codes = [c for c in meta if (DAILY / f"{c}.json").exists()]
            if codes:
                return codes
        except json.JSONDecodeError:
            pass
    return SAMPLE_TICKERS

# 마크 정의 — 레이어 키, 파일 접미사, 색
MARKS = {
    "lead":    {"color": (240, 163, 94, 255),  "label": "선점 마크"},
    "diverge": {"color": (143, 184, 255, 255),  "label": "수급 역행"},
    "core":    {"color": (255, 146, 142, 255),  "label": "핵심 신호"},
}


def load_rows(ticker: str):
    path = DAILY / f"{ticker}.json"
    if not path.exists():
        raise SystemExit(f"일봉 파일 없음: {path}")
    data = json.loads(path.read_text(encoding="utf-8"))
    rows = data.get("rows") or []
    if len(rows) < 40:
        raise SystemExit(f"봉이 너무 적음: {ticker} ({len(rows)})")
    return data, rows


def axis(rows):
    """chart.html draw()의 1년 고정 뷰와 같은 hi/lo."""
    hi = max(r[2] for r in rows)
    lo = min(r[3] for r in rows)
    span = (hi - lo) or 1.0
    return hi + span * 0.06, lo - span * 0.06


def detect(rows):
    """마크 위치 계산 — 이 파일 밖으로 나가지 않는다(공개 산출물 비노출)."""
    n = len(rows)
    closes = [r[4] for r in rows]
    vols = [r[5] if len(r) > 5 else 0 for r in rows]
    lead, diverge, core = [], [], []
    for i in range(20, n):
        o, h, l, c = rows[i][1], rows[i][2], rows[i][3], rows[i][4]
        rng = (h - l) or 1e-9
        avg_vol = sum(vols[i - 20:i]) / 20.0
        # 거래량이 20일 평균의 1.5배 이상이고 양봉을 상단에서 마감 → 선점 신호
        if avg_vol > 0 and vols[i] >= 1.5 * avg_vol and c > o and (c - l) / rng >= 0.45:
            lead.append(i)
        # 하락 마감이지만 저가에서 크게 되돌린 거래량 증가 → 수급 역행
        if avg_vol > 0 and vols[i] >= 1.1 * avg_vol and c < o and (c - l) / rng >= 0.5:
            diverge.append(i)
        # 직전 60봉 종가 최고를 넘겨 마감 → 핵심 신호
        if i >= 60 and c > max(closes[i - 60:i]):
            core.append(i)
    return {"lead": lead, "diverge": diverge, "core": core}


def new_canvas():
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def px(i, n):
    return (i / (n - 1)) * (W * S - 1)


def py(v, hi, lo):
    return (1 - (v - lo) / (hi - lo)) * (H * S - 1)


def dashed_v(draw, x, y0, y1, color, width=2, dash=10, gap=9):
    y = y0
    while y < y1:
        draw.line([(x, y), (x, min(y + dash, y1))], fill=color, width=width)
        y += dash + gap


def triangle(draw, cx, cy, size, color, up=True, fill=None):
    if up:
        pts = [(cx, cy - size), (cx - size * 0.9, cy + size * 0.7), (cx + size * 0.9, cy + size * 0.7)]
    else:
        pts = [(cx, cy + size), (cx - size * 0.9, cy - size * 0.7), (cx + size * 0.9, cy - size * 0.7)]
    draw.polygon(pts, fill=fill, outline=color, width=max(2, int(1.6 * S)))


def diamond(draw, cx, cy, size, color, width):
    pts = [(cx, cy - size), (cx + size, cy), (cx, cy + size), (cx - size, cy)]
    draw.line(pts + [pts[0]], fill=color, width=width)


def render(mark, rows, hi, lo):
    n = len(rows)
    img, d = new_canvas()
    color = MARKS[mark]["color"]
    soft = (color[0], color[1], color[2], 46)
    size = 9 * S
    lw = max(2, int(1.5 * S))

    hits = detect(rows)[mark]
    for i in hits:
        o, h, l, c = rows[i][1], rows[i][2], rows[i][3], rows[i][4]
        x = px(i, n)
        yl, yh, yc = py(l, hi, lo), py(h, hi, lo), py(c, hi, lo)
        if mark == "lead":
            d.rectangle([x - 2 * S, yh, x + 2 * S, yl], fill=soft)
            dashed_v(d, x, yh, yl, color, width=2, dash=7 * S, gap=6 * S)
            triangle(d, x, yl + size * 1.5, size, color, up=True, fill=None)
        elif mark == "diverge":
            d.rectangle([x - 2 * S, yh, x + 2 * S, yl], fill=soft)
            dashed_v(d, x, yh, yl, color, width=2, dash=4 * S, gap=6 * S)
            triangle(d, x, yh - size * 1.5, size, color, up=False, fill=None)
        else:  # core
            d.rectangle([x - 2 * S, yh, x + 2 * S, yh + (yl - yh) * 0.25], fill=soft)
            diamond(d, x, yh - size * 2, size, color, lw)
            d.line([(x - size * 1.6, yc), (x + size * 1.6, yc)], fill=color, width=lw)
    return img.resize((W, H), Image.LANCZOS)


def main(argv):
    explicit = [t for t in argv[1:] if not t.startswith("-")]
    tickers = explicit or chart_tickers()
    OUT.mkdir(parents=True, exist_ok=True)
    manifest_path = OUT / "index.json"
    manifest = {"generated": datetime.now(KST).strftime("%Y-%m-%d %H:%M KST"),
                "plot": {"width": W, "height": H}, "tickers": {}}
    if manifest_path.exists():
        try:
            old = json.loads(manifest_path.read_text(encoding="utf-8"))
            manifest["tickers"] = old.get("tickers", {})
        except json.JSONDecodeError:
            pass

    for t in tickers:
        data, rows = load_rows(t)
        hi, lo = axis(rows)
        made = []
        for mark in MARKS:
            img = render(mark, rows, hi, lo)
            path = OUT / f"{t}_{mark}.png"
            img.save(path, "PNG", optimize=True)
            made.append(f"{t}_{mark}.png ({path.stat().st_size // 1024}KB)")
        manifest["tickers"][t] = {
            "marks": list(MARKS),
            "bars": len(rows),
            "from": rows[0][0],
            "to": rows[-1][0],
            "files": {m: f"{t}_{m}.png" for m in MARKS},
            "generated": datetime.now(KST).strftime("%Y-%m-%d"),
        }
        print(t, "→", ", ".join(made))

    # 파일이 없는 옛 항목은 지운다(chart.html 이 없는 PNG 를 찾지 않게)
    for code in list(manifest["tickers"]):
        entry = manifest["tickers"][code]
        if not all((OUT / f).exists() for f in (entry.get("files") or {}).values()):
            manifest["tickers"].pop(code)

    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("index:", manifest_path.relative_to(ROOT), "tickers:", len(manifest["tickers"]))


if __name__ == "__main__":
    main(sys.argv)
