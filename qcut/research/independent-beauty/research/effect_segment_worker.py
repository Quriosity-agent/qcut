"""Produce native-resolution RGBA feature textures for independent video effects."""
from pathlib import Path
import sys

import cv2
import numpy as np

from algorithm_frame import resize_bgr_q7, resize_rgba, resize_via_blit
from effect_face_worker import effect_algorithm_size, serve, validate_size
from effect_mask_network import checked_model, load_mask_network


MODELS = {
    "light-normal": ("effect-normal-v1.onnx", 1528458,
                     "72ed85f6296812fac47db5446acbc512f63662995e65e09dd3458f7404c4816e"),
    "light-depth": ("effect-light-depth-v1.onnx", 3194665,
                    "d30936a6c79b5850d25dea0c4db4944a00609c582e0b9b9d64662582de94ea47"),
    "scene-normal": ("effect-scene-normal-v1.onnx", 306764,
                     "c9f132b55a6c7056f99dc3d69b2bca1ebbd4b68f25bf7012d838c26252abb2bb"),
    "parsing": ("effect-human-parsing-v1.npz", 478692,
                "2a8944cfd0f89331c77d8792fde349f5e668583595ce07cb1d8ff1028d943417"),
    "hair": ("effect-hair-skin-v1.npz", 54577,
             "33fd8b6c93fec2ee5dd8d3c9f961603a41ddc1f87a1f447d9990c122193627de"),
}


def segment_layout(*, mode, width, height):
    if type(width) is not int or type(height) is not int or mode not in (*MODELS, "hair-compact"):
        raise ValueError("invalid segment layout")
    validate_size(width, height)
    if mode in ("light-normal", "light-depth"):
        from effect_light_sequence import lighting_layout
        return lighting_layout(normal=mode == "light-normal", width=width, height=height)
    if mode == "scene-normal":
        return 128, 224
    short, long = sorted((width, height))
    if mode == "parsing":
        small, large = max(1, (28 * short + long) // (2 * long)) * 16, 224
    else:
        small, large = 128, min(256, ((128 * long // short + 8) // 16) * 16)
    return (small, large) if width <= height else (large, small)


def pack_planes(*, probabilities):
    if probabilities.ndim != 3 or probabilities.shape[2] != 2 or not np.isfinite(probabilities).all():
        raise ValueError("invalid segment output")
    packet = np.empty((*probabilities.shape[:2], 4), np.uint8)
    packet[..., :2] = probabilities if probabilities.dtype == np.uint8 else np.uint8(probabilities.clip(0, 1) * 255)
    packet[..., 2] = 0
    packet[..., 3] = 255
    return packet.tobytes()


class SegmentReader:
    def __init__(self, *, mode, size, predict):
        self.mode, self.size, self.predict = mode, size, predict
        self.sequence = None
        if mode == "parsing":
            from effect_parsing_sequence import ParsingSequence
            self.sequence = ParsingSequence(size=(size[0] // 2, size[1] // 2))

    def reset(self):
        if self.sequence is not None:
            self.sequence.reset()

    def __call__(self, *, rgba):
        h, w = rgba.shape[:2]
        source = effect_algorithm_size(width=w, height=h, head_segment=self.mode == "parsing",
                                       multi_face=True, lumi=self.mode == "hair")
        if self.mode == "parsing":
            blit = resize_via_blit(frame=rgba, blit=source, size=self.size)
            bgr = blit[..., 2::-1].astype(np.int16) - 128
            storage = 2
        else:
            image = rgba if source == (w, h) else resize_rgba(frame=rgba, size=source)
            blit = cv2.resize(image, self.size, interpolation=cv2.INTER_NEAREST)
            bgr = (blit[..., 2::-1].astype(np.int16) - 128).astype(np.int8)
            storage = 1
        with np.errstate(over="ignore", invalid="ignore", divide="ignore"):
            output = self.predict(inputs={"data": (bgr[None], [storage, 7])})
        if self.mode == "parsing":
            planes = output["final"]["data"][0, :, :, 4:6]
        else:
            planes = np.concatenate([output[key]["data"][0] for key in ("hair_1", "skin")], axis=2)
        scale = 2 if self.mode == "parsing" else 1
        if planes.shape != (self.size[1] // scale, self.size[0] // scale, 2):
            raise ValueError("unexpected segmentation dimensions")
        if self.sequence is not None:
            planes = self.sequence.track(rgba=rgba, blit=source, probabilities=planes)
        return pack_planes(probabilities=planes)


class SceneNormal:
    def __init__(self, *, session):
        self.session = session

    def reset(self):
        pass

    def __call__(self, *, rgba):
        h, w = rgba.shape[:2]
        size = effect_algorithm_size(width=w, height=h)
        frame = resize_rgba(frame=rgba, size=size) if size != (w, h) else rgba
        bgr = resize_bgr_q7(bgr=frame[..., 2::-1], size=(128, 224))
        src = bgr.transpose(2, 0, 1)[None].astype(np.float32) * np.float32(1 / 255)
        result, = self.session.run(["model.model.2.1.2"], {"data": src})
        if result.shape != (1, 3, 224, 128) or not np.isfinite(result).all():
            raise ValueError("invalid scene normal output")
        # The 8x8 reflect pass consumes clipped bytes, never the unbounded float field.
        rgb = np.rint((result[0].transpose(1, 2, 0).clip(-1, 1) + 1) * 127.5).astype(np.uint8)
        return cv2.cvtColor(cv2.blur(rgb, (8, 8)), cv2.COLOR_RGB2RGBA).tobytes()


def make_reader(*, root, mode, size, matte_root=None, flow_path=None):
    name, length, digest = MODELS[mode.removesuffix("-compact")]
    options = dict(path=Path(root) / name, name=name, size=length, digest=digest)
    if mode in ("light-normal", "light-depth"):
        from effect_light_sequence import LightingSequence, lighting_matte
        from independent_session_cache import cpu_session
        if (mode == "light-normal") != bool(matte_root):
            raise ValueError("invalid lighting silhouette dependency")
        silhouette = lighting_matte(path=matte_root) if matte_root else None
        session = cpu_session(data=checked_model(**options), optimize=True, intra_threads=2)
        return LightingSequence(session=session, size=size, silhouette=silhouette, flow_path=flow_path)
    if mode == "scene-normal":
        from independent_session_cache import cpu_session
        return SceneNormal(session=cpu_session(data=checked_model(**options), optimize=True))
    predict = load_mask_network(**options, width=size[0], height=size[1])
    return SegmentReader(mode=mode, size=size, predict=predict)


def segment_options(*, mode, extra):
    flow_path = None
    if mode in ("light-normal", "light-depth") and extra[-2:-1] == ["--lighting-flow"]:
        flow_path = extra[-1]
        extra = extra[:-2]
    if len(extra) != int(mode == "light-normal") or "--lighting-flow" in extra or flow_path == "":
        raise ValueError("invalid segment arguments")
    return dict(matte_root=extra[0] if extra else None, flow_path=flow_path)


def main():
    mode, root, w, h, *extra = sys.argv[1:]
    options = segment_options(mode=mode, extra=extra)
    width, height = int(w), int(h)
    size = segment_layout(mode=mode, width=width, height=height)
    cv2.setNumThreads(1)
    serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=width, height=height,
          detect=make_reader(mode=mode, size=size, root=root, **options),
          managed=True, encode=lambda value: value)


if __name__ == "__main__":
    main()
