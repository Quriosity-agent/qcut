"""Temporal tracking for the two active clothing regions of the eight-class parser."""
import cv2
import numpy as np

from algorithm_frame import flow_luma, resize_via_blit


class ParsingSequence:
    def __init__(self, *, size):
        width, height = size
        if max(size) != 112 or min(size) < 8 or min(size) % 8:
            raise ValueError("invalid parsing plane dimensions")
        self.size = size
        y, x = np.indices((height, width), np.float32)
        self.grid = np.stack((x, y), axis=-1)
        self.reset()

    def reset(self):
        self.gray = self.previous = None
        self.flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_ULTRAFAST)

    def track(self, *, rgba, blit, probabilities):
        if probabilities.shape != self.grid.shape or not np.isfinite(probabilities).all():
            raise ValueError("invalid parsing probabilities")
        # The motion plane is sampled from the canvas blit, not from the larger model tensor.
        image = resize_via_blit(frame=rgba, blit=blit, size=self.size)
        gray = flow_luma(image=image)
        current = np.rint(probabilities.clip(0, 1) * 255).astype(np.uint8)
        if self.previous is not None:
            flow = self.flow.calc(gray, self.gray, None)
            mapped = cv2.remap(self.previous, self.grid + flow, None, cv2.INTER_LINEAR,
                               borderMode=cv2.BORDER_CONSTANT, borderValue=0)
            # The two byte planes are remapped before the 7:3 blend. Half steps round upwards.
            current = ((mapped.astype(np.uint16) * 7 + current.astype(np.uint16) * 3 + 5) // 10).astype(np.uint8)
        self.previous, self.gray = current, gray
        return current
