"""Relative scene depth for effects. Keep the recurrent plane in float32 until upload."""
import hashlib
import io
from pathlib import Path
import sys

import cv2
import numpy as np

from body_espresso_fixed import prepare_network
from effect_face_worker import effect_algorithm_size, serve, validate_size


MODEL = "effect-depth-v1.npz"
SIZE = 1106724
DIGEST = "78bee3412004ce4e3dc1db85f6e88c3c0e2a441d39f79128310e2a64d68124b0"


def depth_layout(*, width, height):
    if type(width) is not int or type(height) is not int:
        raise ValueError("expected integer dimensions")
    validate_size(width, height)
    width, height = effect_algorithm_size(width=width, height=height)
    longest = max(width, height)

    def edge(side):
        return max(1, (10 * side + longest) // (2 * longest)) * 32

    return edge(width), edge(height)


def load_network(*, path, width, height):
    if path.name != MODEL or path.is_symlink() or not path.is_file() or path.stat().st_size != SIZE:
        raise ValueError("missing scene depth network")
    with path.open("rb") as stream:
        data = stream.read(SIZE + 1)
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError("invalid scene depth weights")
    with np.load(io.BytesIO(data), allow_pickle=False) as pack:
        text = pack["structure"].tobytes().decode("utf8")
        arena = pack["parameters"].tobytes()
    text = text.replace("DataV2 data 1 160 160 ", f"DataV2 data 1 {height} {width} ", 1)

    network = prepare_network(text=text, arena=arena)

    def predict(*, rgb):
        values = rgb.astype(np.int16)[None] - 128
        with np.errstate(over="ignore", invalid="ignore", divide="ignore"):
            disparity = network(inputs={"data": (values, [2, 7])})["disp"]["data"]
        return disparity.reshape(height, width).astype(np.float32)

    return predict


class DepthTracker:
    def __init__(self, *, size, predict, normalize=False):
        self.normalize = normalize
        self.size = size
        self.predict = predict
        self.grid = np.indices(size[::-1], np.float32)[::-1].transpose(1, 2, 0)
        self.reset()

    def reset(self):
        self.flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST)
        self.previous = None
        self.previous_gray = None

    def __call__(self, *, rgba):
        height, width = rgba.shape[:2]
        target = effect_algorithm_size(width=width, height=height)
        source = rgba[:, :, :3]
        if target != (width, height):
            source = cv2.resize(source, target, interpolation=cv2.INTER_LINEAR)
        rgb = cv2.resize(source, self.size, interpolation=cv2.INTER_NEAREST)
        gray = ((rgb.astype(np.int32) @ [77, 150, 29]) >> 8).astype(np.uint8)
        raw = self.predict(rgb=rgb)
        if raw.shape != gray.shape or not np.isfinite(raw).all():
            raise ValueError("invalid disparity plane")
        current = cv2.normalize(raw, None, 0, 1, cv2.NORM_MINMAX, cv2.CV_32F)
        if self.previous is not None:
            # Native estimates forward flow, then subtracts it at the destination pixel.
            motion = self.flow.calc(self.previous_gray, gray, None)
            prior = cv2.remap(self.previous, self.grid - motion, None, cv2.INTER_LINEAR,
                              borderMode=cv2.BORDER_REPLICATE)
            current = cv2.addWeighted(prior, .8, current, .2, 0)
        self.previous_gray, self.previous = gray, current
        if self.normalize:
            return cv2.normalize(current, None, 0, 255, cv2.NORM_MINMAX, cv2.CV_8U).tobytes()
        return (current.clip(0, 1) * 255).astype(np.uint8).tobytes()


def main():
    path, w, h, *flags = sys.argv[1:]
    if flags and flags != ["--normalize"]:
        raise ValueError("invalid scene depth option")
    width, height = int(w), int(h)
    cv2.setNumThreads(1)
    size = depth_layout(width=width, height=height)
    network = load_network(path=Path(path), width=size[0], height=size[1])
    reader = DepthTracker(size=size, predict=network, normalize=bool(flags))
    serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=width, height=height,
          detect=reader, managed=True, encode=lambda response: response)


if __name__ == "__main__":
    main()
