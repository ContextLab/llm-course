#!/usr/bin/env python3
"""Open the course home page and check what it shows from slides/README.md.

The page turns the README into the schedule in the browser.  This checks that no
markdown is left showing, and that every link in the schedule can be clicked.

    pip install playwright        (it uses the Chrome that is already installed)
    python scripts/check-homepage.py
"""
from datetime import datetime
import functools
import http.server
import re
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
READ_PAGE = """() => {
  const box = document.getElementById('weeks-container');
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  const text = [];
  while (walk.nextNode()) text.push(walk.currentNode.textContent);
  return {text, links: [...box.querySelectorAll('a')].map(a => a.getAttribute('href'))};
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def schedule_links():
    """Every (week, line, address) in the weekly part of slides/README.md."""
    week = None
    for line in (ROOT / "slides/README.md").read_text().splitlines():
        if line.startswith("## "):
            m = re.match(r"## Week (\d+):", line)
            week = m and m[1]
        elif week:
            for url in re.findall(r"\]\(((?:[^()\s]|\([^()\s]*\))+)\)", line):
                # the page swaps these for relative addresses
                yield week, line, re.sub(r"^https://contextlab\.github\.io/llm-course/(demos|slides)/", r"./\1/", url)


def main():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    problems = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        page = browser.new_page()
        page.on("pageerror", lambda e: problems.append(f"error on the page: {e}"))
        page.goto(f"http://127.0.0.1:{server.server_port}/")
        page.wait_for_selector("#week10 .lecture-card", state="attached")
        shown = page.evaluate(READ_PAGE)
        browser.close()
    server.shutdown()

    for text in shown["text"]:
        if re.search(r"\]\(|\*\*|`|(^|\s)\*\S", text):
            problems.append(f"markdown showing: {text.strip()[:150]}")
    for day, number in re.findall(r"^\| \w{3} (\w{3} \d+)[^|]*\| Lecture (\d+) \|", (ROOT / "admin/syllabus.md").read_text(), re.M):
        date = datetime.strptime(f"2027 {day}", "%Y %b %d")
        label = [t for t in shown["text"] if re.search(rf" - Lecture {number}$", t.strip())]
        if len(label) != 1 or not label[0].startswith(f"{date:%A}") or f", {date:%B} {date.day} - " not in label[0]:
            problems.append(f"Lecture {number} should be on {date:%A, %B} {date.day}, but the page says {label}")
    links = list(schedule_links())
    if len(links) < 100:
        problems.append(f"only {len(links)} links found in slides/README.md")
    for week, line, url in links:
        if url not in shown["links"]:
            problems.append(f"week {week}, not clickable: {url} in {line.strip()[:110]}")

    print(f"{len(links)} links in the schedule, {len(shown['links'])} on the page")
    for problem in problems:
        print("FAIL", problem)
    print(f"{len(problems)} problems" if problems else "Home page is fine")
    return bool(problems)


if __name__ == "__main__":
    sys.exit(main())
