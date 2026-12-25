"""Convert the authorized legacy SSD capture to a dynamic ONNX locally."""
import argparse
import hashlib
import sys
from pathlib import Path

import numpy as np
import onnx
from onnx import helper, numpy_helper, TensorProto

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "local-model-pytorch"))
from espresso_graph import analyze

GRAPH_SHA256 = "e96283032a6db00a63030acea54ff0b392c0c8eb10b0a33164ba239164d64bdd"
ARENA_SHA256 = "0c86723c127f886659b22ff863a951f232ff16a5c769a0dbfc11d90c2c85b06b"


def checked(*, path, digest):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"unknown effect detector artifact: {path.name}")
    return data


class Exporter:
    def __init__(self, *, source):
        text = checked(path=source / "graph.txt", digest=GRAPH_SHA256).decode()
        self.arena = checked(path=source / "arena.bin", digest=ARENA_SHA256)
        self.graph = analyze(text)
        self.weights = []
        self.nodes = []

    def constant(self, value):
        name = f"k{len(self.weights)}"
        self.weights.append(numpy_helper.from_array(np.asarray(value, np.float32), name=name))
        return name

    def op(self, op, *inputs, **kwargs):
        name = f"v{len(self.nodes)}"
        self.nodes.append(helper.make_node(op, inputs, [name], **kwargs))
        return name

    def fraction(self, name):
        return self.graph["descriptors"][name]["fraction"]

    def convolution(self, *, layer, value):
        src = layer["inputs"][0]
        ci = self.graph["shapes"][src][-1]
        co = layer["shape"][-1]
        kh, kw = layer["kernel"]
        groups = ci if layer["op"] == "DepthwiseSeparableConvolution" else 1
        count = co * kh * kw * (ci // groups)
        offset = layer["arena_offset"]
        kernel = np.frombuffer(self.arena, np.int8, count=count, offset=offset)
        if groups == 1:
            weight = kernel.reshape(co, kh, kw, ci).transpose(0, 3, 1, 2)
        else:
            weight = kernel.reshape(kh, kw, co).transpose(2, 0, 1)[:, None]
        bias = np.frombuffer(self.arena, "<i4", count=co, offset=offset + count).astype(np.int64)
        frac = self.fraction(src) + layer["weight"]["fraction"]
        bound = np.abs(weight.astype(np.int64)).sum((1, 2, 3)) * 128 + np.abs(bias)
        # These integer dot products and half-step rounding stay exact in float32.
        if frac != layer["bias_storage"]["fraction"] or bound.max() >= 2**23:
            raise ValueError("unverified SSD accumulator")
        total = self.op("Conv", value, self.constant(weight), self.constant(bias),
                        group=groups, strides=layer["stride"], pads=layer["pad"] * 2)
        return self.op("Mul", total, self.constant(2.0 ** (layer["storage"]["fraction"] - frac)))

    def build(self):
        source = helper.make_tensor_value_info("data", TensorProto.FLOAT, [1, 3, "height", "width"])
        values = {"data": "data"}
        for layer in self.graph["layers"][1:]:
            inputs = layer["inputs"]
            name = layer["outputs"][0]
            if layer["op"] == "Eltwise":
                scaled = [self.op("Mul", values[k], self.constant(2.0 ** (self.fraction(name) - self.fraction(k))))
                          for k in inputs]
                value = self.op("Add", *scaled)
            else:
                value = self.convolution(layer=layer, value=values[inputs[0]])
            rounded = self.op("Floor", self.op("Add", value, self.constant(0.5)))
            values[name] = self.op("Clip", rounded, self.constant(0 if layer["relu"] else -128), self.constant(127))
        outputs = []
        for kind in ("bbox_pred", "cls_score"):
            for stride in (8, 16, 32):
                name = f"rpn_{kind}/{stride}s"
                channels = self.graph["shapes"][name][-1]
                self.nodes.append(helper.make_node("Transpose", [values[name]], [name], perm=[0, 2, 3, 1]))
                outputs.append(helper.make_tensor_value_info(name, TensorProto.FLOAT,
                                                             [1, f"h{stride}", f"w{stride}", channels]))
        graph = helper.make_graph(self.nodes, "effect-face-ssd", [source], outputs, self.weights)
        model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 17)], ir_version=9)
        onnx.checker.check_model(model)
        return model.SerializeToString(deterministic=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    payload = Exporter(source=args.source).build()
    path = args.output / "effect-face-ssd-v1.onnx"
    with path.open("xb") as output:
        output.write(payload)
    print(path.name, hashlib.sha256(payload).hexdigest())
