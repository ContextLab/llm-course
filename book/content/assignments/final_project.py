# /// script
# requires-python = ">=3.11"
# dependencies = ["marimo>=0.25.2", "matplotlib>=3.11.2", "numpy>=2.5.5", "pandas>=3.1.2", "torch>=2.16.0", "tqdm>=4.70.2"]
# ///

import marimo

__generated_with = "0.25.2"
app = marimo.App()


@app.cell
def _():
    import marimo as mo

    return (mo,)


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    # Final Project: [Your Project Title]

    **PSYC 51.17: Models of Language and Communication**

    **Team Members:** [List your team members here]

    **Due Date: March 8, 2027 at 11:59 PM EST**

    ---

    ## Abstract

    *Provide a brief summary of your project (2-3 sentences).*

    ---
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## Table of Contents

    1. [Introduction](#1-introduction)
    2. [Setup and Installation](#2-setup-and-installation)
    3. [Data](#3-data)
    4. [Approach](#4-approach)
    5. [Implementation](#5-implementation)
    6. [Results](#6-results)
    7. [Discussion](#7-discussion)
    8. [Conclusion](#8-conclusion)
    9. [References](#9-references)
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 1. Introduction

    ### Motivation

    *What problem are you solving? Why does it matter?*

    TODO: Your motivation here...

    ### Research Questions

    *What specific questions will you investigate?*

    TODO: Your research questions here...

    ### Contributions

    *What are the main contributions of your project?*

    TODO: Your contributions here...
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 2. Setup and Installation

    Add every package your project needs in the Packages panel, so that molab installs them.

    When you add code, keep two marimo rules in mind:

    - Each variable can be defined in only one cell. Start a name with an underscore (`_i`, `_fig`) to keep it private to its cell.
    - When you run a cell, marimo also reruns every cell that uses its variables. If that is slow, set **On cell change** to **lazy** in the runtime settings.
    """)
    return


@app.cell
def _():
    # Core imports
    import torch
    import numpy as np
    import pandas as pd
    import matplotlib.pyplot as plt
    from tqdm import tqdm
    import warnings
    warnings.filterwarnings('ignore')

    # Set random seeds for reproducibility
    import random
    random.seed(42)
    np.random.seed(42)
    torch.manual_seed(42)

    # Check GPU availability
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f"Using device: {device}")
    if torch.cuda.is_available():
        print(f"GPU: {torch.cuda.get_device_name(0)}")
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 3. Data

    ### Dataset Description

    *Describe the dataset(s) you are using.*

    TODO: Your description here...
    """)
    return


@app.cell
def _():
    # Load your data
    # TODO: Implement data loading
    # Make sure data can be automatically downloaded or is publicly accessible
    return


@app.cell
def _():
    # Explore and visualize your data
    # TODO: Add exploratory data analysis
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 4. Approach

    ### Methods Overview

    *Describe your technical approach, models, and methodology.*

    TODO: Your approach description here...

    ### Design Decisions

    *Explain key design decisions and justify them.*

    TODO: Your design decisions here...
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 5. Implementation

    *This is the main section where you implement your project.*
    """)
    return


@app.cell
def _():
    # Component 1: [Describe what this component does]
    # TODO: Your implementation here
    return


@app.cell
def _():
    # Component 2: [Describe what this component does]
    # TODO: Your implementation here
    return


@app.cell
def _():
    # Component 3: [Describe what this component does]
    # TODO: Your implementation here
    return


@app.cell
def _():
    # Component 4: [Describe what this component does]
    # TODO: Your implementation here
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 6. Results

    ### Quantitative Results

    *Present your quantitative findings with tables and figures.*
    """)
    return


@app.cell
def _():
    # Run experiments and collect results
    # TODO: Your experiments here
    return


@app.cell
def _():
    # Create visualizations
    # TODO: Your visualizations here
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ### Qualitative Results

    *Present qualitative examples and analysis.*

    TODO: Your qualitative analysis here...
    """)
    return


@app.cell
def _():
    # Example outputs/demonstrations
    # TODO: Show examples of your system in action
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 7. Discussion

    ### Interpretation of Results

    *What do your results mean? What did you learn?*

    TODO: Your interpretation here...

    ### Limitations

    *What are the limitations of your approach?*

    TODO: Your limitations here...

    ### Future Work

    *What would you do with more time/resources?*

    TODO: Your future work here...
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 8. Conclusion

    *Summarize your project and its contributions.*

    TODO: Your conclusion here...
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ## 9. References

    *List all references used in your project.*

    TODO: Your references here...
    """)
    return


@app.cell(hide_code=True)
def _(mo):
    mo.md(r"""
    ---

    ## Appendix

    ### Team Contributions

    *Describe each team member's contribution.*

    | Team Member | Contributions |
    |-------------|---------------|
    | [Name 1] | [Description] |
    | [Name 2] | [Description] |
    | [Name 3] | [Description] |

    ### GenAI Usage

    *Document how you used GenAI tools (ChatGPT, Claude, Copilot, etc.).*

    TODO: Document your GenAI usage here...

    ---

    **To submit:** One person submits for the group, on Canvas: this notebook (download it from the notebook menu as a `.py` file), your writeup, and the link to your video.
    """)
    return


if __name__ == "__main__":
    app.run()
