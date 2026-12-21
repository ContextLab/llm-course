#!/usr/bin/env python3
"""Build data/alice-rules.json from the A.L.I.C.E. AIML files in alice-aiml-original/.

Templates are kept as AIML (XML text), so that js/alice.js interprets, and the page
shows, what the authors of A.L.I.C.E. wrote.

Left out:
- mp0.aiml to mp6.aiml: "Mindpixel" true/false statements that were added to the
  distribution, not part of A.L.I.C.E.'s conversation rules.
- badanswer.aiml: lets the user teach new rules with <learn>, which js/alice.js does
  not support.
- OFFENSIVE: a few answers that an ordinary question could bring up in class.

When several files define the same pattern (with the same <that> and <topic>), a rule
that answers is kept over a rule that only redirects (<srai>), then the first file in
alphabetical order wins.

    python3 convert-aiml-to-json.py
"""

import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).parent
SOURCE = HERE / "alice-aiml-original"
OUTPUT = HERE / "data" / "alice-rules.json"
OFFENSIVE = [
    "Worship of Young Miss jetson.",
    "Worship of Christie Love.",
    "You are too old for me.",
    "Any sexual intercourse held to be abnormal, especially bestiality or anal intercourse between two male persons.",
    "If you rape someone you will certainly be raped yourself in jail. Seek counseling.",
    "Rape is caused by feelings of impotence in men who doubt their own masculinity. Seek help.",
]
LEFT_OUT = {"badanswer.aiml"} | {f"mp{i}.aiml" for i in range(7)}


def words(text):
    """The form patterns are matched in: uppercase words without punctuation."""
    text = re.sub(r"'", "", text or "")
    return " ".join(re.sub(r"[^\w*]|(?<=\w)_|_(?=\w)", " ", text).upper().split())


def inner_xml(element):
    """The contents of an element as XML text, with runs of white space collapsed."""
    xml = ET.tostring(element, encoding="unicode").strip()
    xml = re.sub(r"^<template[^>]*?/>$|^<template[^>]*>|</template>[^<]*$", "", xml)
    return re.sub(r"\s+", " ", xml).strip()


def only_redirects(template):
    return re.fullmatch(r"\s*(<srai>.*</srai>|<sr ?/>)\s*", template) is not None


def without_offensive(xml):
    """The template without the answers in OFFENSIVE, or None if nothing is left."""
    kept = xml
    for answer in OFFENSIVE:
        kept = re.sub(rf"<li>\s*{re.escape(answer)}\s*</li>\s*", "", kept)
        if kept.strip() == answer:
            return None
    return None if re.fullmatch(r"<random>\s*</random>", kept) else kept


def main():
    files, rules, total, dropped = [], {}, 0, 0
    for path in sorted(SOURCE.glob("*.aiml")):
        if path.name in LEFT_OUT:
            continue
        files.append(path.name)
        for category in ET.parse(path).getroot().iter("category"):
            template = category.find("template")
            pattern = words("".join(category.find("pattern").itertext()))
            that = category.find("that")
            that = words("".join(that.itertext())) if that is not None else ""
            if not pattern:
                continue
            total += 1
            original = inner_xml(template)
            answer = without_offensive(original)
            dropped += answer != original
            if answer is None:
                continue
            rule = [pattern, answer, len(files) - 1] + ([that] if that else [])
            kept = rules.get((pattern, that))
            if kept is None or (only_redirects(kept[1]) and not only_redirects(rule[1])):
                rules[(pattern, that)] = rule

    data = {
        "source": "Free A.L.I.C.E. AIML set, A.L.I.C.E. A.I. Foundation",
        "license": "GNU General Public License",
        "columns": ["pattern", "template (AIML)", "index into files", "that (optional)"],
        "files": files,
        "rules": sorted(rules.values()),
    }
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    OUTPUT.write_text(text.replace("],[", "],\n["), encoding="utf-8")
    print(f"{len(files)} files, {total} categories, {dropped} with offensive answers left out, "
          f"{len(rules)} after removing duplicates; "
          f"{OUTPUT.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
