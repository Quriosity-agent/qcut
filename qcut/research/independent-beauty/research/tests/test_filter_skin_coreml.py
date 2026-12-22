import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np
from onnx import TensorProto, helper, numpy_helper

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import filter_skin_coreml as skin
from independent_session_cache import cpu_session


class SkinUpsamplingTests(unittest.TestCase):
    def test_depthwise_upsampling_preserves_orientation_crop_bias_and_channels(self):
        for channels, height, width, bias in ((1, 5, 3, False), (3, 2, 7, True), (4, 1, 1, True)):
            with self.subTest(channels=channels):
                x = np.arange(1, channels * height * width + 1, dtype=np.float32).reshape(
                    1, channels, height, width)
                weights = np.arange(channels * 16, dtype=np.float32).reshape(channels, 1, 4, 4) - 5
                inputs = ["x", "weights", "bias"] if bias else ["x", "weights"]
                nodes, tensors = skin._expand_upsample(
                    inputs=inputs, output="y", kernel=weights, groups=channels)
                offsets = np.arange(channels, dtype=np.float32) + 2
                if bias:
                    tensors.append(numpy_helper.from_array(offsets, "bias"))
                shape = [1, channels, 2 * height, 2 * width]
                graph = helper.make_graph(
                    nodes, "upsample", [helper.make_tensor_value_info("x", TensorProto.FLOAT, x.shape)],
                    [helper.make_tensor_value_info("y", TensorProto.FLOAT, shape)], initializer=tensors)
                model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", 17)], ir_version=9)
                session = cpu_session(data=model.SerializeToString(), optimize=False)
                prediction = session.run(["y"], {"x": x})[0]
                # Direct scatter is independent of the zero insertion and reversed-kernel path.
                canvas = np.zeros((1, channels, height * 2 + 2, width * 2 + 2), np.float32)
                for row, col in np.ndindex(height, width):
                    canvas[:, :, row * 2:row * 2 + 4, col * 2:col * 2 + 4] += (
                        x[:, :, row, col, None, None] * weights[:, 0])
                if bias:
                    canvas += offsets[None, :, None, None]
                np.testing.assert_array_equal(prediction, canvas[:, :, 1:-1, 1:-1])

    def test_rejects_a_kernel_that_mixes_channels(self):
        with self.assertRaisesRegex(ValueError, "kernel"):
            skin._expand_upsample(inputs=["x", "w"], output="out", groups=2,
                                  kernel=np.ones((2, 2, 4, 4), np.float32))

    def test_rejects_a_graph_without_the_four_expected_upsamples(self):
        graph = helper.make_graph(
            [], "invalid", [helper.make_tensor_value_info("data", TensorProto.FLOAT, [1, 3, 128, 224])],
            [helper.make_tensor_value_info("prob", TensorProto.FLOAT, [1, 1, 128, 224])])
        with self.assertRaisesRegex(ValueError, "four skin upsample"):
            skin._coreml_graph(source=helper.make_model(graph), width=224, height=128)

    def test_rejects_unknown_shapes_before_processing_the_source(self):
        for width, height in ((256, 96), (128, 225), (272, 128), (160, 160)):
            with self.assertRaisesRegex(ValueError, "boundary"):
                skin._coreml_graph(source=None, width=width, height=height)


class SkinProviderTests(unittest.TestCase):
    def test_no_implicit_cpu_session_when_coreml_is_unavailable(self):
        with patch.object(skin.ort, "get_available_providers", return_value=["CPUExecutionProvider"]):
            with self.assertRaisesRegex(RuntimeError, "unavailable"):
                skin.coreml_session(source=None, width=128, height=224)

    def test_forbids_provider_fallback_at_creation_and_during_render(self):
        session = Mock()
        session.get_providers.return_value = ["CPUExecutionProvider"]
        with patch.object(skin.ort, "get_available_providers", return_value=[skin.PROVIDER]), \
                patch.object(skin, "_coreml_graph"), \
                patch.object(skin.ort, "InferenceSession", return_value=session) as create:
            with self.assertRaisesRegex(RuntimeError, "changed providers"):
                skin.coreml_session(source=None, width=128, height=224)
        session.disable_fallback.assert_called_once()
        kwargs = create.call_args.kwargs
        self.assertEqual(kwargs["sess_options"].get_session_config_entry("session.disable_cpu_ep_fallback"), "1")
        self.assertEqual(kwargs["providers"], [(skin.PROVIDER, {
            "MLComputeUnits": "CPUAndNeuralEngine", "ModelFormat": "NeuralNetwork",
            "RequireStaticInputShapes": "1",
        })])
