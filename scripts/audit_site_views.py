#!/usr/bin/env python3
"""세상을비틀다 v6.1 트리와 산출 마크업의 연결을 검사한다."""
import argparse
from collections import Counter
from html.parser import HTMLParser
import json
from pathlib import Path
import re

from build_public_site import ICONS, NAV_TREE, OUT, VIEWS, assign_tabs, nav_labels, tree_html


class ViewDocument(HTMLParser):
    """브라우저에 전달되는 링크와 뷰 속성을 수집한다."""

    def __init__(self, page):
        """문서를 한 번 순회해 정합 검사에 쓸 속성을 보존한다."""
        super().__init__()
        self.nodes = []
        self.feed(page)

    def handle_starttag(self, tag, attrs):
        """속성의 위치와 태그를 함께 보존해 관계를 대조한다."""
        self.nodes.append((tag, dict(attrs)))


def inspect_views(page):
    """트리·레이블·아이콘·정식 라우트의 대상이 일치하는지 확인한다."""
    doc = ViewDocument(page)
    ids = Counter(a["id"] for _, a in doc.nodes if "id" in a)
    routes = {a.get("href") for tag, a in doc.nodes if tag == "a"}
    sections = Counter((a.get("data-site-view"), a.get("id")) for tag, a in doc.nodes if tag == "section")
    leaves = [leaf for _, _, _, branch in NAV_TREE for leaf, _, _ in branch]
    labels = {key for entry in VIEWS.values() for key in entry["tree_path"]}
    catalogs = {lang: nav_labels(lang) for lang in ("ko", "en")}
    checks = {
        "A 트리와 뷰 일대일": len(leaves) == len(set(leaves)) == len(VIEWS) and set(leaves) == set(VIEWS),
        "C 브레드크럼 자리": ids["breadcrumb"] == 1,
        "P 문서 라우트와 대상": all(entry["route"] in routes and sections[view, entry["section"]] == 1
                                  and ids[entry["section"]] == 1 for view, entry in VIEWS.items()),
        "I 아이콘과 번역 키": all(icon in ICONS for _, _, icon, _ in NAV_TREE)
                             and all(all(cat.get(key) for key in labels) for cat in catalogs.values())
                             and all(not re.search(r"[가-힣]", catalogs["en"][key]) for key in labels if key in catalogs["en"]),
        "D 루트 하위 목록": all(ids[f"tnav-{root}"] == 1 for root, _, _, _ in NAV_TREE),
    }
    return [{"state": "PASS" if ok else "FAIL", "name": name} for name, ok in checks.items()]


def main():
    """실제 산출물 검사와 최소 양성·음성 자체검사를 제공한다."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir", type=Path, default=OUT)
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--test", action="store_true")
    args = parser.parse_args()
    if args.test:
        page = assign_tabs(f'<nav id="breadcrumb"></nav>{tree_html(nav_labels())}<main></main>')
        good = inspect_views(page)
        bad = inspect_views(page.replace('href="#view/home"', 'href="#view/missing"'))
        rows = good + [{"state": "PASS" if any(row["state"] == "FAIL" for row in bad) else "FAIL",
                        "name": "자체검사 끊긴 뷰 링크 감지"}]
    else:
        try:
            rows = inspect_views((args.dir / "index.html").read_text(encoding="utf-8"))
        except OSError:
            rows = [{"state": "FAIL", "name": "index.html 산출물 없음"}]
        rows.append({"state": "SKIP", "name": "브라우저 왕복·모바일 렌더", "reason": "정적 검사만 실행"})
    if args.json:
        print(json.dumps(rows, ensure_ascii=False))
    else:
        for row in rows:
            print(f'[{row["state"]}] {row["name"]}', row.get("reason", ""))
    return 3 if any(row["state"] == "FAIL" for row in rows) else 0


if __name__ == "__main__":
    raise SystemExit(main())
