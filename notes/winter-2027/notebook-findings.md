# Possible errors in the original tutorials (for Jeremy; nothing here was changed)

Found while converting the notebooks to marimo. Jeremy asked for compatibility fixes only (2026-12-22).

## classification
- Part 7: "10.8%" variance is of a 50-dimension reduction; of the full data it is 1.5%.
- Error analysis: the "pushing toward WRONG class" list includes words that favor the right class; negatives print "+-0.024".
- "Plateaus around 1478" is a fixed position, not computed. The "90% baseline" line is not a baseline (guessing gives 25%); bars start at 0.85.
- Exercise 2 asks about high counts, but every count shown is 1.
- Cross-validation leaves out Part 2's `sublinear_tf`. The network has no random seed.

## embeddings
- The analogies "should give" queen, stick and school; none appear.
- Part 6 promises LDA but compares only LSA and Word2Vec. "hospital" is missing from the cluster plot (not in the top 1,000 words).
- Word2Vec also trains on the test documents. LDA topics vary with the number of processor cores.
- Gensim prints about 10 harmless red "Exception ignored" lines.

## dimred
- Windows, politics and religion all get the short label "misc".
- "Pre-computed clusters": BERTopic clusters again (27-28 topics against 24 clusters), differently each run.
- "Subset of documents": all 6,902 are used. t-SNE is a learning objective but is never applied. MDS (Exercise 2) is very slow on the full data.

## bert
- Head 8-10 is labeled coreference; Clark et al. (2019) and Lecture 18 say direct objects (5-4 is coreference). No support found for the other head labels.
- "BERT learned facts": it answers "90" (freezing point) and "earth" (largest planet).

## bert_variants
- The summary table loses its ELECTRA row because of a literal `\n`.
- The summary credits ALBERT with speed, but it ran no faster than BERT (14.0 s against 13.5 s).
- "[CLS] works for BERT": cat/stock (0.85) scores above stock/finance (0.83). RoBERTa mean pooling gives 0.95 or more for every pair.
- The ELECTRA bar chart merges the two "the" tokens.

## encoder_applications
- "SAGED (Stereotype and Gender Encoding Discovery)": the real SAGED (arXiv 2409.11149) is a different method, and the code doesn't use it.
- `dbmdz/bert-base-turkish-cased` is neither multilingual nor an NER model.
- The "she" bars are nearly invisible on the raw-ratio plot.

## gpt_from_scratch
- "Very high (5.0)" temperature still has top-k 40 and top-p 0.9 switched on, so its text looks tame.

## diffusion
- Part 2: "noise to moons" ends as a blob. Learning rate 3e-3, 6,000 steps and batch 1,024 give moons (19 s).
- Part 3: images are grainy; `variance_type="fixed_small"` clears them.
- Part 4: "w = 1.0: Ignores prompt" is wrong by the notebook's own formula; that is w = 0.
- Repaired, not a content change: the equations had lost characters in the original file (`$$` had become `6715`, `\b` was gone).
- Stable Diffusion 2.1 is no longer available from Stability AI's page; the notebook loads the same model from `sd2-community`.

## video_audio_diffusion
- The CLAP link (arXiv 2301.12503) opens the AudioLDM paper; Lecture 23 uses 2211.06687.
- Says AudioLDM 2 uses CLAP; Lecture 23 says CLAP and Flan-T5.

## Assignment instructions
- Assignment 2: the rubric headings add up to 115 points (40+45+10+5+15), but the rubric says 100. The assignment's parts add up to 100 (40+25+20+10+5).
- Assignment 5: two different weightings, Deliverables (40/20/15/15/10) and Evaluation Criteria (30/25/25/10/10).
- Assignment 3 says FastText handles unknown words; gensim's download probably can't (not tested).

## moe_efficiency
- Part 4: "MoE reaches lower loss" did not hold: dense 1.29-1.30, MoE 1.30-1.35 (4 seeds).
- Part 2: no collapse is shown, because the router starts balanced. "Attention we used here": there is none.

## thinking
- Part 4: the chance line is 1/101; it should be 1/41.
- Part 5: "more thinking = better" is not supported; one run gave 27/41/7/49/4% for 0/1/3/5/10 steps.
- Part 6: the pattern needs `<think>`, which is in the prompt, so it reports "no final answer". "Wait" gave 50 to 57% on AIME24; 27% is s1 against o1-preview.
- Part 2: thinking that is cut off counts as length 0. Objective 3 has no section. Claude's `budget_tokens` is deprecated.

## agents
- Part 3 says "same tools", but the code agent lacks Wikipedia. The Wikipedia test returns React the software.
- OSWorld 72.0% here, 72.5% in the slides. Google's deep research launched in December 2024. smolagents is over 1,000 lines. HuggingFaceEmbeddings prints deprecation warnings.
