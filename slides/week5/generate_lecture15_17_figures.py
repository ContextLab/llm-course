"""Draw the figures for Lectures 15-17 (slides/week5/figs).

Run from anywhere:

    uv run --with matplotlib --with numpy slides/week5/generate_lecture15_17_figures.py [name ...]

With no names, every figure is redrawn. The drawing tools (boxes, arrows,
colors) come from slides/week9/generate_lecture23_26_figures.py.
"""
import sys
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import Rectangle

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "week9"))
from generate_lecture23_26_figures import (  # noqa: E402
    BLUE, GRAY, GREEN, INK, NAVY, ORANGE, RED, TUCK, VIOLET, arrow, box, canvas, hbars, text, tint)

FIGS = Path(__file__).resolve().parent / "figs"
FIGURES = {}


def figure(fn):
    FIGURES[fn.__name__.replace("_", "-")] = fn
    return fn


# ---------------------------------------------------------------- Lecture 15
WORDS = ["the", "robots", "will", "bring"]
# The attention scores shown in the selfattn.gif animation
SCORES = np.array([[.18, .22, .23, .37], [.18, .29, .30, .24], [.18, .26, .28, .28], [.17, .30, .31, .22]])


def grid(ax, x, y, values, colors, cell=.56, size=15.5):
    """A matrix whose top left corner is at (x, y)."""
    for i, row in enumerate(values):
        for j, v in enumerate(row):
            cx, cy = x + j * cell, y - (i + 1) * cell
            ax.add_patch(Rectangle((cx, cy), cell, cell, fc=colors[i][j], ec="white", lw=1.5))
            text(ax, cx + cell / 2, cy + cell / 2, v, size)


@figure
def masking_steps():
    ax = canvas(3.75)
    top, cell = 2.95, .56
    keep = np.tril(np.ones((4, 4), bool))
    weights = np.where(keep, np.exp(SCORES), 0)
    weights /= weights.sum(1, keepdims=True)
    panels = [
        (.95, "Scores", [[f"{v:.2f}" for v in r] for r in SCORES], lambda i, j: tint(BLUE, .25)),
        (4.05, "1. Mask", [[f"{SCORES[i, j]:.2f}" if keep[i, j] else "−∞" for j in range(4)] for i in range(4)],
         lambda i, j: tint(BLUE, .25) if keep[i, j] else "#c9c9c9"),
        (7.15, "2. Softmax", [[f"{v:.2f}" if v else "0" for v in r] for r in weights],
         lambda i, j: tint(ORANGE, .15 + .75 * weights[i, j]) if keep[i, j] else "#c9c9c9"),
    ]
    for x, title, values, color in panels:
        grid(ax, x, top, values, [[color(i, j) for j in range(4)] for i in range(4)])
        text(ax, x + 2 * cell, top + .35, title, 18, weight="bold")
        for j, w in enumerate(WORDS):
            text(ax, x + (j + .5) * cell, top - 4 * cell - .2, w, 14)
    for i, w in enumerate(WORDS):
        text(ax, .85, top - (i + .5) * cell, w, 16, ha="right")
    for a in (3.3, 6.4):
        arrow(ax, (a, top - 2 * cell), (a + .65, top - 2 * cell))
    text(ax, 8.27, .2, "every row adds up to 1", 15, TUCK, weight="bold")
    text(ax, 5.17, .2, "no peeking at later words", 15, GRAY, weight="bold")


@figure
def merging_heads():
    ax = canvas(3.0)
    y, h, colors = .75, 1.5, [BLUE, ORANGE, VIOLET]
    for x, name, c in ((.75, "Head 1", colors[0]), (1.95, "Head 2", colors[1]), (3.75, "Head 12", colors[2])):
        ax.add_patch(Rectangle((x, y), .95, h, fc=tint(c, .4), ec=c, lw=2))
        text(ax, x + .475, y + h + .25, name, 15, weight="bold")
        text(ax, x + .475, y - .25, "64", 15)
        for i in range(1, 4):
            ax.plot([x, x + .95], [y + h * i / 4] * 2, color=c, lw=1)
    text(ax, 3.32, y + h / 2, "…", 24)
    for i, w in enumerate(WORDS):
        text(ax, .65, y + h * (3.5 - i) / 4, w, 13, ha="right")
    arrow(ax, (4.85, y + h / 2), (5.75, y + h / 2))
    text(ax, 5.3, y + h / 2 + .28, "glue", 14)
    x0, w = 5.95, .31
    for k in range(12):
        c = colors[0] if k == 0 else colors[1] if k == 1 else colors[2] if k == 11 else "#8f8f8f"
        ax.add_patch(Rectangle((x0 + k * w, y), w, h, fc=tint(c, .4), ec=c, lw=1.2))
    for i in range(1, 4):
        ax.plot([x0, x0 + 12 * w], [y + h * i / 4] * 2, color=GRAY, lw=1)
    text(ax, x0 + 6 * w, y + h + .25, "One T × C matrix", 15, weight="bold")
    text(ax, x0 + 6 * w, y - .25, "12 × 64 = 768 columns", 15)


# ---------------------------------------------------------------- Lecture 16
@figure
def perplexity_scale():
    # GPT-2 on WikiText-103: Radford et al. (2019), Table 3
    fig, ax = hbars(["A coin flip", "GPT-2 XL", "A letter of the alphabet", "GPT-2 Small"],
                    [2, 17.5, 26, 37.5], ["#8f8f8f", GREEN, "#8f8f8f", BLUE], height=3.0,
                    xlabel="Perplexity: how many equally likely options is it like?", xlim=(0, 42))
    ax.tick_params(labelsize=16)


@figure
def lr_schedule():
    fig, ax = plt.subplots(figsize=(10, 3.2))
    warm, total = 10, 100
    t = np.linspace(0, total, 600)
    lr = np.where(t < warm, t / warm, .5 * (1 + np.cos(np.pi * (t - warm) / (total - warm))))
    ax.axvspan(0, warm, color=tint(ORANGE, .3), lw=0)
    ax.plot(t, lr, color=GREEN, lw=4)
    text(ax, warm + 2, .22, "Warmup:\nstart gently", 17, TUCK, ha="left", weight="bold")
    text(ax, 64, .75, "Decay: smaller and\nsmaller steps", 17, GREEN, ha="left", weight="bold")
    ax.set(xlim=(0, total), ylim=(0, 1.08), xticks=[], yticks=[])
    ax.set_xlabel("Training steps", fontsize=17)
    ax.set_ylabel("Learning rate", fontsize=17)


@figure
def model_stages():
    ax = canvas(4.3)
    stages = [
        ("Foundation\nmodel", "1. Pre-training", "books, web pages, code", "Predicts what comes next",
         "Costs millions; done once", "GPT-3, LLaMA, Mistral", BLUE),
        ("Instruct\nmodel", "2. Instruction tuning", "example answers, rankings", "Does what you ask",
         "Helpful, harmless, honest", "ChatGPT, Claude, Gemini", ORANGE),
        ("Specialized\nmodel", "3. Fine-tuning", "your own data", "Does one job well",
         "Cheap and fast", "medicine, law, your codebase", GREEN),
    ]
    w = 2.9
    for k, (name, step, data, does, cost, examples, c) in enumerate(stages):
        x = .1 + k * 3.45
        text(ax, x + w / 2, 4.05, step, 17, c if c != ORANGE else TUCK, weight="bold")
        text(ax, x + w / 2, 3.7, data, 14)
        arrow(ax, (x + w / 2, 3.5), (x + w / 2, 3.0), c)
        box(ax, x, 1.75, w, 1.2, name, color=c, size=20)
        for i, (line, bold) in enumerate(((does, True), (cost, False), (examples, False))):
            text(ax, x + w / 2, 1.4 - i * .42, line, 14.5, weight="bold" if bold else "normal")
        if k < 2:
            arrow(ax, (x + w + .02, 2.35), (x + 3.43, 2.35), lw=3)


@figure
def before_after_tuning():
    ax = canvas(2.9)
    box(ax, .1, .95, 2.7, 1.0, "“What is the\ncapital of France?”", color=VIOLET, size=15)
    for y, name, answer, note, c in (
            (1.6, "Foundation model", "“What is the capital of Spain?\nWhat is the capital of Italy?”", "keeps writing the quiz", BLUE),
            (.1, "Instruct model", "“The capital of France\nis Paris.”", "answers you", GREEN)):
        arrow(ax, (2.82, 1.45), (3.5, y + .6), c)
        box(ax, 3.5, y, 2.25, 1.2, name.replace(" ", "\n"), color=c, size=16)
        arrow(ax, (5.77, y + .6), (6.3, y + .6), c)
        text(ax, 8.15, y + .78, answer, 15)
        text(ax, 8.15, y + .2, note, 14.5, c, weight="bold")


# ---------------------------------------------------------------- Lecture 17
@figure
def chunking_strategies():
    ax = canvas(3.75)
    # Three paragraphs; each number is the length of one sentence, in lines.
    # The first two paragraphs are about the same topic.
    paragraphs = [[1.4, 1.6], [1.2, 1.8, 2.0], [1.5, 1.5]]
    palette = [BLUE, ORANGE, GREEN, VIOLET, RED, NAVY, TUCK]
    lh, width = .19, 1.95
    n_lines = sum(int(sum(p)) for p in paragraphs)

    def chunk_ids(kind):
        """For each paragraph, a list of (sentence start, sentence end, chunk) in lines."""
        out, start, cid = [], 0, 0
        for p_i, p in enumerate(paragraphs):
            pos, spans = 0, []
            if kind == "fixed":
                a, end = 0, sum(p)
                while a < end:
                    b = min(end, (int((start + a) / 2.75) + 1) * 2.75 - start)
                    spans.append((a, b, int((start + a + 1e-6) / 2.75)))
                    a = b + 1e-9
            else:
                for s in p:
                    if kind == "sentence":
                        c = cid; cid += 1
                    elif kind == "semantic":
                        c = 0 if p_i < 2 else 1
                    else:  # recursive: only the long paragraph is split into sentences
                        c = {0: 0, 2: 4}.get(p_i)
                        if c is None:
                            c = 1 + len(spans)
                    spans.append((pos, pos + s, c)); pos += s
            start += sum(p)
            out.append(spans)
        return out

    panels = [("fixed", "Fixed size", "simple, but cuts\nmid-sentence"),
              ("sentence", "Sentences", "keeps the author's\nown boundaries"),
              ("semantic", "Semantic", "follows the topic;\nhardest to build"),
              ("recursive", "Recursive", "paragraphs first, then\nsentences if too long")]
    for k, (kind, title, note) in enumerate(panels):
        x = .2 + k * 2.55
        text(ax, x + width / 2, 3.5, title, 18, weight="bold")
        y = 3.2
        for p, spans in zip(paragraphs, chunk_ids(kind)):
            for a, b, c in spans:
                for line in range(int(sum(p))):
                    lo, hi = max(a, line), min(b, line + 1)
                    if hi - lo > 1e-6:
                        ax.add_patch(Rectangle((x + (lo - line) * width, y - (line + 1) * lh + .03),
                                               (hi - lo) * width - .04, lh - .06,
                                               fc=palette[c % len(palette)], ec="none"))
            y -= int(sum(p)) * lh + .13
        text(ax, x + width / 2, .38, note, 14, linespacing=1.2)


@figure
def advanced_rag():
    ax = canvas(3.0)
    y = 1.0
    box(ax, .1, y, 1.45, 1.1, "Question", color=VIOLET, size=16)
    box(ax, 2.05, y, 1.75, 1.1, "1. Expand", "an LLM rewrites\nthe question", BLUE, size=17, subsize=13)
    box(ax, 4.4, 1.75, 1.95, 1.0, "2a. Meaning", "vector search", GREEN, size=16, subsize=13)
    box(ax, 4.4, .35, 1.95, 1.0, "2b. Keywords", "BM25", GREEN, size=16, subsize=13)
    box(ax, 6.95, y, 1.55, 1.1, "3. Re-rank", "read each one\nagain, slowly", ORANGE, size=16, subsize=13)
    box(ax, 8.95, y, .95, 1.1, "LLM", color=VIOLET, size=16)
    m = y + .55
    for a, b in (((1.57, m), (2.05, m)), ((3.82, m + .1), (4.4, 2.25)), ((3.82, m - .1), (4.4, .85)),
                 ((6.37, 2.25), (6.95, m + .1)), ((6.37, .85), (6.95, m - .1)), ((8.52, m), (8.95, m))):
        arrow(ax, a, b)


if __name__ == "__main__":
    FIGS.mkdir(exist_ok=True)
    for name in sys.argv[1:] or FIGURES:
        FIGURES[name]()
        plt.savefig(FIGS / f"{name}.svg", transparent=True, bbox_inches="tight", metadata={"Date": None})
        plt.close("all")
        print(name)
