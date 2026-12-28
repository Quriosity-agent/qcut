"""Share face tracking between an expression camera and its source-space texture."""
from functools import partial
from pathlib import Path
from effect_panel_mesh import prepare_panel_mesh
import sys
import numpy as np

from algorithm_frame import resize_rgba
from effect_expression import ExpressionCapture, run
from effect_head import EDGE, HeadSegment
from effect_baoman import SIDE, PortraitStyle


class HeadExpression(ExpressionCapture):
    def __init__(self, *, contour, segment=None, style=None, **options):
        super().__init__(**options)
        if options.get("camera") is None:
            raise ValueError("head expressions require a face camera")
        if (segment is None) == (style is None):
            raise ValueError("expected a single expression texture source")
        self.segment, self.style = segment, style
        self.contour = contour
        self.empty += bytes(311 * 16 + 24 + (EDGE * EDGE if segment is not None else SIDE * SIDE * 4))

    def reset(self):
        super().reset()
        if self.segment is not None:
            self.segment.reset()

    def __call__(self, *, rgba):
        self.frame = rgba
        try:
            response = super().__call__(rgba=rgba)
            if self.state is None and self.segment is not None:
                self.segment.reset()
            return response
        finally:
            self.frame = None

    def encode_surface(self, *, subjects, encoded, surface):
        result = super().encode_surface(subjects=subjects, encoded=encoded, surface=surface)
        contour = self.contour(packed=result[-228 * 4:], width=self.width, height=self.height)
        first = subjects[0]
        size = first["algorithm_size"]
        frame = self.frame
        if frame.shape[:2] != size[::-1]:
            frame = resize_rgba(frame=frame, size=size)
        if self.style is not None:
            return result + self.style.encode(frame=frame, points=first["camera_points"]) + contour
        matrix, mask = self.segment.update(frame=frame, points=first["camera_points"],
                                           identifier=first["identifier"], peers=subjects[1:])
        matrix[:, :2] *= np.asarray([size[0] / self.width, size[1] / self.height], dtype=np.float32)
        return result + matrix.astype("<f4", copy=False).tobytes() + mask.tobytes() + contour


if __name__ == "__main__":
    args = sys.argv[1:]
    if len(args) < 15 or args[12] != "--head-models":
        raise ValueError("head expression capture requires managed head models")
    if args[14] == "--baoman-models":
        texture = {"style": PortraitStyle.load(folder=args[15], head=args[13])}
        start = 16
    else:
        texture = {"segment": HeadSegment.load(folder=args[13])}
        start = 14
    contour = prepare_panel_mesh(root=Path(args[2]), flags=args[start:start + 3], slots=1)
    run(arguments=args[:12] + args[start + 3:], source=sys.stdin.buffer, sink=sys.stdout.buffer,
        capture=partial(HeadExpression, contour=contour, **texture))
