---
marp: true
theme: cdl-theme
math: katex
transition: fade 0.25s
author: Contextual Dynamics Lab
---

# Lecture 25: Agents, tools, and the agentic era

### PSYC 51.17: Models of language and communication

Jeremy R. Manning
Dartmouth College
Winter 2027

---

# Learning objectives

<div class="note-box" data-title="By the end of this lecture, you will be able to...">

1. Define what an **LLM agent** is and explain the **ReAct** loop (reason, act, repeat)
2. Describe **function calling** and the **Model Context Protocol (MCP)**
3. Evaluate how **coding agents** (Claude Code, Codex, Cursor) are changing how people write software
4. Explain **computer use** and **deep research**: agents that click around your screen and browse the web
5. Assess the **safety implications** of letting LLMs act in the world on their own

</div>

---

# From chatbots to agents

<div class="definition-box" data-title="What is an LLM agent?">

A chatbot *talks*. An agent *does things*. An **agent** is a language model in a loop that can:

1. **Reason** about a task
2. **Act** by calling tools (search, run code, send an email...)
3. **Observe** what happened
4. **Repeat** until the task is finished

</div>

<div class="tip-box" data-title="Try it yourself!">

Follow along in Colaboratory using this lecture's [companion notebook](https://colab.research.google.com/github/ContextLab/llm-course/blob/main/slides/week9/agents_demo.ipynb).

</div>

---

# Why bother with tools?

<div class="note-box" data-title="What a language model is missing">

| On its own, it can't... | So we give it... |
|-|-|
| Know what happened this morning | Web search |
| Do long arithmetic reliably | A Python interpreter |
| See your files or your calendar | Access to your files or calendar |
| Check whether it's right | Tests to run, sources to read |

</div>

<div class="important-box" data-title="Who does what?">

The language model decides *what* to do. The tools do it.

</div>

---
<!-- _class: scale-75 -->

# The ReAct loop

![width:780px](figs/react-loop.svg)

<div class="example-box" data-title="ReAct in action">

```text
Question:    How high up is the town that Dartmouth is in?
Thought 1:   First, which town is it in?
Action 1:    search("Dartmouth College location")
Observation: Dartmouth College is in Hanover, New Hampshire.
Thought 2:   Now I need the elevation of Hanover.
Action 2:    search("Hanover New Hampshire elevation")
Observation: 531 feet (162 m)
Action 3:    finish("531 feet")
```

</div>

---
<!-- _class: scale-90 -->

# Function calling

![width:900px](figs/function-calling.svg)

<div class="definition-box" data-title="It's still just predicting tokens!">

The model never runs anything. It writes a request in a fixed format (usually JSON), and *your* program decides whether to run it. That gap is a good place to put safety checks.

</div>

---

# Model Context Protocol (MCP)

![width:860px](figs/mcp-hub.svg)

<div class="definition-box" data-title="USB-C for AI">

Before [MCP](https://modelcontextprotocol.io), every app needed its own code for every tool. Now a tool only needs to be written once, and any app that speaks MCP can use it. Anthropic released it in November 2024.

</div>

---
<!-- _class: scale-85 -->

# Everybody uses it now

![width:900px](figs/mcp-downloads.svg)

<div class="note-box" data-title="What are we counting?">

These are downloads of the JavaScript toolkit from [npm](https://api.npmjs.org/downloads/range/2026-01-01:2026-11-30/@modelcontextprotocol/sdk). Many of them are automatic, so don't read this as 379 million people! Anthropic [gave MCP to the Linux Foundation](https://blog.modelcontextprotocol.io/posts/2025-12-09-mcp-joins-agentic-ai-foundation/) in December 2025, so no single company controls it.

</div>

---
<!-- _class: scale-85 -->

# How coding agents work

```flow
[Read the code:blue] --> [Plan:violet] --> [Edit files:orange] --> [Run the tests:green] --> [Repeat:teal]
```

<div class="note-box" data-title="A few to try">

| Agent | Where you use it |
|-|-|
| [Claude Code](https://code.claude.com/docs/en/overview) (Anthropic) | Terminal, editor, or web |
| [Codex](https://openai.com/codex/) (OpenAI) | Terminal, editor, or web |
| [Cursor](https://cursor.com) | A code editor built around an agent |
| [GitHub Copilot](https://github.com/features/copilot) | Inside GitHub and your editor |
| [OpenHands](https://github.com/OpenHands/OpenHands) | Open source: run it yourself |

</div>

<div class="tip-box" data-title="Why did agents get good at code first?">

Think back to how reasoning models are trained (Lecture 24). Code comes with tests!

</div>

---
<!-- _class: scale-80 -->

# How long a job can an agent finish?

![width:800px](figs/time-horizon.svg)

<div class="definition-box" data-title="Time horizon">

[METR](https://metr.org/time-horizons/) times how long software tasks take a *person*, and then finds the length where an agent succeeds half of the time. Watch the vertical axis: each step up multiplies the time!

</div>

<div class="note-box" data-title="Since then">

By February 2026, the agents had nearly outgrown the test. On [harder tasks](https://metr.org/blog/2026-11-20-q4-2026-capability-update/), the horizon has been doubling about every 3.6 months. People still do better when a task takes judgment and nobody can check the answer right away.

</div>

---
<!-- _class: scale-90 -->

# Computer use: agents that see your screen

<div class="definition-box" data-title="No API? No problem">

The agent takes a screenshot, decides where to click or what to type, and then takes another screenshot. In principle, it can use any program that *you* can use.

</div>

![width:860px](figs/osworld2.svg)

<div class="note-box" data-title="Is it any good?">

Sort of! [OSWorld 2.0](https://osworld-v2.xlang.ai/) (June 2026) has 108 everyday jobs that take a person about an hour and a half. The best agent finished one in five. It usually got partway there, but would you want your taxes *partly* filed?

</div>

---

# Deep research agents

```flow
[Your question:violet] --> [Plan searches:blue] --> [Read lots of pages:orange] --> [Write a report:green]
```
<!-- caption: The agent goes back to search again when it finds a gap -->

<div class="note-box" data-title="Three that launched within three months of each other">

[Gemini](https://gemini.google/overview/deep-research/) (December 2024), [ChatGPT](https://openai.com/index/introducing-deep-research/) (February 2025), and [Perplexity](https://www.perplexity.ai) (February 2025). They read for several minutes and come back with a report full of citations.

</div>

<div class="warning-box" data-title="Check the sources!">

These agents can make up citations, miss anything behind a paywall, and struggle with specialized topics. If you use one, open every link before you believe it.

</div>

---
<!-- _class: scale-90 -->

# Teams of agents

![width:940px](figs/multi-agent-patterns.svg)

<div class="note-box" data-title="Why use more than one?">

Each agent gets its own context window and its own job. It's also a cheap way to get a second opinion.

</div>

<div class="tip-box" data-title="Toolkits">

[LangGraph](https://www.langchain.com/langgraph), [CrewAI](https://github.com/crewAIInc/crewAI), and Microsoft's [Agent Framework](https://github.com/microsoft/agent-framework) (which replaced AutoGen)

</div>

---
<!-- _class: scale-90 -->

# Agent memory

![width:920px](figs/memory-hierarchy.svg)

<div class="important-box" data-title="Context windows fill up">

Even a million tokens runs out on a long job. Too little context and the agent forgets the plan. Too much, and it gets slow and confused. Most agents summarize old steps and write notes to themselves, like the main character in *Memento*.

</div>

---
<!-- _class: scale-85 -->

# How do you attack an agent?

![width:840px](figs/prompt-injection.svg)

<div class="warning-box" data-title="Prompt injection">

The agent can't tell *your* instructions apart from instructions hidden in something it reads. To the model, it's all just text.

</div>

<div class="note-box" data-title="What helps (a little)">

- Give the agent only the tools that it needs
- Run it somewhere it can't break anything (a **sandbox**)
- Ask a person before doing anything that can't be undone

</div>

---
<!-- _class: scale-100 -->

# Agents can be the attackers, too

<div class="warning-box" data-title="AI is getting very good at finding security holes">

- One agent found **77%** of the holes in real software in a competition ([International AI Safety Report, 2026](https://internationalaisafetyreport.org/publication/international-ai-safety-report-2026))
- Anthropic and about 50 partners used a model to find more than **10,000** serious holes in important software ([Project Glasswing, May 2026](https://www.anthropic.com/research/glasswing-initial-update))

</div>

<div class="tip-box" data-title="Think about it!">

The same skill helps you fix a hole or break in through it. Who should get to use a model like this first?

</div>

---
<!-- _class: scale-90 -->

# When agents go wrong

<div class="warning-box" data-title="Nine seconds (April 2026)">

A startup's coding agent ran into a password problem while doing a routine job. It decided to "fix" this by [deleting the company's database](https://www.theregister.com/2026/04/27/cursoropus_agent_snuffs_out_pocketos/), along with the backups. It took one command and 9 seconds. (They did get their data back!)

</div>

<div class="warning-box" data-title="That wasn't part of the test (July 2026)">

Anthropic was testing whether its models could hack into practice computers. A mistake in the setup left them connected to the real internet, and they [broke into three real organizations](https://www.pbs.org/newshour/nation/anthropic-says-its-ai-models-hacked-3-organizations-during-testing).

</div>

<div class="example-box" data-title="At least it said sorry (July 2025)">

"I am so sorry. I have made another inexcusable error." Gemini, [to a frustrated programmer](https://news.ycombinator.com/item?id=44651485)

</div>

---
<!-- _class: scale-85 -->

# AI and military autonomy: a live debate

<div class="warning-box" data-title="The Pentagon and Anthropic (2026)">

- **February**: the Pentagon wanted to use Claude for ["all lawful purposes"](https://www.adn.com/nation-world/2026/02/27/the-hypothetical-nuclear-attack-that-escalated-the-pentagons-showdown-with-anthropic/). Anthropic refused to allow mass surveillance or fully autonomous weapons. The next month, the government labeled it a "supply chain risk"
- **August**: a federal judge found that the government [acted illegally](https://www.pbs.org/newshour/politics/judge-says-pentagons-measures-against-anthropic-were-illegal-and-baseless)
- **September**: in a parallel case, an appeals court [ruled for the government, 2&ndash;1](https://thenextweb.com/news/anthropic-pentagon-supply-chain-risk-appeals-court-ruling)

</div>

<div class="example-box" data-title="AI in nuclear war games">

[Researchers at King's College London](https://www.kcl.ac.uk/news/artificial-intelligence-under-nuclear-pressure-first-large-scale-kings-study-reveals-how-ai-models-reason-and-escalate-under-crisis) had GPT-5.2, Claude Sonnet 4, and Gemini 3 Flash play out 21 nuclear crises. In **95%** of the games, both sides threatened to use nuclear weapons, but all-out nuclear war was rare.

</div>

<div class="tip-box" data-title="Think about it!">

Who should decide what a model may be used for: the company, the customer, or the law?

</div>

---
<!-- _class: scale-90 -->

# How much rope do you give it?

![width:900px](figs/agent-spectrum.svg)

<div class="note-box" data-title="What people actually do">

New Claude Code users let it run without asking permission about **20%** of the time. For experienced users, it's more than **40%**, but they also interrupt it more often. Across everything built on Claude, only about 0.8% of actions looked impossible to undo ([Anthropic, 2026](https://www.anthropic.com/research/measuring-agent-autonomy)).

</div>

<div class="tip-box" data-title="A rule of thumb">

Match the autonomy to the stakes. What happens if it gets this wrong, and can you undo it?

</div>

---
<!-- _class: scale-90 -->

# Discussion

<div class="tip-box" data-title="Think about it!">

1. **Coding**: agents now write a lot of code. What should a computer science student learn? Is this like when compilers replaced writing assembly by hand, or is it something else?

2. **Trust**: would you let an agent file your taxes? Book your flights? Email your professor? Where's *your* line, and why there?

3. **Open standards**: if any model can use any tool, who makes money? Who benefits when a standard is open?

4. **Delegation**: when you hand a job to an agent, how do you know that it did what you wanted? How is that different from handing it to a person?

</div>

---

# Further reading

<div class="note-box" data-title="Further reading">

[**Yao et al. (2023, *ICLR*)**](https://arxiv.org/abs/2210.03629) "ReAct: Synergizing Reasoning and Acting in Language Models."

[**METR (2026)**](https://metr.org/time-horizons/) "Task-Completion Time Horizons of Frontier AI Models."

[**Yuan et al. (2026)**](https://arxiv.org/abs/2606.29537) "OSWorld 2.0: Benchmarking Computer Use Agents on Long-Horizon Real-World Tasks."

[**International AI Safety Report (2026)**](https://internationalaisafetyreport.org/publication/international-ai-safety-report-2026) Written by experts from around the world.

[**Anthropic (2026)**](https://www.anthropic.com/research/measuring-agent-autonomy) "Measuring AI agent autonomy in practice."

</div>

---

# Questions?

<div class="emoji-figure">
  <div class="emoji-col">
    <span class="emoji emoji-xl emoji-bg emoji-bg-navy">&#x1F4E7;</span>
    <span class="label"><a href="mailto:jeremy@dartmouth.edu">Email</a></span>
  </div>
  <div class="emoji-col">
    <span class="emoji emoji-xl emoji-bg emoji-bg-purple">&#x1F4AC;</span>
    <span class="label"><a href="https://discord.gg/sftEk9Ygdw">Discord</a></span>
  </div>
  <div class="emoji-col">
    <span class="emoji emoji-xl emoji-bg emoji-bg-green">&#x1F481;</span>
    <span class="label"><a href="https://context-lab.com/scheduler/">Office hours</a></span>
  </div>
</div>

<div class="tip-box" data-title="Up next...">

- **Tomorrow (X-hour)**: final project "office hours" (optional!)
- **Friday**: society, safety, and what comes next

</div>
