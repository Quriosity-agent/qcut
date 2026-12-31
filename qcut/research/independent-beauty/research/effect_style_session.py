"""Lazy execution of the verified 512 px portrait generators."""
import os
import platform
import sys

from independent_session_cache import cpu_session


PROVIDER = "CoreMLExecutionProvider"


def _explicit_padding(*, data):
    import onnx

    model = onnx.load_from_string(data)
    # ML Program requires the otherwise implicit zero padding on pointwise layers.
    for node in model.graph.node:
        if node.op_type != "Conv" or any(a.name in ("auto_pad", "pads") for a in node.attribute):
            continue
        node.attribute.append(onnx.helper.make_attribute("pads", [0, 0, 0, 0]))
    onnx.checker.check_model(model)
    return model.SerializeToString()


def _coreml(*, data, aged):
    import onnxruntime as ort

    if PROVIDER not in ort.get_available_providers():
        raise RuntimeError("Core ML is unavailable for portrait effects")
    options = ort.SessionOptions()
    options.inter_op_num_threads = options.intra_op_num_threads = 1
    options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
    options.add_session_config_entry("session.disable_cpu_ep_fallback", "1")
    config = {"ModelFormat": "MLProgram", "MLComputeUnits": "ALL", "RequireStaticInputShapes": "1"}
    graph = _explicit_padding(data=data) if aged else data
    session = ort.InferenceSession(graph, sess_options=options, providers=[(PROVIDER, config)])
    session.disable_fallback()
    if session.get_providers()[:1] != [PROVIDER]:
        raise RuntimeError("Unexpected portrait execution provider")
    return session


def _apple_silicon():
    return sys.platform == "darwin" and platform.machine() == "arm64"


class StyleSession:
    def __init__(self, *, data, aged):
        self.data = data
        self.aged = aged
        self.session = None
        self.backend = os.environ.get("QCUT_EFFECT_STYLE_BACKEND", "auto")
        if self.backend not in ("auto", "cpu", "coreml"):
            raise ValueError("QCUT_EFFECT_STYLE_BACKEND must be auto, cpu or coreml")

    def run(self, outputs, inputs):
        if self.session is not None:
            return self.session.run(outputs, inputs)
        # A cartoon may use only its second generator. Compile on the first visible crop.
        if os.environ.get("QCUT_EFFECT_LANDMARK_PROTOCOL") == "1" and "--managed-frames" in sys.argv:
            sys.stdout.buffer.write(b'C')
            sys.stdout.buffer.flush()
        if self.backend == "coreml" or (self.backend == "auto" and _apple_silicon()):
            try:
                session = _coreml(data=self.data, aged=self.aged)
                result = session.run(outputs, inputs)
            except MemoryError:
                raise
            except Exception:
                if self.backend == "coreml":
                    raise
            else:
                self.session = session
                self.data = None
                return result
        self.session = cpu_session(data=self.data, optimize=True, intra_threads=3)
        self.data = None
        return self.session.run(outputs, inputs)
