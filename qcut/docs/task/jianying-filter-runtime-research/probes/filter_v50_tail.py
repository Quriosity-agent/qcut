"""Independent integer skin-segmentation tail. The classifier itself is not included."""

import numpy as np

OBSERVED_CLASSIFIERS = ((64, 112), (112, 64))


def expand_signed_plane(*, plane):
    """Double spatial dimensions with a zero exterior and signed floor rounding."""
    if not isinstance(plane, np.ndarray) or plane.dtype != np.int8:
        raise TypeError("signed byte plane required")
    if plane.ndim not in (2, 3) or not plane.size:
        raise ValueError("nonempty HW or HWC plane required")
    height, width = plane.shape[:2]
    pad = ((1, 1), (1, 1)) + ((0, 0),) * (plane.ndim - 2)
    padded = np.pad(plane.astype(np.int16), pad)
    center = padded[1:-1, 1:-1]
    output = np.empty((2 * height, 2 * width, *plane.shape[2:]), dtype=np.int8)
    for row, y in enumerate((0, 2)):
        vertical = padded[y:y + height, 1:-1]
        for col, x in enumerate((0, 2)):
            horizontal = padded[1:-1, x:x + width]
            corner = padded[y:y + height, x:x + width]
            # Rounding after each axis changes the low bits on signed inputs.
            weighted = 9 * center + 3 * (vertical + horizontal) + corner
            output[row::2, col::2] = weighted // 16
    return output


def decode_classifier(*, classifier):
    """Return a byte mask in native tensor orientation from a signed Q3 classifier."""
    if not isinstance(classifier, np.ndarray) or classifier.shape not in OBSERVED_CLASSIFIERS:
        raise ValueError("expected an observed 64x112 or 112x64 classifier")
    logits = expand_signed_plane(plane=classifier).astype(np.float32) * np.float32(0.125)
    probability = np.float32(1) / (np.float32(1) + np.exp(-logits))
    return (probability * np.float32(255)).astype(np.uint8)
