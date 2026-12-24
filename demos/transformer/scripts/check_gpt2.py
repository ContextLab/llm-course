#!/usr/bin/env python3
"""
Compare the file made by build_gpt2.py with full-precision GPT-2, computed here from the original
weights in 64-bit floats without any deep learning library, and write the reference values that
tests/test-transformer.mjs uses.

    uv run --with onnxruntime --with numpy --with safetensors --with 'tokenizers<1' \\
        check_gpt2.py MODEL_FOLDER --weights FOLDER_WITH_ORIGINAL [--write-reference]
"""
import argparse
import json
import re
from pathlib import Path

import numpy as np
import onnxruntime as ort
from safetensors.numpy import load_file
from tokenizers import Tokenizer

ROOT = Path(__file__).resolve().parents[3]
OTHER = ['I think the dog saw the cat', 'The capital of France is', 'The Eiffel Tower is in the city of', 'Once upon a time', 'Peanut butter and', 'Happy birthday to', 'Barack Obama was the president of the United', 'To be or not to', '2 + 2 =', '1, 2, 3, 4,', 'def add(a, b):\n    return', '<p>Hello</', 'import numpy as', 'The stock market fell sharply on', 'Water boils at 100 degrees', 'The opposite of hot is', 'My favorite food is', 'According to the report, the', 'El perro está en la', 'Je ne sais', 'In 1969, the first man walked on the', '"I love you," she', 'Thank you very much for your', 'The patient was diagnosed with', 'Roses are red, violets are', 'https://www.', 'THE QUICK BROWN FOX', 'the the the the', 'Dear Sir or', 'She is a doctor and he is a', 'Yesterday I went to the beach and', 'The chemical symbol for gold is', 'We hold these truths to be', 'It was a dark and stormy', 'Lionel Messi plays', 'The movie was so boring that I', 'Breaking news: the', 'I love 🎉 pizza', 'supercalifragilistic', 'Hello', 'If it rains tomorrow, we will', 'The trophy did not fit in the suitcase because it was too']


def softmax(x):
    powers = np.exp(x - x.max(-1, keepdims=True))
    return powers / powers.sum(-1, keepdims=True)


class Exact:
    """GPT-2 small, following the original definition."""

    def __init__(self, folder):
        self.w = {k.removeprefix('transformer.'): v.astype(np.float64) for k, v in load_file(folder / 'model.safetensors').items()}

    def linear(self, x, name):
        return x @ self.w[name + '.weight'] + self.w[name + '.bias']

    def normalize(self, x, name):
        return (x - x.mean(-1, keepdims=True)) / np.sqrt(x.var(-1, keepdims=True) + 1e-5) * self.w[name + '.weight'] + self.w[name + '.bias']

    def run(self, ids):
        """Returns attention (12, 12, T, T) and next-token probabilities after each of the 13 states."""
        n = len(ids)
        x = self.w['wte.weight'][ids] + self.w['wpe.weight'][:n]
        states, attention = [x], []
        for i in range(12):
            q, k, v = (part.reshape(n, 12, 64).transpose(1, 0, 2) for part in np.split(self.linear(self.normalize(x, f'h.{i}.ln_1'), f'h.{i}.attn.c_attn'), 3, -1))
            a = softmax(np.where(np.tri(n) > 0, q @ k.transpose(0, 2, 1) / 8, -1e30))
            x = x + self.linear((a @ v).transpose(1, 0, 2).reshape(n, 768), f'h.{i}.attn.c_proj')
            y = self.linear(self.normalize(x, f'h.{i}.ln_2'), f'h.{i}.mlp.c_fc')
            x = x + self.linear(0.5 * y * (1 + np.tanh(np.sqrt(2 / np.pi) * (y + 0.044715 * y ** 3))), f'h.{i}.mlp.c_proj')
            states.append(x)
            attention.append(a)
        return np.array(attention), softmax(self.normalize(np.stack(states), 'ln_f') @ self.w['wte.weight'].T)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('model', type=Path)
    parser.add_argument('--weights', type=Path, required=True)
    parser.add_argument('--write-reference', action='store_true')
    options = parser.parse_args()

    app = (ROOT / 'demos/transformer/js/app.js').read_text()
    examples = re.findall(r"'(.+)'", re.search(r'const EXAMPLES = \[(.*?)\n\];', app, re.S)[1])
    surveyed = re.findall(r"text: '(.+?)'", (ROOT / 'demos/attention/js/sentences.js').read_text())
    texts = list(dict.fromkeys(examples + surveyed + OTHER))

    tokenizer = Tokenizer.from_file(str(options.weights / 'tokenizer.json'))
    exact = Exact(options.weights)
    session = ort.InferenceSession(options.model / 'onnx/model_quantized.onnx', providers=['CPUExecutionProvider'])
    names = [o.name for o in session.get_outputs()]
    on = {name: np.ones(1, np.float32) for name in ('use_positions', 'use_attention', 'use_feedforward')}

    rows, moved, reference = [], [], []
    for text in texts:
        ids = tokenizer.encode(text).ids
        n = len(ids)
        attention, chances = exact.run(ids)
        out = dict(zip(names, session.run(None, {'input_ids': np.array([ids]), **on})))
        measured = np.concatenate([out[f'/transformer/h.{i}/attn/Softmax_output_0'] for i in range(12)])
        final, truth = softmax(out['logits'][0, -1].astype(np.float64)), chances[12, -1]
        moved.append(0.5 * np.abs(measured - attention).sum(-1).mean(-1))
        rows.append([np.abs(final - truth).max(), 0.5 * np.abs(final - truth).sum(), final.argmax() == truth.argmax(),
                     (out['lens_tokens'][..., 0] == chances.argmax(-1)).mean(), np.abs(measured - attention).max()])
        if text in examples or text in OTHER[:3]:
            top = np.argsort(-truth)[:5]
            best = chances[:, -1].argmax(-1)
            reference.append({'text': text, 'ids': ids, 'top': [[int(i), round(float(truth[i]), 4)] for i in top],
                              'early': [[int(i), round(float(chances[s, -1, i]), 4)] for s, i in enumerate(best)],
                              'previousTokenHead': [round(float(attention[4, 11, i, i - 1]), 4) for i in range(1, n)]})
    rows, moved = np.array(rows, float), np.array(moved)
    print(f'{len(texts)} texts')
    print(f'Largest error of any next-token probability: {100 * rows[:, 0].mean():.1f} points on average, {100 * rows[:, 0].max():.1f} at worst')
    print(f'Next-token probability placed on other tokens: {100 * rows[:, 1].mean():.1f}% on average, {100 * rows[:, 1].max():.1f}% at worst')
    print(f'Same first choice: {rows[:, 2].sum():.0f} of {len(texts)}')
    print(f'Same best guess after each block (logit lens): {100 * rows[:, 3].mean():.1f}%')
    print(f'Attention placed on other tokens, per head: {100 * moved.mean():.2f}% on average; worst head, averaged over texts: {100 * moved.mean(0).max():.1f}%; worst head and text: {100 * moved.max():.1f}%')
    print(f'Largest error of any single attention weight: {100 * rows[:, 4].max():.1f} points')
    n = len(examples)
    print(f'The {n} examples on the page: probability error at worst {100 * rows[:n, 0].max():.1f} points, same first choice {rows[:n, 2].sum():.0f} of {n}, same early guesses {100 * rows[:n, 3].mean():.1f}%')
    if options.write_reference:
        (ROOT / 'tests/transformer-reference.json').write_text(json.dumps(reference, ensure_ascii=False, indent=1) + '\n')


if __name__ == '__main__':
    main()
