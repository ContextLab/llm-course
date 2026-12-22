#!/usr/bin/env python3
"""Recomputes the page's main numbers in plain Python, without any of its code.

    python3 tests/embeddings-comparison-reference.py

tests/test-embeddings-comparison.mjs compares the page's code with this output.
"""
import array
import json
import math
import random
import re
from pathlib import Path

DEMOS = Path(__file__).resolve().parent.parent / "demos"
DATA = DEMOS / "embeddings-comparison" / "data"
index = json.loads((DATA / "sentences.json").read_text())
texts, pairs = index["texts"], index["pairs"]


def table(path, width):
    values = array.array("b", path.read_bytes())
    return [values[i:i + width] for i in range(0, len(values), width)]


def cosine(x, y):
    return sum(a * b for a, b in zip(x, y)) / math.sqrt(sum(a * a for a in x) * sum(b * b for b in y))


def ranks(values):
    below, result = sorted(values), []
    first, last = {}, {}
    for i, v in enumerate(below, 1):
        first.setdefault(v, i)
        last[v] = i
    return [(first[v] + last[v]) / 2 for v in values]


def spearman(x, y):
    x, y = ranks(x), ranks(y)
    mx, my = sum(x) / len(x), sum(y) / len(y)
    return cosine([a - mx for a in x], [b - my for b in y])


def tokens(text):
    text = re.sub(r"'s\b", "", text.lower().replace("n't", " not"))
    return re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*", text)


counts = json.loads((DATA / "word-counts.json").read_text())


def tfidf(a, b):
    vectors = []
    for text in (a, b):
        v = {}
        for w in tokens(text):
            v[w] = v.get(w, 0) + math.log((1 + counts["documents"]) / (1 + counts["words"].get(w, 0))) + 1
        vectors.append(v)
    keys = sorted(set(vectors[0]) | set(vectors[1]))
    return cosine(*[[v.get(k, 0) for k in keys] for v in vectors])


rows = table(DATA / "sentences.i8", 1452)
human = [p[2] for p in pairs]
result, all_ranks = {}, {}
for name, start, end in (("glove", 0, 300), ("bert", 300, 1068), ("minilm", 1068, 1452)):
    scores = [round(cosine(rows[i][start:end], rows[j][start:end]), 12) for i, j, _ in pairs]
    result[name], all_ranks[name] = spearman(scores, human), ranks(scores)
scores = [round(tfidf(texts[i], texts[j]), 12) for i, j, _ in pairs]
result["tfidf"], all_ranks["tfidf"] = spearman(scores, human), ranks(scores)

words = {w: i for i, w in enumerate(json.loads((DEMOS / "analogies/data/glove.words.json").read_text()))}
glove = table(DEMOS / "analogies/data/glove.i8", 300)


def average(text):
    known = [glove[words[w]] for w in tokens(text) if w in words]
    return [sum(column) / len(known) for column in zip(*known)]


result["tfidf doctor"] = tfidf("The doctor cured my illness.", "The doctor parked my car.")
result["glove doctor"] = cosine(average("The doctor cured my illness."), average("The doctor parked my car."))
result["glove bank money"] = cosine(glove[words["bank"]], glove[words["money"]])

# How far each correlation, and each difference between two of them, moves over 1,000 redraws of the pairs.
random.seed(1)
y, draws = ranks(human), {name: [] for name in all_ranks}
for _ in range(1000):
    rows = random.choices(range(len(y)), k=len(y))
    my = sum(y[i] for i in rows) / len(rows)
    for name, x in all_ranks.items():
        mx = sum(x[i] for i in rows) / len(rows)
        draws[name].append(cosine([x[i] - mx for i in rows], [y[i] - my for i in rows]))


def ends(values):
    values = sorted(values)
    return [round(values[25], 3), round(values[974], 3)]


ranges = {name: ends(values) for name, values in draws.items()}
for a, b in (("bert", "tfidf"), ("bert", "glove"), ("tfidf", "glove"), ("minilm", "bert")):
    ranges[f"{a} - {b}"] = ends([p - q for p, q in zip(draws[a], draws[b])])
print(json.dumps(ranges))
print(json.dumps({k: round(v, 4) for k, v in result.items()}))
