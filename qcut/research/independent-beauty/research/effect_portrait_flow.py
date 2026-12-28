"""NH portrait transfer with paired colour and displacement outputs."""
from pathlib import Path
import sys

import numpy as np

from algorithm_frame import resize_rgba
from effect_baoman import F, SIDE, load_style, portrait_matrix, portrait_texture, style_affine
from effect_face_worker import managed_face_root, packet, reader, serve, validate_size
from effect_head import _read_model
from effect_mesh import crowd_packet


MODELS = {
    "aged": (
        8013509, "c44cc26a813d1270cd4bfd5284a52d78c3063d7dbe86a0de531aac75c72cbf3d",
        ["Slice_161", "Slice_162"], .032437194138765335,
    ),
    "cartoon": (
        4664191, "28ea2c21d5a2be7a63537d166e76ea9b22bc4f8cfb541a54ee82354cc5e57f74",
        ["Slice_135", "Slice_136"], -.1492,
    ),
}
FEMALE = {
    "name": "effect-cartoon-f-v1.onnx",
    "size": 4664193,
    "digest": "b1cfb2bbe6df92afb937a93d6f14f1f946bb44ea09198c52aa45c6091995e549",
}
CONTOUR_BYTES = 311 * 16
PLANE_BYTES = 24 + 2 * SIDE * SIDE * 4


def cartoon_affine(*, points):
    if points.shape != (106, 2) or not np.isfinite(points).all():
        raise ValueError("invalid cartoon landmarks")
    eyes = points[52:64].mean(axis=0)
    chin = points[14:19].mean(axis=0)
    nose = points[47:52].mean(axis=0)
    axis = chin - eyes
    span = np.linalg.norm(axis)
    lower = np.linalg.norm(chin - nose)
    if min(span, lower) <= 1e-6:
        raise ValueError("degenerate cartoon face")
    # The package's Pixar crop uses chin height, nose ratio and both cheek extrema.
    delta = F(.5320422649383545) * (span / lower) - F(1)
    scale = (F(.34) - F(.23) * delta) * F(SIDE) / span
    center = (eyes + F(.5) * points[[0, 1, 31, 32]].sum(axis=0)) / F(3)
    cosine, sine = (axis[1], -axis[0])
    linear = np.array([[cosine, sine], [-sine, cosine]], F) * (scale / span)
    target = F(SIDE) * np.array([.5, F(.5) + delta * F(.04)], F)
    if not np.isfinite(linear).all() or scale <= 0:
        raise ValueError("invalid cartoon projection")
    return np.column_stack((linear, target - linear @ center))


def portrait_input(*, frame, matrix, gpu):
    import cv2

    rgb = frame[:, :, :3]
    if gpu:
        # GL samples pixel centres through an inverse matrix normalized by the
        # last texel's centre. It also clamps the crop instead of padding it.
        inverse = cv2.invertAffineTransform(matrix)
        size = np.asarray(frame.shape[1::-1], F)
        inverse *= (size / (size - F(.5)))[:, None]
        inverse[:, 2] += (inverse[:, :2].sum(axis=1) - 1) * F(.5)
        image = cv2.warpAffine(rgb.astype(F), inverse, (SIDE, SIDE),
                               flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP,
                               borderMode=cv2.BORDER_REPLICATE)
    else:
        image = cv2.warpAffine(rgb, matrix, (SIDE, SIDE), flags=cv2.INTER_LINEAR).astype(F)
    image *= F(2 / 255)
    image -= F(1)
    return np.ascontiguousarray(image.transpose(2, 0, 1)[None])


class PortraitFlow:
    def __init__(self, *, detect, mode, folder, head, width, height, contour=None):
        if mode not in MODELS:
            raise ValueError("unknown portrait transfer")
        size, digest, self.outputs, self.gamma = MODELS[mode]
        self.session = load_style(folder=folder, name=f"effect-{mode}-v1.onnx", size=size, digest=digest)
        self.detect = detect
        self.mean = np.frombuffer(_read_model(root=Path(head), key="mean"), "<f4").reshape(106, 2)
        self.aged = mode == "aged"
        if self.aged != (contour is not None):
            raise ValueError("unexpected portrait contour configuration")
        self.contour = contour
        self.count = 2 if self.aged else 1
        self.width, self.height = width, height
        self.empty = self.header([]) + bytes(self.count * PLANE_BYTES)
        self.folder = folder
        self.female = self.attributes = None
        if not self.aged:
            from effect_portrait_attributes import PortraitAttributes
            self.attributes = PortraitAttributes.load(folder=folder)

    def reset(self):
        self.detect.reset()
        if self.attributes:
            self.attributes.reset()

    def header(self, subjects, attributes=None):
        if self.aged:
            meshes = []
            for subject in subjects:
                pose = packet(result=subject, width=self.width, height=self.height)
                meshes.append(self.contour(packed=pose + bytes(12 * 4), width=self.width, height=self.height))
            return (len(subjects).to_bytes(4, "little") + b"".join(meshes)
                    + bytes((self.count - len(meshes)) * CONTOUR_BYTES))
        return (packet(result=subjects[0] if subjects else None, width=self.width, height=self.height)
                + crowd_packet(subjects) + (attributes.packet() if attributes else bytes(12)))

    def encode(self, *, frame, points, attributes=None):
        if self.aged:
            matrix = style_affine(points=points, mean=self.mean, margin=.8, offset=100)
        else:
            matrix = cartoon_affine(points=points)
        tensor = portrait_input(frame=frame, matrix=matrix, gpu=self.aged)
        session, gamma = self.session, self.gamma
        if attributes and attributes.gender == 2:
            if self.female is None:
                self.female = load_style(folder=self.folder, **FEMALE)
            session, gamma = self.female, .138
        color, motion = session.run(self.outputs, {"data": tensor})
        rgba = portrait_texture(result=color)
        flow = portrait_texture(result=motion, channels=2, gain=gamma * 8)
        return (portrait_matrix(matrix=matrix, frame=frame) + rgba.tobytes()
                + np.tile(flow, (1, 1, 2)).tobytes())

    def __call__(self, *, rgba):
        subjects = (self.detect(rgba=rgba) or [])[:self.count]
        if not subjects:
            if self.attributes:
                self.attributes.reset()
            return self.empty
        size = subjects[0]["algorithm_size"]
        frame = rgba if rgba.shape[1::-1] == size else resize_rgba(frame=rgba, size=size)
        attributes = None
        if self.attributes:
            face = subjects[0]
            pose = face["metadata"]
            attributes = self.attributes.update(frame=frame, points=face["camera_points"],
                                                identifier=face["identifier"],
                                                angles=(pose["yaw"][0], pose["pitch"][0], pose["roll"]))
            if attributes.gender == -1:
                return self.header(subjects, attributes) + bytes(PLANE_BYTES)
        planes = [self.encode(frame=frame, points=face["camera_points"], attributes=attributes)
                  for face in subjects]
        return (self.header(subjects, attributes) + b"".join(planes)
                + bytes((self.count - len(planes)) * PLANE_BYTES))


def run(*, arguments, source, sink):
    flags = arguments[3:]
    contour = None
    if len(flags) == 16 and flags[10] == "aged" and flags[13] == "--panel-mesh":
        from effect_panel_mesh import prepare_panel_mesh
        contour = prepare_panel_mesh(root=Path(arguments[2]), flags=flags[13:], slots=1)
        flags = flags[:13]
    if (len(flags) != 13 or flags[3::2] != ["--effect-models", "--mesh-models", "--head-models",
                                              "--portrait-mode", "--portrait-models"]
            or flags[:2] != ["--managed-frames", "--detail-models"]):
        raise ValueError("invalid portrait flow arguments")
    width, height = map(int, arguments[:2])
    validate_size(width, height)
    mode = flags[10]
    detail = dict(detail_root=flags[2], mesh_root=flags[6], single_face=True) if mode == "cartoon" else {}
    detect = reader(root=Path(arguments[2]), width=width, height=height, timeline=True, lumi=True,
                    multi_face=True, model_root=managed_face_root(flags=flags), **detail)
    capture = PortraitFlow(detect=detect, mode=mode, folder=flags[12], head=flags[8],
                           width=width, height=height, contour=contour)
    return serve(source=source, sink=sink, width=width, height=height, detect=capture,
                 managed=True, lumi=True, multi_face=True, encode=bytes)


if __name__ == "__main__":
    run(arguments=sys.argv[1:], source=sys.stdin.buffer, sink=sys.stdout.buffer)
