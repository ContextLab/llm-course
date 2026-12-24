#!/usr/bin/env python3
"""
Build the vector files that the word analogy demo loads.

    python3 build_vectors.py glove.6B.300d.txt word2vec-google-news-300.gz questions-words.txt

Sources
  glove.6B.300d.txt            https://nlp.stanford.edu/projects/glove/ (Wikipedia 2014 + Gigaword 5)
  word2vec-google-news-300.gz  https://code.google.com/archive/p/word2vec/ (Google News)
  questions-words.txt          the analogy test set distributed with word2vec

Both vector files list words from most to least common, so only the start of each is read.
We keep the 30,000 most common words plus every word needed by the analogy test set.

For each set of vectors this writes
  <name>.words.json   the words, in frequency order
  <name>.i8           one row of 300 signed bytes per word
and pairs.json, the word pairs of the test set by category.

Only the direction of a vector matters for cosine similarity, so each vector is scaled so
that its largest number becomes 127 and is then rounded. Accuracy on the test set is
the same as with the original 32-bit numbers (to within 0.1 percentage points).
"""
import gzip
import hashlib
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
NUM_WORDS = 30_000
SCAN = 100_000  # rarest rank considered for words the test set needs
EXTRA = {'computer_programmer', 'homemaker', 'programmer', 'nurse', 'receptionist', 'librarian',
         'carpenter', 'mechanic', 'electrician', 'surgeon', 'dartmouth', 'smartphone', 'kitten', 'python',
         'gynecologist'}  # the original Word2Vec answer to man : doctor :: woman

# Slurs and crude words are left out so they cannot appear in results shown in class (SHA-256 of the word).
LEFT_OUT = set(json.loads((HERE / 'left-out.json').read_text()))

# Google News vectors keep capitals: "Turkey" and "turkey" are different entries. We use the
# lowercase entry when it is itself common, otherwise the most common spelling ("Paris").
LOWERCASE_RANK = 20_000
KEEP_CAPITAL = {'turkey'}


def left_out(word):
    return hashlib.sha256(word.encode()).hexdigest() in LEFT_OUT


def read_pairs(path):
    pairs, category = {}, None
    for line in open(path, encoding='utf-8'):
        t = line.lower().split()
        if t[0] == ':':
            category = t[1]
            pairs[category] = []
        else:
            for pair in ([t[0], t[1]], [t[2], t[3]]):
                if pair not in pairs[category]:
                    pairs[category].append(pair)
    return pairs


def read_glove(path):
    with open(path, encoding='utf-8') as f:
        for rank, line in enumerate(f):
            if rank >= SCAN:
                return
            word, _, rest = line.rstrip('\n').partition(' ')
            yield word, np.array(rest.split(), dtype=np.float32)


def read_word2vec(path):
    rows = []
    with gzip.open(path, 'rb') as gz:
        import io
        f = io.BufferedReader(gz, 1 << 22)
        _, dims = map(int, f.readline().split())
        for _ in range(SCAN):
            word = b''
            while (c := f.read(1)) != b' ':
                word += c
            rows.append((word.strip().decode('utf-8', 'replace'), np.frombuffer(f.read(4 * dims), '<f4')))
    first, lowercase = {}, {}
    for rank, (word, _) in enumerate(rows):
        key = word.lower()
        first.setdefault(key, rank)
        if word == key and rank < LOWERCASE_RANK and key not in KEEP_CAPITAL:
            lowercase[key] = rank
    chosen = {lowercase.get(key, rank) for key, rank in first.items()}
    for rank, row in enumerate(rows):
        if rank in chosen:
            yield row


def build(name, entries, needed):
    words, vectors = [], []
    for word, vector in entries:
        key = word.lower()
        if not (key.isalpha() or key in EXTRA) or left_out(key):
            continue
        if len(key) == 1 and key not in 'ai':
            continue
        if len(words) >= NUM_WORDS and key not in needed and key not in EXTRA:
            continue
        words.append(word)
        vectors.append(vector)
    v = np.array(vectors)
    v = np.round(v / np.abs(v).max(axis=1, keepdims=True) * 127).astype(np.int8)
    v.tofile(HERE / f'{name}.i8')
    (HERE / f'{name}.words.json').write_text(json.dumps(words, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(name, v.shape, f'{v.nbytes / 1e6:.1f} MB')


if __name__ == '__main__':
    glove_path, word2vec_path, questions_path = sys.argv[1:4]
    pairs = read_pairs(questions_path)
    needed = {w for p in pairs.values() for pair in p for w in pair}
    build('glove', read_glove(glove_path), needed)
    build('word2vec', read_word2vec(word2vec_path), needed)
    (HERE / 'pairs.json').write_text(json.dumps(pairs, separators=(',', ':')))
