# GitHub Tutorial for PSYC 51.17

This tutorial goes through everything you'll need to know about GitHub in order to turn in your assignments.

**If you plan to work in Google Colab, you won't need to install anything.** You can skip straight from [Getting Your Repositories](#getting-your-repositories) to [Option A](#option-a-work-in-google-colab-recommended).

## Table of Contents

1. [What is Git and GitHub?](#what-is-git-and-github)
2. [Setting Up Your Account](#setting-up-your-account)
3. [Installing Git](#installing-git)
4. [Getting Your Repositories](#getting-your-repositories)
5. [Cloning Your Repository](#cloning-your-repository)
6. [Working on Your Assignment](#working-on-your-assignment)
7. [Submitting Your Work](#submitting-your-work)
8. [Asking for a Regrade](#asking-for-a-regrade)
9. [Common Issues and Solutions](#common-issues-and-solutions)
10. [Quick Reference](#quick-reference)

---

## What is Git and GitHub?

**Git** is a version control system that tracks changes to files. Think of it like "Track Changes" in Word, but much more powerful. It lets you:
- Save snapshots of your work at any point
- Go back to previous versions if something breaks
- Work on different features without affecting your main code

**GitHub** is a website that hosts Git repositories online. It lets you:
- Back up your code to the cloud
- Share your work with me (and with your teammates)
- Submit your assignments

---

## Setting Up Your Account

### Step 1: Create a GitHub Account

1. Go to [github.com](https://github.com)
2. Click **Sign up**
3. Enter your email (you can use your Dartmouth email or personal email)
4. Create a password and username
5. Verify your email address

**Tip**: Choose a professional username - potential employers may see this!

### Step 2: Configure Git with Your Identity

After installing Git (see next section), open a terminal and run:

```bash
git config --global user.name "Your Name"
git config --global user.email "your.email@dartmouth.edu"
```

Replace with your actual name and email. This identifies you as the author of your commits.

---

## Installing Git

### Mac

Git comes pre-installed on most Macs. To check, open Terminal and type:

```bash
git --version
```

If it's not installed, you'll be prompted to install it. Alternatively:
- Install [Homebrew](https://brew.sh), then run `brew install git`
- Or download from [git-scm.com](https://git-scm.com/download/mac)

### Windows

1. Download Git from [git-scm.com](https://git-scm.com/download/win)
2. Run the installer with default settings
3. Use **Git Bash** (installed with Git) for running commands

### Linux

```bash
# Ubuntu/Debian
sudo apt-get install git

# Fedora
sudo dnf install git
```

---

## Getting Your Repositories

Before I can set up your repositories, I need to know your GitHub username. If you don't have an account yet, you can make one for free ([instructions above](#setting-up-your-account)). Then please tell me your username in our [Canvas survey](https://canvas.dartmouth.edu/courses/83995/quizzes/91218) by Friday, January 8 (it also asks for your Hugging Face username). You only need to do this once: I'll use the same usernames for the whole course. Only you and the course staff can see what's in your repositories.

I'll make a private repository for you for each assignment, and GitHub will email you an invitation. You'll need to accept the invitation before you can see your repository (or push anything to it). If you can't find the email, try checking your spam folder. Invitations run out after a week, so if yours stops working, please let me know and I'll send you another one.

Your repository's address will look like this (for Assignment 1):

```
https://github.com/ContextLab/eliza-llm-course-YOUR_USERNAME
```

The [table at the end of this page](#assignment-repositories) has the names for the other assignments.

---

## Cloning Your Repository

"Cloning" downloads your repository to your computer so you can work on it locally.

### Step 1: Copy the Repository URL

1. Go to your repository on GitHub
2. Click the green **Code** button
3. Copy the HTTPS URL

### Step 2: Clone in Terminal

Open Terminal (Mac/Linux) or Git Bash (Windows) and run:

```bash
git clone https://github.com/ContextLab/eliza-llm-course-YOUR_USERNAME.git
```

This creates a folder with your repository contents.

### Step 3: Navigate to the Folder

```bash
cd eliza-llm-course-YOUR_USERNAME
```

---

## Working on Your Assignment

### Option A: Work in Google Colab (Recommended)

1. Go to your repository on GitHub and click on the notebook. Then click the "Open in Colab" badge at the top.
2. Click **Copy to Drive** (at the top of the page). The badge opens the class template, which you can't save changes to, so do this *before* you start working.
3. Work on your copy. When you're ready to turn it in, choose **Runtime > Run all**, and make sure that everything runs without any errors.
4. Choose **File > Save a copy in GitHub**. Select your repository and the `main` branch, change the file path to the notebook's original name (Colab adds "Copy_of_" to the beginning), and click **OK**.
5. [Check that it worked](#step-4-check-that-it-worked).

The first time you do this, Colab will ask to connect to your GitHub account. If your repository isn't in the list, open Colab's settings (the gear icon), click **GitHub**, and check "Access private repositories and organizations".

That's it! Saving to GitHub from Colab adds, commits, and pushes your notebook all at once, so you don't need the steps in [Submitting Your Work](#submitting-your-work).

### Option B: Work on Your Own Computer with Jupyter

1. [Clone your repository](#cloning-your-repository), and go to its folder
2. Start Jupyter:
   ```bash
   jupyter notebook
   ```
3. Fill in the notebook that's already there. Please keep its name, so that I know which file to grade!
4. Before you turn it in, choose **Kernel > Restart Kernel and Run All Cells** (older versions call it **Restart & Run All**), and save the notebook with its outputs

### Checking Your Changes

At any point, you can see what files have changed:

```bash
git status
```

This shows:
- **Untracked files**: New files Git doesn't know about yet
- **Modified files**: Existing files you've changed
- **Staged files**: Files ready to be committed

---

## Submitting Your Work

If you're working on your own computer, there are three steps: **add**, **commit**, and **push**. (If you're using Colab, [Option A](#option-a-work-in-google-colab-recommended) takes care of all three.)

### Step 1: Add Your Files

Tell Git which files to include in your submission:

```bash
# Add a specific file
git add Assignment1_ELIZA.ipynb

# Or add all changed files
git add .
```

### Step 2: Commit Your Changes

Create a snapshot with a descriptive message:

```bash
git commit -m "Complete assignment 1"
```

**Good commit messages**:
- "Complete ELIZA implementation"
- "Add analysis section"
- "Fix bug in pattern matching"

**Bad commit messages**:
- "done"
- "stuff"
- "asdfgh"

### Step 3: Push to GitHub

Upload your commits to GitHub:

```bash
git push
```

The first time you do this, Git will ask you to sign in. Your GitHub password won't work here, so see [Authentication](#authentication) for what to do instead.

### Step 4: Check That It Worked

1. Go to your repository on [github.com](https://github.com)
2. Click on your notebook
3. Make sure that you can see your finished work, including the outputs of your code. (If you can't see it, then I can't either!)

I'll grade the last version you **pushed** before the deadline. A commit stays on your computer until you push it, so committing on time isn't enough. You can push as many times as you'd like.

---

## Asking for a Regrade

You can ask for a regrade once for each problem set, after you get your grade back. (Final projects can't be regraded, since they're due on the last day of class.) Regrades only cover your notebook, so your presentation score will stay the same. The [syllabus](https://context-lab.com/llm-course/syllabus/) explains how regrades work.

1. Revise your notebook, and push it to the same repository
2. On your repository's page on GitHub, click **Issues**, and then **New issue**
3. Fill in the "Request a regrade" form. It asks which kind of regrade you'd like, and what you changed.

Please push your notebook *before* you fill in the form.

---

## Common Issues and Solutions

### Authentication

Git doesn't accept your GitHub password, so you'll need to sign in one of these ways:

**Option 1: GitHub CLI (easiest)**
1. Install the [GitHub CLI](https://cli.github.com)
2. Run `gh auth login`, choose GitHub.com and HTTPS, and sign in with your web browser

**Option 2: Personal Access Token**
1. Go to GitHub > Settings > Developer settings > Personal access tokens > Tokens (classic)
2. Click "Generate new token (classic)"
3. Give it a name, set expiration, and check "repo" scope
4. Copy the token and use it as your password when pushing

**Option 3: SSH Keys**
1. Generate an SSH key:
   ```bash
   ssh-keygen -t ed25519 -C "your.email@dartmouth.edu"
   ```
2. Add to GitHub: Settings > SSH and GPG keys > New SSH key
3. Paste the contents of `~/.ssh/id_ed25519.pub`
4. Clone using SSH URL instead of HTTPS

### "Permission Denied" Error

- Make sure you accepted the invitation first
- Verify you're pushing to YOUR repository (check the URL)
- Check your authentication (see above)

### "Repository Not Found" Error

- Double-check the repository URL
- Make sure you accepted the invitation
- Verify you're logged into the correct GitHub account

### Merge Conflicts

If you edited files on GitHub and locally:

```bash
git pull   # Get changes from GitHub first
# Resolve any conflicts in the files
git add .
git commit -m "Resolve merge conflict"
git push
```

### Large Files Error

GitHub won't accept files over 100 MB. You shouldn't need to push anything that big:
- Have your notebook download its datasets, rather than adding them to your repository
- Don't add trained models (checkpoints) either
- If you already committed a large file, deleting it isn't enough, because it's still in your earlier commit. Please ask me for help if you get stuck!

### "Nothing to Commit"

This means Git doesn't see any changes. Check:
- Are you in the right directory?
- Did you save your files?
- Run `git status` to see the current state

---

## Quick Reference

### Essential Commands

| Command | Description |
|---------|-------------|
| `git clone <url>` | Download a repository |
| `git status` | See current changes |
| `git add <file>` | Stage a file for commit |
| `git add .` | Stage all changes |
| `git commit -m "message"` | Save a snapshot |
| `git push` | Upload to GitHub |
| `git pull` | Download latest changes |
| `git log --oneline` | View commit history |

### Typical Workflow

```bash
# 1. Clone (first time only)
git clone https://github.com/ContextLab/eliza-llm-course-YOUR_USERNAME.git
cd eliza-llm-course-YOUR_USERNAME

# 2. Work on your assignment...

# 3. Check what changed
git status

# 4. Stage your changes
git add .

# 5. Commit with a message
git commit -m "Complete assignment"

# 6. Push to GitHub
git push

# 7. Verify on GitHub website
```

### Before Every Deadline

1. **Run** your whole notebook, and make sure that there aren't any errors
2. **Fill in** the AI disclaimer at the end
3. **Save** it to your repository (from Colab, or by adding, committing, and pushing)
4. **Check** on GitHub that your finished notebook is there

---

## Getting Help

- **Git Documentation**: [git-scm.com/doc](https://git-scm.com/doc)
- **GitHub Docs**: [docs.github.com](https://docs.github.com)
- **Discord**: Ask questions on [our class server](https://discord.gg/sftEk9Ygdw)
- **Office Hours**: Bring your laptop and we can troubleshoot together

---

## Assignment Repositories

For the problem sets, the end of the name is your GitHub username. For the final project, it's your team's number (which will be in the invitation).

| Assignment | Your repository | Deadline |
|------------|------------|----------|
| 1: ELIZA | `ContextLab/eliza-llm-course-YOUR_USERNAME` | Jan 25, 11:59 PM |
| 2: SPAM Classifier | `ContextLab/spam-classifier-llm-course-YOUR_USERNAME` | Feb 1, 11:59 PM |
| 3: Wikipedia Embeddings | `ContextLab/embeddings-llm-course-YOUR_USERNAME` | Feb 10, 11:59 PM |
| 4: Customer Service Bot | `ContextLab/customer-service-bot-llm-course-YOUR_USERNAME` | Feb 15, 11:59 PM |
| 5: Build GPT | `ContextLab/gpt-llm-course-YOUR_USERNAME` | Feb 22, 11:59 PM |
| Final Project | `ContextLab/final-project-llm-course-team-NN` | Mar 8, 11:59 PM |

All deadlines are Eastern Standard Time (EST).

---

*Last updated: December 2026*
