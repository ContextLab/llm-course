---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 9: Vibe coding tips and tricks
### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Today's agenda

<div class="definition-box" data-title="Vibe coding">

Vibe coding means using "AI" coding agents to rapidly prototype and implement software by describing what you want in natural language, then iterating on the output.

</div>

<div class="note-box" data-title="Topics we'll cover">

1. **Free AI coding tools for students:** GitHub Copilot, Google Gemini
2. **Setting up your environment:** VS Code, OpenCode, oh-my-opencode
3. **Your own coding agent:** run a model on your laptop, for free
4. **Live demo:** build something together!

</div>

<div class="tip-box" data-title="Follow along!">

Install the tools (and *try using them*) as we go&mdash; and ask questions as they arise!

</div>

---
<!-- _class: scale-80 -->

# Free coding models: use them!

- [**GitHub Copilot:**](https://github.com/education/students) great at code completion, chat assistance, moderate coding tasks
- [**Google Gemini:**](https://gemini.google/students/) very long context windows, powerful models that are good at reasoning-heavy tasks. If the offer is still open, U.S. college students (18+) can get a [free year of Google AI Pro](https://one.google.com/ai-student?plans=1%2C2). It asks for a payment method, so remember to cancel before it renews!
- [**Dartmouth GenAI:**](https://chat.dartmouth.edu) free access to many models (Claude, ChatGPT, Mistral, etc.)
- [**Ollama**](https://ollama.com) and [**LM Studio:**](https://lmstudio.ai) run LLMs directly on your laptop (today we'll use Qwen)
- [**Hugging Face**](https://huggingface.co) hosts many open models you can try in your browser, download, or use from your coding agent. You have a seat in our course's group!

---
<!-- _class: scale-80 -->

# My favorite paid options

- [**Anthropic Claude:**](https://claude.com/product/overview) fantastic coding model (this is what I use most of the time!).
- [**OpenAI ChatGPT:**](https://openai.com) powerful, different behavior and feel from Claude; sometimes when one model struggles, the other can help.

<div class="note-box" data-title="Student discounts">

Most paid LLM services offer student discounts and/or free tiers.

</div>


---

# Setting up your environment: two(ish) options

1. **Integrated Development Environment (IDE):** full-featured environment with syntax highlighting, debugging, Git integration, extensions (e.g., VS Code, PyCharm)
2. **Terminal-based coding agent:** lightweight, fast, scriptable (e.g., Claude Code, ChatGPT Codex CLI, OpenCode)

<div class="note-box" data-title="Some other options to try out">

- OpenCode, Claude, and OpenAI all have native desktop apps that combine terminal-based coding agents with IDE-like features (file browsing, syntax highlighting, etc.)
- Some IDEs are explicitly designed for AI coding (e.g., [Antigravity](https://antigravity.google/), [Cursor](https://cursor.com/))
- Google Colab now builds in AI coding assistance directly into notebooks (similar to VS Code's Copilot extension); no installation required!

</div>

---

# Setting up VS Code

![width:1000px](img/vscode.png)

---

# Setting up VS Code

- Download and install from [code.visualstudio.com](https://code.visualstudio.com)
- Install essential extensions:
  - GitHub Copilot
  - Jupyter
  - Python
  - OpenCode
- Activate Copilot with your GitHub account (click the Accounts icon in bottom left)

---

# Your own coding agent, running on your laptop

```flow
[You:green] --> [OpenCode:blue] --> [Ollama:orange] --> [Qwen:violet]
```
<!-- caption: You type a request in OpenCode. OpenCode sends it to Ollama, which runs the Qwen model on your laptop. Qwen writes code and asks OpenCode to edit files and run commands. -->

<div class="note-box" data-title="Why run a model yourself?">

- It's **free**, with no usage limits
- It's **private:** the model reads your code on your laptop, not on a company's server
- It works **offline**
- You get to see what a language model really needs to run!

</div>

---
<!-- _class: scale-90 -->

# Which model will your laptop run?

| Memory (Mac) | Memory (Windows, Ubuntu) | Model | Download |
|-|-|-|-|
| 36 GB or more | 48 GB or more | Qwen4 35B | 37 GB |
| 16 GB or more | 32 GB or more | Qwen3.5 9B | 8 GB |
| Less | Less | Qwen3.5 4B | 4 GB |

<div class="tip-box" data-title="You don't need to choose">

The setup script checks your laptop and picks for you. If yours can't run Qwen4, you can still use it through Hugging Face (coming up!).

</div>

---

# Set it up with one command

<div class="note-box" data-title="Mac or Ubuntu: paste into Terminal" style="font-size: 22px !important; width: 100% !important; max-width: 100% !important; margin: 0 0 0.5em 0 !important;">

```bash
curl -fsSL https://context-lab.com/llm-course/slides/week3/setup/setup.sh | bash
```

</div>
<div class="note-box" data-title="Windows: paste into PowerShell" style="font-size: 22px !important; width: 100% !important; max-width: 100% !important; margin: 0 0 0.5em 0 !important;">

```powershell
irm https://context-lab.com/llm-course/slides/week3/setup/setup.ps1 | iex
```

</div>
<div style="display: flex; gap: 1.5em; align-items: center;">
<div style="flex: 1.3; min-width: 0;">
<div class="tip-box" data-title="Good to know" style="font-size: 25px !important; width: 100% !important; max-width: 100% !important; margin: 0 0 0.6em 0 !important;">

- Start before class: it's a big download!
- You don't need to download anything else first
- If it stops, run it again: it skips what's done
- Still stuck? It prints a report to paste into a [GitHub issue](https://github.com/ContextLab/llm-course/issues)

</div>
</div>
<div style="flex: 1; min-width: 0;">
<div style="display: flex; align-items: center; gap: 0.8em;">
<img src="../../figures/qr_lecture9.svg" alt="QR code for https://context-lab.com/llm-course/slides/week3/lecture9.html" style="width: 170px; height: 170px; flex-shrink: 0; margin: 0;">
<div style="font-size: 24px !important; line-height: 1.4;">To copy the commands, open<br><a href="https://context-lab.com/llm-course/slides/week3/lecture9.html"><strong>these slides</strong></a></div>
</div>
</div>
</div>

---

# When it's done, you'll see this

![width:950px](img/setup_done.png)

---

# Launch OpenCode

<div style="display: flex; gap: 1.5em; align-items: flex-start;">
<div style="flex: 1; min-width: 0;">
<div class="note-box" data-title="Steps" style="font-size: 25px !important; width: 100% !important; max-width: 100% !important; margin: 0 0 0.6em 0 !important;">

1. Open a **new** terminal window
2. Go to your project's folder
3. Type `opencode` and press Enter
   (smaller laptop? `opencode --pure`)
4. Look for your model's name under the text box
5. Ask for something!

</div>
<div class="tip-box" data-title="What does --pure do?" style="font-size: 25px !important; width: 100% !important; max-width: 100% !important; margin: 0 0 0.6em 0 !important;">

It leaves out the plugin, whose long instructions slow down smaller laptops. The setup script tells you which one to use.

</div>
</div>
<div style="flex: 1.35; min-width: 0;">
<img src="img/opencode_local.png" alt="OpenCode's start screen, with Qwen4 35B (this computer) under the text box" style="width: 100%; height: auto; margin: 0;">
</div>
</div>

---

# Want the bigger model? Use your Hugging Face seat

<div style="display: flex; gap: 1.5em; align-items: flex-start;">
<div style="flex: 1.25; min-width: 0;">
<div class="note-box" data-title="Connect it once" style="font-size: 25px !important; width: 100% !important; max-width: 100% !important; margin: 0 0 0.6em 0 !important;">

1. Make a **Fine-grained** token, and check **Make calls to Inference Providers**
2. In OpenCode, type `/connect`, choose **Hugging Face**, and paste your token
3. Type `/models` and pick **Qwen4 35B (Hugging Face)**

</div>
<div class="warning-box" data-title="Treat your token like a password" style="font-size: 25px !important; width: 100% !important; max-width: 100% !important; margin: 0 0 0.6em 0 !important;">

Never put it in your code, on GitHub, or in a message. If it gets out, delete it and make a new one.

</div>
</div>
<div style="flex: 1; min-width: 0;">
<div style="display: flex; align-items: center; gap: 0.8em;">
<img src="../../figures/qr_hf_tokens.svg" alt="QR code for https://huggingface.co/settings/tokens" style="width: 170px; height: 170px; flex-shrink: 0; margin: 0;">
<div style="font-size: 24px !important; line-height: 1.4;">Scan the code, or go to<br><a href="https://huggingface.co/settings/tokens"><strong>huggingface.co/<br>settings/tokens</strong></a></div>
</div>
<div class="tip-box" data-title="We share the credits" style="font-size: 25px !important; width: 100% !important; max-width: 100% !important; margin: 0.8em 0 0 0 !important;">

The class shares one monthly pool, about $2 per person. That's plenty for coding, but please don't leave an agent running on its own!

</div>
</div>
</div>

---

# Adding other models

- Use `/connect` to add your Copilot and Gemini accounts (and OpenAI or Anthropic, if you have them)
- Use `/models` to switch between models whenever you like
- Small models are great for short, clear tasks. Switch to a bigger one when yours gets stuck

---
<!-- _class: scale-80 -->


# Oh-my-opencode highlights

- The setup script already installed it! (Its new name is oh-my-openagent.)
- It lets a team of AI agents split up complex tasks: one plans, others explore your code, and others write and check. You don't have to do anything special to make this happen.
- If you include the keyword "`ultrawork`" in any prompt, the agents follow much stricter rules to make sure they finish the task fully and correctly.
- It needs a bigger model: either Qwen4 on your laptop, or the one on Hugging Face. Be patient with the first reply, since the agents read a lot of instructions before they start!
- The OpenCode extension for VS Code lets you run OpenCode commands directly inside the IDE (super convenient!)

---
<!-- _class: scale-80 -->

# Initializing OpenCode projects

<div class="note-box" data-title="Start here!">

First clone (download) your project's GitHub repository to your computer:

```bash
git clone <your-repo-url>
cd <your-repo-name>
```

</div>

- Then launch opencode (run the `opencode` command inside the project folder):
- Then initialize the project using the `/init` command (in opencode)
  - This reads through your code and writes an `AGENTS.md` file: notes on how the project is organized and how to run it
  - Agents read that file at the start of every session, so they don't have to re-analyze everything from scratch

---

# The classic four-step vibe coding workflow (for serious projects that you can't just one-shot prompt)

```flow
[Describe:green] --> [Design:blue] --> [Plan:orange] --> [Implement:purple]
```

<div style="display: flex; gap: 1.5em;">
<div style="flex: 1;">

<div class="example-box" data-title="1. Detailed description">

- What are the inputs/outputs?
- What are the edge cases?
- Include examples!

</div>

<div class="note-box" data-title="2. Technical design doc">

- Have AI draft the architecture
- Iterate until you're happy
- Include skeleton code

</div>

</div>
<div style="flex: 1;">

<div class="warning-box" data-title="3. Implementation plan">

- Break into small tasks
- Include verification steps
- Don't exceed context limits

</div>

<div class="definition-box" data-title="4. Implement and verify">

- Let AI write the code
- Test each piece
- Stress test the result!

</div>

</div>
</div>

---

# Testing and verification

<div class="important-box" data-title="Crucial step">

Even if you were careful in planning out your design and tasks, things can still go wrong during implementation. Always test each piece as you complete it, and stress-test the final product to ensure it meets all acceptance criteria. You will likely need to iterate a few times to get everything working perfectly!

</div>

<div class="tip-box" data-title="Pro tip">

When you find something broken, it's tempting to vibe code a quick fix without updating the design or plan. But this is a *very* bad idea: you (and your coding agent helpers!) will quickly find yourselves lost and confused about what the code is supposed to do. Always go back and update the design and plan to reflect any changes you make during implementation.

</div>

<div class="note-box">

*You* don't necessarily need to be the one to update your design and plan. You can have your coding agents do it for you! Just be sure to review and verify the changes they make.

</div>

---
<!-- _class: scale-90 -->

# Guiding principles

<div class="definition-box" data-title="Simplicity">

Simplicity is the art of maximizing the amount of work not done.

</div>

<div class="note-box" data-title="What this means for vibe coding">

1. Spend time at the start of your project carefully figuring out what you really want to build.
2. Ambiguities in your initial idea(s) are OK at first, but then you should work with your coding agents to clarify and refine your vision before you start implementing.
3. Always be on the lookout for opportunities to simplify your design, plan, and implementation.
4. Use the "single source of truth" principle whereby each function or module is coded once and reused as needed.
5. Make sure your project remains clean: continually remove unused files, functions, and dependencies as you go.

</div>

---

# Questions?

<div class="emoji-figure">
  <div class="emoji-col">
    <span class="emoji emoji-xl emoji-bg emoji-bg-navy">&#x1F4E7;</span>
    <span class="label"><a href="mailto:jeremy@dartmouth.edu">Email</a> me</span>
  </div>
  <div class="emoji-col">
    <span class="emoji emoji-xl emoji-bg emoji-bg-purple">&#x1F4AC;</span>
    <span class="label">Join our <a href="https://discord.gg/sftEk9Ygdw">Discord</a></span>
  </div>
  <div class="emoji-col">
    <span class="emoji emoji-xl emoji-bg emoji-bg-green">&#x1F481;</span>
    <span class="label">Come to <a href="https://context-lab.com/scheduler/">office hours</a></span>
  </div>
</div>

<div class="note-box" data-title="Next up">

Lecture 10 (Wednesday): classic embeddings (LSA, LDA)

</div>
