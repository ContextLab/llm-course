"""Draw the figures for Lecture 7 (slides/week2/figs).

Run from anywhere:

    uv run --with matplotlib --with numpy slides/week2/generate_lecture6_figures.py [name ...]

With no names, every figure is redrawn. The drawing kit (colors, boxes, arrows)
comes from slides/week9/generate_lecture23_26_figures.py.
"""
import sys
from pathlib import Path

from matplotlib import pyplot as plt
from matplotlib.patches import Rectangle

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "week9"))
from generate_lecture23_26_figures import (  # noqa: E402
    GRAY, GREEN, INK, ORANGE, TUCK, canvas, text, tint)

FIGURES = {}


def figure(fn):
    FIGURES[fn.__name__.replace("_", "-")] = fn
    return fn


def chips(ax, x, y, tokens, new, size=13, unit=.215, h=.42):
    """Draw one word as a row of token boxes; tokens in `new` are highlighted."""
    for t in tokens:
        w = unit * len(t) + .06
        c = ORANGE if t == new else (GREEN if len(t) > 1 else GRAY)
        ax.add_patch(Rectangle((x, y - h / 2), w, h, fc=tint(c, .45 if t == new else .15), ec=c, lw=1.8))
        text(ax, x + w / 2, y - .01, t, size, family="Menlo", weight="bold" if len(t) > 1 else "normal")
        x += w + .05


@figure
def bpe_merges():
    corpus = {"low": 5, "lower": 2, "newest": 6, "widest": 3}
    words = {w: list(w) for w in corpus}
    ax = canvas(4.3)
    xs = dict(zip(corpus, (2.55, 3.75, 5.6, 7.8)))
    for w, n in corpus.items():
        text(ax, xs[w], 4.05, f"“{w}” × {n}", 14, ha="left", weight="bold")

    def row(y, title, sub, new):
        text(ax, .1, y + .13, title, 15, ha="left", weight="bold", color=TUCK if new else INK)
        text(ax, .1, y - .17, sub, 12.5, ha="left")
        for w in corpus:
            chips(ax, xs[w], y, words[w], new)

    vocab = len({c for w in corpus for c in w})
    row(3.4, "Start", f"{vocab} characters", None)
    for i in range(3):
        counts = {}
        for w, n in corpus.items():
            for pair in zip(words[w], words[w][1:]):
                counts[pair] = counts.get(pair, 0) + n
        # max() returns the first of any tied pairs
        best = max(counts, key=counts.get)
        for w in corpus:
            t, out = words[w], []
            while t:
                if tuple(t[:2]) == best:
                    out.append("".join(best)); t = t[2:]
                else:
                    out.append(t[0]); t = t[1:]
            words[w] = out
        vocab += 1
        y = 3.4 - .95 * (i + 1)
        ax.plot([.1, 9.95], [y + .475] * 2, color="#b5b5b5", lw=1)
        row(y, f"{i + 1}. Merge {best[0]} + {best[1]}", f"seen {counts[best]} times; {vocab} tokens", "".join(best))
        print("  merge", best, counts[best], [p for p in counts if counts[p] == counts[best]])


if __name__ == "__main__":
    for name in sys.argv[1:] or FIGURES:
        FIGURES[name]()
        plt.gcf().savefig(HERE / "figs" / f"{name}.svg", transparent=True, metadata={"Date": None})
        plt.close()
        print(HERE.name, name)
