# Models of Language and Conversation

[![DOI](https://zenodo.org/badge/861365160.svg)](https://doi.org/10.5281/zenodo.19094654)

Welcome!  This repository contains course materials for the Dartmouth undergraduate course on large language models and chatbots (conversational agents).  The syllabus may be found [here](https://github.com/ContextLab/llm-course/blob/main/admin/syllabus.pdf).  Feel free to follow along with the course materials (whether you are officially enrolled in the course or just visiting!), submit comments and suggestions, etc.  An outline of the course materials, including links to lecture and discussion videos and assignments may be found [here](https://github.com/ContextLab/llm-course/blob/main/slides/README.md).

<p align="center">
  <img src="https://raw.githubusercontent.com/ContextLab/llm-course/main/admin/readme_robot.png" alt="robot" width="400"/>
</p>

## 🎮 Interactive Web Demos

This repository has **16 interactive demos** that run in your browser, with nothing to install. Some of them download a neural network (mostly 20 to 140 MB; a few optional models are larger, up to 570 MB) when you ask for it.

**🌐 Explore all demos:** [https://contextlab.github.io/llm-course/demos/](https://contextlab.github.io/llm-course/demos/)

### Featured Demos

- **[ELIZA](https://contextlab.github.io/llm-course/demos/eliza/)** - Chat with the 1966 pattern-matching therapist, see the rules behind each reply, and edit them
- **[Tokenization explorer](https://contextlab.github.io/llm-course/demos/tokenization/)** - Compare the real tokenizers of GPT-2 (BPE), BERT (WordPiece), and T5 (SentencePiece) side by side
- **[Text embeddings explorer](https://contextlab.github.io/llm-course/demos/embeddings/)** - Map sentence embeddings in 2D or 3D with PCA, t-SNE, and UMAP, and measure what each map gets wrong
- **[Inside a transformer](https://contextlab.github.io/llm-course/demos/transformer/)** - Follow one sentence through GPT-2, from tokens to the next-token prediction
- **[Attention, up close](https://contextlab.github.io/llm-course/demos/attention/)** - Work out attention by hand, then look at every attention head in MiniLM, BERT, and GPT-2

### All Demos

The others cover chatbot evolution, part-of-speech tagging and parsing, sentiment analysis, topic modeling (LSA, LDA, and BERTopic), word analogies, four kinds of embeddings, semantic search, the steps inside four language models ([LLM geometry](https://contextlab.github.io/llm-course/demos/llm-geometry/)), sampling from GPT models, retrieval augmented generation (RAG), and masked language modeling with BERT. To run, link to, or change a demo, see [demos/README.md](demos/README.md).

## 🧪 Running Tests

Every demo has tests that run its own code:

```bash
# Install dependencies
npm install

# The ELIZA test compares the demo with the Assignment 1 rules
git submodule update --init assignments/eliza-llm-course

# Run all tests
npm test

# Run the tests of one demo
npm run test:eliza
npm run test:tokenization
```

Several tests download the real model files the first time they run. `package.json` lists all test commands. GitHub Actions runs the tests on pull requests to `main`.

## A note about this Open Course
This course is taught as an *Open Course*, meaning that the course is designed from the ground up to be shareable and freely accessible to anyone.  All code for this course is written in [Python](https://www.python.org/) and most of the material is organized in [Jupyter notebooks](http://jupyter.org/).

Feel free to follow along with this course, do the assignments, post questions and/or issues to this repository or Discord, suggest changes, etc.  However, I won't formally evaluate your submitted work unless you are a Dartmouth student who is currently enrolled.

If you are a course instructor teaching overlapping material, feel free to borrow any materials used in this course!  If you directly copy (or "draw heavy inspiration from") the materials, I would appreciate a citation (e.g., a pointer to this repository).  I'd also love to hear from you about how you're using this resource!

This course is a continually evolving work in progress.  I plan to update the material to keep the syllabus fresh and relevant.  By the same token, although my goal is 100% accuracy and currency, it's unlikely that I'll achieve that goal.  You should participate with the understanding that this material will likely have occasional mistakes, ommissions, errors, etc.  Given this fact, one way to approach the course is to maintain an open yet critical view of the material.  If you think there's a mistake, I encourage you to bring it to my attention!

# Student instructions

## Overview
We will use the following tools in this course:
- [GitHub](https://www.github.com): used to download code and data, collaborate with other students, and submit course assignments
- [Google Colaboratory](https://colab.research.google.com/): a Google resource we will use to write code, download data, and run analyses
- [Discord](https://discord.com/): used to coordinate all course communication.  Use this link to join our class server:

[![](https://dcbadge.limes.pink/api/server/sftEk9Ygdw)](https://discord.gg/sftEk9Ygdw)

## Setup 
1. Start by creating a free [GitHub account](https://www.github.com) if you don't already have one.  (If you already have an account, you may use it for this course.)
2. Next, sign into the course's [Discord workspace](https://discord.gg/sftEk9Ygdw).  You can ask questions and get help with all aspects of the course via our Discord community.  You'll need to create a (free) Discord account.
3. If you don't already have one, create a [Google account](https://www.google.com/).  (If you already have an account, you may use it for this course.) Make sure you can sign into Colaboratory using [this link](https://colab.research.google.com/).
