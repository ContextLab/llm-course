# Canvas Content Drafts

Content for the Canvas course site: https://canvas.dartmouth.edu/courses/83995

---

## Course Home Page

### Course Description

Recent advancements in Artificial Intelligence have led to the development of powerful large language models (LLMs) capable of generating human-like text. This course introduces students to the various approaches used in building, studying, and using conversational agents. Through readings, discussions, and hands-on programming exercises, we will explore historical approaches (ELIZA, PARRY), current transformer-based models (BERT, GPT), and emerging techniques (RAG, Mixture of Experts).

We will investigate what these models can and cannot do from cognitive, philosophical, computational, and ethical perspectives, with special focus on which aspects of human cognition and language these models can vs. cannot capture.

### Quick Links

- [Course Syllabus (PDF)](https://github.com/ContextLab/llm-course/blob/main/admin/syllabus.pdf)
- [Course Website](https://context-lab.com/llm-course/)
- [Lecture Slides](https://context-lab.com/llm-course/slides/)
- [Interactive Demos](https://context-lab.com/llm-course/demos/)
- [Assignments](https://context-lab.com/llm-course/assignments/)
- [Discord Server](https://discord.gg/sftEk9Ygdw)

### Course Information

| Item | Details |
|------|---------|
| Meeting times | MWF 10:10-11:15 |
| X-hour | Th 12:15-1:05 |
| Classroom | Moore 302 |
| Instructor | Dr. Jeremy R. Manning |
| Email | jeremy@dartmouth.edu |
| Office | 349 Moore Hall |
| Office hours | [By appointment](https://context-lab.com/scheduler/) |

---

## Assignments Module

### Assignment Overview

Before I can set up your repositories, I need to know your GitHub username. I also need your Hugging Face username, so that I can add you to our course's group there. If you don't have accounts yet, you can make them for free at [github.com/signup](https://github.com/signup) and [huggingface.co/join](https://huggingface.co/join). Then please tell me both usernames in the [survey on Canvas](https://canvas.dartmouth.edu/courses/83995/quizzes/91218) by Friday, January 8. You only need to do this once: I'll use the same usernames all term. Only you and the course staff can see what's in your repositories.

I'll make a private repository for you for each assignment, and GitHub will email you an invitation. You'll need to accept the invitation before you can see your repository (or push anything to it). If you can't find the email, try checking your spam folder. Invitations run out after a week, so if yours stops working, please let me know and I'll send you another one.

**How to Submit:**
1. Accept the invitation, using the link in the email from GitHub
2. Fill in the notebook in your repository, following the instructions on the assignment's page
3. Run the whole notebook, and save it back to your repository with its outputs. (In Colab, use **File > Save a copy in GitHub**. On your own computer, commit and push.)
4. Look at your repository on GitHub, and make sure that your finished notebook is there

I'll grade the last version you pushed before the deadline. There isn't anything to turn in on Canvas.

**Presentations:** Your notebook is worth half of your score for each problem set (50 of the 100 points), and a live presentation is worth the other half. You'll present during the X-hour (12:15 to 1:05 PM) on January 28, February 4, February 11, February 18, and February 25. You'll run a short demo from your notebook, walk us through a part of your code that I'll choose at random, and answer a few questions. If your notebook is late, you'll present to me during an office hour within 1 week of the X-hour instead.

**Late Policy:** Problem sets lose 10 points (out of 100) for each week late, rounded up. Final project must be on time.

**Grading:** Each assignment has its own rubric. If you meet all of the requirements, you'll earn a solid "B."

---

### Assignment 1: ELIZA Chatbot

**Due: January 25, 11:59 PM EST | Weight: 15%**

You'll build a simplified version of ELIZA, a 1966 chatbot that plays the part of a psychotherapist by matching patterns in what you type and rearranging your words. Then you'll look at why something so simple can feel like a conversation.

**Learning Objectives:**
- Understand the foundations of conversational AI
- Implement pattern matching and text transformation rules
- Compare rule-based chatbots with modern ones

[View Assignment Instructions](https://context-lab.com/llm-course/assignments/assignment-1/)

---

### Assignment 2: SPAM Classifier

**Due: February 1, 11:59 PM EST | Weight: 15%**

You'll build several spam classifiers (two traditional, one neural, and an ensemble that combines them), compare how well they do, and then try to fool them.

**Learning Objectives:**
- Compare traditional and neural approaches to classifying text
- Evaluate classifiers using several different metrics
- Learn from the mistakes that a classifier makes

[View Assignment Instructions](https://context-lab.com/llm-course/assignments/assignment-2/)

---

### Assignment 3: Wikipedia Embeddings

**Due: February 10, 11:59 PM EST | Weight: 15%**

How can a computer represent what a document is *about*? You'll build the core of four answers to that question (LSA, LDA, Word2Vec, and MiniLM), and three ways of turning them into maps (PCA, MDS, and UMAP). Then you'll train the packaged versions on up to a million Wikipedia articles, and see how well each one can match up the two halves of an article it's never seen before.

**Learning Objectives:**
- Build the core of classic and modern embedding methods, and check your versions against the packages
- Understand what different kinds of maps keep, and what they lose
- Run a big job on somebody else's computers
- Measure how embeddings change as you train on more data

[View Assignment Instructions](https://context-lab.com/llm-course/assignments/assignment-3/)

---

### Assignment 4: Customer Service Chatbot

**Due: February 15, 11:59 PM EST | Weight: 15%**

You'll build a chatbot that answers customers' questions by finding the right entry in a company's FAQ. Along the way, you'll compare searching by keyword with searching by meaning.

**Learning Objectives:**
- Work with pre-trained transformer models
- Compare keyword search with semantic search
- Measure how well a retrieval system works

[View Assignment Instructions](https://context-lab.com/llm-course/assignments/assignment-4/)

---

### Assignment 5: Build GPT

**Due: February 22, 11:59 PM EST | Weight: 15%**

You'll build a small GPT model piece by piece, train it on text that you choose, and then look inside of it to see what it learned.

**Learning Objectives:**
- Implement the transformer architecture from scratch
- Understand attention mechanisms deeply
- Train a language model and generate text

[View Assignment Instructions](https://context-lab.com/llm-course/assignments/assignment-5/)

---

### Final Project: Research Project

**Due: March 8, 11:59 PM EST | Weight: 25%**

Work in a group of 2-3 students on a research project of your own choosing.

**Deliverables:**
- Python code as a Colab notebook
- A video presentation (8-10 minutes, on YouTube) that we'll watch in class
- A writeup (2-5 pages, as a PDF)

**Learning Objectives:**
- Apply course concepts to a novel problem
- Conduct independent research
- Communicate findings effectively

[View Project Guidelines](https://context-lab.com/llm-course/assignments/final-project/)

---

## Syllabus Page

The complete syllabus including course policies, grading breakdown, and detailed weekly schedule is available here:

[Download Syllabus (PDF)](https://github.com/ContextLab/llm-course/blob/main/admin/syllabus.pdf)

### Key Policies

**Grading:**
- Problem Sets: 75% (5 assignments, 15% each). Each problem set is worth 100 points: 60 for the notebook, and 40 for a live presentation in the X-hour after it's due.
- Final Project: 25%

**Scale:** A (93-100), A- (90-92), B+ (87-89), B (83-86), B- (80-82), C+ (77-79), C (73-76), C- (70-72), D (60-69), E (0-59)

**GenAI Policy:** You can (and are expected to) use AI to help you with your code. However, on *every* assignment, you must write your own explanations, analyses, and reflections, without using AI. Some assignments also list other parts to do without AI. You must (1) include an *AI disclaimer statement* with each submission, indicating what you did versus what AI did (when in doubt, disclose); (2) take responsibility for everything you submit, no matter who (or what) generated it; (3) look over everything before you turn it in; and (4) understand what you submit. See the syllabus for the full policy.

**Academic Honor:** Collaboration is encouraged, but each student must submit their own work and acknowledge collaborators.

---

## Resources Page

### Interactive Demos

Explore course concepts hands-on with our collection of 16 browser-based demos:

[Browse All Demos](https://context-lab.com/llm-course/demos/)

**Featured:**
- [ELIZA Chatbot](https://context-lab.com/llm-course/demos/eliza/) - Chat with the 1966 pattern-matching therapist
- [Tokenization Explorer](https://context-lab.com/llm-course/demos/tokenization/) - Compare how GPT-2, BERT, and T5 cut up the same text
- [Text Embeddings Explorer](https://context-lab.com/llm-course/demos/embeddings/) - Map sentence embeddings in 2D or 3D
- [Attention, Up Close](https://context-lab.com/llm-course/demos/attention/) - Work out attention by hand, then look at every head in three real models
- [Inside a Transformer](https://context-lab.com/llm-course/demos/transformer/) - Follow one sentence through GPT-2

### Tools We Use

- [Google Colaboratory](https://colab.research.google.com/) - Python notebooks in the cloud
- [Hugging Face](https://huggingface.co/) - Pre-trained models and datasets
- [GitHub](https://github.com/) - Version control and assignment submission
- [Discord](https://discord.gg/sftEk9Ygdw) - Class discussions and Q&A

### Getting Help

- **Office Hours:** [Book an appointment](https://context-lab.com/scheduler/)
- **Discord:** Post questions in the appropriate channel
- **GitHub Tutorial:** [Step-by-step guide for beginners](https://github.com/ContextLab/llm-course/blob/main/admin/github-tutorial.md)
