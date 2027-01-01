"""Draw the figures for Lectures 18-20 (slides/week6/figs).

Run from anywhere:

    uv run --with matplotlib --with numpy slides/week6/generate_lecture18_20_figures.py [name ...]

With no names, every figure is redrawn. The drawing kit is shared with Lectures 23-26.
Sources for plotted numbers are given next to each chart, and cited on the slide.
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "week9"))
from generate_lecture23_26_figures import (  # noqa: E402
    BLUE, GRAY, GREEN, INK, LIGHT, ORANGE, RED, TUCK, VIOLET,
    Circle, Rectangle, arrow, box, canvas, level, np, plt, text, tint)

FIGS = Path(__file__).resolve().parent / "figs"
FIGURES = {}


def figure(fn):
    FIGURES[fn.__name__.replace("_", "-")] = fn
    return fn


def brain(ax, x, y, r=.6, color=VIOLET):
    """A lumpy cartoon brain centered on (x, y)."""
    lumps = [(-.62, .02, .5), (-.35, .42, .5), (.15, .52, .52), (.6, .22, .5), (.62, -.2, .42),
             (-.2, -.2, .55), (.25, -.28, .5)]
    for grow, fc in ((.07, color), (0, tint(color, .3))):
        for dx, dy, lr in lumps:
            ax.add_patch(Circle((x + dx * r, y + dy * r), (lr + grow) * r, fc=fc, ec="none", zorder=3))
    t = np.linspace(0, 1, 60)
    for dy, amp, x0, x1 in ((.38, .1, -.5, .65), (.02, .1, -.75, .75), (-.33, .08, -.35, .6)):
        ax.plot(x + r * (x0 + (x1 - x0) * t), y + r * (dy + amp * np.sin(4 * np.pi * t)), color=color, lw=1.8, zorder=4)


def pattern(ax, x, y, values, size=.24, color=VIOLET):
    """A small square grid standing in for a pattern of brain activity."""
    n = int(len(values) ** .5)
    for i, v in enumerate(values):
        ax.add_patch(Rectangle((x + (i % n) * size, y + (i // n) * size), size, size,
                               fc=tint(color, .08 + .85 * v), ec="white", lw=1.2))


# ---------------------------------------------------------------- Lecture 18
@figure
def layers_and_brain():
    # Schematic of Goldstein et al. (2025, Nature Communications)
    ax = canvas(3.3)
    text(ax, .15, 2.55, "Language\nmodel", 17, GREEN, ha="left", weight="bold")
    text(ax, .15, .75, "Brain", 17, VIOLET, ha="left", weight="bold")
    for i, (a, b) in enumerate((("Early layers", "Sooner after\nyou hear a word"), ("Middle layers", "A bit later"),
                                ("Deep layers", "Later still"))):
        x = 1.95 + i * 2.75
        box(ax, x, 2.1, 2.3, .9, a, color=GREEN, size=17, fill=tint(GREEN, .12 + .14 * i))
        box(ax, x, .25, 2.3, 1.0, b, color=VIOLET, size=16, fill=tint(VIOLET, .12 + .16 * i))
        arrow(ax, (x + 1.15, 2.1), (x + 1.15, 1.25), style="<|-|>")
        if i < 2:
            arrow(ax, (x + 2.3, 2.55), (x + 2.75, 2.55), GREEN)
            arrow(ax, (x + 2.3, .75), (x + 2.75, .75), VIOLET)


# ---------------------------------------------------------------- Lecture 19
@figure
def roberta_gains():
    # Liu et al. (2019), Tables 4-6. Human scores: SQuAD 2.0 leaderboard, GLUE baselines,
    # and the 94.5% ceiling in Lai et al. (2017) for RACE.
    rows = [("RACE", 72.0, 83.2, 94.5), ("SQuAD 2.0", 83.1, 89.4, 89.5), ("MNLI", 86.7, 90.2, 92.0),
            ("SST-2", 94.9, 96.4, 97.8)]
    fig, ax = plt.subplots(figsize=(10, 4.0))
    for y, (_, b, r, h) in zip(range(3, -1, -1), rows):
        ax.annotate("", (r - .3, y), (b + .3, y), arrowprops=dict(arrowstyle="-|>", lw=3, color=GRAY))
        ax.scatter([b], [y], s=230, color=BLUE, zorder=3)
        ax.scatter([r], [y], s=230, color=ORANGE, zorder=4)
        ax.plot([h, h], [y - .22, y + .22], color=GREEN, lw=4, zorder=2)
        ax.text(b - .6, y, f"{b:.1f}", ha="right", va="center", fontsize=16, color=BLUE, weight="bold")
        ax.text((b + r) / 2, y + .17, f"+{r - b:.1f}", ha="center", va="bottom", fontsize=16, weight="bold")
    ax.set_yticks(range(3, -1, -1), [r[0] for r in rows], fontsize=17)
    ax.tick_params(axis="y", length=0)
    ax.tick_params(axis="x", labelsize=15)
    ax.spines["left"].set_visible(False)
    ax.set(xlim=(67, 100), ylim=(-.6, 4.15))
    ax.set_xlabel("Score (accuracy, or F1 for SQuAD)", fontsize=15)
    for x, s, c in ((72, "BERT-Large", BLUE), (83.2, "RoBERTa", TUCK), (94.5, "people", GREEN)):
        ax.text(x, 3.6, s, ha="center", fontsize=17, color=c, weight="bold")


@figure
def albert_size():
    fig, ax = plt.subplots(figsize=(10, 2.5))
    for y, (emb, layers) in ((1, (23, 85)), (0, (3.9, 7.1))):
        ax.barh(y, emb, color=ORANGE, height=.62)
        ax.barh(y, layers, left=emb, color=BLUE, height=.62)
    ax.text(11.5, 1, "23M", ha="center", va="center", fontsize=17, weight="bold")
    ax.text(65, 1, "85M: 12 different layers", ha="center", va="center", fontsize=17, weight="bold", color="white")
    ax.text(13, 0, "3.9M + 7M: one layer, used 12 times", va="center", fontsize=17, weight="bold")
    ax.set_yticks([1, 0], ["BERT-base", "ALBERT-base"], fontsize=17)
    ax.tick_params(axis="y", length=0)
    ax.spines["left"].set_visible(False)
    ax.set(xlim=(0, 115), ylim=(-.5, 1.95))
    ax.set_xlabel("Parameters (millions)", fontsize=15)
    ax.text(0, 1.5, "word embeddings", color=TUCK, fontsize=16, weight="bold")
    ax.text(108, 1.5, "transformer layers", color=BLUE, fontsize=16, weight="bold", ha="right")


@figure
def distillation():
    # The probabilities are made up for illustration
    ax = canvas(3.5)
    text(ax, 5, 3.22, "“The [MASK] chased the mouse.”", 17, weight="bold")
    box(ax, .1, 1.95, 2.5, .95, "Teacher: BERT", "12 layers, frozen", BLUE, size=17, subsize=15)
    box(ax, .1, .35, 2.5, .95, "Student: DistilBERT", "6 layers, learning", ORANGE, size=15.5, subsize=15)
    for y0, vals, c, lab in ((1.75, (.7, .22, .06, .02), BLUE, "soft targets"),
                             (.15, (.45, .25, .2, .1), ORANGE, "student's guess")):
        for i, (v, w) in enumerate(zip(vals, ("cat", "dog", "owl", "car"))):
            x = 3.75 + i * .75
            ax.add_patch(Rectangle((x, y0 + .3), .55, v * 1.0, fc=c, ec="none"))
            text(ax, x + .27, y0 + .13, w, 15)
        ax.plot([3.65, 6.65], [y0 + .3] * 2, color=GRAY, lw=1.5)
        text(ax, 6.65, y0 + .95, lab, 15, ha="right", weight="bold")
        arrow(ax, (2.6, y0 + .67), (3.55, y0 + .67))
    box(ax, 7.6, 1.05, 2.25, 1.05, "How different\nare they?", color=GREEN, size=16.5)
    arrow(ax, (6.75, 2.3), (7.6, 1.85))
    arrow(ax, (6.75, .75), (7.6, 1.3))
    ax.plot([8.7, 8.7, 1.35], [1.05, .1, .1], color=TUCK, lw=2.2)
    arrow(ax, (1.35, .07), (1.35, .4), TUCK)
    text(ax, 8.85, .5, "update", 15, TUCK, ha="left", weight="bold")


@figure
def modernbert_tricks():
    ax = canvas(3.5)
    for x, t in ((1.55, "RoPE"), (5, "Global + local attention"), (8.45, "Unpadding")):
        text(ax, x, 3.25, t, 17.5, weight="bold")
    # rotations
    c = np.array([1.55, 1.45])
    for k, col in zip(range(4), (BLUE, GREEN, ORANGE, RED)):
        a = np.deg2rad(15 + 42 * k)
        u = np.array([np.cos(a), np.sin(a)])
        arrow(ax, c, c + 1.05 * u, col, lw=3)
        text(ax, *(c + 1.22 * u), str(k + 1), 16, col, weight="bold")
    text(ax, 1.55, .4, "word position = how\nfar you turn the vector", 14.5)
    # attention grids
    n, s = 9, .16
    for x0, local, lab in ((3.4, False, "every 3rd layer"), (5.15, True, "the others")):
        for i in range(n):
            for j in range(n):
                on = not local or abs(i - j) <= 1
                ax.add_patch(Rectangle((x0 + j * s, 1.1 + (n - 1 - i) * s), s, s,
                                       fc=tint(GREEN, .75) if on else "white", ec="#c8c8c8", lw=.8))
        text(ax, x0 + n * s / 2, 2.76, lab, 14.5)
    text(ax, 5, .4, "most layers only look\nat nearby words", 14.5)
    # padding
    for i, ln in enumerate((8, 3, 5)):
        for j in range(8):
            real = j < ln
            ax.add_patch(Rectangle((7.3 + j * .29, 2.45 - i * .32), .27, .27, fc=tint(BLUE, .7) if real else "white",
                                   ec=GRAY if real else RED, lw=1, ls="-" if real else ":"))
    arrow(ax, (8.45, 1.78), (8.45, 1.4))
    for j in range(16):
        ax.add_patch(Rectangle((7.3 + j * .145, 1.05), .135, .27, fc=tint(BLUE, .7), ec=GRAY, lw=.8))
    text(ax, 8.45, .4, "skip the blanks that\nmake lengths match", 14.5)


# ---------------------------------------------------------------- Lecture 20
@figure
def brain_coupling():
    # Schematic of Stephens et al. (2010)
    ax = canvas(3.5)
    brain(ax, 1.0, 2.15, .75, VIOLET)
    brain(ax, 9.0, 2.15, .75, GREEN)
    text(ax, 1.0, 1.25, "Speaker", 17, VIOLET, weight="bold")
    text(ax, 9.0, 1.25, "Listener", 17, GREEN, weight="bold")
    box(ax, 3.4, 1.75, 3.2, .8, "“So there I was...”", color=ORANGE, size=18)
    arrow(ax, (1.95, 2.15), (3.4, 2.15))
    arrow(ax, (6.6, 2.15), (7.95, 2.15))
    text(ax, 2.65, 2.4, "squeeze", 15)
    text(ax, 7.25, 2.4, "unpack", 15)
    t = np.linspace(0, 1, 400)

    def wave(u):
        return .2 * np.sin(2 * np.pi * 3 * u) + .13 * np.sin(2 * np.pi * 7.3 * u + 1)
    ax.plot(2.3 + 5.4 * t, .78 + wave(t), color=VIOLET, lw=3)
    ax.plot(2.3 + 5.4 * t, .78 + wave(t - .05), color=GREEN, lw=3)
    text(ax, 5, .17, "brain activity over time (the listener usually lags a little)", 15)
    text(ax, 5, 3.2, "same story, similar activity", 17, weight="bold")


@figure
def movie_memory():
    # Schematic of Zadbood et al. (2017); the patterns are made up
    ax = canvas(3.3)
    rng = np.random.default_rng(5)
    base = rng.random(16)
    for i, (who, what, c) in enumerate((("Person A", "watches the movie", VIOLET), ("Person A", "tells the story", VIOLET),
                                        ("Person B", "hears it and imagines it", GREEN))):
        x = 1.6 + i * 3.4
        noise = .14 * rng.standard_normal(16) if i else 0
        pattern(ax, x - .6, 1.35, np.clip(base + noise, 0, 1), .3, c)
        text(ax, x, .98, who, 17, c, weight="bold")
        text(ax, x, .62, what, 16)
        if i < 2:
            arrow(ax, (x + .85, 1.95), (x + 2.55, 1.95), style="<|-|>")
            text(ax, x + 1.7, 2.22, "similar", 16, weight="bold")
    text(ax, 5, 3.0, "brain activity for the same scene", 17, weight="bold")
    text(ax, 5, .18, "(cartoon, not real data)", 14, GRAY)


@figure
def llm_bridge():
    # Schematic of Zada et al. (2024)
    ax = canvas(3.3)
    brain(ax, 1.05, 1.95, .75, VIOLET)
    brain(ax, 8.95, 1.95, .75, GREEN)
    text(ax, 1.05, 1.0, "Speaker", 17, VIOLET, weight="bold")
    text(ax, 1.05, .5, "before saying\neach word", 15)
    text(ax, 8.95, 1.0, "Listener", 17, GREEN, weight="bold")
    text(ax, 8.95, .5, "just after\nhearing it", 15)
    ax.add_patch(Rectangle((3.4, .75), 3.2, 2.2, fc="white", ec=BLUE, lw=2.5))
    text(ax, 5, 3.12, "LLM embedding space", 17, BLUE, weight="bold")
    for x, y, w in ((3.95, 1.3, "piano"), (4.75, 2.45, "sang"), (5.9, 2.0, "guitar"), (5.35, 1.05, "Tuesday")):
        ax.add_patch(Circle((x, y), .09, color=ORANGE))
        text(ax, x, y + .24, w, 15)
    arrow(ax, (2.0, 1.95), (3.4, 1.95), style="<|-|>")
    arrow(ax, (6.6, 1.95), (7.95, 1.95), style="<|-|>")
    text(ax, 5, .4, "one shared set of coordinates", 16, weight="bold")


@figure
def story_shapes():
    # Schematic of Heusser et al. (2021): retellings keep the overall shape and lose fine detail
    ax = canvas(3.2)
    t = np.linspace(0, 1, 400)
    x = .9 + 5.3 * t
    coarse = 1.65 + .8 * np.sin(2 * np.pi * 1.15 * t + .3)
    ax.plot(x, coarse + .13 * np.sin(2 * np.pi * 13 * t) + .07 * np.sin(2 * np.pi * 29 * t), color=VIOLET, lw=3)
    ax.plot(x, coarse, color=ORANGE, lw=5, alpha=.9)
    for i, lab in ((0, "start"), (-1, "end")):
        ax.add_patch(Circle((x[i], coarse[i]), .12, color=INK, zorder=6))
        text(ax, x[i] + (-.18 if i == 0 else .2), coarse[i], lab, 16, ha="right" if i == 0 else "left")
    text(ax, 7.1, 2.35, "what happened\nin the episode", 17, VIOLET, ha="left", weight="bold")
    text(ax, 7.1, 1.1, "how people\nretold it", 17, TUCK, ha="left", weight="bold")
    text(ax, 3.55, .2, "each point = what the story is about at one moment", 15.5)


@figure
def prediction_loop():
    ax = canvas(3.3)
    text(ax, 5, 3.0, "“I take my coffee with cream and ___”", 18, weight="bold")
    box(ax, .3, .95, 2.6, 1.5, "Predict", "“sugar,”\nprobably", BLUE, size=18, subsize=16)
    box(ax, 3.7, .95, 2.6, 1.5, "Compare", "you hear\n“dog”", RED, size=18, subsize=16)
    box(ax, 7.1, .95, 2.6, 1.5, "Update", "guess better\nnext time", GREEN, size=18, subsize=16)
    arrow(ax, (2.9, 1.7), (3.7, 1.7))
    arrow(ax, (6.3, 1.7), (7.1, 1.7))
    ax.plot([8.4, 8.4, 1.6], [.95, .5, .5], color=GRAY, lw=2.2)
    arrow(ax, (1.6, .48), (1.6, .97))
    text(ax, 5, .22, "repeat for every word", 16)


@figure
def compression_rates():
    # Delétang et al. (2024), abstract
    fig, axes = plt.subplots(1, 2, figsize=(10, 2.6))
    for ax, title, rows in ((axes[0], "Images (ImageNet patches)", (("PNG", 58.5), ("LLM", 43.4))),
                            (axes[1], "Speech (LibriSpeech)", (("FLAC", 30.3), ("LLM", 16.4)))):
        y = [1, 0]
        ax.barh(y, [r[1] for r in rows], color=[BLUE, ORANGE], height=.66)
        for yi, (_, v) in zip(y, rows):
            ax.text(v + 1, yi, f"{v}%", va="center", fontsize=18, weight="bold")
        ax.set_yticks(y, [r[0] for r in rows], fontsize=17)
        ax.tick_params(axis="y", length=0)
        ax.tick_params(axis="x", labelsize=14)
        ax.spines["left"].set_visible(False)
        ax.set(xlim=(0, 75), xticks=[0, 25, 50, 75])
        ax.set_title(title, fontsize=17, weight="bold")
        ax.set_xlabel("Percent of original size (lower is better)", fontsize=14)
    fig.tight_layout(w_pad=2.5)


@figure
def concept_features():
    # Schematic of Templeton et al. (2024); the activity levels are made up
    ax = canvas(3.2)
    box(ax, .1, 1.05, 2.7, 1.15, "“We drove across\nto Sausalito”", color=VIOLET, size=17)
    box(ax, 3.4, 1.05, 1.6, 1.15, "Claude 3\nSonnet", color=BLUE, size=17)
    arrow(ax, (2.8, 1.62), (3.4, 1.62))
    arrow(ax, (5.0, 1.62), (5.6, 1.62))
    for i, (lab, v) in enumerate((("Golden Gate Bridge", .95), ("bugs in code", .04), ("deception", .03),
                                  ("flattery", .03), ("...and millions more", 0))):
        y = 2.5 - i * .5
        text(ax, 8.0, y, lab, 16.5, ha="right", weight="bold" if v > .5 else "normal")
        if v:
            ax.add_patch(Rectangle((8.15, y - .16), 1.65, .32, fc="white", ec=LIGHT))
            ax.add_patch(Rectangle((8.15, y - .16), 1.65 * v, .32, fc=ORANGE, ec="none"))
    text(ax, 8.0, 3.0, "features", 16, TUCK, weight="bold", ha="right")
    text(ax, 8.97, 3.0, "how active", 16, TUCK, weight="bold")


@figure
def role_play():
    ax = canvas(3.2)
    box(ax, .2, 1.0, 2.6, 1.2, "One language\nmodel", color=BLUE, size=18)
    for i, (who, line, c) in enumerate((("a poet", "“Shall I compare thee...”", VIOLET),
                                        ("a doctor", "“How long has it hurt?”", GREEN),
                                        ("a pirate", "“Arr, where be me gold?”", TUCK),
                                        ("a helpful assistant", "“Great question!”", ORANGE))):
        y = 2.42 - i * .78
        box(ax, 4.0, y, 5.8, .72, "", color=c)
        text(ax, 4.2, y + .36, who, 16.5, ha="left", weight="bold")
        text(ax, 9.6, y + .36, line, 16.5, ha="right")
        arrow(ax, (2.8, 1.6), (4.0, y + .36), c)
    text(ax, 1.5, .55, "who would say the\nnext line?", 15)


if __name__ == "__main__":
    FIGS.mkdir(exist_ok=True)
    for name in sys.argv[1:] or FIGURES:
        FIGURES[name]()
        fig = plt.gcf()
        extra = {} if len(fig.axes) == 1 and not fig.axes[0].axison else {"bbox_inches": "tight", "pad_inches": .05}
        level(fig)
        fig.savefig(FIGS / f"{name}.svg", transparent=True, metadata={"Date": None}, **extra)
        plt.close(fig)
        print(name)
