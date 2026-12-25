"""Convert three authorized Espresso face captures to portable four-head ONNX."""
import argparse
import hashlib
from pathlib import Path
import sys

import numpy as np
import onnx
from onnx import TensorProto as T, helper, numpy_helper

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "local-model-pytorch"))
from espresso_graph import analyze


PROFILES = {
    "partial": ("f6067b1f6bb270ef0668ea8f0c16efed2090d9787ba5dccff3e1d71196d959de",
                "1a987e114a7a0047297d89106cfee0309365e126937a8bb5a3b1d8dcfca2aeb6"),
    "seed": ("b91158956cb941c1899d32388f509ad05f7badb7221bb6877685081466aa65b0",
             "eab2fcafea8e661a41951fd047abf2dd250e73cec6a2802fe8a99fdf271f07c2"),
    "track": ("16e18b7bf21646ede767dbf29724489fdac95d822de83e4bcc4a7acf477e5db6",
              "39778294d25cd16c4d90087f9d45b1828c216f713572729bdd3e608a7e967134"),
}


def read_asset(*, path, digest):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 512 * 1024:
        raise ValueError("expected a local graph or parameter arena")
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f"unknown face model asset: {path.name}")
    return raw


def parameters(*, arena, layer, count, channels):
    offset = layer["arena_offset"]
    if layer["weight"]["type"] == 4:
        values = np.frombuffer(arena, "<f4", count + channels, offset)
        return values[:count], values[count:]
    if not layer["packed"]:
        weights = np.frombuffer(arena, "<i2", count, offset)
        bias = np.frombuffer(arena, "<i4", channels, offset + count * 2)
        return weights.astype(np.float64), bias.astype(np.float64)
    # Espresso's B format stores two biased 12-bit coefficients in three bytes.
    a, b, c = np.frombuffer(arena, "u1", count * 3 // 2, offset).astype(np.int32).reshape(-1, 3).T
    weights = np.stack([a * 16 + b // 16, (b % 16) * 256 + c], axis=1).ravel() - 2047
    bias = np.frombuffer(arena, "<i4", channels, offset + count * 3 // 2)
    return weights.astype(np.float64), bias.astype(np.float64)


class Exporter:
    def __init__(self, *, graph, arena):
        self.graph = graph
        self.arena = arena
        self.nodes = []
        self.constants = []
        self.blobs = {"data": self.emit("Cast", "data", to=T.DOUBLE)}

    def emit(self, op, *args, **kwargs):
        inputs = []
        for value in args:
            if isinstance(value, str):
                inputs.append(value)
                continue
            name = f"c{len(self.constants)}"
            self.constants.append(numpy_helper.from_array(np.asarray(value), name))
            inputs.append(name)
        result = f"y{len(self.nodes)}"
        self.nodes.append(helper.make_node(op, inputs, [result], **kwargs))
        return result

    def frac(self, name):
        return self.graph["descriptors"][name]["fraction"]

    def rounded(self, value, shift, *, relu=False, lanes=False):
        x = self.emit("Mul", value, np.exp2(np.float64(shift)))
        x = self.emit("Floor", self.emit("Add", x, .5))
        if lanes:
            # The native four-lane shuffle alternates upper-only and lower-only saturation.
            first = np.arange(np.size(shift)) % 8 < 4
            x = self.emit("Min", x, np.where(first, 2047., 2.**40))
            return self.emit("Max", x, np.where(first, -2.**40, -2047.))
        return self.emit("Clip", x, 0. if relu else -2047., 2047.)

    def windows(self, x, layer):
        _, h, w, channels = self.graph["shapes"][layer["inputs"][0]]
        kh, kw = layer["kernel"]
        ph, pw = layer["pad"]
        sh, sw = layer["stride"]
        if ph or pw:
            x = self.emit("Pad", x, [0, ph, pw, 0, 0, ph, pw, 0])
        indices = np.arange((h + 2 * ph) * (w + 2 * pw)).reshape(h + 2 * ph, w + 2 * pw)
        indices = np.lib.stride_tricks.sliding_window_view(indices, (kh, kw))[::sh, ::sw]
        flat = self.emit("Reshape", x, [-1, channels])
        return self.emit("Gather", flat, indices.reshape(1, *indices.shape[:2], kh * kw), axis=0)

    def convolution(self, layer, x):
        src = layer["inputs"][0]
        ci = self.graph["shapes"][src][-1]
        co = layer["shape"][-1]
        kh, kw = layer.get("kernel", (1, 1))
        depthwise = layer["op"] == "DepthwiseSeparableConvolution"
        weights, bias = parameters(arena=self.arena, layer=layer,
                                   count=co * kh * kw * (1 if depthwise else ci), channels=co)
        if layer["weight"]["type"] == 4:
            return self.emit("Add", self.emit("MatMul", x, weights.reshape(co, ci).T), bias)
        if kh * kw > 1 or layer["stride"] != (1, 1):
            x = self.windows(x, layer)
        if depthwise:
            products = self.emit("Mul", x, weights.reshape(-1, co))
            total = self.emit("ReduceSum", products, [3], keepdims=0)
        else:
            if kh * kw > 1 or layer["stride"] != (1, 1):
                x = self.emit("Reshape", x, [1, *layer["shape"][1:3], -1])
            total = self.emit("MatMul", x, weights.reshape(co, -1).T)
        fraction = layer["weight"]["fraction"] + self.frac(src)
        shift = layer["bias_storage"]["fraction"] - fraction
        if shift:
            bias = np.floor(bias * 2.**-shift + .5)
        total = self.emit("Add", total, bias)
        # Double precision preserves every integer product and sum before int32 wrap.
        total = self.emit("Cast", self.emit("Cast", self.emit("Cast", total, to=T.INT64),
                                            to=T.INT32), to=T.DOUBLE)
        return self.rounded(total, layer["storage"]["fraction"] - fraction, relu=layer["relu"])

    def route(self, layer, inputs):
        op, sources, targets = layer["op"], layer["inputs"], layer["outputs"]
        dst = self.frac(targets[0])
        if op == "Concat":
            converted = [x if self.frac(s) == dst else self.rounded(x, dst - self.frac(s))
                         for s, x in zip(sources, inputs, strict=True)]
            return [self.emit("Concat", *converted, axis=3)]
        if op == "Eltwise":
            parts = [self.emit("Mul", x, 2.**(dst - self.frac(s)))
                     for s, x in zip(sources, inputs, strict=True)]
            return [self.rounded(self.emit("Add", *parts), 0, relu=layer["relu"])]
        indices = np.concatenate([np.full(self.graph["shapes"][s][-1], self.frac(s)) for s in sources])
        merged = self.emit("Concat", *inputs, axis=3) if len(inputs) > 1 else inputs[0]
        order = np.arange(len(indices))
        if op != "Slice":
            order = order.reshape(2, -1, 4).transpose(1, 0, 2).ravel()
        results = []
        for name, channels in zip(targets, np.split(order, len(targets)), strict=True):
            value = self.emit("Gather", merged, channels, axis=3)
            scale = self.frac(name) - indices[channels]
            if op == "ShuffleNet" or scale.any():
                value = self.rounded(value, scale, lanes=op == "ShuffleNet")
            results.append(value)
        return results

    def convert(self):
        for layer in self.graph["layers"][1:]:
            op = layer["op"]
            inputs = [self.blobs[s] for s in layer["inputs"]]
            if op in ("Convolution", "DepthwiseSeparableConvolution", "InnerProduct"):
                results = [self.convolution(layer, inputs[0])]
            elif op in ("PoolingDown", "Pooling"):
                mean = self.emit("ReduceMean", inputs[0], axes=[1, 2], keepdims=1)
                results = [self.emit("Cast", self.emit("Mul", mean, 2.**-self.frac(layer["inputs"][0])), to=T.FLOAT)]
            elif op == "Softmax":
                results = [self.emit("Softmax", inputs[0], axis=3)]
            elif op == "Reshape":
                results = inputs
            elif op in ("Shuffle", "ShuffleNet", "Slice", "Concat", "Eltwise"):
                results = self.route(layer, inputs)
            else:
                raise ValueError(f"unexpected operator {op}")
            self.blobs.update(zip(layer["outputs"], results, strict=True))
        outputs = []
        for name in ("fc_landmark_s1", "prob", "fc_pitch", "fc_yaw"):
            self.nodes.append(helper.make_node("Identity", [self.blobs[name]], [name]))
            outputs.append(helper.make_tensor_value_info(name, T.FLOAT, self.graph["shapes"][name]))
        data = helper.make_tensor_value_info("data", T.INT16, [1, 120, 120, 3])
        graph = helper.make_graph(self.nodes, "effect-alignment", [data], outputs, self.constants)
        model = helper.make_model(graph, ir_version=8, opset_imports=[helper.make_opsetid("", 17)])
        onnx.checker.check_model(model)
        return model.SerializeToString(deterministic=True)


def export(*, source, output):
    for role, (graph_hash, arena_hash) in PROFILES.items():
        folder = source / graph_hash[:16]
        graph = analyze(read_asset(path=folder / "graph.txt", digest=graph_hash).decode())
        arena = read_asset(path=folder / "arena.bin", digest=arena_hash)
        raw = Exporter(graph=graph, arena=arena).convert()
        filename = f"effect-face-{role}-120.onnx"
        with (output / filename).open("xb") as stream:
            stream.write(raw)
        print(filename, hashlib.sha256(raw).hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    export(source=args.source, output=args.output)
