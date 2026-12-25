"""Single-subject effect landmarks in top-left input pixels, pose in radians."""
import sys
from pathlib import Path

import numpy as np


def packet(*, result, width, height):
    values = np.zeros(216, dtype="<f4")
    if result is not None:
        points = np.asarray(result["faces"])
        if points.shape != (1, 106, 2):
            raise ValueError("expected one 106 point face")
        values[0] = 1
        values[1:213:2] = points[0, :, 0] * width
        values[2:213:2] = (1 - points[0, :, 1]) * height
        metadata = result["metadata"]
        values[-3:] = (metadata["yaw"][0], metadata["pitch"][0], result["rolls"][0])
        if not np.isfinite(values).all():
            raise ValueError("nonfinite landmark or pose")
    return values.tobytes()


def reader(*, root, width, height, timeline=False):
    from algorithm_frame import resize_rgba
    from body_face_metadata import FaceMetadata
    from body_face_slots import BodyFaceSlot
    from body_video_face_sequence import BodyVideoFaceSequence
    from detection_geometry import algorithm_size

    class EffectSlot(BodyFaceSlot):
        def accept(self, *, result, size):
            super().accept(result=result, size=size)
            if self.new:
                self.filter = FaceMetadata()
            else:
                self.pose = self.filter.update(result, size=size)

    class EffectSequence(BodyVideoFaceSequence):
        slot_class = EffectSlot
        # A timeline seek must show its first image. Normal video publishes
        # the seed on the following frame and rechecks loss at detector ticks.
        warmup_seed = timeline
        retry_on_loss = False

    sequence = EffectSequence(runtime=root.parent)
    size = algorithm_size(size=(width, height))

    def detect(*, rgba):
        data, _ = sequence.update(algorithm=resize_rgba(frame=rgba, size=size))
        if data is None:
            return None
        published = (s for s in sequence.slots if s.active and not s.new)
        first = min(published, key=lambda s: s.identifier)
        return {"faces": data["faces"][:1], "rolls": data["rolls"][:1], "metadata": first.pose}

    return detect


def serve(*, source, sink, width, height, detect):
    length = width * height * 4
    while data := source.read(length):
        if len(data) != length:
            raise EOFError("truncated effect frame")
        rgba = np.frombuffer(data, np.uint8).reshape(height, width, 4)
        sink.write(packet(result=detect(rgba=rgba), width=width, height=height))
        sink.flush()


if __name__ == "__main__":
    import cv2

    cv2.setNumThreads(1)
    w, h = map(int, sys.argv[1:3])
    if min(w, h) < 1 or max(w, h) > 4096 or w * h > 1920 * 1080:
        raise ValueError("invalid effect dimensions")
    serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=w, height=h,
          detect=reader(root=Path(sys.argv[3]), width=w, height=h, timeline=sys.argv[4:] == ["timeline"]))
