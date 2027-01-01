"""Draw the figures for Lectures 9-10 (slides/week3/figs).

Run from anywhere:

    uv run --with matplotlib --with numpy slides/week3/generate_lecture8_10_figures.py [name ...]

With no names, every figure is redrawn. The drawing kit (colors, boxes, arrows)
comes from slides/week9/generate_lecture23_26_figures.py.
"""
import sys
from pathlib import Path

import numpy as np
from matplotlib import pyplot as plt
from matplotlib.patheffects import withStroke
from matplotlib.patches import Circle, Rectangle

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "week9"))
from generate_lecture23_26_figures import (  # noqa: E402
    BLUE, GRAY, GREEN, ORANGE, RED, VIOLET, arrow, box, canvas, text, tint)

FIGURES = {}


def figure(fn):
    FIGURES[fn.__name__.replace("_", "-")] = fn
    return fn


@figure
def tagsets():
    ax = canvas(3.7)
    text(ax, 1.35, 3.45, "Universal", 16, weight="bold")
    text(ax, 6.6, 3.45, "Penn Treebank", 16, weight="bold")
    rows = [("NOUN", BLUE, 2.2, [("NN", "dog"), ("NNS", "dogs")]),
            ("PROPN", VIOLET, 1.15, [("NNP", "Dartmouth"), ("NNPS", "Canadians")]),
            ("VERB", GREEN, .1, [("VB", "to eat"), ("VBP", "I eat"), ("VBZ", "she eats"),
                                  ("VBD", "ate"), ("VBG", "eating"), ("VBN", "eaten")])]
    for tag, c, y, subs in rows:
        box(ax, .5, y, 1.7, .85, tag, color=c, size=18)
        w = 6.9 / 6
        for i, (t, ex) in enumerate(subs):
            x = 3.05 + i * w
            box(ax, x, y, w - .08, .85, t, ex, color=c, size=15, subsize=12)
        arrow(ax, (2.22, y + .42), (3.03, y + .42), c)


@figure
def vibe_workflow():
    ax = canvas(3.5)
    steps = [("1. Describe", GREEN, ["What goes in and out?", "What are the edge cases?", "Give examples!"]),
             ("2. Design", BLUE, ["Have AI draft the design", "Revise until you’re happy", "Include skeleton code"]),
             ("3. Plan", ORANGE, ["Break it into small tasks", "Say how to check each one", "Fit each in the context"]),
             ("4. Build", VIOLET, ["Let AI write the code", "Test each piece", "Then try to break it!"])]
    w, gap = 2.26, .3
    for i, (title, c, lines) in enumerate(steps):
        x = .03 + i * (w + gap)
        box(ax, x, .85, w, 2.5, color=c)
        text(ax, x + w / 2, 2.95, title, 18, weight="bold")
        for j, s in enumerate(lines):
            text(ax, x + w / 2, 2.35 - .5 * j, s, 11.7)
        if i:
            arrow(ax, (x - gap, 2.1), (x, 2.1))
    a, b = .03 + 3 * (w + gap) + w / 2, .03 + (w + gap) + w / 2
    ax.plot([a, a, b], [.85, .4, .4], color=RED, lw=2.2)
    arrow(ax, (b, .39), (b, .85), RED)
    text(ax, (a + b) / 2, .17, "Something broke? Fix the design and the plan, too", 14, RED, weight="bold")


@figure
def lsa_squeeze():
    # The term-document matrix from the previous slide, one row per word
    words = ["apple", "banana", "computer", "data", "algorithm"]
    X = np.array([[3, 2, 0, 0, 0], [0, 0, 4, 5, 2], [1, 1, 1, 0, 0], [0, 0, 2, 3, 4], [2, 0, 4, 0, 0], [0, 3, 0, 0, 0]]).T
    U, S, _ = np.linalg.svd(X, full_matrices=False)
    E = U[:, :2] * S[:2]
    E = E * np.sign(E[np.abs(E).argmax(0), [0, 1]])
    print(dict(zip(words, E.round(2).tolist())))
    ax = canvas(3.7)
    s, y0 = .5, .55
    for i, w in enumerate(words):
        y = y0 + (4 - i) * s
        text(ax, 1.4, y + s / 2, w, 14, ha="right")
        for j in range(6):
            ax.add_patch(Rectangle((1.5 + j * s, y), s, s, fc=tint(GREEN, .06 + .13 * X[i, j]), ec="white", lw=1.5))
            text(ax, 1.5 + (j + .5) * s, y + s / 2, str(X[i, j]), 14)
    text(ax, 3.0, 3.35, "6 numbers per word", 15, weight="bold")
    text(ax, 3.0, .28, "one column per document", 13)
    arrow(ax, (4.65, 1.8), (5.55, 1.8), lw=3)
    text(ax, 5.1, 2.1, "squeeze", 14, weight="bold")
    text(ax, 7.8, 3.35, "2 numbers per word", 15, weight="bold")
    x1, y1, k = 6.2, 1.5, .42
    arrow(ax, (x1, .55), (x1, 3.15)); arrow(ax, (5.9, y1), (9.8, y1))
    text(ax, 9.3, 1.7, "dimension 1", 13); text(ax, 5.93, 2.45, "dimension 2", 13, rotation=90)
    for w, (a, b) in zip(words, E):
        c = ORANGE if w in ("apple", "banana") else BLUE
        px, py = x1 + a * k, y1 + b * .45
        ax.add_patch(Circle((px, py), .08, color=c, zorder=6))
        if w == "algorithm":   # its dot is just left of "data", so the label goes underneath
            text(ax, px, py - .24, w, 14, weight="bold")
        else:
            text(ax, px + .15, py, w, 14, ha="left", weight="bold")


@figure
def lda_recipe():
    ax = canvas(3.7)
    topics = [("cooking", ORANGE, .6), ("science", BLUE, .3), ("sports", GREEN, .1)]
    text(ax, 1.5, 3.4, "1. Pick a mix of topics", 15, weight="bold")
    for i, (t, c, p) in enumerate(topics):
        y = 2.35 - i * .72
        ax.add_patch(Rectangle((1.1, y), 2.2 * p, .5, fc=tint(c, .5), ec=c, lw=2))
        text(ax, 1.0, y + .25, t, 13.5, ha="right")
        text(ax, 1.18 + 2.2 * p, y + .25, f"{p:.0%}", 13.5, ha="left")
    arrow(ax, (3.05, 1.85), (3.6, 1.85))
    text(ax, 5.0, 3.4, "2. Draw a topic", 15, weight="bold")
    text(ax, 8.15, 3.4, "3. Draw a word from it", 15, weight="bold")
    draws = [("cooking", ORANGE, "butter"), ("science", BLUE, "energy"), ("cooking", ORANGE, "oven")]
    for i, (t, c, w) in enumerate(draws):
        y = 2.3 - i * .75
        box(ax, 4.15, y, 1.7, .6, t, color=c, size=14)
        arrow(ax, (5.9, y + .3), (7.25, y + .3), c)
        box(ax, 7.3, y, 1.7, .6, f"“{w}”", color=c, size=14, fill="white")
    text(ax, 6.55, .4, "repeat steps 2 and 3 for every word in the document", 14, GRAY, style="italic")


@figure
def thought_space():
    """Words as points in a box. Each label has a light outline, so the box's edges don't cross it out."""
    ax = canvas(7.9)
    def at(px, py):   # positions are in the pixels of the original drawing (1250 x 985)
        return px / 125, (985 - py) / 125
    front = [(19, 129), (754, 12), (1232, 193), (494, 310)], [(19, 792), (754, 674), (1232, 856), (494, 973)]
    for a, b in [*((f[i], f[(i + 1) % 4]) for f in front for i in range(4)), *zip(*front)]:
        behind = (754, 674) in (a, b)
        (xa, ya), (xb, yb) = at(*a), at(*b)
        ax.plot([xa, xb], [ya, yb], color=GRAY, lw=1.5 if behind else 3, solid_capstyle="round", zorder=1)
    for word, px, py, side in (
            ("paint", 536, 236, 1), ("toy", 841, 336, 1), ("origami", 294, 403, 1), ("paper", 556, 462, 1),
            ("book", 690, 511, 1), ("truck", 1124, 501, 1), ("duck", 182, 555, 1), ("goose", 292, 610, 1),
            ("car", 960, 601, 1), ("horse", 668, 725, -1), ("hen", 209, 762, 1), ("kitten", 441, 783, -1)):
        x, y = at(px, py)
        ax.add_patch(Circle((x, y), .13, color=ORANGE, zorder=3))
        x -= .3 if word == "kitten" else 0   # clear of the front corner
        text(ax, x, y + side * .34, word, 21, weight="bold", zorder=4,
             path_effects=[withStroke(linewidth=6, foreground="#dadada")])


if __name__ == "__main__":
    for name in sys.argv[1:] or FIGURES:
        FIGURES[name]()
        plt.gcf().savefig((HERE.parent / "week2" if name == "vibe-workflow" else HERE) / "figs" / f"{name}.svg", transparent=True, metadata={"Date": None})
        plt.close()
        print(HERE.name, name)
