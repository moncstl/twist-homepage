"""역할: 홈페이지 발행 작업자 연결. 언제: 3차 발행.
입력: 승인된 HTML 산출물. 출력: 스캔 결과 또는 발행 작업자 요청. 실패: 개인정보 exit 3.
"""
import argparse
from pathlib import Path
import subprocess
import sys
import tempfile

from osmu_domain_loader import ROOT


def check(path, scanner=ROOT / "scripts/gh_privacy_scan.py"):
    """파일 하나만 격리해 검사하고 스캐너 오류 시 배포를 차단한다."""
    if path.is_symlink() or not path.is_file() or path.suffix.lower() != ".html":
        return False
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "artifact.html").write_bytes(path.read_bytes())
        try:
            scanned = subprocess.run([sys.executable, str(scanner), "--path", tmp, "--max-bytes", "0"],
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=20)
        except (OSError, subprocess.TimeoutExpired):
            return False
        return scanned.returncode == 0


def main():
    """배포 직전 스캔과 자체 검증을 실행한다."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", nargs="?", type=Path)
    parser.add_argument("--selftest", action="store_true")
    args = parser.parse_args()
    if args.selftest:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "test.html"
            path.write_text("<p>공개 문서</p>")
            assert check(path)
            path.write_text("010" + "-2387-" + "5831")
            assert not check(path)
        print("PASS osmu_publish_homepage")
        return 0
    return 0 if args.artifact and check(args.artifact) else 3


if __name__ == "__main__":
    raise SystemExit(main())
