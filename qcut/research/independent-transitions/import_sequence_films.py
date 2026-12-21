"""Import version-specific film plates and verified auxiliary textures."""

import numpy as np
from PIL import Image

FILMS = {
    "burst": (("res/anim", 50),),
    "fog": (("res/mask", 120),),
    "camera-lens": (("resource1/img", 55),),
    "snow-slide": (("res/snow", 40),),
    "fire-up": (("resource/huoyan_shangxia_color", 63), ("resource/huoyan_shangxia_matte", 63)),
    "fire-side": (("resource/huoyan_zuoyou_color", 58), ("resource/huoyan_zuoyou_matte", 57)),
    "fire-center": (("resource/huoyan_juzhong_color", 62), ("resource/huoyan_juzhong_matte", 62)),
}


def write_films(stream, package, mode, *, write_texture, sequence_frames):
    root = package / "AmazingFeature" / "xshader"
    for folder, expected in FILMS[mode]:
        path = (root / folder).resolve(strict=True)
        if not path.is_relative_to(package.resolve()):
            raise ValueError("Sequence must be inside the package")
        frames = sequence_frames(path, expected=expected, keep_rgb=False)
        write_texture(stream, frames)
    if not mode.startswith("fire-"):
        return
    write_color_cube(stream, package, root / "resource/filter.png", write_texture=write_texture)


def write_color_cube(stream, package, path, *, write_texture):
    path = path.resolve(strict=True)
    if not path.is_relative_to(package.resolve()) or not path.is_file():
        raise ValueError("Color cube must be inside the package")
    with Image.open(path) as image:
        if image.format != "PNG" or image.size != (512, 512):
            raise ValueError("Expected 64 slices in an 8 by 8 color cube")
        write_texture(stream, [np.array(image.convert("RGBA"))])
