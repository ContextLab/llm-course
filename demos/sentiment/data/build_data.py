#!/usr/bin/env python3
"""
Build the word lists, the Naive Bayes counts and the held-out reviews used by the sentiment demo.

    python3 build_data.py <folder with the source files below>

Sources
  vader_lexicon.txt, emoji_utf8_lexicon.txt   https://github.com/cjhutto/vaderSentiment (MIT license)
  AFINN-en-165.txt                            https://github.com/fnielsen/afinn (Apache 2.0 license)
  imdb-reviews.json (in this folder)          5,000 reviews from the Large Movie Review Dataset,
                                              https://ai.stanford.edu/~amaas/data/sentiment/ (Maas et al., 2011)

Writes
  vader.json         {"words": {word: mean rating from -4 to 4}, "emoji": {emoji: description}}
  afinn.json         {word or phrase: rating from -5 to 5}
  naive-bayes.json   for each word, how many positive and negative training reviews contain it
  test-reviews.json  400 reviews (200 of each label) that Naive Bayes never sees
"""
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).parent
HELD_OUT_PER_LABEL = 200
# Reviews with slurs, crude remarks about people's bodies or praise for an assault scene are not shown to a class. Each one trades places with the
# next suitable review of the same label. They were picked by reading the text, without looking at any method's answer.
NOT_SHOWN = ("I don't know why some guys from US, Georgia", "I am a VERY big Jim Carrey fan.", "you must be a retard to enjoy it",
             "series starring Sylvia Kristel", "LAST HOUSE ON THE LEFT-like film")
MIN_REVIEWS = 3  # words in fewer training reviews say little and make the file bigger


def clean(text):
    return re.sub(r"\s+", " ", re.sub(r"<br\s*/?>", " ", text)).strip()


def words(text):
    """Keep in step with tokenize() in js/naive-bayes.js."""
    return re.findall(r"[^\W_]+(?:'[^\W_]+)*", text.lower().replace("\u2019", "'"))


def write(name, data):
    path = HERE / name
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{name}: {path.stat().st_size / 1000:.0f} kB")


def pairs(path):
    lines = path.read_text(encoding="utf-8").split("\n")
    return [line.strip().split("\t")[:2] for line in lines if line.strip()]


def main(source):
    write("vader.json", {
        "words": {word: float(score) for word, score in pairs(source / "vader_lexicon.txt")},
        "emoji": dict(pairs(source / "emoji_utf8_lexicon.txt")),
    })
    write("afinn.json", {word: int(score) for word, score in pairs(source / "AFINN-en-165.txt")})

    reviews = {}
    for review in json.loads((HERE / "imdb-reviews.json").read_text(encoding="utf-8")):
        reviews[clean(review["text"])] = review["sentiment"]  # a dictionary drops the few repeats
    by_label = {label: sorted(t for t, l in reviews.items() if l == label) for label in ("positive", "negative")}
    random.seed(51)
    test = []
    for label, texts in by_label.items():
        random.shuffle(texts)
        test += [{"text": t, "label": label} for t in texts[:HELD_OUT_PER_LABEL]]
        del texts[:HELD_OUT_PER_LABEL]
    random.shuffle(test)
    for i, review in enumerate(test):
        others = by_label[review["label"]]
        while any(phrase in test[i]["text"] for phrase in NOT_SHOWN):
            others.append(test[i]["text"])
            test[i] = {"text": others.pop(0), "label": review["label"]}
    write("test-reviews.json", test)

    counts = {label: Counter(w for t in texts for w in set(words(t))) for label, texts in by_label.items()}
    pos, neg = counts["positive"], counts["negative"]
    vocabulary = sorted(w for w in set(pos) | set(neg) if pos[w] + neg[w] >= MIN_REVIEWS)
    write("naive-bayes.json", {
        "reviews": [len(by_label["positive"]), len(by_label["negative"])],
        "words": {w: [pos[w], neg[w]] for w in vocabulary},
    })
    print(f"trained on {sum(map(len, by_label.values()))} reviews, {len(vocabulary)} words")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
