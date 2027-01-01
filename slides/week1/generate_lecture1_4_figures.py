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
from matplotlib.patches import Arc, Circle, Ellipse, FancyBboxPatch, Polygon, Rectangle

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
    """One rounded card per assignment, split into its two halves, with a gap between cards."""
    ax = canvas(2.75)
    gap, left, y, h = .16, .15, .95, 1.0
    scale = (10 - 2 * left - 5 * gap) / 100
    x = left

    def card(w, parts, edge):
        shape = FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=0.12", fc="none", ec=edge, lw=2.2, zorder=4)
        ax.add_patch(shape)
        for start, width, color in parts:
            fill = ax.add_patch(Rectangle((x + start, y), width, h, fc=tint(color, .32), ec="none", zorder=2))
            fill.set_clip_path(shape)
        if len(parts) > 1:
            ax.plot([x + w / 2] * 2, [y, y + h], color=edge, lw=1.4, zorder=3)

    for i in range(5):
        w = 15 * scale
        card(w, [(0, w / 2, BLUE), (w / 2, w / 2, GREEN)], GRAY)
        text(ax, x + w / 2, y + h + .28, f"Problem set {i + 1}", 13, weight="bold")
        text(ax, x + w / 2, y - .24, "15%", 15, weight="bold")
        x += w + gap
    w = 25 * scale
    card(w, [(0, w, ORANGE)], GRAY)
    text(ax, x + w / 2, y + h / 2, "groups of 2–3\n(typically)", 13, linespacing=1.3)
    text(ax, x + w / 2, y + h + .28, "Final project", 13, weight="bold")
    text(ax, x + w / 2, y - .24, "25%", 15, weight="bold")
    for lx, color, label in ((.35, BLUE, "notebook (50 points)"),
                             (3.0, GREEN, "live presentation in the X-hour (50 points)"),
                             (7.55, ORANGE, "one grade for the group")):
        ax.add_patch(Rectangle((lx, .14), .24, .24, fc=tint(color, .32), ec=GRAY, lw=1.6))
        text(ax, lx + .36, .25, label, 13.5, ha="left")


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
    spokes(ax, 2.5, 2.1, [("bitter taste", 90), ("rich smell", 152), ("warm mug", 28),
                          ("morning ritual", 215), ("caffeine buzz", 325)], GREEN, 1.6, 1.45, 1.55)
    # A mug: straight sides, with a rounded bottom that matches the curve of the rim
    cx, half, top, bottom, ry = 2.5, .48, 2.52, 1.72, .13
    for color, lw in ((NAVY, 11), ("white", 6)):
        ax.add_patch(Arc((cx + half, 2.12), .52, .5, theta1=-90, theta2=90, color=color, lw=lw, zorder=3))
    t = np.linspace(np.pi, 2 * np.pi, 60)
    ax.add_patch(Polygon([(cx - half, top), *zip(cx + half * np.cos(t), bottom + ry * np.sin(t)), (cx + half, top)],
                         closed=True, fc="white", ec=NAVY, lw=2.5, zorder=4, joinstyle="round"))
    ax.add_patch(Ellipse((cx, top), 2 * half, 2 * ry, fc="white", ec=NAVY, lw=2.5, zorder=5))
    ax.add_patch(Ellipse((cx, top - .025), 2 * half - .13, 2 * ry - .1, fc="#6b4423", ec="none", zorder=6))
    spokes(ax, 7.5, 2.1, [("“morning”", 90), ("“cup”, “drink”", 152), ("“caffeine”", 28),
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
