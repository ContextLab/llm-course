"""Draw the figures for Lectures 21-22 (slides/week7/figs).

Run from anywhere:

    uv run --with matplotlib --with numpy slides/week7/generate_lecture21_22_figures.py [name ...]

With no names, every figure is redrawn. The drawing kit is shared with Lectures 23-26.
(forward-diffusion.svg, also used in Lecture 21, isn't made here.)
"""
import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "week9"))
from generate_lecture23_26_figures import (  # noqa: E402
    BLUE, GRAY, GREEN, INK, LIGHT, ORANGE, RED, TUCK, VIOLET,
    Circle, Polygon, Rectangle, arrow, box, canvas, level, np, plt, text, tint)

FIGS = Path(__file__).resolve().parent / "figs"
FIGURES = {}


def figure(fn):
    FIGURES[fn.__name__.replace("_", "-")] = fn
    return fn


def words(ax, x, y, items, w=1.0, h=.5, size=16, gap=.06):
    """A row of word tiles. Each item is (word, color); a None color draws a mask."""
    for i, (s, c) in enumerate(items):
        ax.add_patch(Rectangle((x + i * (w + gap), y), w, h, fc=tint(c, .25) if c else GRAY, ec=c or GRAY, lw=1.5))
        text(ax, x + i * (w + gap) + w / 2, y + h / 2, s if c else "?", size, INK if c else "white",
             weight="normal" if c else "bold")


CAT = ["the", "cat", "sat", "on", "the", "mat"]


# ---------------------------------------------------------------- Lecture 21
@figure
def mask_rates():
    ax = canvas(3.5)
    text(ax, 5.6, 3.25, "BERT trains here", 16, BLUE, weight="bold", ha="right")
    ax.add_patch(Rectangle((.15, 2.4), 9.7, .62, fc="none", ec=BLUE, lw=3))
    for i, (pct, hidden) in enumerate((("15%", (1,)), ("50%", (0, 2, 4)), ("85%", (0, 1, 3, 4, 5)), ("100%", range(6)))):
        y = 2.46 - i * .66
        text(ax, 1.75, y + .25, f"{pct} hidden", 17, ha="right", weight="bold")
        words(ax, 2.1, y, [(w, None if j in hidden else GREEN) for j, w in enumerate(CAT)], w=1.2)
    text(ax, 5, .2, "MDLM trains on every row, so it can start from nothing at all", 16.5, TUCK, weight="bold")


@figure
def noise_types():
    ax = canvas(3.2)
    rows = (("Original", CAT, (), GREEN), ("Uniform", ["the", "tax", "sat", "on", "blue", "mat"], (1, 4), RED),
            ("Absorbing", ["the", None, "sat", "on", None, "mat"], (1, 4), None),
            ("Similar token", ["the", "dog", "sat", "on", "a", "mat"], (1, 4), ORANGE))
    for i, (name, ws, changed, c) in enumerate(rows):
        y = 2.5 - i * .72
        text(ax, 2.05, y + .27, name, 17, ha="right", weight="bold")
        words(ax, 2.35, y, [(w or "", (c if j in changed else GREEN)) for j, w in enumerate(ws)], w=1.15, h=.55)


@figure
def rounding_embeddings():
    # Schematic: a denoised point gets rounded to the closest word
    ax = canvas(3.3)
    ax.add_patch(Rectangle((2.9, .15), 6.9, 3.0, fc="white", ec=LIGHT, lw=2))
    for x, y, w in ((4.0, 2.5, "cat"), (5.1, 2.75, "dog"), (4.2, 1.45, "kitten"), (8.6, 2.6, "Tuesday"),
                    (8.9, .75, "democracy"), (6.9, .8, "run")):
        ax.add_patch(Circle((x, y), .09, color=BLUE, zorder=5))
        text(ax, x, y - .27, w, 16)
    path = np.array([(8.2, 1.7), (7.4, 1.95), (6.5, 1.75), (5.7, 2.15), (4.75, 2.25)])
    for a, b in zip(path[:-1], path[1:]):
        arrow(ax, a, b, ORANGE, lw=3)
    ax.add_patch(Circle(path[0], .1, color=RED, zorder=6))
    text(ax, 8.2, 1.42, "noise", 16, RED, weight="bold")
    arrow(ax, path[-1], (4.12, 2.47), GREEN, lw=3, ls=":")
    for i, (s, c) in enumerate((("1. Start with\nnoise", RED), ("2. Remove a little\nnoise at a time", TUCK),
                                ("3. Round to the\nclosest word", GREEN))):
        text(ax, .1, 2.7 - i * 1.05, s, 16, c, ha="left", weight="bold")


@figure
def easier_and_easier():
    # Schematic: every word you fill in rules out options for the rest
    ax = canvas(3.6)
    text(ax, 8.75, 3.2, "how hard is the\nnext guess?", 14.5, weight="bold", linespacing=1.05)
    for i, (shown, hard) in enumerate((((), 1), ((1,), .68), ((1, 3, 5), .3), (range(6), 0))):
        y = 2.3 - i * .7
        text(ax, 1.15, y + .26, f"Step {i}" if i else "Start", 17, ha="right", weight="bold")
        words(ax, 1.4, y, [(w, GREEN if j in shown else None) for j, w in enumerate(CAT)], w=.95, h=.52)
        if hard:
            ax.add_patch(Rectangle((7.85, y + .08), 1.8 * hard, .36, fc=ORANGE, ec="none"))
        else:
            text(ax, 8.75, y + .26, "done!", 17, GREEN, weight="bold")


# ---------------------------------------------------------------- Lecture 22
def cat_picture(ax, x, y, s, noise=0., seed=2):
    """A tiny pixel-art cat (in a hat) in an s x s square, with optional noise."""
    art = ["............", "....pppp....", "....pppp....", ".o.pppppp.o.", ".oooooooooo.", ".oooooooooo.",
           ".ookooookoo.", ".oooooooooo.", ".ooookkoooo.", "..oooooooo..", "...oooooo...", "............"]
    rgb = {".": (.86, .93, .98), "p": plt.matplotlib.colors.to_rgb(VIOLET), "o": plt.matplotlib.colors.to_rgb(ORANGE),
           "k": (.1, .1, .1)}
    img = np.array([[rgb[c] for c in row] for row in art])
    r = np.random.default_rng(seed).random(img.shape)
    lim = ax.get_xlim(), ax.get_ylim()
    ax.imshow(np.clip((1 - noise) * img + noise * r, 0, 1), extent=(x, x + s, y, y + s), interpolation="nearest",
              aspect="auto", zorder=2)
    ax.add_patch(Rectangle((x, y), s, s, fc="none", ec=GRAY, lw=2, zorder=3))
    ax.set_xlim(lim[0])
    ax.set_ylim(lim[1])


def coder(ax, x, y, w, big, small, label, encode=True, color=GREEN, size=16):
    a, b = (big, small) if encode else (small, big)
    ax.add_patch(Polygon([(x, y - a), (x, y + a), (x + w, y + b), (x + w, y - b)], fc=tint(color), ec=color, lw=2))
    text(ax, x + w / 2, y, label, size, weight="bold", linespacing=1.1)


@figure
def pixels_and_latents():
    fig, ax = plt.subplots(figsize=(10, 2.8))
    rows = [("64 × 64 image", 12288, BLUE), ("256 × 256 image", 196608, BLUE), ("512 × 512 image", 786432, BLUE),
            ("512 × 512, compressed", 16384, ORANGE)]
    y = np.arange(4)[::-1]
    ax.barh(y, [r[1] for r in rows], color=[r[2] for r in rows], height=.68)
    for yi, (_, v, _) in zip(y, rows):
        ax.text(v + 9000, yi, f"{v:,}", va="center", fontsize=17, weight="bold")
    ax.set_yticks(y, [r[0] for r in rows], fontsize=16)
    ax.tick_params(axis="y", length=0)
    ax.spines["left"].set_visible(False)
    ax.set(xlim=(0, 920000), xticks=[])
    ax.spines["bottom"].set_visible(False)
    ax.set_xlabel("Numbers to clean up at every step", fontsize=16)


@figure
def latent_diffusion_pipeline():
    ax = canvas(3.2)
    y = 1.7
    cat_picture(ax, .1, y - .75, 1.5)
    coder(ax, 2.0, y, 1.35, .95, .45, "VAE\nencoder", True)
    box(ax, 3.85, y - .8, 2.3, 1.6, "Diffusion", "add noise, then\nlearn to remove it", ORANGE, size=18, subsize=15)
    coder(ax, 6.65, y, 1.35, .95, .45, "VAE\ndecoder", False)
    cat_picture(ax, 8.4, y - .75, 1.5)
    for a, b in ((1.62, 2.0), (3.35, 3.85), (6.15, 6.65), (8.0, 8.38)):
        arrow(ax, (a, y), (b, y))
    text(ax, .85, .65, "512 × 512 × 3", 15.5)
    text(ax, .93, .32, "786,432 numbers", 15.5)
    text(ax, 5, .65, "64 × 64 × 4", 15.5, TUCK, weight="bold")
    text(ax, 5, .32, "16,384 numbers", 15.5, TUCK, weight="bold")
    text(ax, 9.15, .65, "512 × 512 × 3", 15.5)
    text(ax, 5, 2.95, "latent space (48× smaller)", 17, TUCK, weight="bold")


@figure
def vae_architecture():
    ax = canvas(3.2)
    y = 1.75
    cat_picture(ax, .15, y - .7, 1.4)
    coder(ax, 2.0, y, 1.35, 1.0, .5, "Encoder")
    box(ax, 3.8, y + .05, 1.0, .8, "μ", color=VIOLET, size=22)
    box(ax, 3.8, y - .85, 1.0, .8, "σ", color=VIOLET, size=22)
    box(ax, 5.25, y - .45, .95, .9, "z", color=ORANGE, size=22)
    coder(ax, 6.65, y, 1.35, 1.0, .5, "Decoder", False)
    cat_picture(ax, 8.45, y - .7, 1.4, noise=.06)
    for a, b in (((1.57, y), (2.0, y)), ((3.35, y + .15), (3.82, y + .45)), ((3.35, y - .15), (3.82, y - .45)),
                 ((4.8, y + .45), (5.25, y + .12)), ((4.8, y - .45), (5.25, y - .12)), ((6.2, y), (6.65, y)), ((8.0, y), (8.43, y))):
        arrow(ax, a, b)
    text(ax, .85, .6, "image", 16)
    text(ax, 4.3, .42, "average and\nspread", 15.5, VIOLET)
    text(ax, 5.75, .85, "random draw", 15.5, TUCK)
    text(ax, 9.15, .6, "rebuilt image", 16)


@figure
def convolution_downsampling():
    ax = canvas(3.5)
    rng = np.random.default_rng(4)
    g = np.add.outer(np.linspace(.1, .9, 8), np.linspace(.0, .1, 8)) * .7 + .25 * rng.random((8, 8))

    def pool(m):
        n = len(m) // 2
        p = np.pad(m, ((0, 1), (0, 1)), mode="edge")
        return np.array([[p[2 * i:2 * i + 3, 2 * j:2 * j + 3].mean() for j in range(n)] for i in range(n)])

    def grid(m, x, s):
        n = len(m)
        y = 1.95 + n * s / 2
        for i in range(n):
            for j in range(n):
                ax.add_patch(Rectangle((x + j * s, y - (i + 1) * s), s, s, fc=tint(BLUE, .1 + .9 * m[i, j]), ec="white", lw=1.2))
        return x, y
    a, b, c = g, pool(g), pool(pool(g))
    x, y = grid(a, .3, .3)
    ax.add_patch(Rectangle((x, y - .9), .9, .9, fc="none", ec=TUCK, lw=4, zorder=5))
    x2, y2 = grid(b, 4.6, .36)
    ax.add_patch(Rectangle((x2, y2 - .36), .36, .36, fc="none", ec=TUCK, lw=4, zorder=5))
    grid(c, 8.4, .42)
    arrow(ax, (1.25, 2.75), (4.55, 2.55), TUCK, lw=2.5, rad=-.15)
    arrow(ax, (2.95, 1.75), (4.4, 1.75))
    arrow(ax, (6.3, 1.75), (8.15, 1.75))
    text(ax, 3.67, 1.45, "slide by 2", 16)
    text(ax, 7.22, 1.45, "do it again", 16)
    for xx, s in ((1.5, "8 × 8"), (5.32, "4 × 4"), (8.82, "2 × 2")):
        text(ax, xx, .45, s, 18, weight="bold")
    text(ax, 5.1, 3.25, "9 pixels in, 1 number out", 17, TUCK, weight="bold")


@figure
def clip_matching():
    # Schematic: the diagonal pairs belong together
    ax = canvas(3.85)
    ax.set_xlim(.85, 10.85)
    caps = ["a cat in a hat", "a red car", "a sailboat"]
    for j in range(3):
        x = 5.05 + j * 1.6
        ax.add_patch(Rectangle((x - .4, 2.6), .8, .8, fc=(.86, .93, .98), ec=GRAY, lw=2))
    cat_picture(ax, 4.65, 2.6, .8)
    # car
    ax.add_patch(Rectangle((6.35, 2.85), .6, .17, fc=RED, zorder=4))
    ax.add_patch(Polygon([(6.45, 3.02), (6.53, 3.18), (6.77, 3.18), (6.86, 3.02)], fc=RED, zorder=4))
    for x in (6.49, 6.81):
        ax.add_patch(Circle((x, 2.84), .07, color=INK, zorder=5))
    # boat
    ax.add_patch(Rectangle((7.85, 2.6), .8, .22, fc=BLUE, zorder=3))
    ax.add_patch(Polygon([(7.98, 2.9), (8.52, 2.9), (8.42, 2.76), (8.08, 2.76)], fc=TUCK, zorder=4))
    ax.add_patch(Polygon([(8.25, 2.93), (8.25, 3.32), (8.5, 2.93)], fc="white", ec=GRAY, zorder=4))
    for i, cap in enumerate(caps):
        y = 1.8 - i * .75
        text(ax, 4.05, y + .34, f"“{cap}”", 17.5, ha="right")
        for j in range(3):
            on = i == j
            ax.add_patch(Rectangle((4.3 + j * 1.6, y), 1.5, .68, fc=tint(GREEN, .75) if on else "white", ec=GREEN if on else LIGHT, lw=1.5))
            text(ax, 5.05 + j * 1.6, y + .34, "close" if on else "far", 17, "white" if on else GRAY, weight="bold" if on else "normal")
    text(ax, 6.65, 3.65, "photos", 17, BLUE, weight="bold")
    text(ax, 2.3, 1.39, "captions", 17, VIOLET, rotation=90, weight="bold")


@figure
def cross_attention():
    ax = canvas(3.5)
    prompt = ["a", "cat", "wearing", "a", "hat"]
    text(ax, 5.0, 3.22, "words in the prompt (keys and values)", 16.5, VIOLET, weight="bold", ha="left")
    for i, w in enumerate(prompt):
        c = {"hat": VIOLET, "cat": ORANGE}.get(w, GRAY)
        ax.add_patch(Rectangle((4.4 + i * 1.1, 2.4), 1.02, .55, fc=tint(c, .3), ec=c, lw=2))
        text(ax, 4.91 + i * 1.1, 2.675, w, 16 if len(w) < 6 else 14.5, weight="bold" if w in ("cat", "hat") else "normal")
    cat_picture(ax, .5, .4, 2.6)
    text(ax, 1.8, 3.22, "image patches (queries)", 16.5, BLUE, weight="bold")
    for px, py in ((1.8, 2.52), (2.45, 1.05)):
        ax.add_patch(Rectangle((px - .22, py - .2), .44, .4, fc="none", ec="white", lw=5, zorder=6))
        ax.add_patch(Rectangle((px - .22, py - .2), .44, .4, fc="none", ec=INK, lw=2.5, zorder=7))
    for a, b, c, rad in (((2.02, 2.52), (9.25, 2.4), INK, .13), ((2.67, 1.05), (6.0, 2.4), TUCK, .2)):
        arrow(ax, a, b, "white", lw=7, rad=rad)
        arrow(ax, a, b, c, lw=3.5, rad=rad)
    text(ax, 6.9, .45, "each patch looks up the words that matter to it", 16.5, weight="bold")


@figure
def guidance_arrow():
    # Schematic of the classifier-free guidance formula
    ax = canvas(3.2)
    o = np.array([1.2, 1.55])
    u = o + np.array([2.6, -.75])
    d = np.array([1.05, .62])
    arrow(ax, o, u, BLUE, lw=4)
    arrow(ax, u, u + d, ORANGE, lw=4)
    arrow(ax, u + d, u + 3.1 * d, TUCK, lw=4, ls="--")
    arrow(ax, o, u + 3.1 * d, GREEN, lw=4, rad=-.12)
    ax.add_patch(Circle(o, .13, color=INK, zorder=6))
    text(ax, .55, 1.95, "noisy\nimage", 16)
    text(ax, 2.2, .72, "guess with no prompt", 16, BLUE, weight="bold")
    text(ax, 4.55, 1.02, "what the prompt adds", 16, TUCK, ha="left", weight="bold")
    text(ax, 6.25, 1.92, "...times w", 16, TUCK, ha="left", weight="bold")
    text(ax, 3.3, 2.75, "the guess you use", 16, GREEN, weight="bold")


@figure
def cfg_spectrum():
    ax = canvas(2.6)
    lim = ax.get_xlim(), ax.get_ylim()
    ax.imshow(np.linspace(0, 1, 256)[None], extent=(.5, 9.5, 1.35, 1.85), aspect="auto",
              cmap=plt.matplotlib.colors.LinearSegmentedColormap.from_list("g", [GRAY, BLUE, GREEN, ORANGE, RED]))
    ax.set_xlim(lim[0])
    ax.set_ylim(lim[1])
    text(ax, .5, 2.2, "more variety", 17, ha="left", weight="bold")
    text(ax, 9.5, 2.2, "sticks closer to the prompt", 17, ha="right", weight="bold")
    for x, w, s in ((.95, "0", "ignores\nyour prompt"), (2.95, "1", "no extra\npush"), (5.0, "7–10", "usually\nworks well"),
                    (7.1, "15–20", "colors look\ntoo strong"), (9.05, "50+", "falls\napart")):
        ax.plot([x, x], [1.2, 1.35], color=INK, lw=2)
        text(ax, x, 1.0, f"w = {w}", 17, weight="bold")
        text(ax, x, .45, s, 16)


@figure
def unet_architecture():
    ax = canvas(3.9)
    ys, half = (3.05, 1.95), {}
    for i, (y, w, lab) in enumerate(((3.05, 2.0, "64 × 64"), (1.95, 1.6, "32 × 32"))):
        xl, xr = 1.6 + i * 1.0, 8.4 - i * 1.0
        half[i] = (xl, xr, w)
        box(ax, xl - w / 2, y - .38, w, .76, lab, color=BLUE, size=17)
        box(ax, xr - w / 2, y - .38, w, .76, lab, color=GREEN, size=17)
        arrow(ax, (xl + w / 2, y), (xr - w / 2, y), TUCK, lw=3, ls="--")
    text(ax, 5, 3.3, "skip connection: copy the details across", 15.5, TUCK, weight="bold")
    text(ax, 5, 2.17, "skip connection", 15.5, TUCK, weight="bold")
    box(ax, 3.9, .5, 2.2, .8, "16 × 16", color=ORANGE, size=17)
    arrow(ax, (1.95, 2.67), (2.35, 2.33), BLUE, lw=3)
    arrow(ax, (3.0, 1.57), (3.95, 1.05), BLUE, lw=3)
    arrow(ax, (6.05, 1.05), (7.0, 1.57), GREEN, lw=3)
    arrow(ax, (7.65, 2.33), (8.05, 2.67), GREEN, lw=3)
    text(ax, 1.6, 3.67, "noisy latent in", 16, weight="bold")
    text(ax, 8.4, 3.67, "predicted noise out", 16, weight="bold")
    text(ax, 1.75, .95, "shrink:\nsee the big picture", 16, BLUE, weight="bold")
    text(ax, 8.25, .95, "grow:\nfill in the details", 16, GREEN, weight="bold")
    text(ax, 5, .25, "bottleneck", 16, TUCK, weight="bold")


@figure
def dit_pipeline():
    ax = canvas(3.1)
    y = 1.6
    cat_picture(ax, .1, y - .7, 1.4, noise=.6)
    for i in range(1, 4):
        ax.plot([.1 + i * .35] * 2, [y - .7, y + .7], color="white", lw=2.5, zorder=4)
        ax.plot([.1, 1.5], [y - .7 + i * .35] * 2, color="white", lw=2.5, zorder=4)
    for i in range(8):
        ax.add_patch(Rectangle((2.3, y - .8 + i * .2), .55, .17, fc=tint(BLUE, .3 + .08 * (i % 4)), ec=BLUE))
    box(ax, 3.7, y - .85, 2.5, 1.7, "Transformer", "blocks with\nself-attention", ORANGE, size=18, subsize=16)
    for i in range(8):
        ax.add_patch(Rectangle((7.05, y - .8 + i * .2), .55, .17, fc=tint(GREEN, .3 + .08 * (i % 4)), ec=GREEN))
    lim = ax.get_xlim(), ax.get_ylim()
    ax.imshow(np.random.default_rng(2).random((12, 12, 3)), extent=(8.45, 9.85, y - .7, y + .7), interpolation="nearest", aspect="auto", zorder=2)
    ax.set_xlim(lim[0])
    ax.set_ylim(lim[1])
    ax.add_patch(Rectangle((8.45, y - .7), 1.4, 1.4, fc="none", ec=GRAY, lw=2, zorder=3))
    for a, b in ((1.52, 2.25), (2.9, 3.7), (6.2, 7.0), (7.65, 8.42)):
        arrow(ax, (a, y), (b, y))
    for x, s in ((.95, "noisy latent,\ncut into patches"), (2.57, "tokens"), (7.32, "tokens"), (9.15, "predicted\nnoise")):
        text(ax, x, .42 if "\n" in s else .52, s, 16)
    text(ax, 4.95, 2.8, "a transformer, like GPT", 17, TUCK, weight="bold")


if __name__ == "__main__":
    for name in sys.argv[1:] or FIGURES:
        FIGURES[name]()
        fig = plt.gcf()
        extra = {} if len(fig.axes) == 1 and not fig.axes[0].axison else {"bbox_inches": "tight", "pad_inches": .05}
        level(fig)
        fig.savefig(FIGS / f"{name}.svg", transparent=True, metadata={"Date": None}, **extra)
        plt.close(fig)
        print(name)
