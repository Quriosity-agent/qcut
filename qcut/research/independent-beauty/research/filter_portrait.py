"""Stateful person matte for the portrait filter and effect sampling profiles."""

import cv2
import numpy as np

from algorithm_frame import axis, resize_rgba
from filter_portrait_flow import smooth
from filter_skin_worker import blit_size
from skin_mask_frontend import segmentation_size
from skin_mask_sequence import MAX_EFFECT_MATTE_EDGE, create_flow, gray_from_bgr


def prepare(*, rgba, short, portrait_effect=False):
    height, width = rgba.shape[:2]
    if short == 360 or (short == 128 and width < height):
        size = blit_size(width=width, height=height, short=short)
    elif short in (128, 192):
        edge = min(width, height, 224 if width >= height else 192)
        size = (width * edge // min(width, height), height * edge // min(width, height))
    else:
        raise ValueError("unknown portrait blit")
    blit = resize_rgba(frame=rgba, size=size) if size != (width, height) else rgba
    long = 128 * max(size) // min(size)
    if portrait_effect:
        aligned = min(MAX_EFFECT_MATTE_EDGE, (long + 8) // 16 * 16)
        target = (aligned, 128) if width >= height else (128, aligned)
    else:
        long = min(256, long)
        target = (segmentation_size(width=long, height=128) if width >= height else
                  segmentation_size(width=128, height=long))
    return resize_rgba(frame=blit, size=target)[..., 2::-1]


def _padded_origin(*, position, length):
    # The crop uses one float32 multiply-subtract. Rounding the product first
    # moves the top of a 160-pixel region at y=17 from row zero to row one.
    return max(0, int(np.float32(position - float(np.float32(.1)) * length)))


def crop_region(*, bounds, width, height):
    full = (0, 0, width, height)
    if not bounds:
        return full
    x, y, w, h = bounds
    cw, ch = min(width, w * 6 // 5), min(height, h * 6 // 5)
    if ch * width > cw * height:
        cw = ch * width // height
    else:
        ch = cw * height // width
    if min(cw, ch) < 1 or cw * ch * 4 >= width * height * 3:
        return full
    # Padding follows the original bounds even when aspect fitting expands one edge.
    left = min(width - cw, _padded_origin(position=x, length=w))
    top = min(height - ch, _padded_origin(position=y, length=h))
    return left, top, cw, ch


def resize_roi(*, bgr, size):
    """Resize an unnormalized BGR crop to (width, height)."""
    if (bgr.ndim != 3 or bgr.shape[2] != 3 or bgr.dtype != np.uint8
            or not all(1 <= d <= 256 for d in (*bgr.shape[:2], *size))):
        raise ValueError("expected a bounded BGR crop and mask size")
    width, height = size
    options = dict(coordinate="half-pixel", bits=7, weight_rounding="even")
    x0, x1, a0, a1 = axis(source=bgr.shape[1], target=width, **options)
    y0, y1, b0, b1 = axis(source=bgr.shape[0], target=height, **options)
    # Both passes truncate to bytes, including the horizontal intermediate.
    rows = (bgr[:, x0] * a0[:, None] + bgr[:, x1] * a1[:, None]) >> 7
    return ((rows[y0] * b0[:, None, None] + rows[y1] * b1[:, None, None]) >> 7).astype(np.uint8)


def _coordinates(*, source, target):
    position = ((np.arange(target, dtype=np.float64) + .5) * (source / target) - .5).astype(np.float32)
    lower = np.floor(position).astype(np.int32)
    weight = position - lower.astype(np.float32)
    return lower.clip(0, source - 1), (lower + 1).clip(0, source - 1), weight


def _interpolate(*, left, right, weight):
    # Round the left product to float32 before the fused right multiply-add.
    return (left * (1 - weight) + right.astype(np.float64) * weight).astype(np.float32)


def restore_roi(*, probabilities, size):
    """Return the foreground probabilities at the cropped rectangle's original size."""
    width, height = size
    x0, x1, a = _coordinates(source=probabilities.shape[1], target=width)
    y0, y1, b = _coordinates(source=probabilities.shape[0], target=height)
    rows = _interpolate(left=probabilities[:, x0], right=probabilities[:, x1], weight=a)
    return _interpolate(left=rows[y0], right=rows[y1], weight=b[:, None])


def foreground_probability(*, logits):
    # Match the reciprocal estimate used for the Q4 classifier before thresholding.
    delta = (logits[1] - logits[0]) / np.float32(16)
    bits = (1 + np.exp(delta.clip(-80, 80))).view(np.uint32)
    exponent = ((bits >> 23) & 255).astype(np.int32)
    scaled = 256 + ((bits & 0x7fffff) >> 15)
    estimate = ((1 << 19) // (scaled * 2 + 1) + 1) // 2
    result = ((253 - exponent).astype(np.uint32) << 23) | ((estimate & 255) << 15)
    return np.where(delta == 0, np.float32(.5), 1 - result.view(np.float32))


def infer(*, bgr, session, bounds, head=None):
    height, width = bgr.shape[:2]
    x, y, w, h = crop_region(bounds=bounds, width=width, height=height)
    cropped = (w, h) != (width, height)
    if cropped:
        bgr = resize_roi(bgr=bgr[y:y + h, x:x + w], size=(width, height))
    tensor = (bgr.astype(np.float32) - 128).transpose(2, 0, 1)[None]
    outputs = ["up3", "block19_concat"] if head is not None else ["up3"]
    result = session.run(outputs, {"data": tensor})
    if head is not None and not head.accept(features=result[1]):
        return np.zeros((height, width), dtype=np.float32)
    probability = foreground_probability(logits=result[0][0])
    if not cropped:
        return probability
    raw = np.zeros_like(probability)
    raw[y:y + h, x:x + w] = restore_roi(probabilities=probability, size=(w, h))
    return raw


def classify(*, probability, previous):
    threshold = .7 if previous is None else np.where(previous != 0, np.float32(.2), np.float32(.7))
    contours, hierarchy = cv2.findContours(
        np.uint8(probability > threshold), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    binary = np.zeros(probability.shape, np.uint8)
    for index, contour in enumerate(contours):
        foreground = hierarchy[0, index, 3] == -1
        if cv2.contourArea(contour) >= (500 if foreground else 100):
            cv2.drawContours(binary, contours, index, 255 if foreground else 0, -1)
    return binary


def refine(*, probability, previous, single_pass=False):
    # Portrait effects evaluate once. The filter updates hysteresis twice with the same logits.
    first = classify(probability=probability, previous=previous)
    binary = first if single_pass else classify(probability=probability, previous=first)
    x, y, w, h = cv2.boundingRect(binary)
    bounds = (x, y, w - 1, h - 1) if w and h else None
    kernel = np.array([70, 116, 70], np.float32) / 256
    coverage = cv2.sepFilter2D(binary, cv2.CV_32F, kernel, kernel)
    return binary, bounds, np.uint8(probability * np.uint8(coverage))


class PortraitSequence:
    def __init__(self, *, session, short, head=None, single_pass=False, track=True):
        self.single_pass = single_pass or short == 128
        self.head = head
        self.session = session
        self.short = short
        self.flow = create_flow(cv=cv2) if track else None
        self.gray = self.binary = self.bounds = self.probability = None
        # A video effect evaluates once per frame. The filter consumes two calls
        # from the same fourteen-call refresh cycle on each frame.
        self.refresh_period = 14 if self.single_pass else 7
        self.index = 0

    def frame(self, *, rgba):
        bgr = prepare(rgba=rgba, short=self.short, portrait_effect=self.single_pass)
        if self.flow is None:
            # The fixed-frame graph only reports bounds. They never crop the next network input.
            raw = infer(bgr=bgr, session=self.session, bounds=None, head=self.head)
            self.binary, self.bounds, matte = refine(
                probability=raw, previous=None, single_pass=self.single_pass)
            return matte
        gray = gray_from_bgr(bgr=bgr, portrait_effect=self.single_pass)
        if self.gray is not None and gray.shape != self.gray.shape:
            raise ValueError("portrait dimensions changed within a sequence")
        raw = infer(bgr=bgr, session=self.session, bounds=self.bounds, head=self.head)
        if self.gray is not None:
            raw = smooth(raw=raw, previous=self.probability, gray=gray,
                         previous_gray=self.gray, flow=self.flow,
                         force_refresh=self.index % self.refresh_period == 0)
        self.binary, self.bounds, matte = refine(
            probability=raw, previous=self.binary, single_pass=self.single_pass)
        self.gray, self.probability = gray, raw
        self.index += 1
        return matte
