"""Consume top-down RGBA and return top-down single-channel scene masks."""

import hashlib
import struct
import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort

from filter_portrait import PortraitSequence
from filter_portrait_head import expose_features, load_head
from filter_skin_worker import HEADER, input_frames

REGION = struct.Struct("<4H")
MODELS = {
    "portrait-relight": ("effect-relight-v1.onnx", 556767, "547d37ffe855b5a9d1de4b01a769ae42116fafb0669260e6af0924e7af66f513"),
    "portrait-v16": ("portrait-v16.onnx", 516928, "3671fcd32eea4b58865432006f1b33a22d390e0d12022ce619c8be5874485e2f"),
    "portrait": ("portrait-v15.onnx", 830131, "1aeb567d9d42a363fcc37ecb34c0f9f49aaf453c3f5d7e251bea9f87a3c017be"),
    "portrait-video": ("model.onnx", 8355515, "9ae521e617c72b2f28ffca88ae2a39ff411783971652ead7f3883507f79ff60d"),
    "sky": ("skyseg.onnx", 175997079, "ab9c34c64c3d821220a2886a4a06da4642ffa14d5b30e8d5339056a089aa1d39"),
}
RGB_MEAN = np.array([.485, .456, .406], np.float32)
RGB_STD = np.array([.229, .224, .225], np.float32)


def load_session(*, kind, path, with_features=False):
    name, size, digest = MODELS[kind]
    model = Path(path) / name
    if model.is_symlink() or not model.is_file() or model.stat().st_size != size:
        if kind in ("portrait-v16", "portrait-relight"):
            raise ValueError("Install Portrait Segmentation v16, Parsing and Relighting for Effects in Local Models")
        if kind == "portrait-video":
            raise ValueError("Install Video Portrait Masks for Effects in Local Models")
        raise ValueError("Install Portrait and Sky Masks in Local Models")
    with model.open("rb") as handle:
        data = handle.read(size + 1)
    if len(data) != size or hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("scene model identity mismatch")
    if kind == "portrait-video":
        from filter_video_matte import dynamic_graph
        data = dynamic_graph(data=data)
    elif with_features:
        data = expose_features(model=data)
    options = ort.SessionOptions()
    options.intra_op_num_threads = {"sky": 4, "portrait-video": 3}.get(kind, 2)
    return ort.InferenceSession(data, options, providers=["CPUExecutionProvider"])


def sky_mask(*, rgba, session):
    pixels = cv2.resize(rgba[..., :3], (320, 320))
    rgb = (pixels.astype(np.float32) / 255 - RGB_MEAN) / RGB_STD
    prediction = session.run(["1959"], {"input.1": rgb.transpose(2, 0, 1)[None]})[0]
    if prediction.shape != (1, 1, 320, 320) or not np.isfinite(prediction).all():
        raise ValueError("invalid sky segmentation output")
    return np.uint8(prediction[0, 0].clip(0, 1) * 255)


class SceneSegmenter:
    def __init__(self, *, kind, path, short):
        self.binary = kind == "portrait-binary"
        self.region = kind in ("portrait-region", "portrait-effect-region", "portrait-v16")
        if kind in ("portrait-v16", "portrait-relight") and short != 128:
            raise ValueError("expected 128 silhouette sampling")
        if self.binary or kind == "portrait-region":
            if short != 128:
                raise ValueError("expected 128 silhouette sampling")
            kind = "portrait"
        effect = kind in ("portrait-effect", "portrait-effect-region")
        if effect:
            if short != 360:
                raise ValueError("expected 360 portrait effect sampling")
            kind = "portrait"
        video = kind == "portrait-video"
        if video and short != 360:
            raise ValueError("expected 360 video portrait sampling")
        if kind not in MODELS or short not in ((320,) if kind == "sky" else (128, 192, 360)):
            raise ValueError("unsupported scene sampling profile")
        if cv2.__version__ != "4.12.0":
            raise ValueError("expected OpenCV 4.12.0")
        cv2.setNumThreads(1)
        head = load_head(path=path) if kind == "portrait" and (effect or short == 128) else None
        self.session = load_session(kind=kind, path=path, with_features=head is not None)
        if video:
            from filter_video_matte import VideoMatte
            self.portrait = VideoMatte(session=self.session)
            return
        self.portrait = (PortraitSequence(session=self.session, short=short, head=head,
                                         single_pass=effect, track=kind != "portrait-v16")
                         if kind in ("portrait", "portrait-v16", "portrait-relight") else None)

    def frame(self, rgba):
        if self.portrait is not None:
            matte = self.portrait.frame(rgba=rgba)
            # Bounds are computed before the soft edge is quantized to zero.
            return self.portrait.binary if self.binary else matte
        return sky_mask(rgba=rgba, session=self.session)


def region_bytes(*, bounds):
    if bounds is None:
        return REGION.pack(0, 0, 0, 0)
    # The portrait tracker stores inclusive spans. Send half-open edges before softening.
    x, y, dx, dy = bounds
    return REGION.pack(x, y, x + dx + 1, y + dy + 1)


def serve(*, reader, writer, segmenter, include_region=False):
    for rgba in input_frames(reader=reader):
        mask = segmenter.frame(rgba)
        suffix = region_bytes(bounds=segmenter.portrait.bounds) if include_region else b""
        writer.write(HEADER.pack(mask.shape[1], mask.shape[0]) + mask.tobytes() + suffix)
        writer.flush()


if __name__ == "__main__":
    worker = SceneSegmenter(kind=sys.argv[3], path=sys.argv[2], short=int(sys.argv[1]))
    serve(reader=sys.stdin.buffer, writer=sys.stdout.buffer, segmenter=worker,
          include_region=worker.region)
