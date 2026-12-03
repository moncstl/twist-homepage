"""로컬 미리보기의 세 화면을 모바일 브라우저로 확인한다."""
import functools
import threading
import time
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from _skill_pack_cli import ToolError, main, parser, require

PREVIEW = Path(__file__).resolve().parents[1] / "work/public_site_preview"
DETAIL = "#detail/stock/003670"
ROUTES = (("", ".hero"), ("#sectors", "#sectors"), (DETAIL, "#detailRoot"))


class Handler(SimpleHTTPRequestHandler):
    """로컬 미리보기 서버에서 요청 경로를 로그에 남기지 않는다."""

    def send_head(self):
        """미리보기 안의 일반 공개 파일만 내보낸다."""
        base = Path(self.directory).resolve()
        path = Path(self.translate_path(self.path))
        resolved = path.resolve()
        if (resolved != path or not resolved.is_relative_to(base)
                or any(part.startswith(".") or part in {"credentials", "30_personal_finance", "dbdump"}
                       for part in resolved.relative_to(base).parts)
                or path.suffix in {".db", ".dump"} or "_key" in path.name):
            self.send_error(404)
            return None
        return super().send_head()

    def log_message(self, *_):
        """브라우저 요청마다 기본 로그가 찍히지 않게 한다."""
        return None


@contextmanager
def serve(root):
    """요청마다 분리된 로컬 서버를 띄우고 검사 후 정리한다."""
    require((root / "index.html").is_file(), "missing_build", 2)
    handler = functools.partial(Handler, directory=str(root.resolve()))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}/"
        finally:
            server.shutdown()
            thread.join()


def browser_api():
    """미설치와 검사 실패를 나눌 수 있게 브라우저 API를 불러온다."""
    try:
        from playwright.sync_api import Error, sync_playwright
    except ImportError:
        raise ToolError("no_playwright", 4) from None
    return Error, sync_playwright


def launch(api, error):
    """캐시된 Chromium만 실행한다."""
    try:
        return api.chromium.launch(timeout=10000)
    except error as exc:
        if not Path(api.chromium.executable_path).is_file():
            raise ToolError("no_chromium", 4) from None
        raise ToolError("chromium_launch_failed", 2) from exc


def local_only(context, origin):
    """브라우저 네트워크 범위를 검사 대상 로컬 서버로 제한한다."""
    def route_request(route):
        """타사 요청에 접속하지 않는다."""
        url = urlsplit(route.request.url)
        if (url.scheme, url.netloc) == (urlsplit(origin).scheme, urlsplit(origin).netloc):
            route.continue_()
        else:
            route.abort()
    context.route("**/*", route_request)


def measure(browser, origin, route, selector, width, error):
    """라우트별 전이·가시성·오류·넘침을 한 번 측정한다."""
    started = time.monotonic()
    context = browser.new_context(viewport={"width": width, "height": 844}, service_workers="block")
    console = []
    overflow = None
    status = "failed"
    try:
        local_only(context, origin)
        page = context.new_page()
        page.set_default_timeout(5000)
        page.on("pageerror", lambda _: console.append("pageerror"))
        page.on("console", lambda message: console.append("console_error") if
                message.type == "error" and not message.text.startswith("Failed to load resource") else None)
        page.on("response", lambda response: console.append("local_http_error") if response.status >= 400
                and urlsplit(response.url).netloc == urlsplit(origin).netloc
                and urlsplit(response.url).path != "/favicon.ico" else None)
        page.goto(origin + route, wait_until="load", timeout=10000)
        panel = page.locator(selector)
        panel.wait_for(state="visible")
        require(bool(panel.inner_text().strip()), "missing_text")
        initial_overflow = page.evaluate("Math.max(0, document.documentElement.scrollWidth - innerWidth)")
        if not route:
            page.locator(".tabbar [data-nav='market']").click()
            page.locator("body[data-screen='market']").wait_for(state="attached")
        elif route == "#sectors":
            page.locator(".tabbar [data-nav='explore']").click()
            page.locator("body[data-screen='explore']").wait_for(state="attached")
        else:
            page.locator("#detailRoot [data-watch]").first.click()
        overflow = max(initial_overflow, page.evaluate("Math.max(0, document.documentElement.scrollWidth - innerWidth)"))
        status = "pass" if not console and not overflow else "failed"
    except (error, ToolError):
        status = "failed"
    finally:
        context.close()
    return {"route": route or "/", "width": width, "status": status, "console_errors": len(console),
            "overflow_px": overflow, "ms": round((time.monotonic() - started) * 1000)}


def measurements(browser, origin, retries, error, detail):
    """각 너비에서 라우트별 결과와 실제 시도 횟수를 남긴다."""
    rows = []
    for route, selector in (*ROUTES[:2], (detail, "#detailRoot")):
        for width in (390, 360):
            for attempt in range(1, retries + 1):
                row = measure(browser, origin, route, selector, width, error)
                if row["status"] == "pass":
                    break
            row["attempts"] = attempt
            rows.append(row)
    return rows


def run(args):
    """빌드와 브라우저가 있는 경우에만 측정한다."""
    require(1 <= args.retries <= 3 and args.detail.startswith("#detail/"))
    with serve(args.path) as origin:
        error, playwright = browser_api()
        with playwright() as api, launch(api, error) as browser:
            rows = measurements(browser, origin, args.retries, error, args.detail)
    return rows, int(any(row["status"] != "pass" for row in rows))


def test():
    """브라우저 실행 없이 실제 재시도와 결과 수를 검증한다."""
    from unittest.mock import patch

    outcomes = [{"status": value} for value in ("failed", "pass") * 6]
    with patch(__name__ + ".measure", side_effect=outcomes) as mock:
        rows = measurements(None, "", 3, RuntimeError, DETAIL)
    assert len(rows) == 6
    assert mock.call_count == 12 and all(row["attempts"] == 2 for row in rows)
    assert all(row["status"] == "pass" for row in rows)
    return 3


if __name__ == "__main__":
    cli = parser(__doc__)
    cli.add_argument("--path", type=Path, default=PREVIEW)
    cli.add_argument("--detail", default=DETAIL)
    cli.add_argument("--retries", type=int, default=3)
    raise SystemExit(main(cli, run, test, "playwright"))
