"""Import the optional separable response and repeating grain used by dark apertures."""

from pathlib import Path


def _opaque_texture(folder: Path, name: str, side: int):
    import numpy as np
    from PIL import Image

    path = folder / name
    if (path.resolve(strict=True) != path or not path.is_file()
            or path.stat().st_size > 1024 * 1024):
        raise ValueError("Invalid aperture texture path")
    with Image.open(path) as image:
        if image.format != "PNG" or image.size != (side, side):
            raise ValueError("Invalid aperture texture dimensions")
        pixels = np.asarray(image.convert("RGBA"))
        if not np.all(pixels[..., 3] == 255):
            raise ValueError("Expected an opaque aperture texture")
        return pixels


def write_aperture_shadows(stream, package, graph, *, write_texture):
    if not any(node["op"] in ("adaptive-bokeh", "circle-bokeh")
               and node.get("dark", 0) > 0 for node in graph):
        return
    if package is None or not package.is_dir():
        return
    folder = package.resolve(strict=True) / "AmazingFeature/effects/LumiBokehBlur/image"
    if not folder.exists():
        return

    import numpy as np

    table = _opaque_texture(folder, "darkFilter.png", 512)
    noise = _opaque_texture(folder, "noise.png", 256)
    # Collapse the cube only after proving every channel depends on its own coordinate.
    cube = table.reshape(8, 64, 8, 64, 4).transpose(0, 2, 1, 3, 4).reshape(64, 64, 64, 4)
    curve = cube[0, 0, :, 0]
    for channel, shape in enumerate(((1, 1, 64), (1, 64, 1), (64, 1, 1))):
        if not np.all(cube[..., channel] == curve.reshape(shape)):
            raise ValueError("Expected a separable aperture curve")
    if not np.all(noise[..., :3] == noise[..., :1]):
        raise ValueError("Expected grayscale aperture grain")
    ramp = np.full((1, 64, 4), 255, np.uint8)
    ramp[0, :, :3] = curve[:, None]
    write_texture(stream, [ramp])
    write_texture(stream, [noise])
