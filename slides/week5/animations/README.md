# Transformer Animation GIFs for Lecture 15

This directory contains Python Manim scripts to generate animated GIFs for the transformer lecture slides.

## Prerequisites

1. Python 3.9+
2. System dependencies for Manim:
   - macOS: `brew install py3cairo ffmpeg pango`
   - Ubuntu: `sudo apt install libcairo2-dev ffmpeg libpango1.0-dev`

3. Avenir font (for macOS, this is pre-installed)

## Setup

```bash
cd slides/week5/animations
python -m venv venv
source venv/bin/activate  # or `venv\Scripts\activate` on Windows
pip install -r requirements.txt
```

## Rendering GIFs

```bash
python render_gifs.py
```

This will:
1. Render each scene as a transparent GIF
2. Save GIFs to `./gifs/` directory
3. Use Avenir font to match course theme

## Output

Generated GIFs:
- `transformer-func.gif` - What is a Transformer?
- `tokenization.gif` - Tokenization process
- `word-embeddings.gif` - Token embeddings
- `position-embeddings.gif` - Positional encoding
- `preparing-embeddings.gif` - Combined embeddings
- `query-key-value.gif` - Q, K, V projections
- `splitting-heads.gif` - Multi-head splitting
- `self-attention.gif` - Attention score computation
- `applying-attention.gif` - Masking and softmax
- `concat-heads.gif` - Concatenating heads
- `feed-forward.gif` - FFN layer
- `going-deeper.gif` - Stacking blocks
- `making-prediction.gif` - Final prediction
- `generating-text.gif` - Autoregressive generation

## Still Frames for the PDF

A PDF can't play GIFs, so the PDF version of the slides shows the last frame of each animation (in `./stills/`). After re-rendering a GIF, update its still:

```bash
for g in gifs/*.gif; do
  n=$(ffprobe -v error -show_entries stream=nb_frames -of csv=p=0 "$g" | tr -d ',')
  ffmpeg -y -i "$g" -vf "select=eq(n\,$((n-1)))" -frames:v 1 "stills/$(basename "$g" .gif).png"
done
```

The loop above doesn't quite work for `selfattnpt2`: by its last frame, two rows of numbers have moved out of the matrix. Its still has those rows pasted back in from frame 600 (the rectangle from (1050, 388) to (1550, 540)).

## Rendering Individual Scenes

```bash
# Render a single scene
manim -qh --format=gif --transparent transformer_scenes.py TransformerFunc

# Preview (faster, lower quality)
manim -ql --format=gif --transparent transformer_scenes.py TransformerFunc
```

## Customization

Edit `transformer_scenes.py` to modify:
- Colors (Dartmouth palette is defined at top)
- Font sizes
- Animation timing
- Matrix values

## Integration with Slides

The generated GIFs are designed to have transparent backgrounds, allowing them to overlay seamlessly on the slide background. Reference them in lecture15.md like:

```markdown
![Transformer Function](gifs/transformerfunc.gif)
```

## Content Source

Animation content adapted from:
https://github.com/prvnsmpth/animated-transformer
https://prvnsmpth.github.io/animated-transformer/
