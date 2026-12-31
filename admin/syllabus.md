---
title: "PSYC 51.17: Models of Language and Communication"
geometry: margin=1in
header-includes:
  - \usepackage{fontspec}
  - \usepackage{booktabs}
  - \usepackage{needspace}
  - \directlua{luaotfload.add_fallback("emojifallback", {"NotoColorEmoji:mode=harf"})}
  - \defaultfontfeatures{RawFeature={fallback=emojifallback}}
  - \setmainfont{Fira Code}
output: pdf
---

## Course Information

| Item | Details |
|------|---------|
| Term | Winter 2027 |
| Meeting times | MWF 10:10--11:15 |
| X-hour | Th 12:15--1:05 |
| Classroom | Moore 302 |
| Instructor | Dr. Jeremy R. Manning |
| Email | [jeremy@dartmouth.edu](mailto:jeremy@dartmouth.edu) |
| Office location | 349 Moore Hall |
| Office hours | [By appointment](https://context-lab.com/scheduler/) |

## Course Description

Recent advancements in Artificial Intelligence (AI) have led to the development of powerful large language models (LLMs) capable of generating human-like text. These models have revolutionized the way we think about language, cognition, and intelligence. This course introduces students to the various approaches used in building, studying, and using conversational agents. We will use readings, discussions, and hands-on demonstrations to explore historical approaches, current approaches, and hints about the "next generation" of these models.

We will investigate what these models can and cannot do from various cognitive, philosophical, computational, and ethical perspectives. A special focus will be on which aspects of human cognition, experiences, minds, and language these models can vs. cannot capture.

## Course Goals

This course is intended to train students to:

- Explore a variety of approaches to constructing conversational agents, including string manipulation models, rules-based (decision tree) models, and transformer-based models. Students will implement and train these models, largely from scratch, to gain a deep understanding of how they work.
- Understand different classic and modern approaches to text embeddings (LSA, LDA, word2vec, USE, BERT, etc.) and dimensionality reduction (PCA, UMAP). Students will use these approaches to carry out analyses of text corpora.
- Gain a general understanding of computational linguistic text analyses including part of speech tagging, sentiment analysis, etc. Again, students will implement and apply these tools to text data.
- Explore the psychological and cognitive applications of LLMs, such as modeling thought processes, language comprehension, and social cognition
- Critically assess the abilities and limitations of conversational agents in replicating human-like reasoning and understanding
- Discuss the philosophical and ethical implications of AI, including questions around consciousness, agency, and the future of AI
- Develop and implement experiments using LLMs to explore research questions in psychology and cognitive science

## Pre-Requisites

Students _must_ have prior experience with Python programming in order to enroll in this course. Prior coursework on statistics or probability (e.g., PSYC 10, AP Stats, or similar) is also highly recommended. An online statistics course is fine as a stand-in, but I will expect you to know about hypothesis testing, probability distributions, and have some intuitions about how to design and interpret statistical analysis before you start this course. Additional prior coursework and/or experience with linguistics, linear algebra, statistics, machine learning, artificial intelligence, data science, philosophy of mind, and/or creative writing will all be useful, but are not required.

## Course Materials

**We will use a variety of _freely available_ online materials and research papers, which will be provided throughout the course.** You will also need an internet-enabled computer or tablet capable of displaying and outputting graphics and running a standard web browser (e.g., Chrome or Firefox).

## Format and Overview

This course follows an **experiential learning** model. Students will engage with lecture materials through hands-on programming exercises, experiments with models and tools, and group discussions. Problem sets will deepen your understanding of the course material, and small projects will allow you to apply concepts to real-world research problems in the relevant domains.

Classes will include:

- **Lectures**: Foundational topics, discussions on implementing and leveraging conversational agents, text embeddings, and text analysis.
- **Hands-on Labs**: Experimenting with conversational agents, designing simple conversational agents, and conducting research using these models.
- **Problem Sets and Projects**: Five problem sets to apply what you've learned. These will typically take the form of small-scale "research" projects.

## Platforms and Tools

- [**Google Colaboratory**](https://colab.research.google.com/): For developing and running Python code.
- [**Hugging Face Models**](https://huggingface.co/models): We will use pre-trained models available through [Hugging Face](https://huggingface.co)'s model hub.
- [**GitHub**](https://github.com/): Used for managing and sharing code, data, and project work.
- [**Discord**](https://discord.gg/sftEk9Ygdw): To facilitate discussions outside of class, share ideas, and collaborate on projects.

## Grading

Grades will be based on the following components:

- **Problem Sets** (75%): A total of 5 problem sets designed to reinforce key concepts (each is worth 15% of the final course grade). For each one, you'll turn in a notebook and then present it to the class.
- **Final Project** (25%): You will carry out a larger scale (relative to the problem sets) "research" project on a topic of your choosing. This will include:
  - Python code, organized as a Colaboratory notebook
  - A video presentation (8--10 minutes, submitted as a YouTube link) that we'll watch in class, along with an in-class discussion of your project
  - A brief (2--5 page) writeup of the main approach and key findings or takeaways

Students may work together on all of the assignments, unless otherwise noted in class or in the assignment instructions. However, **each student must submit their own problem set and indicate who they worked with**. Final projects will (typically) be completed in groups of 2--3 students, with the entire group turning in the same project (and receiving the same grade for it).

Grading Scale: A (93–100), A- (90–92), B+ (87–89), B (83–86), B- (80–82), C+ (77–79), C (73–76), C- (70–72), D (60–69), E (0–59). All grades will be rounded to the nearest integer (e.g., a 92.5 average will result in a final grade of "A", whereas a 92.4999 average will result in a final grade of "A-"). Out of fairness to all students in the course, there will be no "negotiations" about grading-- e.g., your grade will be determined solely by the numerical average of your assignment scores.

### Presenting Your Problem Sets

Each problem set has two parts: the notebook you turn in (50 points) and a live presentation (50 points). We'll do the presentations during the X-hour (Thursday, 12:15--1:05) after each problem set is due. You'll have about 10 minutes:

1. **Run your notebook live** (about 3 minutes, 10 points). You'll show us a short demo from your notebook. Please also share a link with the class, so that we can all run it along with you.
2. **Walk us through part of your code** (about 5 minutes, 25 points). I'll choose the part at random, and you'll find out what it is when it's your turn. Everyone will get a different part. You'll put your notebook on the screen, and tell us what the idea is, how *your* code carries it out, what you tested, and how we can see that it works. You can run your code and draw on the whiteboard, but you won't be able to use notes or AI. Have your full notebook open and already run before class starts (the copy that you share for the demo won't have everything in it).
3. **Answer questions** from me and your classmates (about 2 minutes, 15 points).

The walkthrough and the questions are where you show me that you understand your work. If you can only partly explain something, you'll typically earn about half of the points for it. If you can't explain it, you'll earn less than 30%. Bonus points only count if you earn at least 20 of the 25 walkthrough points.

The best way to prepare is to make sure that you understand *all* of your notebook, including anything that AI helped you with. The presentations are also a chance for us to go over the hardest parts of each assignment together.

- **If your notebook is late**, you'll skip the class session. Instead, you'll present just to me, during an office hour within 1 week of the X-hour. The format is the same.
- **If you can't make it to a session**, please let me know ahead of time, and we'll do the same thing (an office hour within 1 week). If you miss a session without telling me, or if you haven't presented by the end of that week, you'll get a 0 for the 50 presentation points.
- **If presenting to the class won't work for you**, for any reason, please talk with me. You can present to me privately instead.

### How Your Work Is Graded

1. **I look first.** My first step is always to look over your assignment myself and take notes on my general impressions and anything I feel is important to jot down.
2. **Then AI grades it, using a rubric I constructed.** This produces a comprehensive auto-graded report. The AI does **not** see my initial notes. The rubric for each assignment will be shared with you, but I also include additional hidden checks and tests, so that it isn't possible to fit your work solely to the rubric without understanding the material. I use AI here because it lets me give you rapid feedback, and much more comprehensive feedback than I could feasibly give on my own. It also gives you practice understanding what AI can and can't evaluate well. The AI only looks at what you turn in (your notebook and, for final projects, your writeup). I score your presentations, and your teamwork on the final project, myself.
3. **Then I review the report.** I take additional notes on the auto-graded report and adjust it as I feel is appropriate. You receive a compiled packet with:
   - your evaluation (grade) for the assignment
   - my notes
   - the AI-generated feedback, with additional clarifications and notes from me. These are usually handwritten on the PDF, but they will always be marked.

### Regrades

You may resubmit any problem set **once** for a regrade. (Final projects can't be resubmitted, since they're due on the last day of class.) Include a brief summary or bulleted list explaining what you changed. The hidden checks and tests may change between rounds, for better *or* worse. Choose one of two tracks:

- **Fast option (auto-regrade):** a repeat of the initial process, with AI-generated feedback plus my notes.
- **Slow option (manual regrade):** I do my own manual checks.

In either case, the regrade is final. It only covers your notebook. Your presentation score stays the same. To ask for one, push your revised notebook to your repository, and then fill in the "Request a regrade" form under the repository's "Issues" tab. (Here are the [steps](https://github.com/ContextLab/llm-course/blob/main/admin/github-tutorial.md#asking-for-a-regrade).)

### If something looks wrong

If you feel that any aspect of a grading report (manual or automatic) is inaccurate, bring it to my attention by email, on Discord, or in office hours, and I will look it over manually.

### Late Policy

Problem sets will lose 10 points (out of 100) for each week late, rounded **up** to the nearest whole week (e.g., from a grading standpoint submitting an assignment 1 minute late is the same as submitting it 1 day late, is the same as submitting it 6 days late).

Your final project **must be submitted on time** in order to receive credit for it.

I strongly encourage you to submit your assignments _before_ the last possible moment to avoid grading penalties, unexpected circumstances (e.g., illness, emergencies, etc.).

## Academic Honor Principle

Students are expected to adhere to Dartmouth's Academic Honor Principle. You are encouraged to collaborate and discuss ideas with classmates, but all submitted work must be your own (aside from the final projects, which will be completed in small groups). If you're unsure about what constitutes a violation, please ask for clarification.

## AI Policy

This is a course about the technologies behind modern AI, so you can (and are expected to) use AI in your work. These rules apply to everything you turn in:

- **Disclose what AI did.** You **must** indicate what you did versus what AI did, by including an *AI disclaimer statement* with each submission. When in doubt, disclose.
- **You are responsible for what you submit**, no matter who (or what) generated it.
- **You must look over everything you submit *before* you turn it in.**
- **You must understand what you submit.** If you turn in content that you don't understand and can't walk through in class or in my office hours, you are in violation of this policy.
- **The writing is yours alone.** On *every* assignment (including the final project), you must write your own explanations, analyses, and reflections, without using AI. Some assignments also list other parts that you need to do without AI (for example, coming up with the conversations in Assignment 1).

At my discretion, violating this policy may result in points off or a zero on the assignment, and/or referral to the Committee on Standards.

You do not need to submit your chat histories.

An AI disclaimer statement can be short. For example: *"I designed the experiments, chose the datasets, and wrote the discussion. Claude wrote the plotting code and a first draft of the data loader, which I tested and edited. I have reviewed everything in this submission."*

### AI disclaimer for the course materials

- The content and ideas in this course are all mine.
- The implementation is (mostly) Claude's, with heavy guidance from me, and manual edits from me where needed. The commit messages have the details.
- All source materials, and their full development history, are [on GitHub](https://github.com/ContextLab/llm-course).

## Scheduling Conflicts

Attendance is expected for all classes unless previously arranged. A critical part of the course is the in-class discussions and demos, and those will only work if you are physically present in class. If you anticipate any conflicts due to religious observances or other commitments, please let me know by Week 2 to make appropriate arrangements.

## Student Needs

We strive to create an inclusive learning environment where all students feel supported and engaged. If you require any accommodations, please contact the Student Accessibility Services office, or talk with me privately about what you need.

## Course Schedule

**Note:** Classes meet MWF 10:10--11:15. We'll also use six X-hours (Th 12:15--1:05). On Thursday, January 21, we'll have class during the X-hour, because there is no class on Monday, January 18 (Martin Luther King Jr. Day). On January 28, February 4, February 11, February 18, and February 25, you'll present your problem sets. Other X-hours may be used if we need to catch up.

All assignments are due at 11:59 PM EST.

| Week | Dates | Topics | Assignments |
|------|-------|--------|-------------|
| 1 | Jan 6--8 | Introduction, Pattern Matching, ELIZA | [GitHub and Hugging Face username survey](https://canvas.dartmouth.edu/courses/83995/quizzes/91218) due (Jan 8) |
| 2 | Jan 11--15 | ELIZA Implementation, Rules-Based Chatbots, Data Cleaning | [Assignment 1](https://contextlab.github.io/llm-course/assignments/assignment-1/) released (Jan 13) |
| 3 | Jan 18--22 | Tokenization, Text Classification, POS Tagging & Sentiment Analysis | [Assignment 2](https://contextlab.github.io/llm-course/assignments/assignment-2/) released (Jan 21) |
| 4 | Jan 25--29 | Vibe Coding, Classical Embeddings, Word Embeddings | [Assignment 1](https://contextlab.github.io/llm-course/assignments/assignment-1/) due (Jan 25), [Assignment 3](https://contextlab.github.io/llm-course/assignments/assignment-3/) released (Jan 27) |
| 5 | Feb 1--5 | Contextual Embeddings, Dimensionality Reduction, Cognitive Models | [Assignment 2](https://contextlab.github.io/llm-course/assignments/assignment-2/) due (Feb 1), [Assignment 4](https://contextlab.github.io/llm-course/assignments/assignment-4/) released (Feb 5) |
| 6 | Feb 8--12 | Transformer Architecture, Training, RAG | [Assignment 5](https://contextlab.github.io/llm-course/assignments/assignment-5/) released (Feb 8), [Assignment 3](https://contextlab.github.io/llm-course/assignments/assignment-3/) due (Feb 10) |
| 7 | Feb 15--19 | BERT, Encoder Variants, Language & Thought | [Assignment 4](https://contextlab.github.io/llm-course/assignments/assignment-4/) due (Feb 15), [Final Project](https://contextlab.github.io/llm-course/assignments/final-project/) released (Feb 15) |
| 8 | Feb 22--26 | Text Diffusion, Image Diffusion, Video/Audio & Ethics | [Assignment 5](https://contextlab.github.io/llm-course/assignments/assignment-5/) due (Feb 22) |
| 9 | Mar 1--5 | The Thinking Revolution, Agents & the Agentic Era, The Reckoning | |
| 10 | Mar 8 | Final Project Presentations | [Final Project](https://contextlab.github.io/llm-course/assignments/final-project/) due (Mar 8) |
| Finals | Mar 12--16 | | |

\needspace{4in}
## Detailed Schedule

### Week 1: Introduction & Pattern Matching (January 6--8)

| Day | Lecture | Topics | Slides | Materials |
|-----|---------|--------|--------|-----------|
| Wed Jan 6 | Lecture 1 | Course Introduction, Is ChatGPT Conscious? | [HTML](https://contextlab.github.io/llm-course/slides/week1/lecture1.html), [PDF](https://contextlab.github.io/llm-course/slides/week1/lecture1.pdf) | [Searle (1980)](https://doi.org/10.1017/S0140525X00005756), [Fedorenko et al. (2024)](https://www.nature.com/articles/s41586-024-07522-w), [Lupyan et al. (2020)](https://doi.org/10.1016/j.tics.2020.08.005), [Username survey](https://canvas.dartmouth.edu/courses/83995/quizzes/91218) (due Jan 8) |
| Fri Jan 8 | Lecture 2 | Pattern Matching & ELIZA | [HTML](https://contextlab.github.io/llm-course/slides/week1/lecture2.html), [PDF](https://contextlab.github.io/llm-course/slides/week1/lecture2.pdf) | [Weizenbaum (1966)](https://web.stanford.edu/class/cs124/p36-weizenabaum.pdf), **[Username survey](https://canvas.dartmouth.edu/courses/83995/quizzes/91218) Due** |

\needspace{3in}
### Week 2: Rules-Based Chatbots & Data Cleaning (January 11--15)

| Day | Lecture | Topics | Slides | Materials |
|-----|---------|--------|--------|-----------|
| Mon Jan 11 | Lecture 3 | ELIZA Implementation | [HTML](https://contextlab.github.io/llm-course/slides/week1/lecture3.html), [PDF](https://contextlab.github.io/llm-course/slides/week1/lecture3.pdf) | |
| Wed Jan 13 | Lecture 4 | Rules-Based Chatbots | [HTML](https://contextlab.github.io/llm-course/slides/week1/lecture4.html), [PDF](https://contextlab.github.io/llm-course/slides/week1/lecture4.pdf) | [Colby et al. (1971)](https://courses.cs.umbc.edu/graduate/671/fall20/resources/colby_71.pdf), [Chomsky (1956)](https://ieeexplore.ieee.org/abstract/document/1056813), **[Assignment 1](https://contextlab.github.io/llm-course/assignments/assignment-1/) Released** |
| Fri Jan 15 | Lecture 5 | Data Cleaning & Preprocessing | [HTML](https://contextlab.github.io/llm-course/slides/week2/lecture5.html), [PDF](https://contextlab.github.io/llm-course/slides/week2/lecture5.pdf) | [Porter (1980)](http://www.cs.toronto.edu/~frank/csc2501/Readings/R2_Porter/Porter-1980.pdf) |

\needspace{3in}
### Week 3: Computational Linguistics (January 18--22)

| Day | Lecture | Topics | Slides | Materials |
|-----|---------|--------|--------|-----------|
| Mon Jan 18 | -- | Martin Luther King Jr. Day (No Class) | -- | |
| Wed Jan 20 | Lecture 6 | Tokenization | [HTML](https://contextlab.github.io/llm-course/slides/week2/lecture6.html), [PDF](https://contextlab.github.io/llm-course/slides/week2/lecture6.pdf) | [Sennrich et al. (2016)](https://aclanthology.org/P16-1162/), [Kudo & Richardson (2018)](https://aclanthology.org/D18-2012/) |
| Thu Jan 21 (X-hour) | Lecture 7 | Text Classification Workshop | [HTML](https://contextlab.github.io/llm-course/slides/week2/lecture7.html), [PDF](https://contextlab.github.io/llm-course/slides/week2/lecture7.pdf) | **[Assignment 2](https://contextlab.github.io/llm-course/assignments/assignment-2/) Released** |
| Fri Jan 22 | Lecture 8 | POS Tagging & Sentiment Analysis | [HTML](https://contextlab.github.io/llm-course/slides/week3/lecture8.html), [PDF](https://contextlab.github.io/llm-course/slides/week3/lecture8.pdf) | [Linzen et al. (2016)](https://direct.mit.edu/tacl/article-pdf/doi/10.1162/tacl_a_00115/1567418/tacl_a_00115.pdf) |

\needspace{3in}
### Week 4: Vibe Coding & Word Embeddings (January 25--29)

| Day | Lecture | Topics | Slides | Materials |
|-----|---------|--------|--------|-----------|
| Mon Jan 25 | Lecture 9 | Vibe Coding Tips & Tricks | [HTML](https://contextlab.github.io/llm-course/slides/week3/lecture9.html), [PDF](https://contextlab.github.io/llm-course/slides/week3/lecture9.pdf) | [OpenCode](https://opencode.ai), [oh-my-opencode](https://github.com/code-yeongyu/oh-my-opencode), [Ollama](https://ollama.com), [GitHub Copilot for Students](https://github.com/education/students), [Google Gemini for Students](https://gemini.google/students/), **[Assignment 1](https://contextlab.github.io/llm-course/assignments/assignment-1/) Due (Jan 25, 11:59 PM EST)** |
| Wed Jan 27 | Lecture 10 | Classical Embeddings (LSA, LDA) | [HTML](https://contextlab.github.io/llm-course/slides/week3/lecture10.html), [PDF](https://contextlab.github.io/llm-course/slides/week3/lecture10.pdf) | [Miller (1995)](https://dl.acm.org/doi/abs/10.1145/219717.219748), [Deerwester et al. (1990)](https://doi.org/10.1002/(SICI)1097-4571(199009)41:6%3C391::AID-ASI1%3E3.0.CO;2-9), [Blei et al. (2003)](https://www.jmlr.org/papers/volume3/blei03a/blei03a.pdf), **[Assignment 3](https://contextlab.github.io/llm-course/assignments/assignment-3/) Released** |
| Thu Jan 28 (X-hour) | -- | Problem Set 1 Presentations | -- | |
| Fri Jan 29 | Lecture 11 | Word Embeddings (Word2Vec, GloVe, FastText) | [HTML](https://contextlab.github.io/llm-course/slides/week4/lecture11.html), [PDF](https://contextlab.github.io/llm-course/slides/week4/lecture11.pdf) | [Mikolov et al. (2013)](https://arxiv.org/abs/1301.3781), [Pennington et al. (2014)](https://aclanthology.org/D14-1162/), [Bojanowski et al. (2017)](https://aclanthology.org/Q17-1010/) |

\needspace{3in}
### Week 5: Contextual Embeddings & Semantic Representation (February 1--5)

| Day | Lecture | Topics | Slides | Materials |
|-----|---------|--------|--------|-----------|
| Mon Feb 1 | Lecture 12 | Contextual Embeddings | [HTML](https://contextlab.github.io/llm-course/slides/week4/lecture12.html), [PDF](https://contextlab.github.io/llm-course/slides/week4/lecture12.pdf) | [Vaswani et al. (2017)](https://arxiv.org/abs/1706.03762), [Cer et al. (2018)](https://arxiv.org/abs/1803.11175), [Peters et al. (2018)](https://aclanthology.org/N18-1202/), [Devlin et al. (2019)](https://aclanthology.org/N19-1423/), **[Assignment 2](https://contextlab.github.io/llm-course/assignments/assignment-2/) Due (Feb 1, 11:59 PM EST)** |
| Wed Feb 3 | Lecture 13 | Dimensionality Reduction | [HTML](https://contextlab.github.io/llm-course/slides/week4/lecture13.html), [PDF](https://contextlab.github.io/llm-course/slides/week4/lecture13.pdf) | [van der Maaten & Hinton (2008)](https://www.jmlr.org/papers/volume9/vandermaaten08a/vandermaaten08a.pdf), [McInnes & Healy (2018)](https://arxiv.org/abs/1802.03426) |
| Thu Feb 4 (X-hour) | -- | Problem Set 2 Presentations | -- | |
| Fri Feb 5 | Lecture 14 | Cognitive Models of Semantic Representation | [HTML](https://contextlab.github.io/llm-course/slides/week4/lecture14.html), [PDF](https://contextlab.github.io/llm-course/slides/week4/lecture14.pdf) | [Mitchell et al. (2008)](https://www.science.org/doi/10.1126/science.1152876), [Huth et al. (2016)](https://doi.org/10.1038/nature17637), [Bender et al. (2021)](https://dl.acm.org/doi/10.1145/3442188.3445922), **[Assignment 4](https://contextlab.github.io/llm-course/assignments/assignment-4/) Released** |

\needspace{3in}
### Week 6: Transformer Architecture (February 8--12)

| Day | Lecture | Topics | Slides | Materials |
|-----|---------|--------|--------|-----------|
| Mon Feb 8 | Lecture 15 | Transformer Architecture | [HTML](https://contextlab.github.io/llm-course/slides/week5/lecture15.html), [PDF](https://contextlab.github.io/llm-course/slides/week5/lecture15.pdf) | [The Animated Transformer](https://prvnsmpth.github.io/animated-transformer/), **[Assignment 5](https://contextlab.github.io/llm-course/assignments/assignment-5/) Released** |
| Wed Feb 10 | Lecture 16 | Training Transformers | [HTML](https://contextlab.github.io/llm-course/slides/week5/lecture16.html), [PDF](https://contextlab.github.io/llm-course/slides/week5/lecture16.pdf) | [Loshchilov & Hutter (2019)](https://arxiv.org/abs/1711.05101), [Kaplan et al. (2020)](https://arxiv.org/abs/2001.08361), [Hoffmann et al. (2022)](https://arxiv.org/abs/2203.15556), [Ouyang et al. (2022)](https://arxiv.org/abs/2203.02155), [Bai et al. (2022)](https://arxiv.org/abs/2212.08073), **[Assignment 3](https://contextlab.github.io/llm-course/assignments/assignment-3/) Due (Feb 10, 11:59 PM EST)** |
| Thu Feb 11 (X-hour) | -- | Problem Set 3 Presentations | -- | |
| Fri Feb 12 | Lecture 17 | Retrieval Augmented Generation (RAG) | [HTML](https://contextlab.github.io/llm-course/slides/week5/lecture17.html), [PDF](https://contextlab.github.io/llm-course/slides/week5/lecture17.pdf) | [Lewis et al. (2020)](https://arxiv.org/abs/2005.11401), [Borgeaud et al. (2022)](https://arxiv.org/abs/2112.04426) |

\needspace{3in}
### Week 7: Encoder Models (February 15--19)

| Day | Lecture | Topics | Slides | Materials |
|-----|---------|--------|--------|-----------|
| Mon Feb 15 | Lecture 18 | BERT Deep Dive | [HTML](https://contextlab.github.io/llm-course/slides/week6/lecture18.html), [PDF](https://contextlab.github.io/llm-course/slides/week6/lecture18.pdf) | [Clark et al. (2019)](https://aclanthology.org/W19-4828/), [Tenney et al. (2019)](https://aclanthology.org/P19-1452/), [Schrimpf et al. (2021)](https://doi.org/10.1073/pnas.2105646118), **[Final Project](https://contextlab.github.io/llm-course/assignments/final-project/) Released**, **[Assignment 4](https://contextlab.github.io/llm-course/assignments/assignment-4/) Due (Feb 15, 11:59 PM EST)** |
| Wed Feb 17 | Lecture 19 | BERT Variants | [HTML](https://contextlab.github.io/llm-course/slides/week6/lecture19.html), [PDF](https://contextlab.github.io/llm-course/slides/week6/lecture19.pdf) | [Liu et al. (2019)](https://arxiv.org/abs/1907.11692), [Lan et al. (2019)](https://arxiv.org/abs/1909.11942), [Sanh et al. (2019)](https://arxiv.org/abs/1910.01108), [Clark et al. (2020)](https://arxiv.org/abs/2003.10555), [Warner et al. (2024)](https://arxiv.org/abs/2412.13663), [Google (2025)](https://arxiv.org/abs/2503.02656) |
| Thu Feb 18 (X-hour) | -- | Problem Set 4 Presentations | -- | |
| Fri Feb 19 | Lecture 20 | Language, Thought, and Other Brains | [HTML](https://contextlab.github.io/llm-course/slides/week6/lecture20.html), [PDF](https://contextlab.github.io/llm-course/slides/week6/lecture20.pdf) | [Stephens et al. (2010)](https://doi.org/10.1073/pnas.1008662107), [Delétang et al. (2024)](https://arxiv.org/abs/2309.10668), [Shanahan et al. (2023)](https://doi.org/10.1038/s41586-023-06647-8), [Queloz & Beckmann (2025)](https://philarchive.org/rec/QUEWWC-2) |

\needspace{3in}
### Week 8: Diffusion Models (February 22--26)

| Day | Lecture | Topics | Slides | Materials |
|-----|---------|--------|--------|-----------|
| Mon Feb 22 | Lecture 21 | Diffusion Models for Text | [HTML](https://contextlab.github.io/llm-course/slides/week7/lecture21.html), [PDF](https://contextlab.github.io/llm-course/slides/week7/lecture21.pdf) | [Sohl-Dickstein et al. (2015)](https://arxiv.org/abs/1503.03585), [Ho et al. (2020)](https://arxiv.org/abs/2006.11239), [Austin et al. (2021)](https://arxiv.org/abs/2107.03006), [Sahoo et al. (2024)](https://arxiv.org/abs/2406.07524), [Nie et al. (2025)](https://arxiv.org/abs/2502.09992), **[Assignment 5](https://contextlab.github.io/llm-course/assignments/assignment-5/) Due (Feb 22, 11:59 PM EST)** |
| Wed Feb 24 | Lecture 22 | Image Diffusion and Multimodal Generation | [HTML](https://contextlab.github.io/llm-course/slides/week7/lecture22.html), [PDF](https://contextlab.github.io/llm-course/slides/week7/lecture22.pdf) | [Ronneberger et al. (2015)](https://arxiv.org/abs/1505.04597), [Radford et al. (2021)](https://arxiv.org/abs/2103.00020), [Ho & Salimans (2022)](https://arxiv.org/abs/2207.12598), [Rombach et al. (2022)](https://arxiv.org/abs/2112.10752), [Peebles & Xie (2023)](https://arxiv.org/abs/2212.09748) |
| Thu Feb 25 (X-hour) | -- | Problem Set 5 Presentations | -- | |
| Fri Feb 26 | Lecture 23 | Diffusion for Video, Audio, and Ethics | [HTML](https://contextlab.github.io/llm-course/slides/week7/lecture23.html), [PDF](https://contextlab.github.io/llm-course/slides/week7/lecture23.pdf) | [Liu et al. (2023)](https://arxiv.org/abs/2308.05734), [Yang et al. (2024)](https://arxiv.org/abs/2408.06072), [OpenAI (2024)](https://openai.com/research/video-generation-models-as-world-simulators) |

\needspace{3in}
### Week 9: The Frontier (March 1--5)

| Day | Lecture | Topics | Slides | Materials |
|-----|---------|--------|--------|-----------|
| Mon Mar 1 | Lecture 24 | The Thinking Revolution | [HTML](https://contextlab.github.io/llm-course/slides/week9/lecture24.html), [PDF](https://contextlab.github.io/llm-course/slides/week9/lecture24.pdf) | [Wei et al. (2022)](https://arxiv.org/abs/2201.11903), [Merrill & Sabharwal (2024)](https://arxiv.org/abs/2310.07923), [Snell et al. (2024)](https://arxiv.org/abs/2408.03314), [DeepSeek-AI (2025)](https://arxiv.org/abs/2501.12948), [Muennighoff et al. (2025)](https://arxiv.org/abs/2501.19393), [Shazeer et al. (2017)](https://arxiv.org/abs/1701.06538) |
| Wed Mar 3 | Lecture 25 | Agents, Tools, and the Agentic Era | [HTML](https://contextlab.github.io/llm-course/slides/week9/lecture25.html), [PDF](https://contextlab.github.io/llm-course/slides/week9/lecture25.pdf) | [Yao et al. (2023)](https://arxiv.org/abs/2210.03629), [Jimenez et al. (2024)](https://arxiv.org/abs/2310.06770), [Anthropic (2025)](https://www.anthropic.com/research/measuring-agent-autonomy), [IAISR (2026)](https://internationalaisafetyreport.org/publication/international-ai-safety-report-2026), [Companion Notebook](https://colab.research.google.com/github/ContextLab/llm-course/blob/main/slides/week9/agents_demo.ipynb) |
| Fri Mar 5 | Lecture 26 | The Reckoning | [HTML](https://contextlab.github.io/llm-course/slides/week9/lecture26.html), [PDF](https://contextlab.github.io/llm-course/slides/week9/lecture26.pdf) | [Greenblatt et al. (2024)](https://arxiv.org/abs/2412.14093), [Ameisen et al. (2025)](https://transformer-circuits.pub/2025/attribution-graphs/methods.html), [Denison et al. (2024)](https://www.anthropic.com/research/reward-tampering), [Bengio, Hinton et al. (2024)](https://www.science.org/doi/10.1126/science.adn0117), [Grace et al. (2024)](https://arxiv.org/abs/2401.02843) |

\needspace{2in}
### Week 10: Final Project Presentations (March 8)

| Day | Lecture | Topics | Slides | Materials |
|-----|---------|--------|--------|-----------|
| Mon Mar 8 | Lecture 27 | Final Project Presentations & Wrap-up | [HTML](https://contextlab.github.io/llm-course/slides/week10/lecture27.html), [PDF](https://contextlab.github.io/llm-course/slides/week10/lecture27.pdf) | Last day of classes, **[Final Project](https://contextlab.github.io/llm-course/assignments/final-project/) Due (Mar 8, 11:59 PM EST)** |

### Final Exam Period (March 12--16)

No additional submissions required. Final project materials were due March 8.