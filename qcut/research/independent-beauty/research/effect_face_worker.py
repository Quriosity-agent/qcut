"""Single-subject effect landmarks in top-left input pixels, pose in radians."""
import sys
from pathlib import Path

import numpy as np


def packet(*, result, width, height, camera=None):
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
    if camera is None:
        return values.tobytes()
    transform = np.zeros(12, dtype="<f4")
    if result is None:
        camera(points=None)
    else:
        pose = camera(points=values[1:213].reshape(106, 2).copy())
        if pose is not None:
            pose = np.asarray(pose, dtype="<f4")
            if pose.shape != (12,) or not np.isfinite(pose).all():
                raise ValueError("invalid effect camera transform")
            transform = pose
    return values.tobytes() + transform.tobytes()


def effect_algorithm_size(*, width, height):
    # The effect blit keeps a 128×224 minimum in canvas coordinates.
    # The landscape case does not transpose this requirement.
    if width <= 128 or height <= 224:
        return width, height
    if width * 224 >= height * 128:
        return width * 224 // height, 224
    return 128, height * 128 // width


def specialized_models(*, root):
    from effect_face_alignment import MODEL_SHA256
    from effect_face_ssd import MODEL_FILENAME

    paths = [root / MODEL_FILENAME, *(root / name for name, _ in MODEL_SHA256.values())]
    if not any(path.exists() or path.is_symlink() for path in paths):
        return False
    if any(path.is_symlink() or not path.is_file() for path in paths):
        raise ValueError("incomplete effect face model bundle")
    return True


def reader(*, root, width, height, timeline=False):
    from algorithm_frame import resize_rgba
    from body_face_metadata import FaceMetadata
    from body_face_slots import BodyFaceSlot
    from body_video_face_sequence import BodyVideoFaceSequence

    specialized = specialized_models(root=root)

    class EffectSlot(BodyFaceSlot):
        def accept(self, *, result, size):
            super().accept(result=result, size=size)
            if specialized:
                from effect_face_alignment import accept_effect
                head = result['heads']['seed120' if self.new else 120]
                self.confidence = accept_effect(probability=head['prob'], seed=self.new)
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

        def _load_models(self):
            if not specialized:
                return super()._load_models()
            from effect_face_alignment import load_effect_alignment
            from effect_face_ssd import EffectFaceDetector, MODEL_FILENAME

            self.detector = EffectFaceDetector(model=self.root / MODEL_FILENAME)
            self.models = load_effect_alignment(root=self.root)

    sequence = EffectSequence(runtime=root.parent)
    size = effect_algorithm_size(width=width, height=height)

    def detect(*, rgba):
        data, _ = sequence.update(algorithm=resize_rgba(frame=rgba, size=size))
        if data is None:
            return None
        published = (s for s in sequence.slots if s.active and not s.new)
        first = min(published, key=lambda s: s.identifier)
        return {"faces": data["faces"][:1], "rolls": data["rolls"][:1], "metadata": first.pose,
                "identifier": first.identifier}

    return detect


def serve(*, source, sink, width, height, detect, camera=None):
    previous = None
    length = width * height * 4
    while data := source.read(length):
        if len(data) != length:
            raise EOFError("truncated effect frame")
        rgba = np.frombuffer(data, np.uint8).reshape(height, width, 4)
        result = detect(rgba=rgba)
        current = result.get("identifier") if result is not None else None
        # A different slot can take over without an intervening empty frame.
        if camera is not None and previous is not None and current is not None and previous != current:
            camera(points=None)
        previous = current
        sink.write(packet(result=result, width=width, height=height, camera=camera))
        sink.flush()


if __name__ == "__main__":
    w, h = map(int, sys.argv[1:3])
    if min(w, h) < 1 or max(w, h) > 4096 or w * h > 1920 * 1080:
        raise ValueError("invalid effect dimensions")
    root = Path(sys.argv[3])
    flags = sys.argv[4:]
    camera = None
    if "--face-camera" in flags:
        from effect_face_camera import load_camera

        camera = load_camera(root=root, width=w, height=h)
    serve(source=sys.stdin.buffer, sink=sys.stdout.buffer, width=w, height=h, camera=camera,
          detect=reader(root=root, width=w, height=h, timeline="timeline" in flags))
