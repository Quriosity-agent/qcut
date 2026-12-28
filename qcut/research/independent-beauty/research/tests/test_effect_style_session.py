import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper
import onnxruntime as ort

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import effect_style_session as style


def convolutions():
    inputs = [helper.make_tensor_value_info("data", TensorProto.FLOAT, [1, 1, 2, 2])]
    outputs = [helper.make_tensor_value_info("out", TensorProto.FLOAT, [1, 1, 2, 2])]
    weights = numpy_helper.from_array(np.ones((1, 1, 1, 1), np.float32), name="weights")
    nodes = [helper.make_node("Conv", ["data", "weights"], ["a"], kernel_shape=[1, 1]),
             helper.make_node("Conv", ["a", "weights"], ["b"], pads=[0, 0, 0, 0]),
             helper.make_node("Conv", ["b", "weights"], ["out"], auto_pad="SAME_UPPER")]
    graph = helper.make_graph(nodes, "portrait-test", inputs, outputs, initializer=[weights])
    return helper.make_model(graph, opset_imports=[helper.make_opsetid("", 13)], ir_version=9)


class PortraitSessionTest(unittest.TestCase):
    def test_implicit_2d_padding_is_unchanged_numerically_and_explicit_modes_are_preserved(self):
        before = convolutions().SerializeToString()
        after = style._explicit_padding(data=before)
        self.assertEqual(style._explicit_padding(data=after), after)
        graph = onnx.load_from_string(after).graph
        self.assertEqual(list(graph.node[0].attribute[-1].ints), [0, 0, 0, 0])
        self.assertEqual(graph.node[1:], convolutions().graph.node[1:])
        options = ort.SessionOptions()
        options.inter_op_num_threads = options.intra_op_num_threads = 1
        data = np.array([[[[0., 1.], [2., 3.]]]], np.float32)
        for serialized in (before, after):
            session = ort.InferenceSession(serialized, sess_options=options, providers=["CPUExecutionProvider"])
            np.testing.assert_array_equal(session.run(None, {"data": data})[0], data)

    def test_apple_silicon_compiles_only_the_first_visible_crop_and_retains_the_session(self):
        with patch.dict(os.environ, QCUT_EFFECT_STYLE_BACKEND="auto"), \
                patch.object(style, "_apple_silicon", return_value=True), \
                patch.object(style, "_coreml") as compile_model, patch.object(style, "cpu_session") as cpu:
            runner = style.StyleSession(data=b"model", aged=True)
            compile_model.assert_not_called()
            for _ in range(2):
                self.assertIs(runner.run(None, {}), compile_model.return_value.run.return_value)
            compile_model.assert_called_once_with(data=b"model", aged=True)
            self.assertEqual(compile_model.return_value.run.call_count, 2)
            self.assertIsNone(runner.data)
            cpu.assert_not_called()

    def test_unavailable_or_failed_first_prediction_keeps_the_original_cpu_graph(self):
        for early in (True, False):
            with patch.dict(os.environ, QCUT_EFFECT_STYLE_BACKEND="auto"), \
                    patch.object(style, "_apple_silicon", return_value=True), \
                    patch.object(style, "_coreml") as compile_model, patch.object(style, "cpu_session") as cpu:
                target = compile_model if early else compile_model.return_value.run
                target.side_effect = RuntimeError("unsupported operation")
                runner = style.StyleSession(data=b"original", aged=False)
                for _ in range(2):
                    self.assertIs(runner.run(None, {}), cpu.return_value.run.return_value)
                cpu.assert_called_once_with(data=b"original", optimize=True, intra_threads=3)
                compile_model.assert_called_once()

    def test_never_switch_providers_in_the_middle_of_a_clip(self):
        with patch.dict(os.environ, QCUT_EFFECT_STYLE_BACKEND="auto"), \
                patch.object(style, "_apple_silicon", return_value=True), \
                patch.object(style, "_coreml") as compile_model, patch.object(style, "cpu_session") as cpu:
            compile_model.return_value.run.side_effect = [[1], RuntimeError("lost device")]
            runner = style.StyleSession(data=b"model", aged=False)
            self.assertEqual(runner.run(None, {}), [1])
            with self.assertRaisesRegex(RuntimeError, "lost device"):
                runner.run(None, {})
            cpu.assert_not_called()

    def test_coreml_only_fails_closed_when_the_graph_drops_to_cpu(self):
        with patch.dict(os.environ, QCUT_EFFECT_STYLE_BACKEND="coreml"), \
                patch.object(ort, "get_available_providers", return_value=[style.PROVIDER]), \
                patch.object(ort, "InferenceSession") as create, patch.object(style, "cpu_session") as cpu:
            create.return_value.get_providers.return_value = ["CPUExecutionProvider"]
            runner = style.StyleSession(data=b"model", aged=False)
            with self.assertRaisesRegex(RuntimeError, "provider"):
                runner.run(None, {})
            create.return_value.disable_fallback.assert_called_once()
            options = create.call_args.kwargs["sess_options"]
            self.assertEqual(options.get_session_config_entry("session.disable_cpu_ep_fallback"), "1")
            self.assertEqual(create.call_args.kwargs["providers"][0][1]["ModelFormat"], "MLProgram")
            cpu.assert_not_called()

    def test_unknown_selection_is_rejected_and_non_apple_targets_keep_cpu(self):
        with patch.dict(os.environ, QCUT_EFFECT_STYLE_BACKEND="external"):
            with self.assertRaises(ValueError):
                style.StyleSession(data=b"model", aged=False)
        with patch.dict(os.environ, QCUT_EFFECT_STYLE_BACKEND="auto"), \
                patch.object(style, "_apple_silicon", return_value=False), \
                patch.object(style, "_coreml") as compile_model, patch.object(style, "cpu_session") as cpu:
            runner = style.StyleSession(data=b"model", aged=False)
            runner.run(None, {})
            compile_model.assert_not_called()
            cpu.assert_called_once_with(data=b"model", optimize=True, intra_threads=3)


if __name__ == "__main__":
    unittest.main()
