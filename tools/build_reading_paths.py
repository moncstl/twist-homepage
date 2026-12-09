"""Public in-site reading paths. No new external data or destinations."""
from pathlib import Path
from html import escape
import posixpath, re,sys

ROOT=Path(__file__).resolve().parent.parent
ROUTES={
 'market-briefing.html':('마감 시황','결론을 읽은 뒤 차트와 공식 발표 일정에서 근거를 확인하세요.', [('시장 차트 보기','market-summary.html#home-charts-title'),('경제지표 가이드','reports/market-qa.html')]),
 'market-detail.html':('시장·종목 상세','지수·업종과 종목을 비교하고, 마감 해설과 관련 리포트로 이어집니다.', [('마감 시황 보기','market-briefing.html'),('우리 리포트','reports/index.html')]),
 'reports/index.html':('우리 리포트','종목별 보고서를 읽기 전에 오늘의 시장과 주요 발표를 확인할 수 있습니다.', [('마감 시황 보기','market-briefing.html'),('그림 용어집','glossary/index.html')]),
 'reports/market-qa.html':('경제지표 가이드','발표 전 해석과 확정 발표를 구분해 읽습니다.', [('경제 일정 보기','market-summary.html#public-us-calendar'),('마감 시황 보기','market-briefing.html')]),
 'reports/2026-12-08-autozone.html':('종목 리포트','내용을 읽다가 용어를 확인하거나 다른 리포트로 이동할 수 있습니다.', [('리포트 목록','reports/index.html'),('그림 용어집','glossary/index.html')]),
 'reports/2026-12-08-lig.html':('종목 리포트','내용을 읽다가 용어를 확인하거나 다른 리포트로 이동할 수 있습니다.', [('리포트 목록','reports/index.html'),('그림 용어집','glossary/index.html')]),
 'etf-filings.html':('ETF 편입 공시','공시일과 실제 편입 내역을 구분해서 확인합니다.', [('ETF·종목 찾기','market-summary.html#search'),('공개 자료 범위','source-guide.html')]),
 'glossary/index.html':('그림 용어집','그림과 예시로 용어를 읽고 리포트로 돌아갈 수 있습니다.', [('리포트 목록','reports/index.html'),('시황 분석','market-briefing.html')]),
 'source-guide.html':('자료 출처','공식 자료와 자체 분석, 선택형 외부 시세의 차이를 확인합니다.', [('시장 차트 보기','market-summary.html#home-charts-title'),('시황 분석','market-briefing.html')]),
 'implementation.html':('구현 현황','구현 설명과 실제 운영 화면을 구분합니다.', [('공개 홈 열기','index.html'),('데이터 출처','source-guide.html')])
}
def make(page, title, summary, actions):
    directory=posixpath.dirname(page) or '.'
    rel=lambda p:posixpath.relpath(p,start=directory)
    links=''.join(f'<a href="{escape(rel(p),quote=True)}">{escape(label)}</a>' for label,p in actions)
    return f'<aside class="reading-path" aria-label="이 화면에서 할 수 있는 일"><div><strong>{escape(title)}</strong><p>{escape(summary)}</p></div><nav aria-label="이 화면의 다음 단계">{links}</nav></aside>'
def main():
    for page,(title,summary,actions) in ROUTES.items():
        p=ROOT/page
        html=p.read_text()
        block=make(page,title,summary,actions)
        if '--sync' in sys.argv:
            rel=posixpath.relpath('reading-path.css',start=posixpath.dirname(page) or '.')
            if '<!-- reading-path:start -->' in html:
                html=re.sub(r'<!-- reading-path:start -->.*?<!-- reading-path:end -->','<!-- reading-path:start -->'+block+'<!-- reading-path:end -->',html,count=1,flags=re.S)
            else:
                html=html.replace('</head>',f'<link rel="stylesheet" href="{rel}?v=1"></head>',1)
                # Top of the semantic main, after the page heading when present.
                m=re.search(r'<main(?:\s+[^>]*)?>',html,re.I)
                if m is None:raise ValueError(page)
                h=re.search(r'</h1>',html[m.end():],re.I)
                cut=m.end()+h.end() if h and h.end()<900 else m.end()
                html=html[:cut]+'\n<!-- reading-path:start -->'+block+'<!-- reading-path:end -->\n'+html[cut:]
            p.write_text(html)
        elif block not in html:raise SystemExit(f'Missing or stale action layout: {page}')
        for _,target in actions:
            if not (ROOT/target.split('#',1)[0].split('?',1)[0]).is_file():raise SystemExit(f'Broken target: {page} → {target}')
if __name__=='__main__':main()
