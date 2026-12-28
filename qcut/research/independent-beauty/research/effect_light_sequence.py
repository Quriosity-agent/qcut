"""Temporal lighting textures for the normal and depth materials."""

import cv2
import numpy as np

from algorithm_frame import flow_luma, resize_rgba
from effect_face_worker import effect_algorithm_size
from effect_light_flow import LightingFlow
from filter_portrait import PortraitSequence


def lighting_layout(*, normal, width, height):
    w, h = effect_algorithm_size(width=width, height=height, lumi=True, multi_face=True)
    length = 400 if normal else 384
    long = max(w, h)

    def tiles(side):
        # Math.round(400 / 32) is 13 in the package, 12 with Python's round.
        return max(1, (side * length + long * 16) // (long * 32)) * 32

    return tiles(w), tiles(h)


def lighting_matte(*, path):
    from filter_scene_worker import load_session
    from filter_portrait_head import PortraitHead, load_head

    session = load_session(kind="portrait", path=path, with_features=True)
    head = load_head(path=path)
    if head is None:
        raise ValueError("missing portrait presence classifier")
    parameters = np.concatenate((head.weights.ravel(), head.bias))
    return lambda: PortraitSequence(session=session, head=PortraitHead(parameters=parameters),
                                    short=360, single_pass=True)


class LightingSequence:
    def __init__(self, *, session, size, silhouette=None, flow_path=None):
        self.session, self.size = session, size
        self.silhouette = silhouette
        self.normal = silhouette is not None
        self.weight = np.float32(.7 if self.normal else .8)
        y, x = np.indices(size[::-1], np.float32)
        self.grid = np.stack([x, y], axis=2)
        self.flow = LightingFlow(size=size, normal=self.normal, flow_path=flow_path)
        self.reset()

    def reset(self):
        self.previous = self.gray = None
        self.matte = self.silhouette() if self.normal else None
        self.flow.prior = None

    def predict(self, *, image):
        if self.normal:
            pixels = image[..., 2::-1].astype(np.float32) * np.float32(1 / 225)
            output, channels = "up3.2", 3
        else:
            pixels = image[..., :3].astype(np.float32) * np.float32(.0078) - 1
            output, channels = "Sigmoid_294", 1
        result, = self.session.run([output], {"data": pixels.transpose(2, 0, 1)[None]})
        if result.shape != (1, channels, *self.size[::-1]) or not np.isfinite(result).all():
            raise ValueError("invalid lighting field")
        return result[0].transpose(1, 2, 0) if self.normal else result[0, 0]

    def track(self, *, image, current):
        gray = flow_luma(image=image)
        if self.previous is not None:
            # Both scripts map the current frame into the preceding frame.
            flow = self.flow.calc(gray, self.gray)
            mapped = cv2.remap(self.previous, self.grid + flow, None, cv2.INTER_LINEAR,
                               borderMode=cv2.BORDER_REPLICATE)
            current = mapped * self.weight + current * np.float32(1 - self.weight)
        self.previous, self.gray = current, gray
        return current

    def __call__(self, *, rgba):
        h, w = rgba.shape[:2]
        blit = effect_algorithm_size(width=w, height=h, lumi=True, multi_face=True)
        frame = rgba if blit == (w, h) else resize_rgba(frame=rgba, size=blit)
        image = resize_rgba(frame=frame, size=self.size)
        field = self.track(image=image, current=self.predict(image=image))
        if self.normal:
            texture = np.empty((*field.shape[:2], 4), np.uint8)
            texture[..., :3] = np.rint((field.clip(-1, 1) + 1) * 127.5).astype(np.uint8)
            mask = self.matte.frame(rgba=rgba)
            texture[..., 3] = cv2.resize(mask, self.size, interpolation=cv2.INTER_LINEAR_EXACT)
        else:
            plane = cv2.normalize(field, None, 0, 255, cv2.NORM_MINMAX, cv2.CV_8U)
            texture = cv2.cvtColor(plane, cv2.COLOR_GRAY2RGBA)
        return texture.tobytes()
