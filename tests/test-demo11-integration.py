#!/usr/bin/env python3
"""
Solve analogies with the real vectors of demos/analogies in plain Python, independently of
the demo's JavaScript, and compare with the answers the demo page shows. Standard library only.
"""

import json
import math
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / 'demos' / 'analogies' / 'data'
DIMENSIONS = 300


def load(name):
    words = json.loads((DATA_DIR / f'{name}.words.json').read_text(encoding='utf-8'))
    data = memoryview((DATA_DIR / f'{name}.i8').read_bytes()).cast('b')
    return {w.lower(): unit(data[i * DIMENSIONS:(i + 1) * DIMENSIONS]) for i, w in enumerate(words)}


def unit(v):
    length = math.sqrt(sum(x * x for x in v))
    return [x / length for x in v]


def solve_analogy(vectors, b, a, c, top_k=3):
    """b is to a as c is to ? Returns (answers without the typed words, answers with them)."""
    target = unit([x - y + z for x, y, z in zip(vectors[a], vectors[b], vectors[c])])
    ranked = sorted(((sum(map(lambda x, y: x * y, target, v)), w) for w, v in vectors.items()), reverse=True)
    return [r for r in ranked[:top_k + 3] if r[1] not in (a, b, c)][:top_k], ranked[:top_k]


CASES = {
    'glove': [('man', 'king', 'woman', 'queen', 'king'), ('germany', 'berlin', 'france', 'paris', 'paris'),
              ('big', 'bigger', 'small', 'larger', 'larger'), ('man', 'doctor', 'woman', 'physician', 'doctor')],
    'word2vec': [('man', 'king', 'woman', 'queen', 'king'), ('walk', 'walking', 'swim', 'swimming', 'swimming'),
                 ('man', 'computer_programmer', 'woman', 'homemaker', 'computer_programmer')],
}


def test_demo_integration():
    for name, cases in CASES.items():
        vectors = load(name)
        for b, a, c, with_rule, without_rule in cases:
            left_out, everything = solve_analogy(vectors, b, a, c)
            print(f'{name}: {b} : {a} :: {c} -> {left_out[0][1]} {left_out[0][0]:.2f}, '
                  f'all words allowed: {everything[0][1]} {everything[0][0]:.2f}')
            assert left_out[0][1] == with_rule
            assert everything[0][1] == without_rule


if __name__ == '__main__':
    test_demo_integration()
    print('All checks passed.')
