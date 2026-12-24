#!/usr/bin/env python3
"""
Build the GPT-2 file that the "Inside a transformer" and "Attention" demos download.

It is GPT-2 small (openai-community/gpt2) written as a new ONNX graph that also returns its inner
values, so a page can show them. Differences from the usual 8-bit files:

  * Weights are 8-bit numbers with one scale for every 128 weights of a row, not one scale for a
    whole matrix. A few very large weights then no longer spoil the rounding of all the others.
  * 16 of the 768 columns of the embedding table are stored as 16-bit floats. The final vectors are
    huge in a few columns, which would multiply the rounding of the table there.
  * Everything computed while the model runs stays in 32-bit floats.
  * Extra outputs: embeddings, queries, keys, values, attention, feed-forward values, block outputs,
    and a "logit lens" (the model's own last step applied after every block).
  * Three on/off inputs: position embeddings, attention, feed-forward (blocks 2 to 12).

The names of the outputs must match TENSORS in ../js/inspect-graph.js.

    uv run --with onnx --with numpy --with safetensors build_gpt2.py OUTPUT_FOLDER [--weights FOLDER]

Without --weights, the original weights (548 MB) are downloaded from Hugging Face into the folder
`gpt2-original` beside OUTPUT_FOLDER.
"""
import argparse
import shutil
import urllib.request
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper
from safetensors.numpy import load_file

SOURCE = 'https://huggingface.co/openai-community/gpt2/resolve/main/'
SMALL_FILES = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'vocab.json', 'merges.txt', 'generation_config.json']
LAYERS, HEADS, WIDTH, VOCABULARY = 12, 12, 768, 50257
LENS_TOP_K = 10
T = '/transformer'
# The columns in which the vectors that reach the output matrix are largest, measured over varied sentences.
LARGE_COLUMNS = sorted([496, 430, 36, 314, 6, 374, 442, 479, 762, 408, 232, 107, 167, 365, 503, 703])


class Graph:
    """Collects nodes and weights; each method returns the name of its result."""

    def __init__(self, block):
        self.block = block
        self.nodes, self.weights, self.outputs, self.count = [], {}, [], 0

    def constant(self, name, values, dtype=np.float32):
        if name not in self.weights:
            self.weights[name] = numpy_helper.from_array(np.ascontiguousarray(values, dtype=dtype), name)
        return name

    def integers(self, *values):
        return self.constant('int64_' + '_'.join(map(str, values)), values, np.int64)

    def op(self, kind, *inputs, name=None, outputs=1, domain='', **attributes):
        self.count += 1
        names = name if isinstance(name, list) else [name or f'v{self.count}'] if outputs == 1 else [f'v{self.count}_{i}' for i in range(outputs)]
        self.nodes.append(helper.make_node(kind, list(inputs), names, name=f'{kind}_{self.count}', domain=domain, **attributes))
        return names[0] if len(names) == 1 else names

    def report(self, name, shape, kind=TensorProto.FLOAT):
        self.outputs.append(helper.make_tensor_value_info(name, kind, shape))
        return name

    def quantized(self, name, rows):
        """Store `rows` (outputs x inputs) in blocks; returns names of the integers and their scales."""
        if f'{name}_q' not in self.weights:
            n, k = rows.shape
            assert k % self.block == 0
            blocks = rows.reshape(n, k // self.block, self.block)
            scale = np.abs(blocks).max(-1) / 127
            scale[scale == 0] = 1
            numbers = (np.rint(blocks / scale[..., None]) + 128).astype(np.uint8)
            self.constant(f'{name}_q', numbers, np.uint8)
            self.constant(f'{name}_scale', scale)
        return f'{name}_q', f'{name}_scale'

    def times(self, x, name, rows):
        """x @ rows.T, with `rows` stored as small integers and x in 32-bit floats."""
        n, k = rows.shape
        return self.op('MatMulNBits', x, *self.quantized(name, rows), domain='com.microsoft',
                       N=n, K=k, bits=8, block_size=self.block, accuracy_level=1)


def build(w, block=128):
    g = Graph(block)

    def linear(x, name):
        return g.op('Add', g.times(x, name, w[name + '.weight'].T), g.constant(name + '.bias', w[name + '.bias']))

    def normalize(x, name):
        return g.op('LayerNormalization', x, g.constant(name + '.weight', w[name + '.weight']),
                    g.constant(name + '.bias', w[name + '.bias']), axis=-1, epsilon=1e-5)

    def split_heads(x, name):
        return g.op('Transpose', g.op('Reshape', x, g.integers(1, -1, HEADS, WIDTH // HEADS)), name=name, perm=[0, 2, 1, 3])

    # The embedding table serves twice, as the first and the last step, but is stored once.
    table = w['wte.weight'].copy()
    table[:, LARGE_COLUMNS] = 0
    exact = g.constant('wte_large', w['wte.weight'][:, LARGE_COLUMNS], np.float16)
    columns = g.constant('large_columns', LARGE_COLUMNS, np.int64)

    # First step: look up one row for each token and undo the rounding.
    numbers, scales = g.quantized('wte', table)
    picked = g.op('Cast', g.op('Gather', numbers, 'input_ids', axis=0), to=TensorProto.FLOAT)
    shifted = g.op('Sub', picked, g.constant('middle', np.float32(128)))
    rows = g.op('Mul', shifted, g.op('Unsqueeze', g.op('Gather', scales, 'input_ids', axis=0), g.integers(-1)))
    rows = g.op('Reshape', rows, g.integers(1, -1, WIDTH))
    large = g.op('Cast', g.op('Gather', exact, 'input_ids', axis=0), to=TensorProto.FLOAT)
    place = g.constant('place_large', np.eye(WIDTH)[LARGE_COLUMNS]) # puts each number back in its own column
    tokens = g.op('Add', rows, g.op('MatMul', large, place), name=f'{T}/wte/Gather_output_0')
    length = g.op('Shape', 'input_ids', start=1, end=2)
    zero = g.integers(0)
    # Positions are few, so they are stored exactly.
    positions = g.op('Unsqueeze', g.op('Slice', g.constant('wpe', w['wpe.weight'], np.float16), zero, length, zero), zero)
    positions = g.op('Mul', g.op('Cast', positions, to=TensorProto.FLOAT), 'use_positions', name=f'{T}/wpe/Gather_output_0')
    x = g.op('Add', tokens, positions, name=f'{T}/Add_output_0')
    for name in (tokens, positions, x):
        g.report(name, [1, 'tokens', WIDTH])
    states = [x]

    # Added to the scores: 0 for the token itself and earlier ones, a huge negative number for later ones.
    square = g.op('Expand', g.constant('hidden', np.float32([[-1e30]])), g.op('Concat', length, length, axis=0))
    mask = g.op('Sub', square, g.op('Trilu', square, upper=0))

    for i in range(LAYERS):
        path = f'{T}/h.{i}'
        parts = g.op('Split', linear(normalize(x, f'h.{i}.ln_1'), f'h.{i}.attn.c_attn'), outputs=3, axis=-1, num_outputs=3)
        query = split_heads(parts[0], f'{path}/attn/Transpose_output_0')
        key = split_heads(parts[1], f'present.{i}.key')
        value = split_heads(parts[2], f'present.{i}.value')
        products = g.op('MatMul', query, g.op('Transpose', key, perm=[0, 1, 3, 2]))
        scores = g.op('Div', products, g.constant('root', np.float32((WIDTH // HEADS) ** 0.5)))
        attention = g.op('Softmax', g.op('Add', scores, mask), name=f'{path}/attn/Softmax_output_0', axis=-1)
        gathered = g.op('Transpose', g.op('MatMul', attention, value), perm=[0, 2, 1, 3])
        mixed = linear(g.op('Reshape', gathered, g.integers(1, -1, WIDTH)), f'h.{i}.attn.c_proj')
        attended = g.op('Mul', mixed, 'use_attention', name=f'{path}/attn/c_proj/Reshape_1_output_0')
        x = g.op('Add', x, attended)

        neurons = g.op('Gelu', linear(normalize(x, f'h.{i}.ln_2'), f'h.{i}.mlp.c_fc'), name=f'{path}/mlp/act/Mul_3_output_0', approximate='tanh')
        fed = linear(neurons, f'h.{i}.mlp.c_proj')
        # Block 1's feed-forward network stays on: it finishes the job of the embeddings, and without it
        # every later block receives input unlike anything it was trained on.
        fed = g.op('Mul', fed, 'use_feedforward' if i else g.constant('always_on', np.float32([1])), name=f'{path}/mlp/c_proj/Reshape_1_output_0')
        x = g.op('Add', x, fed, name=f'{path}/Add_1_output_0')
        for name in (query, key, value):
            g.report(name, [1, HEADS, 'tokens', WIDTH // HEADS])
        g.report(attention, [1, HEADS, 'tokens', 'tokens'])
        g.report(neurons, [1, 'tokens', 4 * WIDTH])
        for name in (attended, fed, x):
            g.report(name, [1, 'tokens', WIDTH])
        states.append(x)

    # Logit lens: the 13 states (embedding, then each block's output), each finished as GPT-2 finishes the last.
    lens = normalize(g.op('Concat', *states, axis=0), 'ln_f')
    from_large = g.op('MatMul', g.op('Gather', lens, columns, axis=-1), g.op('Cast', g.op('Transpose', exact), to=TensorProto.FLOAT))
    scores = g.op('Add', g.times(lens, 'wte', table), from_large)
    g.op('Slice', scores, g.integers(LAYERS), g.integers(LAYERS + 1), zero, name='logits')
    chances = g.op('Softmax', scores, axis=-1)
    top, ids = g.op('TopK', chances, g.integers(LENS_TOP_K), name=['lens_probabilities', 'lens_tokens'], axis=-1)
    # How likely each state already finds the tokens that the last state ranks highest.
    final = g.op('Gather', ids, g.integers(LAYERS), axis=0)
    everywhere = g.op('Tile', final, g.integers(LAYERS + 1, 1, 1))
    rise = g.op('GatherElements', chances, everywhere, name='lens_final_probabilities', axis=-1)
    g.report('logits', [1, 'tokens', VOCABULARY])
    for name, kind in ((top, TensorProto.FLOAT), (ids, TensorProto.INT64), (rise, TensorProto.FLOAT)):
        g.report(name, [LAYERS + 1, 'tokens', LENS_TOP_K], kind)

    inputs = [helper.make_tensor_value_info('input_ids', TensorProto.INT64, [1, 'tokens'])]
    inputs += [helper.make_tensor_value_info(name, TensorProto.FLOAT, [1]) for name in ('use_positions', 'use_attention', 'use_feedforward')]
    model = helper.make_model(
        helper.make_graph(g.nodes, 'gpt2-with-inner-values', inputs, g.outputs, list(g.weights.values())),
        opset_imports=[helper.make_opsetid('', 20), helper.make_opsetid('com.microsoft', 1)], producer_name='build_gpt2.py')
    model.ir_version = 9
    onnx.checker.check_model(model, full_check=True)
    return model


def load_weights(folder):
    weights = {k.removeprefix('transformer.'): v.astype(np.float32) for k, v in load_file(folder / 'model.safetensors').items()}
    assert weights['wte.weight'].shape == (VOCABULARY, WIDTH)
    return weights


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('output', type=Path, help='folder for the finished model repository')
    parser.add_argument('--weights', type=Path, help='folder that holds model.safetensors, config.json and the tokenizer files')
    parser.add_argument('--block', type=int, default=128, help='weights that share one scale: 16, 32, 64, 128 or 256')
    options = parser.parse_args()

    source = options.weights or options.output.parent / 'gpt2-original'
    source.mkdir(parents=True, exist_ok=True)
    for name in [*SMALL_FILES, 'model.safetensors']:
        if not (source / name).exists():
            print('Downloading', name)
            urllib.request.urlretrieve(SOURCE + name, source / name)

    file = options.output / 'onnx' / 'model_quantized.onnx'
    file.parent.mkdir(parents=True, exist_ok=True)
    onnx.save(build(load_weights(source), options.block), file)
    for name in SMALL_FILES:
        shutil.copyfile(source / name, options.output / name)
    print(f'{file}: {file.stat().st_size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
