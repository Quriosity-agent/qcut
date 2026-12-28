"""Bind optional makeup material selection to tracked face identities."""
from body_face_slots import FACE_SLOT_COUNT
from effect_portrait_attributes import attribute_predictor, next_style
from algorithm_frame import resize_rgba


def style_options(*, flags):
    if flags[:1] != ["--makeup-styles"]:
        return None, flags
    if len(flags) < 2 or not flags[1] or flags[1].startswith("--"):
        raise ValueError("missing makeup style models")
    return flags[1], flags[2:]


class MakeupDetector:
    @classmethod
    def load(cls, *, detect, folder):
        return cls(detect=detect, age=attribute_predictor(folder=folder, kind="age"))

    def __init__(self, *, detect, age):
        self.detect = detect
        self.age = age
        self.tracks = {}
        self.routes = bytes(FACE_SLOT_COUNT)

    def reset(self):
        self.detect.reset()
        self.tracks.clear()
        self.routes = bytes(FACE_SLOT_COUNT)

    def __call__(self, *, rgba):
        faces = self.detect(rgba=rgba)
        tracks = {}
        routes = bytearray(FACE_SLOT_COUNT)
        if faces:
            if len(faces) > FACE_SLOT_COUNT:
                raise ValueError("too many makeup faces")
            size = faces[0]["algorithm_size"]
            frame = rgba if rgba.shape[1::-1] == size else resize_rgba(frame=rgba, size=size)
            for slot, face in enumerate(faces):
                key = face["identifier"]
                if key in tracks or face["algorithm_size"] != size:
                    raise ValueError("inconsistent makeup face slots")
                pose = face["metadata"]
                state = next_style(previous=self.tracks.get(key), age=self.age, frame=frame,
                                   points=face["camera_points"], identifier=key,
                                   angles=(pose["yaw"][0], pose["pitch"][0], pose["roll"]))
                tracks[key] = state
                routes[slot] = max(0, state.gender)
        self.tracks = tracks
        self.routes = bytes(routes)
        return faces

    def encode(self, payload):
        # Fitting can reject a detected face. Keep that packet wholly empty.
        return (self.routes if any(payload[:4]) else bytes(FACE_SLOT_COUNT)) + payload
