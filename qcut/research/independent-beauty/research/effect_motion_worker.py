"""Forward motion vectors for the frame-hold blur, packed for RGBA8 uploads."""
import sys

import cv2
import numpy as np

from effect_face_worker import serve, validate_size


def pack_vectors(*, vectors):
    if not np.isfinite(vectors).all():
        raise ValueError("non-finite motion field")
    # High byte first so interpolating RG and BA reconstructs a signed vector.
    return np.clip(np.rint(vectors * 256) + 32768, 0, 65535).astype(">u2").tobytes()


class MotionTracker:
    def __init__(self):
        self.flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_ULTRAFAST)
        self.reset()

    def reset(self):
        self.previous = None

    def __call__(self, *, rgba):
        h, w = rgba.shape[:2]
        size = max(1, w // 2), max(1, h // 2)
        gray = cv2.resize(cv2.cvtColor(rgba, cv2.COLOR_RGBA2GRAY), size)
        previous = self.previous
        self.previous = gray
        if previous is None or previous.shape != gray.shape or min(size) < 16:
            return b'\x80\x00\x80\x00' * gray.size
        difference = cv2.mean(cv2.absdiff(previous, gray))[0]
        if difference == 0 or difference > 25:
            return b'\x80\x00\x80\x00' * gray.size
        field = self.flow.calc(previous, gray, None)
        for _ in range(2):
            field = cv2.GaussianBlur(field, (5, 5), sigmaX=2, sigmaY=2)
        return pack_vectors(vectors=field)


def main():
    width, height = map(int, sys.argv[1:])
    validate_size(width, height)
    cv2.setNumThreads(1)
    serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=width, height=height,
          detect=MotionTracker(), managed=True, encode=lambda response: response)


if __name__ == "__main__":
    main()
