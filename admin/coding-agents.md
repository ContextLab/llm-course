# Setting up a coding agent

A coding agent is a program that writes code with you. You describe what you want, and it reads your files, makes changes, runs your code, and fixes what went wrong. This page shows you how to set one up. My [vibe coding lecture](https://context-lab.com/llm-course/slides/week2/lecture5.html) covers how to get good results once you have one.

You only need **one** of these. They all work in about the same way, so pick based on what you already have:

| If you... | Use |
|-|-|
| pay for Claude | [Claude Code](#claude-code) |
| pay for ChatGPT | [Codex](#codex) |
| have a Google account, or signed up for the Gemini student deal that I announced | [Antigravity](#antigravity) |
| want to choose your own model, and pay for only what you use | [OpenCode with Hugging Face](#opencode-with-hugging-face) |
| want it to be free and private, and have a computer with at least 16 GB of memory | [OpenCode with a local model](#opencode-with-a-local-model) |

You don't need to buy anything for this course. Antigravity has a free plan, and local models don't cost anything to run.

## Before you start

You'll be typing commands into a **terminal**:

- **Mac:** press Command + Space, type "Terminal", and press Return.
- **Windows:** press the Windows key, type "PowerShell", and press Enter.
- **Linux:** press Ctrl + Alt + T (on most computers).

Copy each command from this page, paste it into your terminal, and press Return. You'll also need [git](https://git-scm.com/downloads), which you'll be using for your assignments anyway.

Coding agents work inside of a folder. Always start yours from your project's folder, so that it can see the right files. For example:

```bash
cd ~/my-project
```

## Claude Code

Claude Code is made by Anthropic. You'll need a [paid Claude plan](https://claude.com/pricing) (Pro is enough), or a [Console account](https://platform.claude.com/) where you pay for what you use. It doesn't work with the free plan.

**1. Install it.** On a Mac or Linux:

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

On Windows:

```powershell
irm https://claude.ai/install.ps1 | iex
```

Then run this too, so that Windows can find Claude Code, and open a new PowerShell window:

```powershell
[Environment]::SetEnvironmentVariable("Path", "$HOME\.local\bin;" + [Environment]::GetEnvironmentVariable("Path", "User"), "User")
```

**2. Start it** from your project's folder:

```bash
claude
```

If your Mac says "command not found", [fix your path](#command-not-found) and try again.

**3. Log in.** Pick your colors, and then choose "Claude account with subscription" (or "Anthropic Console account" if you're paying for what you use). Your browser will open so that you can log in.

![Claude Code asks how you'd like to log in](../coding-agents/images/claude.png)

There's more in the [Claude Code documentation](https://code.claude.com/docs).

## Codex

Codex is made by OpenAI. You'll need a [paid ChatGPT plan](https://chatgpt.com/pricing) (Plus is enough).

**1. Install it.** On a Mac or Linux:

```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
```

On Windows:

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"
```

**2. Start it** from your project's folder. (Open a new terminal window first, so that it can find Codex.)

```bash
codex
```

**3. Log in.** Choose "Sign in with ChatGPT", and log in when your browser opens.

![Codex asks how you'd like to sign in](../coding-agents/images/codex.png)

There's more in the [Codex documentation](https://developers.openai.com/codex/cli).

## Antigravity

Antigravity is made by Google, and it runs Gemini. You'll need a personal Google account. (Your Dartmouth account probably won't work, since the plans only cover personal accounts.) The free plan has a weekly limit, and the [paid plans](https://one.google.com/about/google-ai-plans/) give you more. If you signed up for the student deal that I announced, log in with the same Google account that you used for that.

**1. Install it.** On a Mac or Linux:

```bash
curl -fsSL https://antigravity.google/cli/install.sh | bash
```

On Windows:

```powershell
irm https://antigravity.google/cli/install.ps1 | iex
```

**2. Start it** from your project's folder. The command is just three letters:

```bash
agy
```

If your Mac says "command not found", [fix your path](#command-not-found) and try again.

**3. Log in.** Choose "Continue with Google", and log in when your browser opens.

![Antigravity asks how you'd like to log in](../coding-agents/images/antigravity.png)

There's more in the [Antigravity documentation](https://antigravity.google/docs/cli/install).

## OpenCode

OpenCode is free and open source, and it works with almost any model. The model can run on somebody else's computers ([Hugging Face](#opencode-with-hugging-face)) or on your own ([a local model](#opencode-with-a-local-model)).

**Install it.** On a Mac or Linux:

```bash
curl -fsSL https://opencode.ai/install | bash
```

On Windows, install [Node.js](https://nodejs.org/en/download) first, and then run:

```powershell
npm install -g opencode-ai
```

Open a new terminal window, go to your project's folder, and start it:

```bash
opencode
```

**Choose your model before you type anything else.** OpenCode starts out with a free model, and the company behind that model may use whatever you send it for training. To pick a different one, type `/models`.

### OpenCode with Hugging Face

Hugging Face runs open models on its computers, and charges you for what you use. You'll need your own account and your own credits for this. (The class's Hugging Face budget is for training models in your assignments, and it isn't big enough for everybody's coding agents too.)

**1. Make an account** on [Hugging Face](https://huggingface.co/join), if you don't have one yet.

**2. Add some credits** on your [billing page](https://huggingface.co/settings/billing). A few dollars will last a while with a small model: Qwen4 35B costs around 6 cents for every million tokens that it reads, and around 35 cents for every million that it writes. Bigger models can cost 50 times as much, so check the price before you switch.

**3. Make a token.** [This link](https://huggingface.co/settings/tokens/new?ownUserPermissions=inference.serverless.write&tokenType=fineGrained) fills in the right settings for you. Give your token a name, press "Create token", and copy it. Anybody who has your token can spend your credits, so treat it like a password. Don't put it in your code, or anywhere on GitHub.

**4. Connect it.** Start OpenCode, type `/connect`, search for "Hugging Face", and paste your token.

![Connecting Hugging Face in OpenCode](../coding-agents/images/opencode-connect.png)

**5. Choose a model.** Type `/models`, and search for "qwen4". Pick the one that says "Hugging Face" next to it.

If you see a message about adding a card or buying credits, go back to step 2.

### OpenCode with a local model

A local model runs on your own computer. It's free, it works without the internet, and your code stays on your computer. It's also slower than the models above, and it makes more mistakes. The model that you can run depends on how much memory you have:

| Your computer | Model | Download |
|-|-|-|
| Mac with 36 GB of memory or more, or a PC with a 24 GB graphics card (or 48 GB of memory) | Qwen4 35B | 37 GB |
| 24-32 GB of memory | Qwen4 35B, compressed by [Unsloth](https://unsloth.ai/docs/models/qwen4) | 26 GB |
| 16 GB of memory | Qwen3.5 9B | 6 GB |

If you have less than 16 GB, I'd use one of the other options on this page.

(To check on a Mac, open the Apple menu and choose "About This Mac". On Windows, open Settings > System > About, and look for "Installed RAM".)

There are two ways to do this. Pick one.

#### Option A: LM Studio

[LM Studio](https://lmstudio.ai/download) is an app for running models. It needs a Mac with Apple silicon (M1 or later), or a PC.

**1. Install the app**, and open it once. Then open a new terminal window.

**2. Download your model.** For 36 GB of memory or more:

```bash
lms get qwen/qwen4-35b-a3b
```

For 24-32 GB:

```bash
lms get "https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF@iq2_xxs"
```

For 16 GB:

```bash
lms get qwen/qwen3.5-9b
```

**3. Start it.** The number at the end is the [context length](#choosing-a-context-length), or how much text the model can keep track of at once.

```bash
lms server start
lms load qwen/qwen4-35b-a3b --context-length 65536
```

If you downloaded a different model, use its name in place of `qwen/qwen4-35b-a3b`. To see the names of your models, run `lms ls`.

**4. Choose it in OpenCode.** Start OpenCode from your project's folder, type `/models`, and pick the one that says "LM Studio" next to it.

![Choosing a model in OpenCode](../coding-agents/images/opencode-models.png)

If your model isn't on the list, quit OpenCode, run `opencode service restart`, and try again.

**5. Try it out.** Ask it to write something small:

![Qwen4 writes and runs a short program in OpenCode](../coding-agents/images/opencode-session.png)

When you're finished, you can free up your memory by running `lms unload --all`.

#### Choosing a context length

The context length is how many tokens your model can keep track of at once. (A token is about three quarters of a word.) That includes your messages, the files that it reads, the output of anything that it runs, and its own replies. When it fills up, the agent has to summarize or forget what came earlier.

I used 65,536 above because that's about the least that works well for a coding agent. You can go higher if you have enough memory, since each increase uses more. Here's what I'd try:

| Your computer's memory | Model | Context length |
|-|-|-|
| 16 GB | Qwen3.5 9B | 65536 |
| 24 GB | Qwen4 35B (Unsloth) | 32768 to 65536 |
| 32 GB | Qwen4 35B (Unsloth) | 65536 to 131072 |
| 36 GB | Qwen4 35B | 65536 |
| 48 GB | Qwen4 35B | 131072 to 262144 |
| 64 GB | Qwen4 35B | 262144 to 524288 |
| 96 GB or more | Qwen4 35B | up to 1048576 |

Here's as high as each model goes: 262,144 for Qwen3.5 9B, and 1,048,576 for Qwen4 35B. The table is for Macs, which share their memory with the graphics card. If you have a PC, the model runs fastest when it fits in your graphics card's own memory, so start low.

To see how much memory you'd need before you load anything, add `--estimate-only`:

```bash
lms load qwen/qwen4-35b-a3b --context-length 131072 --estimate-only
```

On a Mac, try to keep that number under about three quarters of your total memory. To switch to a new length, run `lms unload --all`, and then load the model again with the number you want.

Bigger isn't always better! Long conversations are slower, and models tend to lose track of details as they fill up. Starting a new conversation for each task usually helps more than a longer context does.

#### Option B: our setup script (Ollama and oh-my-opencode)

We have a script that sets up everything for you. It installs [Ollama](https://ollama.com/) (another way of running models), downloads a model that fits your computer, and installs OpenCode along with [oh-my-opencode](https://github.com/code-yeongyu/oh-my-openagent), which adds a team of extra agents. You can run it again any time, and it'll skip whatever you already have.

On a Mac or Linux:

```bash
curl -fsSL https://context-lab.com/llm-course/slides/week3/setup/setup.sh | bash
```

On Windows:

```powershell
irm https://context-lab.com/llm-course/slides/week3/setup/setup.ps1 | iex
```

When it's finished, it'll tell you how to start your agent. One thing to know: oh-my-opencode doesn't work with OpenCode 2 yet, so if you've already installed OpenCode, the script will switch you to version 1.

#### Using Ollama without the script

If you already use Ollama, you can connect it to OpenCode yourself. OpenCode finds your models automatically, but Ollama might not give them enough room. To fix that on a Mac or Linux, make a copy of your model with a longer context:

```bash
ollama pull qwen3.5:9b
printf 'FROM qwen3.5:9b\nPARAMETER num_ctx 65536\n' > Modelfile
ollama create qwen-64k -f Modelfile
```

Then start OpenCode, type `/models`, and choose `qwen-64k`. (Unsloth's version of Qwen4 comes in more than one piece, and Ollama can't download those yet. Use LM Studio for that one.)

## If something isn't working

### Command not found

Close your terminal, open a new one, and try again. If that doesn't help and you're using a Mac, run this:

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### The agent is very slow, or your computer freezes

Your model is probably too big for your computer. Close your other programs, or try a smaller model.

### Something else

Copy the error message and ask about it in Discord, or come to office hours. Please take out any tokens or passwords first!

## What's next?

- Go through the [vibe coding lecture](https://context-lab.com/llm-course/slides/week2/lecture5.html), which covers how to get good results.
- Check the [course's AI policy](https://context-lab.com/llm-course/#ai-policy). You can use AI to help with your code, but the explanations in your assignments need to be your own.
- Make sure you understand the code that your agent writes. You'll be explaining it to the class!
