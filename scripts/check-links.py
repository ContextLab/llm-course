#!/usr/bin/env python3
"""Collects every link in the repository (submodules, notebooks and PDFs included) and checks it.

    python scripts/check-links.py                 # links between our own files, and web addresses
    python scripts/check-links.py --local         # only our own files; needs no network
    python scripts/check-links.py --list out.json # also saves each link, its text and its places

Needs pypdf for links inside PDFs. Exits 1 if a link is broken. Some sites refuse programs but work
in a browser; those are listed apart, to be opened by hand.
"""

import argparse
import json
import re
import subprocess
import sys
import time
import urllib.parse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://context-lab.com/llm-course/"
TEXT = {".md", ".html", ".js", ".mjs", ".py", ".ipynb", ".json", ".txt", ".yml", ".css", ".tex",
        ".csv", ".sh", ".bib", ".svg", ".aiml", ".sty"}
SKIP = re.compile(
    r"(^|/)(node_modules|vendor|\.claude)/|package-lock\.json$|\.min\.js$|/alice-aiml-original/"
    # Text the demos and tests work on (articles, reviews, a 1990s chatbot), and old records
    r"|wikipedia-corpus\.json$|imdb-reviews\.json$|alice-rules\.json$|test-tokenization-reference\.json$"
    r"|link-audit\.csv$|notes/issue-22/reference-template\.md$"
)
URL = re.compile(r"https?://(?:(?!\]\()[^\s<>\"'`\\|^\x00-\x1f])+")
MD = re.compile(r"!?\[((?:[^\[\]]|\[[^\]]*\])*)\]\(\s*<?([^()\s>]*(?:\([^()\s]*\)[^()\s>]*)*)>?(?:\s+[\"'][^)]*)?\)")
HREF = re.compile(r"""<(a|link|script|img|source|video|iframe|audio)\b[^>]*?\b(?:href|src)\s*=\s*(["'])(.*?)\2[^>]*>""", re.I | re.S)
FIELD = re.compile(r"""\b(?:url|href|link|pdf|html|src)["']?\s*:\s*(["'`])([^"'`\s]+)\1""")
NOT_LINKS = re.compile(
    r"^https?://(ns\.adobe\.com|sodipodi\.|www\.w3\.org/(1999|2000|1998|XML|TR/xhtml|Graphics/SVG)|schemas?\.|localhost|127\.0\.0\.1|"
    r"\[|[^./]*(/|$)|ex\.com|material-components-web\.appspot|example\.(com|org)|[^/]*\.(test|example)\b|purl\.org/dc|registry\.npmjs|alicebot\.org/20)"
)


def files():
    out = subprocess.run(
        ["git", "ls-files", "--recurse-submodules"], cwd=ROOT, capture_output=True, text=True
    )
    for name in out.stdout.splitlines():
        if not SKIP.search(name) and (ROOT / name).is_file():
            yield name


def clean(url: str) -> str:
    url = unescape(url)
    if not url.startswith("http"):
        return url
    url = url.rstrip(".,;:!*_~")
    depth = 0
    for i, c in enumerate(url):  # stop at a ")" that closes the text around the address
        depth += (c == "(") - (c == ")")
        if depth < 0:
            url = url[:i].rstrip(".,;:!*_~")
            break
    while url.endswith("]") and url.count("[") < url.count("]"):
        url = url[:-1]
    return url


def words(html: str) -> str:
    return " ".join(unescape(re.sub(r"<[^>]+>", " ", html)).split())[:160]


def in_text(name: str, text: str):
    """(target, text of the link, line number)"""
    line = lambda at: text.count("\n", 0, at) + 1  # noqa: E731
    taken = set()
    if name.endswith(".md"):  # links to our own files in a code block are examples
        text = re.sub(
            r"^```.*?^```|`[^`\n]+`",
            lambda m: re.sub(r"\]\((?!http)[^)\n]*\)", "]", m[0]),
            text,
            flags=re.M | re.S,
        )
    if name.endswith((".md", ".py", ".txt", ".js", ".html")):
        for m in MD.finditer(text):
            if name.endswith((".md", ".txt")) or m[2].startswith("http"):
                taken.add((clean(m[2]), line(m.start(2))))
                yield clean(m[2]), words(m[1]), line(m.start(2))
                for image in MD.finditer(m[1]):  # a badge that is itself a link
                    yield clean(image[2]), words(image[1]), line(m.start())
    for m in HREF.finditer(text):
        after = ""
        if m[1].lower() == "a":
            end = text.find("</a>", m.end())
            after = words(text[m.end() : end]) if 0 <= end - m.end() < 3000 else ""
        taken.add((clean(m[3]), line(m.start(3))))
        yield clean(m[3]), after or f"<{m[1].lower()}>", line(m.start(3))
    if name.endswith((".js", ".mjs", ".json", ".html")):
        for m in FIELD.finditer(text):
            n = line(m.start(2))
            if (clean(m[2]), n) not in taken and re.search(r"^https?://|/|\.\w{2,5}$", m[2]):
                taken.add((clean(m[2]), n))
                yield clean(m[2]), words(text.split("\n")[n - 1]), n
    for m in URL.finditer(text):
        n = line(m.start())
        if (clean(m[0]), n) not in taken:
            taken.add((clean(m[0]), n))
            yield clean(m[0]), words(text[max(0, m.start() - 110) : m.start()]), n


def in_notebook(name: str, text: str):
    for i, cell in enumerate(json.loads(text).get("cells", []), 1):
        source = "".join(cell["source"])
        kind = "cell.md" if cell["cell_type"] == "markdown" else "cell.py"
        for target, said, _ in in_text(kind, source):
            yield target, said, f"cell {i}"


def in_pdf(path: Path):
    from pypdf import PdfReader

    for n, page in enumerate(PdfReader(path).pages, 1):
        for note in page.get("/Annots") or []:
            uri = (note.get_object().get("/A") or {}).get("/URI")
            if uri:
                yield clean(str(uri)), "", f"page {n}"


def collect() -> dict[str, list]:
    found = defaultdict(list)
    for name in files():
        path = ROOT / name
        try:
            if path.suffix == ".pdf":
                links = list(in_pdf(path))
            elif path.suffix == ".ipynb":
                links = list(in_notebook(name, path.read_text()))
            elif path.suffix in TEXT:
                links = list(in_text(name, path.read_text(errors="replace")))
            else:
                continue
        except Exception as e:
            print(f"could not read {name}: {e}", file=sys.stderr)
            continue
        for target, said, place in links:
            found[target].append((name, place, said))
    return found


def template(target: str) -> bool:
    return bool(re.search(r"[${}]|' ?\+|^\+|%s|\.\.\.|…|YOUR_USERNAME|course-team-01|course-team-NN|/resolve/main/$|assignment-X|^(url|path|href)$|^\\\d$", target))


def local_problem(target: str, name: str) -> str | None:
    """Why a link between our own files is broken, or None."""
    address, _, part = target.partition("#")
    address = urllib.parse.unquote(address.partition("?")[0])
    base = ROOT / name
    if base.suffix == ".js" and base.parent.name == "js":  # a script's links start from its page
        base = base.parent.parent / "index.html"
    if name.startswith("assignments/") and "-llm-course" not in name.split("/")[1] and not address:
        return None
    path = base if not address else (
        ROOT / address.lstrip("/") if address.startswith("/") else base.parent / address
    )
    path = Path(re.sub(r"/+$", "", str(path)))
    if not path.exists():
        return "no such file"
    if path.is_dir() and base.suffix == ".html":
        if not (path / "index.html").exists():
            return "folder without index.html"
        path = path / "index.html"
    if part and path.is_file() and path.suffix in (".md", ".html"):
        text = path.read_text(errors="replace")
        ids = set("".join(m) for m in re.findall(r"""\b(?:id|name)=(?:"([^"]+)"|'([^']+)')""", text))
        if path.suffix == ".md":
            for h in re.findall(r"^#{1,6}\s+(.+?)\s*#*$", text, re.M):
                h = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", re.sub(r"<[^>]+>|[*`]", "", h))
                ids.add(re.sub(r"[^\w\- ]", "", h.strip().lower()).replace(" ", "-"))
        if not {part, urllib.parse.unquote(part)} & ids and not part.isdigit():
            return f"no section #{part}"
    return None


def fetch(url: str) -> tuple[int, str, str]:
    """(status, final address, page title); status 0 when there was no answer."""
    page = url.partition("#")[0]
    agent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140 Safari/537.36"
    for wait in (2, 6, 0):
        ran = subprocess.run(
            ["curl", "-sSL", "--compressed", "--max-time", "40", "-A", agent, "-r", "0-400000",
             "-H", "Accept: text/html,*/*", "-w", "\n%{http_code} %{url_effective}", page],
            capture_output=True,
        )  # fmt: skip
        body, _, last = ran.stdout.rpartition(b"\n")
        code, _, final = last.decode(errors="replace").partition(" ")
        status = int(code or 0)
        if status not in (0, 429, 500, 502, 503, 504):
            break
        time.sleep(wait)
    title = re.search(rb"<title[^>]*>(.*?)</title>", body, re.S | re.I)
    said = words(title[1].decode(errors="replace")) if title else ran.stderr.decode()[:120].strip()
    return (200 if status == 206 else status), final, said


def main() -> int:
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--local", action="store_true")
    args.add_argument("--list", type=Path)
    opts = args.parse_args()
    found = {t: p for t, p in collect().items() if t and not template(t)}
    web = sorted(t for t in found if re.match(r"https?://", t) and not NOT_LINKS.match(t))
    ours = [t for t in found if not re.match(r"[a-z][a-z0-9+.-]*:|//|\x00", t, re.I)]
    broken = []
    old = (".sisyphus/", "plans/", ".github/")  # old plans, full of placeholders
    for t in sorted(ours):
        for name, place, _ in found[t]:
            if name.startswith(old):
                continue
            if why := local_problem(t, name):
                broken.append(f"{name}:{place}  {t}  ({why})")
    print(f"{len(ours)} links between our own files, {len(web)} web addresses")
    refused, results = [], {}
    if not opts.local:
        pages = sorted({u.partition("#")[0] for u in web})
        by_site = defaultdict(list)
        for u in pages:
            by_site[urllib.parse.urlsplit(u).netloc].append(u)
        with ThreadPoolExecutor(24) as pool:  # each site's pages one after another
            for part in pool.map(lambda us: [(u, fetch(u)) for u in us], by_site.values()):
                results.update(part)
        for u in web:
            status = results[u.partition("#")[0]][0]
            if status != 200 and not all(n.startswith(old) for n, _, _ in found[u]):
                where = "; ".join(f"{n}:{p}" for n, p, _ in found[u][:4])
                (refused if status in (202, 400, 401, 403, 405, 406, 418, 429, 999) else broken).append(
                    f"{status}  {u}  {where}"
                )
    if opts.list:
        rows = [
            {"url": t, "result": results.get(t.partition("#")[0]), "places": found[t]}
            for t in [*web, *sorted(ours)]
        ]
        opts.list.write_text(json.dumps(rows, indent=1, ensure_ascii=False))
    for heading, lines in (("Refused a program; open by hand", refused), ("Broken", broken)):
        if lines:
            print(f"\n{heading} ({len(lines)})", *lines, sep="\n  ")
    return bool(broken)


if __name__ == "__main__":
    sys.exit(main())
