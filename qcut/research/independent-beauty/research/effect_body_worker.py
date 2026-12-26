"""Framed pose stream for independent body-anchored video effects."""
import struct
import sys
from pathlib import Path

import numpy as np

from algorithm_frame import resize_rgba
from effect_body_pose import EffectPose, load_pose_models
from effect_face_worker import effect_algorithm_size, validate_size


def packet(*, result, size):
    values = np.zeros((19, 4), dtype='<f4')
    if result is not None:
        width, height = size
        (x, y, w, h), points = result
        values[0] = x / width, (height - y - h) / height, w / width, h / height
        values[1:] = points
        # Joint coordinates use reciprocal multiplication, while the rectangle divides.
        values[1:, 0] *= np.float32(1 / width)
        values[1:, 1] = (height - values[1:, 1]) * np.float32(1 / height)
    return values.tobytes()


def serve(*, source, sink, width, height, tracker):
    validate_size(width, height)
    size = effect_algorithm_size(width=width, height=height, lumi=True, multi_face=True)
    while command := source.read(1):
        if command == b'R':
            tracker.reset()
            sink.write(b'R')
        elif command in (b'F', b'S'):
            w, h = size if command == b'S' else (width, height)
            data = source.read(w * h * 4)
            if len(data) != w * h * 4:
                raise EOFError('truncated effect skeleton frame')
            frame = np.frombuffer(data, np.uint8).reshape(h, w, 4)
            image = frame if (w, h) == size else resize_rgba(frame=frame, size=size)
            sink.write(packet(result=tracker.update(algorithm=image), size=size))
        else:
            raise ValueError('invalid effect skeleton command')
        sink.flush()


def main():
    root = Path(sys.argv[1])
    models = load_pose_models(root=root)
    source = sys.stdin.buffer
    if sys.argv[2:] == ['--await-layout']:
        layout = source.read(4)
        if not layout:
            return
        if len(layout) != 4:
            raise EOFError('truncated effect skeleton layout')
        width, height = struct.unpack('<HH', layout)
    else:
        width, height = map(int, sys.argv[2:])
    serve(source=source, sink=sys.stdout.buffer, width=width, height=height, tracker=EffectPose(models=models))


if __name__ == '__main__':
    main()
