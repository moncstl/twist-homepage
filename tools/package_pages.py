#!/usr/bin/env python3
"""Build a Pages artifact, without changing the source tree or deploying."""
import argparse
import json
from pathlib import Path
import re
import shutil
import tempfile

REQUIRED = (
    "index.html", "implementation.html", "styles.css", "app.js", "sw.js", "robots.txt",
    "manifest.webmanifest", "chart.js", "technical.js", "locale.js", "relationships.js",
    "a2ui-renderer.js", "etf-workbench.js", "decision-journal.js",
    "source-workbench.js", "portfolio-review.js",
    "data/board.json", "data/core.json", "data/detail.json", "data/fed_releases.json",
    "data/guru_battleground.json", "data/master.json", "data/search.json",
    "data/search_rich.json", "data/site_data.json",
    "data/charts/stock-005930.json", "data/charts/index-KOSPI.json",
    "data/charts/metric-VIX.json", "data/charts/metric-BTC.json",
    "icons/apple-touch-icon.png", "icons/favicon-32.png", "icons/icon-192.png",
    "icons/icon-512.png", "icons/icon-maskable-512.png",
)
OPTIONAL = (
    ".nojekyll", "assets/fonts/pretendard/OFL-LICENSE.txt",
    "assets/fonts/pretendard/pretendardvariable-dynamic-subset.css",
    "assets/vendor/lightweight-charts.standalone.production.js",
)
DYNAMIC = {
    "data/charts": r"(?:stock|etf|index|metric)-[A-Za-z0-9^._=-]+\.json",
    "data/stories": r"\d{4}-\d{2}-\d{2}\.json",
    "assets/thumbs": r"[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)",
    "assets/fonts/pretendard/woff2-dynamic-subset": r"[A-Za-z0-9._-]+\.woff2",
}
SANITIZED = "data/guru_battleground.json"


def located(root, name):
    path = root / name
    if any(p.is_symlink() for p in (path, *path.parents) if p != root and root in p.parents):
        raise ValueError(f"Symlink not allowed: {name}")
    return path


def names_to_copy(root):
    selected = set(REQUIRED)
    for name in OPTIONAL:
        if located(root, name).is_file():
            selected.add(name)
    for folder, pattern in DYNAMIC.items():
        path = located(root, folder)
        if not path.exists():
            continue
        if not path.is_dir():
            raise ValueError(f"Expected directory: {folder}")
        for child in path.iterdir():
            if re.fullmatch(pattern, child.name):
                selected.add(f"{folder}/{child.name}")
    for name in selected:
        if not located(root, name).is_file():
            raise ValueError(f"Required regular file missing: {name}")
    return sorted(selected)


def package(source: Path, output: Path):
    source = source.resolve(strict=True)
    output = output.absolute()
    out = output.resolve()
    if output.exists() or output.is_symlink() or source == out or source in out.parents:
        raise ValueError("Output must be a new path outside the source tree")
    members = names_to_copy(source)
    payload = json.loads((source / SANITIZED).read_text(encoding="utf-8"))
    if not isinstance(payload, dict) or not isinstance(payload.get("ai_model"), dict):
        raise ValueError("Unexpected public model format")
    payload["ai_model"].pop("profit_factor", None)
    with tempfile.TemporaryDirectory(dir=out.parent, prefix="pages-build-") as tmp:
        staged = Path(tmp) / "artifact"
        for name in members:
            target = staged / name
            target.parent.mkdir(parents=True, exist_ok=True)
            if name == SANITIZED:
                target.write_text(
                    json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n",
                    encoding="utf-8",
                )
            else:
                shutil.copyfile(source / name, target)
        staged.rename(out)
    return members


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    members = package(args.source, args.output)
    print(f"Prepared {len(members)} Pages files; no deployment was performed.")


if __name__ == "__main__":
    main()
