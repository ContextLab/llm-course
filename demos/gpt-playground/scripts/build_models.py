#!/usr/bin/env python3
"""
Build the three model files that the GPT playground downloads: SmolLM2-135M, SmolLM2-135M-Instruct, and GPT-2 small.

The usual 4-bit and 8-bit files move many probabilities by 10 percentage points or more, which matters on
a page that is about probabilities. These come within about one point of the full models:

  * Weights are 8-bit integers with one scale for every 64 (SmolLM2) or 128 (GPT-2) weights of a row.
  * Everything computed while the model runs uses 32-bit floats.
  * The embedding table serves as the first and the last step, and is stored once. For GPT-2, 16 of its
    768 columns are 16-bit floats, because the final vectors are huge in a few columns.

The weights are the original ones, not retrained. The files take past keys and values, so text can be written
one token at a time.

    uv run --with onnx --with numpy build_models.py OUTPUT_FOLDER

Compare the result with the full models with check_models.py.
"""
import json
import struct
import sys
import urllib.request
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

HUB = 'https://huggingface.co/{}/resolve/main/{}'
SMOL_GRAPH = ('onnx-community/SmolLM2-135M-ONNX', 'onnx/model.onnx')  # the graph alone; its weights are in another file
SMALL_FILES = ['config.json', 'generation_config.json', 'tokenizer.json', 'tokenizer_config.json']
MODELS = {
    'smollm2-135m-onnx-8bit': 'HuggingFaceTB/SmolLM2-135M',
    'smollm2-135m-instruct-onnx-8bit': 'HuggingFaceTB/SmolLM2-135M-Instruct',
    'gpt2-small-onnx-8bit': 'openai-community/gpt2',
}
LAYERS, HEADS, WIDTH, VOCABULARY = 12, 12, 768, 50257  # of GPT-2
# The columns in which the vectors that reach GPT-2's output matrix are largest, as in ../../transformer/scripts/build_gpt2.py.
LARGE_COLUMNS = sorted([496, 430, 36, 314, 6, 374, 442, 479, 762, 408, 232, 107, 167, 365, 503, 703])


def fetch(repository, name, folder):
    path = folder / repository / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        print('Downloading', repository, name)
        urllib.request.urlretrieve(HUB.format(repository, name), path)
    return path


def load_weights(path):
    """Read a safetensors file as 32-bit floats. NumPy has no 16-bit "brain float", so those are widened by hand."""
    raw = Path(path).read_bytes()
    start = 8 + struct.unpack('<Q', raw[:8])[0]
    weights = {}
    for name, info in json.loads(raw[8:start]).items():
        if name == '__metadata__':
            continue
        piece = raw[start + info['data_offsets'][0]:start + info['data_offsets'][1]]
        if info['dtype'] == 'BF16':
            values = (np.frombuffer(piece, np.uint16).astype(np.uint32) << 16).view(np.float32)
        else:
            assert info['dtype'] == 'F32', info['dtype']
            values = np.frombuffer(piece, np.float32)
        weights[name.removeprefix('transformer.')] = values.reshape(info['shape'])
    return weights


class Graph:
    """Collects nodes and weights; each method returns the name of its result."""

    def __init__(self, block):
        self.block, self.nodes, self.weights, self.count = block, [], {}, 0

    def constant(self, name, values, dtype=np.float32):
        if name not in self.weights:
            self.weights[name] = numpy_helper.from_array(np.ascontiguousarray(values, dtype=dtype), name)
        return name

    def integers(self, *values):
        return self.constant('int64_' + '_'.join(map(str, values)), values, np.int64)

    def op(self, kind, *inputs, name=None, outputs=1, domain='', **attributes):
        self.count += 1
        names = [name or f'v{self.count}'] if outputs == 1 else [f'v{self.count}_{i}' for i in range(outputs)]
        self.nodes.append(helper.make_node(kind, list(inputs), names, name=f'{kind}_{self.count}', domain=domain, **attributes))
        return names[0] if outputs == 1 else names

    def quantized(self, name, rows):
        """Store `rows` (outputs x inputs) in blocks; returns names of the integers and their scales."""
        if f'{name}_q' not in self.weights:
            n, k = rows.shape
            assert k % self.block == 0
            blocks = rows.reshape(n, k // self.block, self.block)
            scale = np.abs(blocks).max(-1) / 127
            scale[scale == 0] = 1
            self.constant(f'{name}_q', np.rint(blocks / scale[..., None]) + 128, np.uint8)
            self.constant(f'{name}_scale', scale)
        return f'{name}_q', f'{name}_scale'

    def times(self, x, name, rows, result=None):
        """x @ rows.T, with `rows` stored as small integers and x in 32-bit floats."""
        return self.op('MatMulNBits', x, *self.quantized(name, rows), name=result, domain='com.microsoft',
                       N=rows.shape[0], K=rows.shape[1], bits=8, block_size=self.block, accuracy_level=1)

    def look_up(self, ids, name, rows, result=None):
        """One row for each token, with the rounding to small integers undone."""
        numbers, scales = self.quantized(name, rows)
        picked = self.op('Cast', self.op('Gather', numbers, ids, axis=0), to=TensorProto.FLOAT)
        shifted = self.op('Sub', picked, self.constant('middle', np.float32(128)))
        values = self.op('Mul', shifted, self.op('Unsqueeze', self.op('Gather', scales, ids, axis=0), self.integers(-1)))
        return self.op('Reshape', values, self.integers(0, 0, rows.shape[1]), name=result)

    def save(self, inputs, outputs, path):
        model = helper.make_model(helper.make_graph(self.nodes, path.parents[1].name, inputs, outputs, list(self.weights.values())),
                                  opset_imports=[helper.make_opsetid('', 21), helper.make_opsetid('com.microsoft', 1)], producer_name='build_models.py')
        model.ir_version = 10
        path.parent.mkdir(parents=True, exist_ok=True)
        onnx.save(model, path)
        print(f'{path}: {path.stat().st_size / 1e6:.1f} MB')


def build_smollm2(source, w, path):
    """Swap every weight matrix in the published 32-bit graph for a rounded one."""
    g, positions, table = Graph(64), 2048, 'model.embed_tokens.weight'
    stored = {i.name: i for i in source.graph.initializer}
    original = lambda name: name.replace('.attn.', '.self_attn.').replace('.MatMul.', '.')
    for node in source.graph.node:
        if node.name == '/lm_head/Transpose':
            continue
        if node.name == '/lm_head/MatMul':
            g.times(node.input[0], table, w[table], node.output[0])
        elif node.name == '/model/embed_tokens/Gather':
            g.look_up(node.input[1], table, w[table], node.output[0])
        elif node.op_type == 'MatMul' and node.input[1] in stored:
            g.times(node.input[0], node.input[1], w[original(node.input[1])], node.output[0])
        else:
            g.nodes.append(node)
    angles = np.outer(np.arange(positions), 1 / 100000 ** (np.arange(0, 64, 2) / 64))
    g.constant('cos_cache', np.cos(angles))
    g.constant('sin_cache', np.sin(angles))
    for name in {i for node in g.nodes for i in node.input} & set(stored) - set(g.weights):
        if original(name) in w:
            g.constant(name, w[original(name)])
        elif 'final_norm' in name:
            g.constant(name, w['model.norm.weight'])
        else:
            assert not stored[name].external_data, name
            g.weights[name] = stored[name]
    g.save(source.graph.input, source.graph.output, path)


def build_gpt2(w, path):
    g = Graph(128)
    zero = g.integers(0)

    def linear(x, name):
        return g.op('Add', g.times(x, name, w[name + '.weight'].T), g.constant(name + '.bias', w[name + '.bias']))

    def normalize(x, name):
        return g.op('LayerNormalization', x, g.constant(name + '.weight', w[name + '.weight']), g.constant(name + '.bias', w[name + '.bias']), axis=-1, epsilon=1e-5)

    def split_heads(x):
        return g.op('Transpose', g.op('Reshape', x, g.integers(0, 0, HEADS, WIDTH // HEADS)), perm=[0, 2, 1, 3])

    table = w['wte.weight'].copy()
    table[:, LARGE_COLUMNS] = 0
    exact = g.constant('wte_large', w['wte.weight'][:, LARGE_COLUMNS], np.float16)
    large = g.op('Cast', g.op('Gather', exact, 'input_ids', axis=0), to=TensorProto.FLOAT)
    place = g.constant('place_large', np.eye(WIDTH)[LARGE_COLUMNS])  # puts each number back in its own column
    tokens = g.op('Add', g.look_up('input_ids', 'wte', table), g.op('MatMul', large, place))

    # The text so far has `before` tokens in memory and `now` new ones.
    before = g.op('Shape', 'past_key_values.0.key', start=2, end=3)
    length = g.op('Add', before, g.op('Shape', 'input_ids', start=1, end=2))
    places = g.op('Slice', g.constant('wpe', w['wpe.weight'], np.float16), before, length, zero)
    x = g.op('Add', tokens, g.op('Cast', places, to=TensorProto.FLOAT))
    # Added to the scores: 0 for the token itself and earlier ones, a huge negative number for later ones.
    square = g.op('Expand', g.constant('hidden', np.float32([[-1e30]])), g.op('Concat', length, length, axis=0))
    mask = g.op('Slice', g.op('Sub', square, g.op('Trilu', square, upper=0)), before, length, zero)

    size = WIDTH // HEADS
    inputs = [helper.make_tensor_value_info('input_ids', TensorProto.INT64, ['batch', 'now'])]
    outputs = [helper.make_tensor_value_info('logits', TensorProto.FLOAT, ['batch', 'now', VOCABULARY])]
    for i in range(LAYERS):
        parts = g.op('Split', linear(normalize(x, f'h.{i}.ln_1'), f'h.{i}.attn.c_attn'), outputs=3, axis=-1, num_outputs=3)
        memory = {}
        for kind, part in zip(('key', 'value'), parts[1:]):
            inputs.append(helper.make_tensor_value_info(f'past_key_values.{i}.{kind}', TensorProto.FLOAT, ['batch', HEADS, 'before', size]))
            outputs.append(helper.make_tensor_value_info(f'present.{i}.{kind}', TensorProto.FLOAT, ['batch', HEADS, 'length', size]))
            memory[kind] = g.op('Concat', f'past_key_values.{i}.{kind}', split_heads(part), name=f'present.{i}.{kind}', axis=2)
        scores = g.op('Div', g.op('MatMul', split_heads(parts[0]), g.op('Transpose', memory['key'], perm=[0, 1, 3, 2])), g.constant('root', np.float32(size ** 0.5)))
        gathered = g.op('MatMul', g.op('Softmax', g.op('Add', scores, mask), axis=-1), memory['value'])
        joined = g.op('Reshape', g.op('Transpose', gathered, perm=[0, 2, 1, 3]), g.integers(0, 0, WIDTH))
        x = g.op('Add', x, linear(joined, f'h.{i}.attn.c_proj'))
        x = g.op('Add', x, linear(g.op('Gelu', linear(normalize(x, f'h.{i}.ln_2'), f'h.{i}.mlp.c_fc'), approximate='tanh'), f'h.{i}.mlp.c_proj'))
    x = normalize(x, 'ln_f')
    from_large = g.op('MatMul', g.op('Gather', x, g.constant('large_columns', LARGE_COLUMNS, np.int64), axis=-1), g.op('Cast', g.op('Transpose', exact), to=TensorProto.FLOAT))
    g.op('Add', g.times(x, 'wte', table), from_large, name='logits')
    g.save(inputs, outputs, path)


def main():
    output = Path(sys.argv[1])
    originals = output / 'originals'
    for name, repository in MODELS.items():
        path = output / name / 'onnx' / 'model_quantized.onnx'
        weights = load_weights(fetch(repository, 'model.safetensors', originals))
        if repository.startswith('openai'):
            build_gpt2(weights, path)
        else:
            build_smollm2(onnx.load(fetch(*SMOL_GRAPH, originals), load_external_data=False), weights, path)
        for small in SMALL_FILES:
            (output / name / small).write_bytes(fetch(repository, small, originals).read_bytes())


if __name__ == '__main__':
    main()
