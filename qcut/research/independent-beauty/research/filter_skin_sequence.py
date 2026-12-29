"""Optical-flow history and model selection for the dual-LUT filter host."""
import hashlib
from concurrent.futures import wait
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np

from independent_session_cache import cpu_session
from skin_mask_frontend import alpha_texture
from skin_mask_sequence import (MOTION_REFRESH, ZERO_MOTION,
                                create_flow, flow_motion, gray_from_bgr, propagate_alpha)

# The reference bridge attempts 20 warmups at 50 ms intervals. Its first
# algorithm call creates the effect; the second runs the integer model.
LIVE_BOOTSTRAP_SECONDS = (20 - 1) * .050

SCENE_CHANGE_FRACTION = np.float32(.01)
FLOAT_SHA256 = "b7e5af532338819f98c10b6e79ae42fb425d5c6b58b161f6be02ba57a2af13f2"


@lru_cache(maxsize=2)
def float_session(*, runtime, width, height, backend="cpu"):
    import onnx
    from onnx import TensorProto, helper
    if min(width, height) != 128 or max(width, height) > 256 or max(width, height) % 16:
        raise ValueError("invalid float skin dimensions")
    data = (Path(runtime) / "research/skin-seg-224x128.onnx").read_bytes()
    if hashlib.sha256(data).hexdigest() != FLOAT_SHA256:
        raise ValueError("float skin model identity mismatch")
    source = onnx.load_model_from_string(data)
    if backend == "coreml":
        from filter_skin_coreml import coreml_session
        return coreml_session(source=source, width=width, height=height)
    if backend != "cpu":
        raise ValueError("unknown float skin backend")
    # Only the boundary dimensions change for this fully convolutional graph.

    def boundary(*, name, channels):
        return helper.make_tensor_value_info(name, TensorProto.FLOAT, [1, channels, height, width])

    view = helper.make_graph(source.graph.node, "skin", [boundary(name="data", channels=3)], [boundary(name="prob", channels=1)],
                             initializer=source.graph.initializer)
    model = helper.make_model(view, opset_imports=source.opset_import, ir_version=source.ir_version)
    session = cpu_session(data=model.SerializeToString(), optimize=False)
    if session.get_providers() != ["CPUExecutionProvider"]:
        raise ValueError("expected float skin CPU session")
    return session


def float_mask(*, tensor, session):
    data = tensor.transpose(0, 3, 1, 2).astype(np.float32) / np.float32(128)
    output = session.run(["prob"], {"data": data})[0]
    if output.shape != (1, 1, *data.shape[2:]):
        raise ValueError("float skin terminal shape mismatch")
    return alpha_texture(probabilities=output[0, 0])[..., 3]


def combine_masks(*, fresh, warped, displacement):
    # The per-pixel term is the fourth power of displacement length. The host
    # rounds the two multiply-adds as float32 and truncates the final alpha.
    x, y = displacement[..., 0], displacement[..., 1].astype(np.float64)
    magnitude = (x * x + y * y).astype(np.float32)
    divisor = (1.0 + magnitude.astype(np.float64) * magnitude).astype(np.float32)
    weight = np.minimum(np.float32(.5), np.float32(1) - np.float32(.9) / divisor)
    result = weight * (fresh.astype(np.float64) - warped) + warped
    return result.astype(np.float32).astype(np.uint8)


def filter_flow(*, flow, gray, previous):
    height, width = gray.shape
    if width != 128 or height not in (192, 208, 224, 240, 256):
        return flow.calc(gray, previous, None)

    # OpenCV 4.12 selects an extra coarse scale on tall masks. Keep level two
    # with overlapping views aligned to the 32-row DIS propagation stripes.
    step = 32
    span = 160 + height % step
    center = (span - step) // 2
    result = np.empty((height, width, 2), np.float32)
    for start in range(0, height - span + 1, step):
        end = start + span
        field = flow.calc(gray[start:end], previous[start:end], None)
        lo = 0 if start == 0 else center
        hi = span if end == height else center + step
        result[start + lo:start + hi] = field[lo:hi]
    return result


class FilterSkinSequence:
    def __init__(self, *, backend="cpu", ready=None, executor=None, on_float_load=None):
        if backend not in ("cpu", "coreml", "v50"):
            raise ValueError("unknown skin backend")
        if backend == "v50" and (executor is not None or ready is not None):
            raise ValueError("v5.0 has no floating backend")
        self.backend = backend
        if executor is not None and ready is not None:
            raise ValueError("supply a loader or a replay event source, not both")
        self.ready = ready
        self.executor = executor
        self.on_float_load = on_float_load
        self.loading = None
        self.flow = create_flow(cv=cv2)
        self.gray = None
        self.alpha = None
        self.session = None

    def _predict(self, *, tensor, runtime, integer, initial=False):
        if self.backend == "v50":
            return integer()
        if self.session is not None:
            return float_mask(tensor=tensor, session=self.session)
        options = dict(runtime=runtime, width=tensor.shape[2],
                       height=tensor.shape[1], backend=self.backend)
        # Core ML graph creation can hold the GIL. Queue it after the first
        # integer call so a blocking compile cannot complete inside that call.
        fresh = integer()
        if initial and self.executor is not None:
            if self.loading is not None:
                self.loading.cancel()
            self.loading = self.executor.submit(float_session, **options)
        # A completed load affects only the next real prediction. Synchronous
        # workers prepare the float backend at the first motion refresh.
        if self.loading is not None:
            if initial and self.backend == "coreml":
                # Bootstrap repeats can finish the load but cannot promote it.
                completed, _ = wait((self.loading,), timeout=LIVE_BOOTSTRAP_SECONDS)
                if completed:
                    self.loading.result()
            elif self.loading.done():
                self.session = self.loading.result()
                self.loading = None
        else:
            loaded = self.ready() if self.ready is not None else not initial
            if loaded:
                if self.on_float_load is not None:
                    self.on_float_load()
                self.session = float_session(**options)
        return fresh

    def process(self, *, tensor, runtime, integer):
        gray = gray_from_bgr(bgr=(tensor[0] + 128).astype(np.uint8))
        if self.gray is None or self.gray.shape != gray.shape:
            self.session = None
            self.alpha = self._predict(tensor=tensor, runtime=runtime, integer=integer, initial=True)
        elif not np.array_equal(gray, self.gray):
            displacement = filter_flow(flow=self.flow, gray=gray, previous=self.gray)
            motion = flow_motion(displacement=displacement)
            warped = propagate_alpha(alpha=self.alpha, displacement=displacement, cv=cv2)
            # The no-flow path counts changed pixels, independent of contrast.
            cut = abs(motion) < ZERO_MOTION and (
                np.float32(np.count_nonzero(gray != self.gray)) / np.float32(gray.size)
            ) >= SCENE_CHANGE_FRACTION
            if motion >= MOTION_REFRESH or cut:
                fresh = self._predict(tensor=tensor, runtime=runtime, integer=integer)
                self.alpha = fresh if cut else combine_masks(fresh=fresh, warped=warped, displacement=displacement)
            else:
                self.alpha = warped
        self.gray = gray
        return self.alpha
