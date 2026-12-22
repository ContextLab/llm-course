# Notebook Guide for PSYC 51.17

The course notebooks are written in [marimo](https://marimo.io). You open, edit and run them in your browser on [molab](https://molab.marimo.io/), a free website run by marimo's developers. There is nothing to install.

## Open an Assignment

1. Go to the [assignment page](https://context-lab.com/llm-course/assignments/) and press **Open the Notebook**.
2. Sign in to molab with a Google or GitHub account.
3. Press **Fork** to make your own copy. molab saves it, so you can close the page and come back.

The first time you open a notebook, molab installs the packages it needs. That can take a minute or more.

## How marimo Works

- Press `Shift + Enter` or the run button to run a cell.
- When you change a cell, marimo reruns every cell that depends on it, so what you see always matches the code.
- Each variable can be defined in only one cell. If you need a temporary name in several cells, start it with an underscore, like `_total`.
- To install a package, import it. marimo offers to add it to the notebook.

## Submit Your Work

1. Sign in with the button at the top of the notebook.
2. Restart the notebook from the notebook menu and check that every cell runs without errors.
3. Press **Submit** at the bottom.

You can submit again until the deadline. Your last submission counts.

If the Submit button doesn't work, download the notebook from the notebook menu (a `.py` file) and upload it to the assignment on Canvas before the deadline.

## Common Problems

| Problem | What to do |
|-|-|
| "This cell redefines variables from other cells" | Rename one of the variables, or start its name with an underscore |
| A cell won't run | Look for an error in a cell it depends on, and fix that one first |
| Everything stopped after a break | molab turns off notebooks that sit idle for more than 90 minutes. Your code is saved; run the notebook again |
| Out of memory | Restart the notebook, then use a smaller model or less data |

## Work on Your Own Computer

Download the notebook, install [uv](https://docs.astral.sh/uv/), then run this in the folder with the file (change the name to match):

```bash
uvx marimo edit --sandbox eliza.py
```

marimo reads the package list in the notebook and sets everything up for you.

## Keep Your Work Private

Anyone who has the link to a molab notebook can see it. Don't share the link to your problem sets, and don't put private information in a notebook.

## Getting Help

- **Course Discord**: Ask questions in the #help channel
- **Office Hours**: Bring your laptop and we can work through it together
- **marimo's documentation**: [docs.marimo.io](https://docs.marimo.io)
