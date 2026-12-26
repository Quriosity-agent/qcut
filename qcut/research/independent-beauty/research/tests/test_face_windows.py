"""Signed-byte detector and alignment window folding."""
from pathlib import Path
import sys
import unittest

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from face_windows import _lower, fold_face_windows


def window(*, bias, weights, limit=128, divisor=4, step=1):
    from onnx import helper
    nodes = [
        helper.make_node("Concat", ["padding", "zero"], ["pads"], axis=0),
        helper.make_node("Pad", ["source", "pads"], ["padded"]),
        helper.make_node("Slice", ["padded", "start", "end", "dim", "step"], ["rows"]),
        helper.make_node("Slice", ["rows", "start", "end", "dim", "step"], ["pixels"]),
    ]
    arrays = {"b": np.array(bias, dtype=np.int64)}
    for j, weight in enumerate(weights):
        name = f"weight{j}"
        arrays[name] = np.asarray(weight, dtype=np.int64)
        op = "MatMul" if arrays[name].ndim == 2 else "Mul"
        nodes.append(helper.make_node(op, ["pixels", name], [f"dot{j}"]))
    nodes.extend([
        helper.make_node("Add", ["dot0", "b"], ["sum"]),
        helper.make_node("Div", ["sum", "divisor"], ["scaled"]),
        helper.make_node("Clip", ["scaled", "minimum", "maximum"], ["result"]),
    ])
    return _lower(nodes=nodes, arrays=arrays, constants={
        "padding": np.zeros(6, dtype=np.int64), "step": np.int64(step),
        "minimum": np.int64(-128), "maximum": np.int64(127), "divisor": np.int64(divisor),
    }, prefix="stencil", limit=limit, planes={})


def infer(*, model, x):
    import onnx
    import onnxruntime as ort
    nodes, params = model
    inputs = [onnx.helper.make_tensor_value_info("source", onnx.TensorProto.INT64, x.shape)]
    outputs = [onnx.helper.make_tensor_value_info("result", onnx.TensorProto.INT64, [1, None, None, 2])]
    graph = onnx.helper.make_graph(nodes, "test", inputs, outputs, params)
    network = onnx.helper.make_model(graph, opset_imports=[onnx.helper.make_opsetid("", 18)], ir_version=9)
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    session = ort.InferenceSession(network.SerializeToString(), options, providers=["CPUExecutionProvider"])
    return session.run(None, {"source": x})[0]


class FaceWindowsTest(unittest.TestCase):
    def test_signed_rounding_and_saturation(self):
        x = np.arange(-128, 128, dtype=np.int64).reshape(1, 16, 16, 1)
        weights = np.array([[1, -97]])
        bias = [0, -2]
        model = window(bias=bias, weights=[weights])
        expected = np.clip((x @ weights + bias + 2) // 4, -128, 127)
        np.testing.assert_array_equal(infer(model=model, x=x), expected)

    def test_depthwise_window_keeps_channel_order_and_stride(self):
        x = np.arange(-48, 48, dtype=np.int64).reshape(1, 6, 8, 2)
        weights = [[1, 2], [3, 4], [-5, 1], [-3, 1]]
        model = window(bias=[1, 2], weights=weights, step=2)
        total = sum(x[:, j // 2::2, j % 2::2] * row for j, row in enumerate(weights))
        expected = np.clip((total + [1, 2] + 2) // 4, -128, 127)
        np.testing.assert_array_equal(infer(model=model, x=x), expected)

    def test_unsafe_window_stays_integer_and_invalid_graph_is_rejected(self):
        self.assertIsNone(window(weights=[[[8192, 1]]], bias=[8192, 0], limit=2047))
        for args in ({"divisor": 3}, {"step": 3}):
            with self.assertRaises(ValueError):
                window(weights=[[[1, 1]]], bias=[0, 0], **args)
        with self.assertRaises(ValueError):
            fold_face_windows(data=b"", size=None)
        with self.assertRaises(ValueError):
            fold_face_windows(data=b"", size=256)
