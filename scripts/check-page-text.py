#!/usr/bin/env python3
"""Check that the pages from build-pages.py say what their markdown files say.

Renders each markdown file with markdown-it (a standard renderer), and compares it
with our page: every piece of code has to be identical, and so do the words and symbols.

    uv run --with markdown-it-py --with beautifulsoup4 python scripts/check-page-text.py
"""

import difflib
import importlib.util
import sys
from pathlib import Path

from bs4 import BeautifulSoup
from markdown_it import MarkdownIt

ROOT = Path(__file__).parent.parent
spec = importlib.util.spec_from_file_location("build_pages", ROOT / "scripts/build-pages.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


def code(html):
    return [" ".join(c.get_text().split()) for c in BeautifulSoup(html, "html.parser").find_all("code")]


def words(html):
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup.find_all(["p", "li", "td", "th", "h1", "h2", "h3", "h4", "br", "pre"]):
        tag.append(" ")
    return soup.get_text().replace("–", "--").split()


def compare(name, ours, standard):
    problems = [
        (" ".join(standard[a:b]), " ".join(ours[c:d]))
        for kind, a, b, c, d in difflib.SequenceMatcher(None, standard, ours, autojunk=False).get_opcodes()
        if kind != "equal"
    ]
    for should, does in problems:
        print(f"{name}: should say {should[:110]!r}, but says {does[:110]!r}")
    return len(problems)


def main():
    sources = {"syllabus": ROOT / "admin/syllabus.md", "assignments": ROOT / "assignments/README.md", "coding-agents": ROOT / "admin/coding-agents.md"}
    sources |= {dest: ROOT / "assignments" / sub / "README.md" for _, dest, sub in build.ASSIGNMENT_DIRS}
    bad = 0
    for name, path in sources.items():
        text = path.read_text().replace("- [ ] ", "- ")  # the pages show checklists as plain lists
        if name not in ("syllabus", "assignments", "coding-agents"):
            text = build.strip_submission_box(text)  # the page has its own box at the top
        text = build.strip_latex_preamble(text)
        text = build.convert_latex_table(build.convert_latex_href(text))
        ours = build.parse_markdown_to_html(text)
        standard = MarkdownIt("commonmark", {"html": True}).enable("table").render(text)
        bad += compare(f"{name} (code)", code(ours), code(standard))
        bad += compare(f"{name} (text)", words(ours), words(standard))
    print(f"{len(sources)} pages, {bad} differences")
    return bad > 0


if __name__ == "__main__":
    sys.exit(main())
