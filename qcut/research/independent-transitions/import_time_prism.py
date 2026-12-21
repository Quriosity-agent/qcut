"""Pack the prism's per-column timing curves without color conversion."""

CURVES = ("motionBlur_positionX", "scale") + tuple(
    f"input{i}_{channel}" for i in range(2)
    for channel in ("globalTrans", "centerStart_X", "centerStart_Y", "fallOff", "scaleStart", "weight")
)


def curves(root):
    import numpy as np
    from PIL import Image

    rows = []
    for name in CURVES:
        path = (root / "image" / f"{name}.png").resolve(strict=True)
        if not path.is_relative_to(root.resolve()):
            raise ValueError("Curve must be inside the resource directory")
        with Image.open(path, formats=["PNG"]) as image:
            if image.size != (512, 1) or getattr(image, "is_animated", False):
                raise ValueError("Invalid curve dimensions")
            rows.append(np.asarray(image.convert("RGBA"))[0])
    yield np.stack(rows)
