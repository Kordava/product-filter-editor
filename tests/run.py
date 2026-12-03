"""Run the browser checks against the static app using local Chrome."""

import argparse
import functools
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread


class Receipt(HTMLParser):
    """Read the result element from Chrome's serialized DOM."""

    def __init__(self):
        """Start without an observed result element."""
        super().__init__()
        self.state = None
        self.message = ""
        self.in_result = False

    def handle_starttag(self, tag, attrs):
        """Find the browser suite's result element."""
        attributes = dict(attrs)
        if tag == "pre" and attributes.get("id") == "result":
            self.state = attributes.get("data-state")
            self.in_result = True

    def handle_endtag(self, tag):
        """Stop collecting text at the end of the result element."""
        if tag == "pre":
            self.in_result = False

    def handle_data(self, data):
        """Collect the human-readable browser result."""
        if self.in_result:
            self.message += data


def run_browser(directory, chrome, demo):
    """Serve the app over loopback and require the browser's positive receipt."""
    handler = functools.partial(SimpleHTTPRequestHandler, directory=directory)
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        server_thread = Thread(target=server.serve_forever)
        server_thread.start()
        try:
            url = f"http://127.0.0.1:{server.server_port}/tests/browser.html"
            if demo:
                url += "?demo"
            with TemporaryDirectory(prefix="product-filter-chrome-") as profile:
                outcome = subprocess.run(
                    [
                        chrome, "--headless", "--disable-background-networking", "--no-first-run",
                        f"--user-data-dir={profile}", "--virtual-time-budget=3000", "--dump-dom", url,
                    ],
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    timeout=20,
                    check=False,
                )
        finally:
            server.shutdown()
            server_thread.join()
    if outcome.returncode:
        raise SystemExit(outcome.stderr or f"Chrome exited with status {outcome.returncode}.")

    receipt = Receipt()
    receipt.feed(outcome.stdout)
    if receipt.state != "pass":
        raise SystemExit(receipt.message or "Chrome returned no browser test receipt.")
    print(receipt.message)


def main():
    """Run the full suite or verify the demo against an installed copy."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--demo", type=Path, help="verify the demo against this installed web directory")
    args = parser.parse_args()
    chrome = shutil.which(os.environ.get("CHROME", "google-chrome"))
    if not chrome:
        parser.exit(1, "Google Chrome is required. Set CHROME to its executable if needed.\n")

    root = Path(__file__).resolve().parents[1]
    if args.demo is None:
        run_browser(root, chrome, demo=False)
        return
    if not (args.demo / "index.html").is_file():
        parser.error("--demo must point to a directory containing index.html")
    with TemporaryDirectory(prefix="product-filter-demo-") as directory:
        root_copy = Path(directory)
        shutil.copytree(args.demo, root_copy / "web")
        shutil.copytree(root / "tests", root_copy / "tests")
        run_browser(root_copy, chrome, demo=True)


if __name__ == "__main__":
    main()
