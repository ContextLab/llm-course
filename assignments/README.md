# Course Assignments

Welcome to the assignments for PSYC 51.17: Models of Language and Communication.

## Submission Instructions

Before I can set up your repositories, I need to know your GitHub and Hugging Face usernames. If you don't have accounts yet, you can make them for free at [github.com](https://github.com/signup) and [huggingface.co](https://huggingface.co/join). Then please tell me your usernames in our [Canvas survey](https://canvas.dartmouth.edu/courses/83995/quizzes/91218) by Friday, January 8. You only need to do this once: I'll use the same usernames for the whole course. Only you and the course staff can see what's in your repositories.

I'll make a private repository for you for each assignment, and GitHub will email you an invitation. You'll need to accept the invitation before you can see your repository (or push anything to it). If you can't find the email, try checking your spam folder. Invitations run out after a week, so if yours stops working, please let me know and I'll send you another one.

**Submission Process:**

1. Accept the invitation, using the link in the email from GitHub
2. Open the notebook in Google Colab and save a copy to your Drive, or clone the repository to your own computer
3. Fill in the notebook, following the instructions on the assignment's page. At the end, please fill in the AI disclaimer (what you did versus what AI did, and who you worked with)
4. Run the whole notebook, and save it back to your repository with its outputs. (In Colab, use **File > Save a copy in GitHub**. On your own computer, commit and push.)
5. Look at your repository on GitHub, and make sure that your finished notebook is there

I'll grade the last version you pushed before the deadline. There isn't anything to turn in on Canvas. If you haven't used GitHub before, my [GitHub tutorial](https://github.com/ContextLab/llm-course/blob/main/admin/github-tutorial.md) goes through each step.

## Assignment Schedule

| # | Title | Released | Due | Presented | Weight |
|-|-|-|-|-|-|
| 1 | [ELIZA Chatbot](./assignment-1/) | Week 2 (Jan 13) | **Jan 25, 11:59 PM EST** | Jan 28 | 15% |
| 2 | [SPAM Classifier](./assignment-2/) | Week 3 (Jan 22) | **Feb 1, 11:59 PM EST** | Feb 4 | 15% |
| 3 | [Wikipedia Embeddings](./assignment-3/) | Week 4 (Jan 27) | **Feb 10, 11:59 PM EST** | Feb 11 | 15% |
| 4 | [Customer Service Chatbot](./assignment-4/) | Week 5 (Feb 5) | **Feb 15, 11:59 PM EST** | Feb 18 | 15% |
| 5 | [Build GPT](./assignment-5/) | Week 6 (Feb 8) | **Feb 22, 11:59 PM EST** | Feb 25 | 15% |
| Final | [Research Project](./final-project/) | Week 7 (Feb 15) | **Mar 8, 11:59 PM EST** | Mar 8 (in class) | 25% |

Each problem set is worth 100 points: 50 for the notebook, and 50 for a live presentation in the X-hour after it's due. The [syllabus](https://context-lab.com/llm-course/syllabus/) explains how the presentations work.

## Late Policy

Problem sets lose 10 points (out of 100) for each week late, rounded up to the nearest whole week. The final project must be submitted on time.

## Grading

Each assignment has its own rubric, and its page lists what each part is worth. If you meet all of the requirements, you'll earn a solid "B." The [syllabus](https://context-lab.com/llm-course/syllabus/) explains how I grade your work, and how regrades work. (Here's [how to ask for one](https://github.com/ContextLab/llm-course/blob/main/admin/github-tutorial.md#asking-for-a-regrade).)

## Getting Help

- **Office Hours**: By appointment
- **Discord**: Ask questions (and answer them!) on [our class server](https://discord.gg/sftEk9Ygdw)

---

## Assignments

### [Assignment 1: ELIZA Chatbot](./assignment-1/)

You'll build your own version of ELIZA, the chatbot that Joseph Weizenbaum introduced in 1966. It doesn't use any AI (in the modern sense): it looks for patterns in what you type, and then rearranges your own words into a reply. You'll also think about why people get so attached to it.

### [Assignment 2: SPAM Classifier](./assignment-2/)

How can you tell whether an email is spam? You'll build a few different classifiers, compare them, and then figure out where each one goes wrong.

### [Assignment 3: Wikipedia Embeddings](./assignment-3/)

You'll build the core of four methods for turning documents into vectors (LSA, LDA, Word2Vec, and a small transformer), and three ways of drawing maps of them. Then you'll train the packaged versions on up to a million Wikipedia articles, and see how well each one can match up the two halves of an article.

### [Assignment 4: Customer Service Chatbot](./assignment-4/)

You'll build a chatbot that answers customers' questions by finding the right entry in a company's FAQ. Along the way, you'll compare searching by keyword with searching by meaning.

### [Assignment 5: Build GPT](./assignment-5/)

You'll build a small GPT model, train it, and use it to generate text. Then you'll look inside of your model to see what it learned, and compare it with a model that somebody else trained.

### [Final Project: Research Project](./final-project/)

You'll work in a small group on a research project of your own choosing, and then you'll show the class what you found.
