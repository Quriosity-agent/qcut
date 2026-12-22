"""Serial, model-only inference for QCut dual-LUT filters. Wire pixels are bottom-up on output."""
import struct
import sys
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np

from facefitting_infer import native_images
from filter_skin_sampling import sampled_tensor
from filter_skin_sequence import FilterSkinSequence
from skin_mask_frontend import MODELS, infer_skin_texture, load_skin_session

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
BLITS = {128: 224, 360: 640}
HEADER = struct.Struct("<II")


def validate_size(*, width, height):
    if (type(width) is not int or type(height) is not int or
            not 1 <= min(width, height) <= max(width, height) <= 4096 or width * height > 1920 * 1080):
        raise ValueError("invalid filter image dimensions")


def blit_size(*, width, height, short):
    validate_size(width=width, height=height)
    if short not in BLITS:
        raise ValueError("unknown filter blit")
    # Fit the smaller reduction, preserving both minimum edges without upscaling.
    small, large = sorted((width, height))
    long = BLITS[short]
    if small <= short or large <= long:
        return width, height
    if small * long >= large * short:
        x, y = long, small * long // large
    else:
        x, y = large * short // small, short
    return (x, y) if width >= height else (y, x)


def filter_tensor(*, rgba, short):
    height, width = rgba.shape[:2]
    size = blit_size(width=width, height=height, short=short)
    return sampled_tensor(rgba=rgba, size=size)


@lru_cache(maxsize=2)
def session_for(*, runtime, width, height):
    session, _, _ = load_skin_session(
        runtime=runtime, width=width, height=height, expected_hash=FILTER_MODELS[width, height])
    return session


def render(*, rgba, short, runtime, sequence=None):
    tensor = filter_tensor(rgba=rgba, short=short)
    height, width = tensor.shape[1:3]
    def integer():
        session = session_for(runtime=runtime, width=width, height=height)
        return infer_skin_texture(session=session, tensor=tensor)[..., 3]

    mask = integer() if sequence is None else sequence.process(tensor=tensor, runtime=runtime, integer=integer)
    images = native_images()
    forbidden = ("/PrivateRuntimes/Jianying", "/VideoFusion-macOS.app/", "/libAGFX.dylib")
    if images["private_native_images"] or any(key in path for key in forbidden for path in images["loaded_images"]):
        raise RuntimeError("private runtime loaded into the independent filter worker")
    return mask


def serve(*, reader, writer, short, runtime, backend="cpu", executor=None):
    if cv2.__version__ != "4.12.0":
        raise ValueError("expected OpenCV 4.12.0")
    cv2.setNumThreads(1)
    sequence = FilterSkinSequence(backend=backend, executor=executor)
    while header := reader.read(HEADER.size):
        if len(header) != HEADER.size:
            raise ValueError("truncated filter header")
        width, height = HEADER.unpack(header)
        validate_size(width=width, height=height)
        data = reader.read(width * height * 4)
        if len(data) != width * height * 4:
            raise ValueError("truncated filter RGBA input")
        mask = render(rgba=np.frombuffer(data, np.uint8).reshape(height, width, 4), short=short, runtime=runtime, sequence=sequence)
        writer.write(HEADER.pack(mask.shape[1], mask.shape[0]) + mask.tobytes())
        writer.flush()


if __name__ == "__main__":
    from concurrent.futures import ThreadPoolExecutor
    from contextlib import nullcontext

    backend = sys.argv[3] if len(sys.argv) > 3 else "cpu"
    live = sys.argv[4:] == ["--async-init"]
    if sys.argv[4:] and (not live or backend != "coreml"):
        raise ValueError("expected --async-init with Core ML")
    with (ThreadPoolExecutor(max_workers=1) if live else nullcontext()) as loader:
        serve(reader=sys.stdin.buffer, writer=sys.stdout.buffer, short=int(sys.argv[1]),
              runtime=Path(sys.argv[2]), backend=backend, executor=loader)
