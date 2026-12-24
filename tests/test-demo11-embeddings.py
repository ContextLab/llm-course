#!/usr/bin/env python3
"""
Check the format of the word vector files used by demos/analogies
(built by demos/analogies/data/build_vectors.py). Standard library only.
"""

import json
import sys
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / 'demos' / 'analogies' / 'data'
DIMENSIONS = 300
EXPECTED = ['king', 'queen', 'man', 'woman', 'paris', 'france', 'germany', 'berlin',
            'good', 'better', 'bad', 'worse', 'walking', 'walked', 'swimming', 'swam']


def test_embeddings(name='glove'):
    words = json.loads((DATA_DIR / f'{name}.words.json').read_text(encoding='utf-8'))
    data = (DATA_DIR / f'{name}.i8').read_bytes()
    keys = [w.lower() for w in words]
    print(f'{name}: {len(words):,} words, {len(data):,} bytes')
    assert len(words) > 30_000
    assert len(data) == len(words) * DIMENSIONS, 'vector file does not match the word list'
    assert len(set(keys)) == len(keys), 'a word appears twice'
    missing = [w for w in EXPECTED if w not in set(keys)]
    assert not missing, f'missing words: {missing}'
    for i in range(0, len(words), 500):
        row = memoryview(data)[i * DIMENSIONS:(i + 1) * DIMENSIONS].cast('b')
        assert max(abs(x) for x in row) == 127, f'row {i} ({words[i]}) is not scaled to 127'


if __name__ == '__main__':
    for vectors in ('glove', 'word2vec'):
        test_embeddings(vectors)
    print('All checks passed.')
    sys.exit(0)
