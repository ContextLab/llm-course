"""Draw the figures for Lectures 11 and 12 (slides/week4/figs).

Run from anywhere:

    uv run --with matplotlib --with numpy slides/week4/generate_lecture11_12_figures.py [name ...]

With no names, every figure is redrawn. The drawing kit (colors, boxes, arrows)
comes from slides/week9/generate_lecture23_26_figures.py.
"""
import sys
from pathlib import Path

import numpy as np
from matplotlib import pyplot as plt
from matplotlib.patches import Rectangle

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "week9"))
from generate_lecture23_26_figures import (  # noqa: E402
    BLUE, GRAY, GREEN, ORANGE, RED, TUCK, box, canvas, text, tint)

FIGURES = {}


def figure(fn):
    FIGURES[fn.__name__.replace("_", "-")] = fn
    return fn


@figure
def fasttext_ngrams():
    ax = canvas(3.6)
    words = ["running", "runner", "runnable"]
    grams = {w: [f"<{w}>"[i:i + 3] for i in range(len(w))] for w in words}
    shared = set.intersection(*(set(g) for g in grams.values()))
    text(ax, 5.95, 3.35, "Split each word into three-letter pieces", 15, weight="bold")
    for r, w in enumerate(words):
        y = 2.5 - .85 * r
        text(ax, .15, y, w, 18, ha="left", weight="bold")
        if w == "runnable":
            text(ax, .15, y - .34, "never seen in training", 12.5, RED, ha="left")
        for i, g in enumerate(grams[w]):
            c = ORANGE if g in shared else GRAY
            ax.add_patch(Rectangle((2.45 + i * .93, y - .26), .84, .52, fc=tint(c, .4 if g in shared else .12), ec=c, lw=2))
            text(ax, 2.87 + i * .93, y - .01, g, 15, family="Menlo", weight="bold" if g in shared else "normal")
    text(ax, 2.45, .2, "All three words share these pieces, so “runnable” starts near its relatives", 13.5, TUCK, ha="left", weight="bold")


@figure
def self_attention():
    # Schematic: line widths are made up, not taken from a model
    ax = canvas(2.7)
    words = ["We", "sat", "by", "the", "river", "bank"]
    xs = np.linspace(1, 9, 6)
    weight = [1.2, 3.2, 1.6, 1.2, 8]
    for x, lw, w in zip(xs, weight, words):
        h = .55 + .27 * (xs[5] - x)
        t = np.linspace(0, np.pi, 80)
        ax.plot((x + xs[5]) / 2 - (xs[5] - x) / 2 * np.cos(t), .75 + min(h, 1.75) * np.sin(t),
                color=BLUE if w != "river" else ORANGE, lw=lw, alpha=.75, solid_capstyle="round")
    for x, w in zip(xs, words):
        c = GREEN if w == "bank" else (ORANGE if w == "river" else GRAY)
        box(ax, x - .62, .15, 1.24, .6, w, color=c, size=17)


if __name__ == "__main__":
    for name in sys.argv[1:] or FIGURES:
        FIGURES[name]()
        plt.gcf().savefig(HERE / "figs" / f"{name}.svg", transparent=True, metadata={"Date": None})
        plt.close()
        print(HERE.name, name)
