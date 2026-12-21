# Slide fixes to make when demo links are added

Found by the demo agents. Verify each against the finished demo before editing.

## Lecture 2 (sample dialogue; replies this ELIZA really gives, typed in order)
| User line | Reply |
|-|-|
| I am feeling sad today | I am sorry to hear that you are sad. |
| My mother doesn't understand me | Tell me more about your family. |
| She always criticizes everything I do | Can you think of a specific example? |
| Yes, and my father too | You seem to be quite positive. |
| I don't know | Don't you really know? |

Breakdown box: "What is 2 + 2?" gives "Why do you ask?" (as on the slide). "I want to know if you're intelligent" gives "Do you think its likely that me are intelligent?"; "You're intelligent" gives "What makes you think I am intelligent?".

## Lecture 3
- Memory: "I have been thinking a lot about my family" is NOT saved ("family" matches first). Use: "My roommate never sleeps" gives "Your roommate never sleeps?", then "Blah blah" gives "Your roommate never sleeps." from memory.
- "I don't remember why I said that": 3rd reply is "Do you wish to be able to remember why you said that?" (slide has "I").
- "I suppose it wasn't that long ago": 3rd reply is "Do you say you suppose it wasn't that long ago for some special reason?" (slide has "I").
- Assignment 1 README sample dialogue: "I am feeling sad." never gives "Why do you feel sad?"; "I have to go now." does not end the chat (quit words: bye, goodbye, quit). README also lists "no memory" as an ELIZA trait, which conflicts with Lecture 3.

## Lecture 6 (reported by the tokenization builder; checker verifying)
- BPE example: first merge is w+e (6), not e+s (5). Counts low 5, lower 2, newest 6, widest 3 make e+s first (9).
- BERT "unhappiness" is un, ##ha, ##pp, ##iness. T5 cannot write the Chinese example (unknown token).
- GPT-2 splits "supercalifragilistic..." as ...ist, ice, xp... "antidisestablishmentarianism" is 5-9 tokens, not 10+. GPT-2 has no <s>.

## Lecture 11
Checked against the full original Google News vectors:
- Bias scores with the slide's own formula, sim(man) - sim(woman): programmer +0.036, nurse -0.187 (slide: +0.091, -0.109).
- "Bigger - Big + Small" gives "larger" (0.740; smaller 0.733). Use "Colder - Cold + Hot = Hotter" (0.74).
- "Paris - France + Italy" gives "Milan" (0.722; Rome 0.703). Use "Paris - France + Japan = Tokyo" (0.81).
- "Man : Doctor :: Woman" gives "gynecologist", nurse second (0.648). "he : doctor :: she" gives nurse (0.659). Homemaker example is right (0.563).
- Python slide: "3B words" should be about 100B words, 3M vocabulary. Nearest to "computer": computers 0.80, laptop 0.66, laptop_computer 0.66.

## Lecture 15
- "Making a prediction": 92% and 20% cannot both hold, since probabilities sum to 100%.
- "the robots will bring" token IDs [3206, 2736, 3657, 400] are made up; GPT-2 really gives [1169, 14193, 481, 2222].
- The transformer demo has step links: #embeddings #attention #heads #feedforward #blocks #prediction #break

## Lectures 18, 19, 21 (reported by the BERT builder; checker verifying)
- L18: real BERT ranks "flipped" about 131st for "The robot [MASK] pancakes" ("made" is first). It answers "trophy" for both "too big" and "too small".
- Demo links: #sides, #swap, #jobs (18), #models (19), #steps (21).

## Demo status notes
- analogies: built, checked, QC done. NOT committed: waiting for Jeremy on whether word2vec.i8 (30,000 Google News vectors, 8-bit) may be republished; its license could not be confirmed. GloVe is PDDL (public domain) per the gensim-data catalog.
- transformer: built, checked, QC done, committed. The published 8-bit GPT-2 is coarse (final probabilities off by up to 18 points on presets; about 3 in 10 step-6 squares differ); the page says so. A better 8-bit file (one scale per row, about 126 MB, 96% step-6 agreement in simulation) would have to be made and hosted by us: Jeremy's call.
- topic-modeling: built, checked, QC done, committed. Lecture 10: link from the LSA similar-words slide and the LDA slide. BERTopic topic count can differ a little by browser; rehearse on the class machine.
