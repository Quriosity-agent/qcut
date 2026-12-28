"""Owned staged Q11 RGBA resize; explicit algorithm dimensions remain a dependency.

Adapted from QCut's owned face_full_frame_quantization.py. Native equivalence
is measured per captured profile; arbitrary dimensions do not imply parity.
"""
import numpy as np

MAX_DIMENSION = 4096
ROW_BLOCK = 16
COORDINATES = ("half-pixel", "asymmetric", "align-corners")
ARITHMETIC = ("staged", "no-horizontal-truncation", "half-up", "even", "floor")

def validate_frame(*, frame, size):
    if (type(frame) is not np.ndarray or frame.dtype != np.uint8 or
            frame.ndim != 3 or frame.shape[2] != 4 or
            not all(1 <= n <= MAX_DIMENSION for n in frame.shape[:2]) or
            type(size) is not tuple or len(size) != 2 or
            any(type(n) is not int or not 1 <= n <= MAX_DIMENSION for n in size)):
        raise ValueError("bounded uint8 RGBA and plain integer (width, height) required")


def axis(*, source, target, coordinate, bits, weight_rounding):
    position = np.arange(target, dtype=np.float64)
    if coordinate == "half-pixel":
        if bits is None:
            position = (position + .5) * source / target - .5
        else:
            position = (position + .5) * (source / target) - .5
    elif coordinate == "align-corners":
        position *= (source - 1) / max(1, target - 1)
    else:
        position *= source / target
    if bits is not None:
        position = position.astype(np.float32)
    lower = np.floor(position).astype(np.int64)
    weight = position - lower
    if bits is None:
        first, second = 1 - weight, weight
    else:
        scale = 1 << bits
        rounding = np.rint if weight_rounding == "even" else np.floor
        second = rounding(weight * scale).astype(np.int64)
        first = scale - second
    return (np.clip(lower, 0, source - 1), np.clip(lower + 1, 0, source - 1),
            first, second)


def _staged_rgba(*, frame, size, columns, rows):
    # Packed gathers avoid materializing high-resolution rows. The largest
    # vertical Q11 product fits in 26 bits after horizontal truncation.
    width, height = size
    pixels = frame.view(np.uint32).reshape(-1) if frame.flags.c_contiguous else None
    x0, x1, a0, a1 = (v.astype(np.int32) for v in columns)
    y0, y1, b0, b1 = (v.astype(np.int32) for v in rows)
    a0, a1 = a0[:, None], a1[:, None]
    result = np.empty((height, width, 4), np.uint8)

    def horizontal(indices):
        if frame.shape[1] == width:
            return frame[indices].astype(np.int32) << 7
        if pixels is None:
            left, right = frame[indices[:, None], x0], frame[indices[:, None], x1]
        else:
            offset = indices[:, None] * frame.shape[1]
            left = pixels[offset + x0].view(np.uint8).reshape(-1, width, 4)
            right = pixels[offset + x1].view(np.uint8).reshape(-1, width, 4)
        return (left * a0 + right * a1) >> 4

    step = max(1, 32768 // width)
    for start in range(0, height, step):
        band = slice(start, start + step)
        top = (horizontal(y0[band]) * b0[band, None, None]) >> 16
        bottom = (horizontal(y1[band]) * b1[band, None, None]) >> 16
        result[band] = (top + bottom + 2) >> 2
    return result


def resize_rgba(*, frame, size, bits=11, coordinate="half-pixel",
                arithmetic="staged", weight_rounding="even"):
    validate_frame(frame=frame, size=size)
    if (bits is not None and (type(bits) is not int or not 4 <= bits <= 16) or
            coordinate not in COORDINATES or arithmetic not in ARITHMETIC or
            weight_rounding not in ("even", "floor")):
        raise ValueError("unsupported sampler hypothesis")
    if arithmetic in ("staged", "no-horizontal-truncation") and bits != 11:
        raise ValueError("staged byte arithmetic requires 11-bit weights")
    height, width = frame.shape[:2]
    if (bits == 11 and arithmetic == "staged" and coordinate == "half-pixel"
            and weight_rounding == "even"):
        # Half-pixel coordinates land on source centers for odd integer strides.
        # The Q11 weights are exactly (2048, 0). Keep owning the output, even at 1:1.
        dx, rx = divmod(width, size[0])
        dy, ry = divmod(height, size[1])
        if rx == ry == 0 and dx % 2 and dy % 2:
            return frame[dy // 2::dy, dx // 2::dx].copy(order="C")
    x0, x1, a0, a1 = axis(source=width, target=size[0], coordinate=coordinate,
                          bits=bits, weight_rounding=weight_rounding)
    y0, y1, b0, b1 = axis(source=height, target=size[1], coordinate=coordinate,
                          bits=bits, weight_rounding=weight_rounding)
    if arithmetic == "staged":
        return _staged_rgba(frame=frame, size=size, columns=(x0, x1, a0, a1),
                            rows=(y0, y1, b0, b1))
    result = np.empty((size[1], size[0], 4), np.uint8)
    a0, a1 = a0[None, :, None], a1[None, :, None]
    denominator = 1 if bits is None else 1 << (2 * bits)
    for start in range(0, size[1], ROW_BLOCK):
        rows = slice(start, start + ROW_BLOCK)
        top = frame[y0[rows, None], x0] * a0 + frame[y0[rows, None], x1] * a1
        bottom = frame[y1[rows, None], x0] * a0 + frame[y1[rows, None], x1] * a1
        beta0, beta1 = b0[rows, None, None], b1[rows, None, None]
        if arithmetic == "no-horizontal-truncation":
            first = (beta0 * top) >> 20
            second = (beta1 * bottom) >> 20
            value = (first + second + 2) >> 2
        else:
            value = (top * beta0 + bottom * beta1) / denominator
            if arithmetic == "half-up":
                value = np.floor(value + .5)
            elif arithmetic == "even":
                value = np.rint(value)
            else:
                value = np.floor(value)
        result[rows] = value.astype(np.uint8)
    return result


def resize_via_blit(*, frame, blit, size):
    """Sample a second Q11 pass without allocating the full intermediate image."""
    validate_frame(frame=frame, size=blit)
    validate_frame(frame=frame, size=size)
    source = frame.shape[1], frame.shape[0]
    if blit == source or blit == size:
        return resize_rgba(frame=frame, size=size)
    if source[0] == size[0] * 2 or any(2 * length >= middle for length, middle in zip(size, blit)):
        return resize_rgba(frame=resize_rgba(frame=frame, size=blit), size=size)

    def subset(start, via, end):
        kernel = dict(coordinate="half-pixel", bits=11, weight_rounding="even")
        left, right, a, b = axis(source=via, target=end, **kernel)
        selected = np.stack((left, right), axis=1).reshape(-1)
        inner = tuple(v[selected] for v in axis(source=start, target=via, **kernel))
        index = np.arange(end) * 2
        return inner, (index, index + 1, a, b)

    x, columns = subset(source[0], blit[0], size[0])
    y, rows = subset(source[1], blit[1], size[1])
    # Keep the intermediate byte roundoff, even when the composed coordinates coincide.
    small = _staged_rgba(frame=frame, size=(size[0] * 2, size[1] * 2), columns=x, rows=y)
    return _staged_rgba(frame=small, size=size, columns=columns, rows=rows)


def resize_bgr_q7(*, bgr, size):
    if (type(bgr) is not np.ndarray or bgr.ndim != 3 or bgr.shape[2] != 3 or bgr.dtype != np.uint8
            or not all(1 <= d <= MAX_DIMENSION for d in bgr.shape[:2])
            or type(size) is not tuple or len(size) != 2
            or not all(type(d) is int and 1 <= d <= 256 for d in size)):
        raise ValueError("expected a bounded BGR image and target")
    width, height = size
    options = dict(coordinate="half-pixel", bits=7, weight_rounding="even")
    x0, x1, a0, a1 = axis(source=bgr.shape[1], target=width, **options)
    y0, y1, b0, b1 = axis(source=bgr.shape[0], target=height, **options)
    # Both passes truncate to bytes, including the horizontal intermediate.
    if bgr.shape[0] > 2 * height:
        # Only rows used by the second pass are needed from a tall image.
        bgr = bgr[np.concatenate((y0, y1))]
        y0, y1 = np.arange(height), np.arange(height, height * 2)
    rows = (bgr[:, x0] * a0[:, None] + bgr[:, x1] * a1[:, None]) >> 7
    return ((rows[y0] * b0[:, None, None] + rows[y1] * b1[:, None, None]) >> 7).astype(np.uint8)


def flow_luma(*, image):
    # The motion estimators drop the low byte, including half steps.
    if image.ndim != 3 or image.shape[2] not in (3, 4) or image.dtype != np.uint8:
        raise ValueError("expected RGB or RGBA bytes")
    return ((image[..., :3].astype(np.uint16) @ np.array([77, 150, 29], np.uint16)) >> 8).astype(np.uint8)
