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

## Lecture 4 (verified)
- ELIZA and PARRY talked on 18 September 1972 (RFC 439), not 1973.
- The "even number of a's and b's" grammar cannot make "abab".
- The Colab link is reversed (text and address); the office-hours link lacks https://; typo "This is uses".
- ELIZA's "~200 patterns": this version has 60 patterns and 225 responses.
- Two sample PARRY lines ("I don't want to talk about that", "Are you one of THEM?") are not in the demo.
- Demo links: ?bot=parry&tab=breakdown&say=...

## Lecture 6 (all verified against the real tokenizers, Python and JS)
- BPE example: the counts shown make w+e (6) the first merge. Use counts low 5, lower 2, newest 6, widest 3. Then: e+s 9 (tied with s+t); es+t 9; l+o 7 (tied with o+w); lo+w 7; then _+low, _+n, _n+e, _ne+w, _new+est 6 each; _+w, _w+i, _wi+d, _wid+est 3 each; _low+e 2; _lowe+r 2. The slide's three iterations become es (9), est (9), lo (7). Ties go to the pair seen first.
- "supercalifragilisticexpialidocious", GPT-2: super, cal, if, rag, il, ist, ice, xp, ial, id, ocious (11).
- "unhappiness": BERT un, ##ha, ##pp, ##iness; GPT-2 un, h, appiness; T5 _un, h, app, iness.
- BERT "playing" is one token, not play + ##ing.
- T5 for the "I'm learning about tokenization!" sentence: _I, ', m, _learning, _about, _token, ization, !
- T5 "这是中文": _ plus one unknown token (IDs 3, 2).
- "antidisestablishmentarianism": GPT-2 5, BERT 8, T5 9 tokens, not 10+.
- GPT-2 has neither <s> nor </s>; T5 has </s> but not <s>.
- OOV code slide prints ['<UNK>', 'the', 'cat', '<UNK>'] because "hello!" keeps its "!".
- Subword examples are idealized; say so. "running" and "cats" are single tokens in all three. "preprocessing": pre, processing (GPT-2); prep, ##ro, ##ces, ##sing (BERT); _pre, process, ing (T5). "antiestablishment": ant, iest, ablishment / anti, ##est, ##ab, ##lish, ##ment / _anti, est, abl, ish, ment.
- Demo links: #compare #cost #bpe #vocabulary ?text=

## Lecture 8 (verified)
- Line 482, "neural models handle sarcasm better": not supported (DistilBERT 1 of 6, Naive Bayes 2, word lists 0). Use: "Use word order and context, so they often handle negation better; sarcasm is still hard."

## Lecture 13 (verified on the demo's data)
- "UMAP preserves both local AND global structure": its distance order (0.30) is no better than t-SNE (0.32) or PCA (0.30) in 2D. Soften.
- t-SNE "neighbors stay neighbors": 46% do. t-SNE "O(N^2)": Barnes-Hut is O(N log N). "Non-deterministic": only with a random start and no fixed seed. PCA "preserves global structure": only partly.
- Demo links: ?method=tsne&dims=2 ; ?data=noise&method=tsne&dims=2&perplexity=2 ; ?data=balls&method=tsne&dims=2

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
- "prosperity" 92% and "suffering" 20% add up to more than 100%.
- Feed-forward: "Everything so far has used linear operations" is wrong; softmax is not linear.
- Q and K-transpose are given with C, but dividing by the square root of H implies per-head T x H.
- Typos: "Sotfmax", "compatable", and a <div> that should be </div> in the first Q/K/V "Dimensions" box.
- Attention demo ("Attention, up close") has five parts; link it here.
- The transformer demo has step links: #embeddings #attention #heads #feedforward #blocks #prediction #break

## Lecture 17 (checker's findings; items marked ? are from memory, verify)
- "Keep it local!" recommends Pinecone, a cloud service. FLAN-T5-large does not require a GPU. "State-of-the-art" for BGE-small is dated.
- The code passes no source labels, so the model cannot cite them.
- ? MiniLM in sentence-transformers cuts input at 256 tokens, but slides advise chunks of 256 to 512. ? `text2text-generation` may be gone in transformers v5.
- Links: demos/rag, demos/semantic-search (vector databases, hybrid search).

## Lectures 18, 19, 21 (verified with 16-bit BERT base)
Keep the running example "The robot [MASK] pancakes" -> "flipped" (animations use it) but label it an illustration: real BERT ranks "flipped" 73rd (0.10%); "made" is first (30%).
- "The trophy ... too big/small": BERT base says "trophy" for both (33%, 36%). So "never has to guess" is wrong. The animal/street pair works (street 16%, animal 57%): use it.
- "She [MASK] the exam": finished 13.9%, took 9.3, passed 9.0, failed 6.8.
- Teachers pair: "struggling" gives students 48%; "generous" gives parents 49%, teachers 18%.
- Delivery workers: "boxes" is first for both "large" (9%) and "small" (11%), never lockers.
- Line 255: "verb -> object" for head 8-10 is backwards: objects attend to their verbs (Clark et al.). Line 256 (head 7-6) may be reversed too: check the paper.
- "The [MASK] barked at the mailman": man 14.7, dog 14.2 (no answer on the slide).
- Correct as shown: barked -> dog (40%), France -> Paris (42%), nurse -> she (85%), doctor -> he (51%, she 32%). L19 and L21 state no BERT predictions.
- slides/week6/animations/gifs/bertpredictionhead.gif shows "will" at 92% (really 32%); not used in L18-20. Check L15 for the same numbers.
- Demo links: #sides, #swap, #jobs (18), #models (19), #steps (21).

## Demo status notes
- analogies: committed. Jeremy approved publishing the Word2Vec vectors (2026-12-21).
- transformer: committed with the published 8-bit GPT-2. Jeremy approved a more accurate file hosted on Hugging Face (2026-12-21); being built.
- topic-modeling: built, checked, QC done, committed. Lecture 10: link from the LSA similar-words slide and the LDA slide. BERTopic topic count can differ a little by browser; rehearse on the class machine.
- tokenization: built, checked, QC done, committed. When the Lecture 6 word counts are corrected, remove the preset "The lecture's word list" (demos/tokenization/js/examples.js): it holds the old counts and the first preset holds the new ones.
- pos-tagging: built, checked, QC done, committed. Lecture 8 can link to `?text=...&view=structure`. Its 30 MB model is one person's Hugging Face repository (MIT, revision pinned); a lab-owned copy would be safer: Jeremy's call.
- bert-mlm: built, checked, QC done, committed.
- chatbot-evolution, attention, semantic-search, rag: built, checked, QC done. Messages about suicide or self-harm go to no bot (chatbot-evolution, eliza); the page points to 988 and findahelpline.com (demos/shared/js/crisis.js).
- semantic-search: editing topic-modeling data fails its test until labels are rechecked. rag: LaMini-Flan-T5 is CC BY-NC 4.0 (noncommercial).
