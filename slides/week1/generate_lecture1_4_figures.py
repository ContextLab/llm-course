"""Draw the figures for Lectures 1 and 4 (slides/week1/figs).

Run from anywhere:

    uv run --with matplotlib --with numpy slides/week1/generate_lecture1_4_figures.py [name ...]

With no names, every figure is redrawn. The drawing kit (colors, boxes, arrows)
comes from slides/week9/generate_lecture23_26_figures.py.
"""
import sys
from pathlib import Path

import numpy as np
from matplotlib import pyplot as plt
from matplotlib.patches import Arc, Circle, Ellipse, Rectangle

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "week9"))
from generate_lecture23_26_figures import (  # noqa: E402
    BLUE, GRAY, GREEN, NAVY, ORANGE, TUCK, arrow, box, canvas, text, tint)

FIGURES = {}


def figure(fn):
    FIGURES[fn.__name__.replace("_", "-")] = fn
    return fn


@figure
def grading():
    ax = canvas(2.6)
    scale = 9.6 / 100
    for i in range(5):
        x = .2 + 15 * i * scale
        box(ax, x, 1.0, 7.5 * scale, 1.0, color=BLUE)
        box(ax, x + 7.5 * scale, 1.0, 7.5 * scale, 1.0, color=GREEN)
        text(ax, x + 7.5 * scale, 2.25, f"Problem set {i + 1}", 12.5, weight="bold")
        text(ax, x + 7.5 * scale, .75, "15%", 14)
    box(ax, .2 + 75 * scale, 1.0, 25 * scale, 1.0, "Groups of 2–3\n(typically)", color=ORANGE, size=13)
    text(ax, .2 + 87.5 * scale, 2.25, "Final project", 12.5, weight="bold")
    text(ax, .2 + 87.5 * scale, .75, "25%", 14)
    for x, c, s in ((1.1, BLUE, "notebook (50 points)"), (4.0, GREEN, "live presentation in the X-hour (50 points)")):
        ax.add_patch(Rectangle((x, .13), .24, .24, fc=tint(c), ec=c, lw=2))
        text(ax, x + .36, .24, s, 14, ha="left")


def spokes(ax, cx, cy, items, color, rx, ry, w):
    for label, angle in items:
        x, y = cx + rx * np.cos(np.radians(angle)), cy + ry * np.sin(np.radians(angle))
        ax.plot([cx, x], [cy, y], color=color, lw=2, zorder=0)
        box(ax, x - w / 2, y - .24, w, .48, label, color=color, size=12.5, fill=tint(color, .12))


@figure
def coffee():
    ax = canvas(4.5)
    text(ax, 2.5, 4.25, "What you know about coffee", 17, GREEN, weight="bold")
    text(ax, 7.5, 4.25, "What a language model knows", 17, BLUE, weight="bold")
    spokes(ax, 2.5, 2.1, [("bitter taste", 90), ("rich smell", 155), ("warm mug", 25),
                          ("morning ritual", 215), ("caffeine buzz", 325)], GREEN, 1.6, 1.45, 1.55)
    # A mug, with steam
    ax.add_patch(Arc((3.0, 2.08), .5, .5, theta1=-90, theta2=90, color=NAVY, lw=5))
    ax.add_patch(Rectangle((2.05, 1.65), .95, .85, fc="white", ec=NAVY, lw=2.5))
    ax.add_patch(Ellipse((2.525, 2.5), .95, .24, fc="#6b4423", ec=NAVY, lw=2.5))
    spokes(ax, 7.5, 2.1, [("“morning”", 90), ("“cup”, “drink”", 155), ("“caffeine”", 25),
                          ("“I need my ___”", 215), ("“breakfast”", 325)], BLUE, 1.6, 1.45, 1.55)
    box(ax, 6.8, 1.75, 1.4, .7, "“coffee”", color=NAVY, size=16, fill="white")
    ax.plot([5, 5], [.5, 4.2], color=GRAY, lw=1.5, ls=":")
    text(ax, 2.5, .3, "things you taste, smell, and feel", 14.5)
    text(ax, 7.5, .3, "words that show up nearby", 14.5)


@figure
def parity_automaton():
    ax = canvas(3.9)
    r = .5
    pos = {"S": (3.0, 3.0), "A": (7.0, 3.0), "B": (3.0, .9), "C": (7.0, .9)}
    about = {"S": "even a’s, even b’s\n(start here, stop here)", "A": "odd a’s, even b’s",
             "B": "even a’s, odd b’s", "C": "odd a’s, odd b’s"}
    for k, (x, y) in pos.items():
        c = GREEN if k == "S" else GRAY
        ax.add_patch(Circle((x, y), r, fc=tint(c, .2), ec=c, lw=2.5))
        if k == "S":
            ax.add_patch(Circle((x, y), r - .08, fc="none", ec=c, lw=2))
        text(ax, x, y, k, 21, weight="bold", style="italic")
        side = -1 if x < 5 else 1
        text(ax, x + side * .68, y, about[k], 13.5, ha="right" if side < 0 else "left", linespacing=1.3)
    for left, right in (("S", "A"), ("B", "C")):
        y = pos[left][1]
        arrow(ax, (3.5, y + .14), (6.5, y + .14), BLUE)
        arrow(ax, (6.5, y - .14), (3.5, y - .14), BLUE)
        text(ax, 5, y + .36, "a", 17, BLUE, weight="bold")
        text(ax, 5, y - .36, "a", 17, BLUE, weight="bold")
    for x in (3.0, 7.0):
        arrow(ax, (x - .14, 2.5), (x - .14, 1.4), TUCK)
        arrow(ax, (x + .14, 1.4), (x + .14, 2.5), TUCK)
        text(ax, x - .36, 1.95, "b", 17, TUCK, weight="bold")
        text(ax, x + .36, 1.95, "b", 17, TUCK, weight="bold")


if __name__ == "__main__":
    for name in sys.argv[1:] or FIGURES:
        FIGURES[name]()
        plt.gcf().savefig(HERE / "figs" / f"{name}.svg", transparent=True, metadata={"Date": None})
        plt.close()
        print(HERE.name, name)
