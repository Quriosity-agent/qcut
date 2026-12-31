"""Serial, model-only inference for QCut dual-LUT filters. Wire pixels are bottom-up on output."""
import hashlib
import os
import struct
import sys
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np

from facefitting_infer import native_images
from filter_skin_sampling import sampled_tensor
from filter_skin_sequence import FilterSkinSequence
from skin_mask_frontend import MODELS, infer_skin_texture, load_skin_session, skin_cpu_session

# Filter-only profiles must not change the accepted Beauty Lab input shapes.
FILTER_MODELS = {
    **MODELS,
    (128, 192): "910a1511e82ca510340330fcc794c0636c6f71a2539ce30d272d53eb59911fe2",
    (128, 208): "7e45b15e347582362c9f46a0feabb7836fc9213e3b7880b6f4acb90a0b9a0d57",
    (128, 256): "86b6a8f0b41a53c83dab9242526afa836679a4a9d634706f261cf1a0f2f12125",
    (144, 128): "b9c1345f303b00e9daa516a7d446ed7492f506b097d074ac45901ea0f4483941",
    (160, 128): "4ff92073c74321df469c2fe79fd63b54731f083727ad8256507b9cfcb17e2972",
    (176, 128): "b0b63c237a5b746c28e563c128e2eeffbf09a72264c4b942de7746412b2bdd6d",
    (192, 128): "d89ea1b6191acb521e881764b387bb4c48d2c59435bc68b5cdb090399851531c",
    (208, 128): "1f07d9ce5bd4195896628aa5debdb56290325468e0c6acad2515529ef7ad8f1a",
    (240, 128): "a1f1b3639caff7f3bdbaef279957b735cfe15c67ba358b5538fd2597a7993094",
    (256, 128): "08e832d8e2caeb0c4d79a7c47d17258174986a1a02db4c9a7f549cf0951ddc78",
}
V50_MODELS = {
    (224, 128): "2f31d79c49100fbc5e35609a891c8959f1ba8d6265b72fe68be93effca0be383",
    (128, 224): "f3e1f52f38fee9d567bf1f34aeb1c73bc4e2423070b525937c3bc5449c6c507d",
}
V50_BYTES = 2_100_807
V51_EXTRA_BYTES = 1_961_883
BLITS = {128: 224, 360: 640}
HEADER = struct.Struct("<II")


class UnsupportedV50Shape(ValueError):
    """The current frame cannot use either pinned v5.0 model."""


def validate_size(*, width, height):
    if (type(width) is not int or type(height) is not int or
            not 1 <= min(width, height) <= max(width, height) <= 4096 or width * height > 1920 * 1080):
        raise ValueError("invalid filter image dimensions")


def blit_size(*, width, height, short, swing=False):
    validate_size(width=width, height=height)
    if short not in BLITS:
        raise ValueError("unknown filter blit")
    # Fit the smaller reduction, preserving both minimum edges without upscaling.
    small, large = sorted((width, height))
    long = BLITS[short]
    if swing and short == 128:
        # Swing promotes 128x224 to a 224-pixel short side before inference.
        short = 224
    if small <= short or large <= long:
        return width, height
    if small * long >= large * short:
        x, y = long, small * long // large
    else:
        x, y = large * short // small, short
    return (x, y) if width >= height else (y, x)


def filter_tensor(*, rgba, short, swing=False):
    height, width = rgba.shape[:2]
    size = blit_size(width=width, height=height, short=short, swing=swing)
    return sampled_tensor(rgba=rgba, size=size, swing=swing)


@lru_cache(maxsize=2)
def session_for(*, runtime, width, height):
    extra = os.environ.get("QCUT_FILTER_V51_SHAPES")
    if extra and (width, height) not in MODELS:
        model = Path(extra) / f"skin-mask-integer-{width}x{height}.onnx"
        if model.is_symlink():
            raise ValueError("linked v5.1 filter shape")
        if model.is_file():
            with model.open("rb") as handle:
                data = handle.read(V51_EXTRA_BYTES + 1)
            if len(data) != V51_EXTRA_BYTES or hashlib.sha256(data).hexdigest() != FILTER_MODELS[width, height]:
                raise ValueError("v5.1 filter shape identity mismatch")
            return skin_cpu_session(data=data, shape=[1, height, width, 3])
        if not (Path(runtime) / "research" / model.name).is_file():
            raise ValueError("Install Filter Skin Masks v5.1 in Local Models")
    session, _, _ = load_skin_session(
        runtime=runtime, width=width, height=height, expected_hash=FILTER_MODELS[width, height])
    return session


@lru_cache(maxsize=2)
def v50_session(*, runtime, width, height):
    expected = V50_MODELS.get((width, height))
    if expected is None:
        raise ValueError("unverified v5.0 skin dimensions")
    model = Path(runtime) / f"v50-{width}x{height}.onnx"
    if model.is_symlink() or not model.is_file():
        raise ValueError("local v5.0 skin model required")
    with model.open("rb") as handle:
        data = handle.read(V50_BYTES + 1)
    if len(data) != V50_BYTES or hashlib.sha256(data).hexdigest() != expected:
        raise ValueError("v5.0 skin model identity mismatch")
    return skin_cpu_session(data=data, shape=[1, height, width, 3])


def render(*, rgba, short, runtime, sequence=None, swing=False):
    tensor = filter_tensor(rgba=rgba, short=short, swing=swing)
    height, width = tensor.shape[1:3]
    v50 = sequence is not None and sequence.backend == "v50"
    if v50 and (width, height) not in V50_MODELS:
        raise UnsupportedV50Shape(f"unsupported v5.0 mask {width}x{height}; expected 224x128 or 128x224")
    load = v50_session if v50 else session_for

    def integer():
        session = load(runtime=runtime, width=width, height=height)
        return infer_skin_texture(session=session, tensor=tensor)[..., 3]

    mask = integer() if sequence is None else sequence.process(tensor=tensor, runtime=runtime, integer=integer)
    images = native_images()
    forbidden = ("/PrivateRuntimes/Jianying", "/VideoFusion-macOS.app/", "/libAGFX.dylib")
    if images["private_native_images"] or any(key in path for key in forbidden for path in images["loaded_images"]):
        raise RuntimeError("private runtime loaded into the independent filter worker")
    return mask[::-1] if swing else mask


def input_frames(*, reader, allow_reset=False):
    while header := reader.read(HEADER.size):
        if len(header) != HEADER.size:
            raise ValueError("truncated filter header")
        width, height = HEADER.unpack(header)
        if allow_reset and width == height == 0:
            yield None
            continue
        validate_size(width=width, height=height)
        data = reader.read(width * height * 4)
        if len(data) != width * height * 4:
            raise ValueError("truncated filter RGBA input")
        yield np.frombuffer(data, np.uint8).reshape(height, width, 4)
        del data


def serve(*, reader, writer, short, runtime, backend="cpu", executor=None, swing=False, warm_swing=False):
    if cv2.__version__ != "4.12.0":
        raise ValueError("expected OpenCV 4.12.0")
    if warm_swing and (not swing or short != 360 or executor is not None):
        raise ValueError("expected synchronous 360 Swing initialization")
    if swing and backend != "coreml":
        raise ValueError("Swing sampling requires Core ML")
    if backend == "v50" and short != 360:
        raise ValueError("expected v5.0 360 blit")
    cv2.setNumThreads(1)
    if executor is not None and backend == "coreml":
        # Keep Python library import latency out of the backend handoff race.
        from importlib import import_module
        import_module("filter_skin_coreml")

    managed = os.environ.get("QCUT_EFFECT_MASK_PROTOCOL") == "1"
    if managed and (backend not in ("cpu", "coreml") or short != 360 or warm_swing):
        raise ValueError("expected a 360 camera skin worker")

    def loading_float():
        writer.write(b"QSKINFLT")
        writer.flush()

    sequence = FilterSkinSequence(backend=backend, executor=executor, ready=(lambda: True) if warm_swing else None,
                                  on_float_load=loading_float if managed else None)
    if managed:
        writer.write(b"QMASKRDY")
        writer.flush()
    for rgba in input_frames(reader=reader):
        try:
            mask = render(rgba=rgba, short=short, runtime=runtime, sequence=sequence, swing=swing)
        except UnsupportedV50Shape:
            # A zero header rejects just this frame. Never propagate history across the gap.
            sequence = FilterSkinSequence(backend=backend, executor=executor)
            writer.write(HEADER.pack(0, 0))
        else:
            writer.write(HEADER.pack(mask.shape[1], mask.shape[0]) + mask.tobytes())
        writer.flush()


if __name__ == "__main__":
    from concurrent.futures import ThreadPoolExecutor
    from contextlib import nullcontext

    backend = sys.argv[3] if len(sys.argv) > 3 else "cpu"
    flags = sys.argv[4:]
    if flags and (backend != "coreml" or flags not in (["--swing-warm"], ["--swing"], ["--async-init"], ["--swing", "--async-init"])):
        raise ValueError("expected --swing or --async-init with Core ML")
    live = "--async-init" in flags
    with (ThreadPoolExecutor(max_workers=1) if live else nullcontext()) as loader:
        serve(reader=sys.stdin.buffer, writer=sys.stdout.buffer, short=int(sys.argv[1]),
              runtime=Path(sys.argv[2]), backend=backend, executor=loader, swing="--swing" in flags or "--swing-warm" in flags,
              warm_swing="--swing-warm" in flags)
