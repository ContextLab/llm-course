#!/usr/bin/env python3
"""
Compare the files made by build_models.py with the full models, computed here from the original weights in
64-bit floats without any deep learning library.

    uv run --with onnx --with onnxruntime --with numpy --with 'tokenizers<1' check_models.py OUTPUT_FOLDER
"""
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from build_models import MODELS, load_weights

TEXTS = ['the robots will bring', 'Monday, Tuesday, Wednesday,', 'Once upon a time, a small dragon', 'I like my coffee with cream and', 'My favorite thing about winter is', 'I love snow. I love snow. I love',
         'The dog chased the ball across the yard and brought it back to the boy.', 'Boy the ball yard it across brought the back the dog and the to chased.', 'Colorless green ideas sleep furiously.', 'She spread the warm bread with butter and socks.',
         'Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal.',
         'hot -> cold\nbig -> small\nup -> down\ncat ->', 'The capital of France is', 'Peanut butter and', '2 + 2 =', 'def add(a, b):\n    return', 'El perro está en la', 'In 1969, the first man walked on the',
         'The patient was diagnosed with', 'Roses are red, violets are', 'It was a dark and stormy', 'I love 🎉 pizza', 'Yesterday I went to the beach and', 'If it rains tomorrow, we will']


def softmax(x):
    powers = np.exp(x - x.max(-1, keepdims=True))
    return powers / powers.sum(-1, keepdims=True)


def heads(x, count):
    return x.reshape(len(x), count, 64).transpose(1, 0, 2)


def attend(q, k, v):
    hidden = np.triu(np.full((q.shape[1],) * 2, -np.inf), 1)
    return (softmax(q @ k.transpose(0, 2, 1) / 8 + hidden) @ v).transpose(1, 0, 2).reshape(q.shape[1], -1)


def smollm2(w, ids):
    scale = lambda x, name: x / np.sqrt((x ** 2).mean(-1, keepdims=True) + 1e-5) * w[name + '.weight']
    angles = np.outer(np.arange(len(ids)), 1 / 100000 ** (np.arange(0, 64, 2) / 64))

    def turn(x):
        a, b = x[..., :32], x[..., 32:]
        return np.concatenate([a * np.cos(angles) - b * np.sin(angles), b * np.cos(angles) + a * np.sin(angles)], -1)

    x = w['model.embed_tokens.weight'][ids]
    for i in range(30):
        times = lambda x, name: x @ w[f'model.layers.{i}.{name}_proj.weight'].T
        y = scale(x, f'model.layers.{i}.input_layernorm')
        k, v = (heads(times(y, f'self_attn.{name}'), 3) for name in 'kv')
        x = x + times(attend(turn(heads(times(y, 'self_attn.q'), 9)), turn(k).repeat(3, 0), v.repeat(3, 0)), 'self_attn.o')
        y = scale(x, f'model.layers.{i}.post_attention_layernorm')
        gate = times(y, 'mlp.gate')
        x = x + times(gate / (1 + np.exp(-gate)) * times(y, 'mlp.up'), 'mlp.down')
    return scale(x, 'model.norm') @ w['model.embed_tokens.weight'].T


def gpt2(w, ids):
    linear = lambda x, name: x @ w[name + '.weight'] + w[name + '.bias']
    normalize = lambda x, name: (x - x.mean(-1, keepdims=True)) / np.sqrt(x.var(-1, keepdims=True) + 1e-5) * w[name + '.weight'] + w[name + '.bias']
    gelu = lambda x: x / 2 * (1 + np.tanh(np.sqrt(2 / np.pi) * (x + 0.044715 * x ** 3)))
    x = w['wte.weight'][ids] + w['wpe.weight'][:len(ids)]
    for i in range(12):
        parts = np.split(linear(normalize(x, f'h.{i}.ln_1'), f'h.{i}.attn.c_attn'), 3, -1)
        x = x + linear(attend(*(heads(p, 12) for p in parts)), f'h.{i}.attn.c_proj')
        x = x + linear(gelu(linear(normalize(x, f'h.{i}.ln_2'), f'h.{i}.mlp.c_fc')), f'h.{i}.mlp.c_proj')
    return normalize(x, 'ln_f') @ w['wte.weight'].T


def run(session, ids):
    """Read the first half, then the rest with the first half in memory, as the page does."""
    result, memory, half = [], None, max(1, len(ids) // 2)
    names = [o.name for o in session.get_outputs()]
    for end, part in ((half, ids[:half]), (len(ids), ids[half:])):
        if not part:
            continue
        feeds = {'input_ids': np.array([part]), 'attention_mask': np.ones((1, end), np.int64)}
        for i in session.get_inputs():
            if i.name.startswith('past'):
                feeds[i.name] = memory[i.name.replace('past_key_values', 'present')] if memory else np.zeros((1, i.shape[1], 0, 64), np.float32)
        memory = dict(zip(names, session.run(None, {i.name: feeds[i.name] for i in session.get_inputs()})))
        result.append(memory['logits'][0].astype(np.float64))
    return np.concatenate(result)


def main():
    folder = Path(sys.argv[1])
    for name, repository in MODELS.items():
        weights = {k: v.astype(np.float64) for k, v in load_weights(folder / 'originals' / repository / 'model.safetensors').items()}
        exact, start = (gpt2, 50256) if 'gpt2' in name else (smollm2, 1 if 'instruct' in name else 0)
        tokenizer = Tokenizer.from_file(str(folder / name / 'tokenizer.json'))
        session = ort.InferenceSession(folder / name / 'onnx' / 'model_quantized.onnx', providers=['CPUExecutionProvider'])
        worst, same = [], []
        for text in TEXTS:
            ids = [start, *tokenizer.encode(text, add_special_tokens=False).ids]
            true, mine = softmax(exact(weights, ids)), softmax(run(session, ids))
            worst += list(np.abs(true - mine).max(-1)[1:])  # the start marker alone is not a text
            same += list((true.argmax(-1) == mine.argmax(-1))[1:])
        print(f'{name}: over {len(worst)} places, the largest error of any probability is {100 * np.mean(worst):.1f} percentage points on average, '
              f'{100 * np.percentile(worst, 95):.1f} at the 95th percentile, {100 * max(worst):.1f} at worst; same top token at {100 * np.mean(same):.0f}%')


if __name__ == '__main__':
    main()
