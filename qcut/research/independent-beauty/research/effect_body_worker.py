"""Framed pose stream for independent body-anchored video effects."""
import struct
import sys
from pathlib import Path

import numpy as np

from algorithm_frame import resize_rgba
from effect_body_pose import EffectPose, PairedPose, load_pose_models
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


def paired_packet(*, results, size):
    if len(results) > 2:
        raise ValueError('too many skeletons for paired response')
    slots = list(results) + [None] * (2 - len(results))
    return b''.join(packet(result=target, size=size) for target in slots)


def serve(*, source, sink, width, height, tracker, paired=False):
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
            result = tracker.update(algorithm=image)
            sink.write(paired_packet(results=result, size=size) if paired else packet(result=result, size=size))
        else:
            raise ValueError('invalid effect skeleton command')
        sink.flush()


def main():
    root = Path(sys.argv[1])
    models = load_pose_models(root=root)
    source = sys.stdin.buffer
    args = sys.argv[2:]
    paired = args[-1:] == ['--pair']
    if paired:
        args = args[:-1]
    if args == ['--await-layout']:
        layout = source.read(4)
        if not layout:
            return
        if len(layout) != 4:
            raise EOFError('truncated effect skeleton layout')
        width, height = struct.unpack('<HH', layout)
    else:
        width, height = map(int, args)
    tracker = (PairedPose if paired else EffectPose)(models=models)
    serve(source=source, sink=sys.stdout.buffer, width=width, height=height, tracker=tracker, paired=paired)


if __name__ == '__main__':
    main()
