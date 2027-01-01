"""Build local, seekable RGBA media for the independent AE and sequence renderers."""

import argparse
import json
import math
import os
from pathlib import Path
import re
import struct
import tempfile
import zlib

CATALOG = (Path(__file__).resolve().parents[2] / "electron" / "native-pipeline"
           / "transitions" / "ae-media-recipes.json")
DEFAULT_ROOT = Path.home() / "Library/Application Support/QCut/TransitionMedia/v1"
HEADER_SIZE = 128
MAX_FRAMES = 300


def float32(value):
    try:
        return struct.unpack("<f", struct.pack("<f", value))[0]
    except (OverflowError, struct.error) as error:
        raise ValueError("Invalid aspect bound") from error


def valid_name(name):
    return isinstance(name, str) and re.fullmatch(r"[A-Za-z0-9_+ -]+(?:\.(?:mp4|png|jpg))?", name)


def sequence_frames(folder, *, expected=None, keep_rgb=False, jpeg=False):
    import numpy as np
    from PIL import Image

    if folder.suffix in (".png", ".jpg") and folder.is_file():
        paths = [folder]
    else:
        paths = sorted(folder.glob("*.jpg" if jpeg else "*.png"))
    if expected is not None:
        indexed = {}
        for path in paths:
            if path.name.startswith("._"):
                continue
            match = re.search(r"(\d+)$", path.stem)
            if not match or int(match[1]) in indexed:
                raise ValueError("Invalid or duplicate sequence frame number")
            indexed[int(match[1])] = path
        first = min(indexed, default=-1)
        if sorted(indexed) != list(range(first, first + expected)):
            raise ValueError("Missing or unexpected sequence frames")
        paths = [indexed[key] for key in sorted(indexed)]
    if not 1 <= len(paths) <= MAX_FRAMES:
        raise ValueError(f"Invalid sequence length in {folder}")
    for path in paths:
        if path.is_symlink() or not path.is_file():
            raise ValueError(f"Invalid sequence entry {path}")
        with Image.open(path) as image:
            if image.format != ("JPEG" if jpeg or path.suffix == ".jpg" else "PNG") or max(image.size) > 4096:
                raise ValueError(f"Invalid frame {path}")
            pixels = np.array(image.convert("RGBA"))
        if keep_rgb:
            yield pixels
            continue
        rgb = pixels[:, :, :3].astype(np.uint16)
        pixels[:, :, :3] = (rgb * (pixels[:, :, 3:].astype(np.uint16) + 1)) >> 8
        yield pixels


def media_path(root, asset):
    if not valid_name(asset):
        raise ValueError("Invalid media name")
    folder = root / {".mp4": "video", ".png": "images", ".jpg": "images"}.get(Path(asset).suffix, "seq")
    path = (folder / asset).resolve(strict=True)
    if not path.is_relative_to(root.resolve()):
        raise ValueError("Media must be inside the resource directory")
    return path


def input_assets(recipe, op, port):
    graph = recipe.get("graph", ())
    plates = {
        node["inputs"][port]
        for node in graph if node["op"] == op and len(node.get("inputs") or ()) > port
    }
    return {
        layer["asset"]
        for node in graph if node["id"] in plates
        for layer in node.get("layers", ()) if layer.get("asset")
    }


def matte_assets(recipe):
    # A one-level mask error can redirect a sprite across several pixels.
    return input_assets(recipe, "soft-key", 0) | input_assets(recipe, "dust-disperse", 1)


def wave_maps(recipe):
    return input_assets(recipe, "wave", 2)


def media_frames(root, asset, packed, *, wave_map=False, soft_key=False):
    if asset == "time-prism-curves":
        from import_time_prism import curves
        return curves(root)
    path = media_path(root, asset)
    if asset.endswith(".mp4"):
        from ae_video import decode_video
        return decode_video(path, packed, wave_map=wave_map, soft_key=soft_key)
    return sequence_frames(path)


def plate_clock(root, asset):
    from ae_video_clock import video_clock
    return video_clock(media_path(root, asset))


def line(stream, *fields):
    text = " ".join(map(str, fields))
    if len(text) > 480 or "\n" in text:
        raise ValueError("Invalid layer record")
    stream.write((text + "\n").encode("ascii"))


def write_texture(stream, frames):
    import numpy as np

    offset = stream.tell()
    stream.write(bytes(12))
    count = 0
    size = None
    for frame in frames:
        height, width, channels = frame.shape
        if (not 1 <= min(width, height) <= max(width, height) <= 4096 or
                channels != 4 or frame.dtype != np.uint8 or count >= MAX_FRAMES):
            raise ValueError("Unsupported RGBA texture")
        if size is None:
            size = (width, height)
        if size != (width, height):
            raise ValueError("Texture dimensions changed within a sequence")
        compressed = zlib.compress(frame.tobytes(), level=1)
        stream.write(struct.pack("<I", len(compressed)))
        stream.write(compressed)
        count += 1
    if not count:
        raise ValueError("Empty layer")
    end = stream.tell()
    stream.seek(offset)
    stream.write(struct.pack("<III", *size, count))
    stream.seek(end)
    return size[0] * size[1]


COMPOSITE_FILTERS = ("prism", "rotate-hold", "gaussian")


def write_filter(stream, effect, source, matte, token):
    kind = effect.get("kind")
    options = {
        "wipe": {"angle", "feather"}, "circle": {"feather", "angle"},
        "sharpen": {"radius", "strength", "quality"},
        "prism": set(), "rotate-hold": set(), "gaussian": set(), "exposure": set(),
    }
    low, high = {"gaussian": (0, 200), "rotate-hold": (-360, 360), "exposure": (-16, 16)}.get(kind, (0, 1))
    if kind not in options or set(effect) - options[kind] - {"kind", "keys", "smooth"}:
        raise ValueError("Unknown media filter or parameter")
    if not isinstance(effect.get("smooth", False), bool) or (kind == "rotate-hold" and effect.get("smooth")):
        raise ValueError("Invalid filter interpolation")
    keys = effect.get("keys", [])
    angle, feather = effect.get("angle", 0), effect.get("feather", 0)
    radius, strength = effect.get("radius", 0), effect.get("strength", 0)
    quality = effect.get("quality", .2)
    if kind == "sharpen":
        target = matte.endswith("luma") or (source == "image" and not keys)
        if ((keys and not 2 <= len(keys) <= 8) or not target or
                not (0 < radius <= 1 and 0 <= strength <= 1 and .1 <= quality <= 1)):
            raise ValueError("Invalid sharpening parameters")
    else:
        limit = 16 if kind == "rotate-hold" else 8
        if (not 2 <= len(keys) <= limit or source == "image" or matte != "none" or
                (kind == "circle" and not (-1440 <= angle <= 1440 and 0 <= feather <= 1)) or
                (kind == "wipe" and not (-360 <= angle <= 360 and 0 < feather <= 1))):
            raise ValueError("Invalid transition filter")
    operation = "sharpen-quality" if quality != .2 else kind
    line(stream, token, operation, angle, feather, radius, strength,
         int(effect.get("smooth", False)), len(keys))
    if quality != .2:
        line(stream, quality)
    previous = -1
    for time, value in keys:
        if not (0 <= time <= 60 and time > previous and low <= value <= high):
            raise ValueError("Invalid filter keyframe")
        line(stream, time, value)
        previous = time


def write_video_seek(stream, layer, clock):
    from ae_graph import write_track

    if ("seqTime" in layer and ("offset" in layer or "span" in layer)):
        raise ValueError("A video time track replaces offset and span")
    line(stream, clock.frames, int("seqTime" in layer))
    for name in ("speed", "globalSpeed"):
        write_track(stream, line, layer.get(name, 1), (1, -100, 100))
    if "seqTime" in layer:
        write_track(stream, line, layer["seqTime"], (0, 0, 60))
    if clock.seek_table and len(clock.seek_table) != clock.frames:
        raise ValueError("Invalid video seek table")
    for index in clock.seek_table:
        line(stream, index)


def write_layer(stream, layer, textures, *, clock=None):
    source = layer["source"]
    matte = layer.get("matte", "none")
    if source not in ("A", "B", "image", "composite") or matte not in (
            "none", "alpha", "luma", "inverse-alpha", "inverse-luma"):
        raise ValueError("Invalid layer")
    media = layer.get("asset")
    crop = layer.get("crop", "cover")
    if (crop not in ("cover", "stretch", "fit", "fit-top", "fit-adaptive", "cover-repeat", "cover-clip", "split", "height", "canvas", "frame")
            or (crop in ("canvas", "frame") and (source != "image" or not isinstance(layer.get("motion"), dict)))
            or (crop == "split" and (source != "image" or layer.get("packed")))):
        raise ValueError("Invalid layer crop or split plate")
    blend = layer.get("blend", "normal")
    post_scale = layer.get("postScale", 1)
    variants = layer.get("variants", [])
    upper = layer.get("unmultUpper", 0)
    low, high = layer.get("minAspect", 0), layer.get("maxAspect", 65536)
    extended = (blend != "normal" or post_scale != 1 or bool(variants)
                or upper != 0 or low != 0 or high != 65536)
    if (blend not in ("normal", "add", "lighten", "screen") or
            (source == "image" and matte != "none") or
            (source != "image" and blend != "normal")):
        raise ValueError("Unsupported layer blend or matte")
    if (source == "image" or matte != "none") != bool(media):
        raise ValueError("Missing or unused layer media")
    fade = layer.get("fade", [0, 0, 1, 1])
    if len(fade) != 4 or any(not math.isfinite(x) for x in fade):
        raise ValueError("Invalid fade")
    effect = layer.get("filter")
    if (source == "composite") != (isinstance(effect, dict) and effect.get("kind") in COMPOSITE_FILTERS):
        raise ValueError("Adjustment requires a composite layer")
    timing = layer.get("clock", "round")
    if timing not in ("round", "floor", "linear-floor", "video", "video-last") or type(layer.get("loop", False)) is not bool:
        raise ValueError("Invalid layer clock")
    seek = clock is not None and timing == "video"
    if not seek and ({"speed", "globalSpeed", "seqTime"} & layer.keys()):
        raise ValueError("Video remapping requires an MP4 with a video clock")
    if seek:
        timing = "video-pts" if clock.seek_table else "video-seek"
    token = "extended" if extended else source
    head = "filtered" if effect is not None else token
    motion = layer.get("motion")
    pan = isinstance(motion, dict) and (bool({"panX", "panY", "clamp"} & motion.keys()))
    offsets = pan and motion.get("panOffsets", False)
    if type(offsets) is not bool or (offsets and crop != "fit-adaptive"):
        raise ValueError("Offset tracks require an adaptive pan")
    transform = "pan" if pan else "motion"
    if offsets:
        transform = "offset-pan"
    line(stream, transform if motion is not None else head, matte,
         textures.index((media, layer.get("packed", False))) if media else -1,
         crop, layer.get("scale", 1),
         layer.get("start", 0), layer.get("stop", 60), *fade, layer.get("curve", "linear"),
         clock.fps if clock else layer.get("fps", 1), timing,
         layer.get("offset", 0),
         layer.get("span", 2), int(layer.get("loop", False)))
    wide = layer.get("wide", {})
    keys = wide.get("zoom", [[0, 1], [0, 1], [0, 1]])
    if len(keys) != 3 or any(len(key) != 2 for key in keys):
        raise ValueError("Expected three zoom keyframes")
    line(stream, wide.get("minAspect", 0), wide.get("shift", 0),
         int(wide.get("stretch", False)), int(wide.get("mirror", False)),
         *keys[0], *keys[1], *keys[2])
    if seek:
        write_video_seek(stream, layer, clock)
    if motion is not None:
        from ae_graph import number, write_track
        fields = {"scale", "angle", "saturation", "x", "y", "offsetX", "panX", "panY", "clamp"}
        if pan:
            fields.add("panOffsets")
        if crop in ("canvas", "frame"):
            fields.update(("width", "height"))
        if not media or not isinstance(motion, dict) or set(motion) - fields:
            raise ValueError("Invalid animated texture transform")
        line(stream, head)
        line(stream, *(number(motion.get(axis, .5), -8, 8) for axis in ("x", "y")))
        scale = motion.get("scale", 1)
        write_track(stream, line, scale, (1, 0 if isinstance(scale, list) else .01, 100))
        write_track(stream, line, motion.get("offsetX", 0), (0, -16, 16))
        write_track(stream, line, motion.get("angle", 0), (0, -36000, 36000))
        write_track(stream, line, motion.get("saturation", 0), (0, -1, 1))
        if crop in ("canvas", "frame"):
            line(stream, *(number(motion.get(key), .001, 32) for key in ("width", "height")))
        if pan:
            clamp = motion.get("clamp", False)
            if type(clamp) is not bool:
                raise ValueError("Invalid pan border")
            line(stream, int(clamp))
            for axis in ("panX", "panY"):
                write_track(stream, line, motion.get(axis, 0), (0, -16, 16), angle=offsets)
    if effect is not None:
        if not isinstance(effect, dict):
            raise ValueError("Invalid media filter")
        if effect.get("kind") in COMPOSITE_FILTERS and tuple(fade[2:]) != (1, 1):
            raise ValueError("Adjustment applies to the entire composite")
        if effect.get("kind") == "sharpen" and post_scale != 1:
            raise ValueError("Cannot sharpen a resampled matte")
        write_filter(stream, effect, source, matte, token)
    if extended:
        if (not 0 <= float32(low) < float32(high) <= 65536 or not .01 <= post_scale <= 100 or
                len(variants) > 8 or (not media and (variants or post_scale != 1)) or
                (upper != 0 and (source != "image" or not .001 <= upper <= 1))):
            raise ValueError("Invalid texture transform")
        line(stream, source, blend, post_scale, upper, low, high, len(variants))
        previous = -1
        for item in variants:
            aspect = item["minAspect"]
            x, y = item.get("shiftX", 0), item.get("shiftY", 0)
            scale, angle = item.get("scale", 1), item.get("rotate", 0)
            if not (0 <= aspect <= 100 and float32(aspect) > previous and
                    -2 <= x <= 2 and -2 <= y <= 2 and .01 <= scale <= 100 and
                    angle in (0, 90, 180, 270)):
                raise ValueError("Invalid aspect variant")
            line(stream, aspect, x, y, scale, angle)
            previous = float32(aspect)


def collect_textures(layers, *, graph=False, pixel_counts=None):
    assets = [(item.get("asset"), item.get("packed", False)) for item in layers]
    for name, packed in assets:
        if type(packed) is not bool and (packed != "full-width" or
                                         not isinstance(name, str) or not name.endswith(".mp4")):
            raise ValueError("Invalid packed video mode")
    textures = list(dict.fromkeys(asset for asset in assets if asset[0]))
    if len(layers) > (64 if graph else 12) or len(textures) > (16 if graph else 10):
        raise ValueError("Invalid layer or texture count")
    if not graph and (not layers or not textures):
        raise ValueError("Invalid layer or texture count")

    # Visibility can only change at a bound. Validate at host float precision.
    ranges = [(float32(item.get("minAspect", 0)), float32(item.get("maxAspect", 65536)))
              for item in layers]
    boundaries = {0, *(value for pair in ranges for value in pair if value < 65536)}
    for aspect in boundaries:
        active = {asset for asset, (low, high) in zip(assets, ranges) if low <= aspect < high}
        visible = active.intersection(textures)
        if pixel_counts and sum(pixel_counts[key] for key in visible) > 4 * 4096**2:
            raise ValueError("Decoded layer budget exceeded")
        if (not graph and not active) or len(visible) > (6 if graph else 4):
            raise ValueError("Empty composition or too many active textures")
    return textures


def write_sequence(stream, recipe, package):
    mode = recipe.get("mode", "overlay")
    count = recipe["frames"]
    offset, split, cut = recipe.get("offset", 0), recipe.get("split", 0), recipe.get("cut", .5)
    if not (type(count) is int and 1 <= count <= MAX_FRAMES and
            type(split) is int and 0 <= split < count and type(offset) is int and offset in (0, 1) and
            0 <= cut <= 1):
        raise ValueError("Invalid sequence timing")
    if mode == "thermal":
        from import_thermal import write_thermal
        if (count, offset, split, cut) != (1, 0, 0, .5):
            raise ValueError("Invalid thermal timing")
        line(stream, mode, count, offset, split, cut)
        write_thermal(stream, package, write_texture)
        return
    if mode == "peel":
        from import_ae_peel import POSES, normal_texture, peel_frames
        if (count, offset, split, cut) != (POSES, 0, 0, .5):
            raise ValueError("Invalid peel timing")
        shadow = package / "AmazingFeature/image/shadowMask.png"
        if shadow.resolve(strict=True) != package.resolve() / "AmazingFeature/image/shadowMask.png":
            raise ValueError("Invalid peel shadow path")
        if not shadow.is_file():
            raise ValueError("Missing peel shadow")
        line(stream, mode, count, offset, split, cut)
        normal = normal_texture(package)
        write_texture(stream, peel_frames(package, material=normal is not None))
        write_texture(stream, sequence_frames(shadow))
        if normal is not None:
            pixels = next(sequence_frames(normal))
            if pixels.shape != (1024, 1024, 4):
                raise ValueError("Invalid peel normal texture dimensions")
            write_texture(stream, [pixels])
        return
    from import_broadcast import write_broadcast
    if write_broadcast(stream, package, (mode, count, offset, split, cut), line=line,
                       write_texture=write_texture, sequence_frames=sequence_frames):
        return
    dual = ("resource/sucai_texture", "resource/matting_texture")
    single = ("resource1/texture",)
    directories = {
        "overlay": single, "flipped": single, "add": single,
        "straight": single, "straight-wide": single,
        "screen": dual, "matte": dual,
        "film": ("resource1/texture", "resource1/screen"),
        "flare": ("resource1/seq16-9",),
        "alpha": ("resource/texture",),
    }
    sprites = {
        "flash-bokeh": (("Untitled_2", 36),),
        "retro-frame": (("src1", 16), ("src2", 21), ("src3", 11), ("src4", 24),
                        ("src5a", 3), ("src6a", 3), ("src5b", 3), ("src6b", 3),
                        ("src5c", 3), ("src6c", 3)),
        "projector": (("X", 26),),
        "projector-ii": (("blackframe", 40), ("LVSE", 30)),
        "snow-mist": (("mask", 52), ("light", 52), ("snow", 52)),
        "reel-roll": (("screen", 45),),
        "paper-ball": (("a", 10), ("b", 10), ("c", 10), ("y", 10)),
        "white-strobe": (("shanbai", 8),),
        "wave-glitch": (("line", 14),),
        "heart-blur": (("src1", 44),),
        "star-blur": (("xy", 79),),
        "flow-light": (("mask1", 38), ("light1", 38)),
        "doodle-zoom": (("1x1_mask", 51), ("1x1_line", 50), ("3x4_mask", 51), ("3x4_line", 50)),
        "paper-pull": (("msk0", 6), ("msk1", 6), ("src1", 6)),
        "iris": (("1", 48),),
        "blink": (("1", 120),),
        "snow": (("snow", 33),),
        "sweep": (("mask", 29), ("new1", 29), ("new2", 29)),
        "matte-over": (("clipname3", 43), ("clipname2", 44)),
        "matte-add": (("_", 44), ("Untitled", 44)),
        "compare": (("mengban1", 70), ("guangtiao", 70)),
        "entry": (("j", 34), ("oa", 34), ("y", 22), ("z", 22), ("ob", 22), ("oc", 22)),
    }
    from import_sequence_films import FILMS, write_color_cube, write_films
    if mode in FILMS:
        if count != FILMS[mode][0][1] or (offset, split, cut) != (0, 0, .5):
            raise ValueError("Invalid film timing")
        line(stream, mode, count, offset, split, cut)
        return write_films(stream, package, mode, write_texture=write_texture,
                           sequence_frames=sequence_frames)
    if mode == "app-switch":
        if (count, offset, split, cut) != (1, 0, 0, .5):
            raise ValueError("Invalid app switch timing")
        line(stream, mode, count, offset, split, cut)
        root = package / "AmazingFeature" / "image"
        for name in ("background", "maskA", "topA", "botA", "midA", "mskA", "maskB", "topB", "botB"):
            path = (root / (name + ".png")).resolve(strict=True)
            if not path.is_relative_to(package.resolve()) or not path.is_file():
                raise ValueError("Image must be inside the package")
            write_texture(stream, sequence_frames(path))
        return
    if mode in sprites:
        if count != sprites[mode][0][1] or (offset, split, cut) != (0, 0, .5):
            raise ValueError("Invalid sprite timing")
        line(stream, mode, count, offset, split, cut)
        root = package / ("shutter" if mode == "iris" else "AmazingFeature")
        for name, expected in sprites[mode]:
            folder = (root / "seq" / name).resolve(strict=True)
            if not folder.is_relative_to(package.resolve()):
                raise ValueError("Sequence must be inside the package")
            jpeg = mode == "projector-ii" and name == "LVSE"
            write_texture(stream, sequence_frames(folder, expected=expected, jpeg=jpeg))
        if mode == "retro-frame":
            for name in ("filter1", "exposure1", "exposure2"):
                write_color_cube(stream, package, root / "image" / (name + ".png"),
                                 write_texture=write_texture)
        if mode == "reel-roll":
            for name in ("9-16", "3-4", "1-1", "4-3", "16-9", "label"):
                path = (root / "image" / (name + ".png")).resolve(strict=True)
                if not path.is_relative_to(package.resolve()) or not path.is_file():
                    raise ValueError("Image must be inside the package")
                write_texture(stream, sequence_frames(path))
        if mode == "heart-blur":
            write_color_cube(stream, package, root / "image/filter.png", write_texture=write_texture)
        return
    if mode not in directories:
        raise ValueError("Invalid sequence mode")
    line(stream, mode, count, offset, split, cut)
    root = package / ("AmazingAuto_out" if recipe.get("auto") else "AmazingFeature")
    for folder in directories[mode]:
        path = (root / "xshader" / folder).resolve(strict=True)
        if not path.is_relative_to(package.resolve()):
            raise ValueError("Sequence must be inside the package")
        keep_rgb = mode in ("straight", "straight-wide") or recipe.get("premultiplied", False)
        write_texture(stream, sequence_frames(path, expected=count, keep_rgb=keep_rgb))


def write_color_cube(stream, root, effect, name, size, slices):
    import numpy as np
    from PIL import Image

    if root is None:
        raise ValueError("A local color cube is required")
    folder = root.parent.parent.resolve(strict=True) / "AmazingFeature/effects" / effect / "image"
    path = (folder / name).resolve(strict=True)
    if path != folder / name or not path.is_file() or path.stat().st_size > 1024 * 1024:
        raise ValueError("Invalid color grade path")
    with Image.open(path) as image:
        if image.format != "PNG" or image.size != size:
            raise ValueError(f"Expected a PNG with {slices} color slices and size {size}")
        write_texture(stream, [np.asarray(image.convert("RGBA"))])


def write_light_cube(stream, root, negative):
    name = "lightSensation_min.png" if negative else "lightSensation_max.png"
    write_color_cube(stream, root, "LumiLightSensation", name, (289, 17), 17)


def write_signal_cube(stream, root):
    write_color_cube(stream, root, "LumiGlitchSignal", "filter.png", (512, 512), 64)


def is_asset_free(recipe):
    return (recipe["id"].startswith("ae-") and bool(recipe.get("graph"))
            and all(node.get("op") not in ("vat-curtain", "vat-panels", "light-grade", "signal-filter", "analog-signal") for node in recipe["graph"])
            and all("asset" not in layer for node in recipe["graph"]
                    for layer in node.get("layers", [])))


def compile_pack(recipe, packages, destination, *, replace=False):
    name = recipe["id"]
    version = recipe["packageHash"]
    resource = recipe["resourceId"]
    if not (re.fullmatch(r"(?:ae|seq)-[a-z0-9-]{1,48}", name) and
            re.fullmatch(r"[0-9a-f]{32}", version) and re.fullmatch(r"[0-9]{1,24}", resource)):
        raise ValueError("Invalid recipe identity")
    if packages is None and not is_asset_free(recipe):
        raise ValueError("This preset needs local media")
    package = packages / resource / version if packages is not None else None
    output = destination / (name + ".qcae")
    destination.mkdir(parents=True, exist_ok=True)
    if output.exists() and not replace:
        raise FileExistsError(f"Pack already installed: {output}")
    with tempfile.NamedTemporaryFile(dir=destination, delete=False) as f:
        tmp = Path(f.name)
        try:
            f.write(bytes(HEADER_SIZE))
            if name.startswith("seq-"):
                write_sequence(f, recipe, package)
            else:
                root = package / "AmazingFeature" / "resource" if package is not None else None
                legacy = recipe.get("featureMedia", False)
                if type(legacy) is not bool:
                    raise ValueError("Invalid media root")
                if root is not None and legacy:
                    root = root.parent
                clocks = {}

                def emit_layer(stream, layer, textures):
                    asset = layer.get("asset")
                    if (isinstance(asset, str) and asset.endswith(".mp4")
                            and layer.get("clock") in ("video", "video-last")):
                        if asset not in clocks:
                            clocks[asset] = plate_clock(root, asset)
                        return write_layer(stream, layer, textures, clock=clocks[asset])
                    write_layer(stream, layer, textures)

                if "graph" in recipe:
                    from ae_graph import write_graph
                    textures = write_graph(f, recipe, line=line, collect_textures=collect_textures,
                                           write_layer=emit_layer, root=root)
                else:
                    layers = recipe["layers"]
                    textures = collect_textures(layers)
                    line(f, recipe["seconds"], recipe.get("trim", 0), recipe["base"], len(layers), len(textures))
                    for layer in layers:
                        emit_layer(f, layer, textures)
                pixel_counts = {}
                maps = wave_maps(recipe)
                mattes = matte_assets(recipe)
                for asset, packed in textures:
                    if asset in mattes:
                        frames = media_frames(root, asset, packed, soft_key=True)
                    elif asset in maps:
                        frames = media_frames(root, asset, packed, wave_map=True)
                    else:
                        frames = media_frames(root, asset, packed)
                    pixel_counts[asset, packed] = write_texture(f, frames)
                if "graph" in recipe and len(textures) > 4:
                    layers = [item for node in recipe["graph"] for item in node.get("layers", [])]
                    collect_textures(layers, graph=True, pixel_counts=pixel_counts)
                if "graph" in recipe:
                    from ae_aperture import write_aperture_shadows
                    write_aperture_shadows(f, package, recipe["graph"], write_texture=write_texture)
                    from ae_warp_uv import write_warp_uv
                    write_warp_uv(f, package, recipe, write_texture=write_texture)
            length = f.tell()
            header = f"QCUTAE1 {name} {version} {length}".encode("ascii")
            if len(header) >= HEADER_SIZE or length > 2**31:
                raise ValueError("Pack too large")
            f.seek(0)
            f.write(header.ljust(HEADER_SIZE - 1) + b"\n")
            f.close()
            if replace:
                tmp.replace(output)
            else:
                os.link(tmp, output)
        finally:
            tmp.unlink(missing_ok=True)
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--packages", type=Path)
    source.add_argument("--graphs-only", action="store_true",
                        help="Compile only AE graphs that require no external assets")
    parser.add_argument("--output", type=Path,
                        default=Path(os.environ.get("QCUT_TRANSITION_MEDIA_ROOT") or DEFAULT_ROOT))
    parser.add_argument("--preset", action="append", help="Repeat to install a subset")
    parser.add_argument("--replace", action="store_true")
    args = parser.parse_args()
    sources = (CATALOG, CATALOG.with_name("sequence-recipes.json"))
    catalog = {row["id"]: row for source in sources
               for row in json.loads(source.read_text(encoding="utf8"))}
    if args.graphs_only:
        catalog = {key: row for key, row in catalog.items() if is_asset_free(row)}
    requested = list(dict.fromkeys(args.preset or catalog))
    if not set(requested).issubset(catalog):
        parser.error("Unknown preset or preset unavailable with this source")
    for name in requested:
        path = compile_pack(catalog[name], args.packages, args.output, replace=args.replace)
        print(path, flush=True)


if __name__ == "__main__":
    main()
