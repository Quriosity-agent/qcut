import io
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

from body_face_slots import FACE_SLOT_COUNT
from effect_face_worker import detail_layout, main, serve
from effect_mesh import makeup_packet
from effect_panel_mesh import prepare_panel_mesh
from features_geometry import mouth_corner_landmarks


class MakeupPacketTests(unittest.TestCase):
    def test_surface_pairs_have_matching_slot_order_and_clear_on_loss(self):
        subjects = [
            dict(vertices=np.full((248, 2), i, np.float32), eyelids=np.full((174, 2), i + 2, np.float32))
            for i in [1, 2]
        ]
        packed = np.frombuffer(makeup_packet(subjects), "<f4")
        mask_end = 1 + 5 * 248 * 2
        self.assertEqual(packed.size, mask_end + 1 + 5 * 174 * 2)
        self.assertEqual(packed[0], 2)
        self.assertEqual(packed[mask_end], 2)
        self.assertEqual(packed[1 + 248 * 2], 2)
        self.assertEqual(packed[mask_end + 1 + 174 * 2], 4)
        self.assertEqual(makeup_packet(None), bytes(packed.nbytes))
        subjects[0]["eyelids"] = subjects[0]["vertices"]
        with self.assertRaisesRegex(ValueError, "coordinates"):
            makeup_packet(subjects)

    def test_booths_keep_iris_and_mesh_outputs_with_the_specialized_detector(self):
        common = ["worker", "1080", "1920", "runtime", "--managed-frames", "--detail-models", "detail",
                  "--effect-models", "face", "--mesh-models", "mesh"]
        for mode in ("--booth-surfaces", "--makeup-surfaces"):
            with (self.subTest(mode=mode),
                  patch("sys.argv", common + [mode, "scene", "digest", "--face-camera"]),
                  patch("effect_face_worker.managed_face_root", return_value=Path("face")),
                  patch("effect_panel_mesh.prepare_panel_mesh"),
                  patch("effect_iris.EffectIris") as iris,
                  patch("effect_face_worker.capture_camera"),
                  patch("effect_face_worker.reader") as reader,
                  patch("effect_face_worker.serve") as serve):
                main()
                capture = reader.call_args.kwargs
                self.assertTrue(capture["makeup"] and capture["lumi"] and capture["multi_face"])
                self.assertEqual(capture["mesh_root"], "mesh")
                self.assertEqual(capture["model_root"], Path("face"))
                self.assertIs(capture["lumi_fill"], mode == "--makeup-surfaces")
                self.assertIs(capture["iris"], iris.return_value if mode == "--booth-surfaces" else None)
                self.assertTrue(serve.call_args.kwargs["primary_camera"])

    def test_makeup_projects_all_tracked_subjects_before_contour_and_clears_lost_faces(self):
        def person(identifier):
            return dict(identifier=identifier, faces=np.full((1, 106, 2), identifier / 10, np.float32),
                        rolls=[0.0], metadata=dict(yaw=[0.0], pitch=[0.0]))

        def camera(*, points):
            return None if points is None else np.full(12, points[0, 0], np.float32)

        packets = []

        def mesh(*, packed, width, height):
            poses = np.frombuffer(packed, "<f4").reshape(FACE_SLOT_COUNT, 228)
            packets.append(poses[:, [0, 1, 216]].copy())
            return b"contour"

        faces = [person(i) for i in [3, 1, 4, 2, 5]]
        frames = iter([faces, faces[3:4], None])
        sink = io.BytesIO()
        serve(source=io.BytesIO((b"F" + bytes(4 * 10 * 10)) * 3), sink=sink, width=10, height=10,
              detect=lambda **_: next(frames), camera=camera, managed=True, lumi=True, multi_face=True,
              primary_camera=True, panel_mesh=mesh, encode=lambda _: b"makeup")
        np.testing.assert_allclose(packets[0], [[1, i, i] for i in [3, 1, 4, 2, 5]])
        np.testing.assert_allclose(packets[1][0], [1, 2, 2])
        self.assertFalse(np.any(packets[1][1:]))
        self.assertFalse(np.any(packets[2]))
        self.assertEqual(sink.getvalue().count(b"contour"), 3)
        self.assertEqual(sink.getvalue().count(b"makeup"), 3)

    def test_combined_capture_requires_a_camera_and_a_bounded_panel(self):
        flags = ["--managed-frames", "--detail-models", "a", "--effect-models", "b",
                 "--mesh-models", "c", "--makeup-surfaces"]
        with self.assertRaisesRegex(ValueError, "capture"):
            detail_layout(flags=flags)
        self.assertEqual(detail_layout(flags=flags + ["--face-camera"]), ("c", True, None, "makeup"))
        with self.assertRaisesRegex(ValueError, "slot"):
            prepare_panel_mesh(root=None, flags=[], slots=2)

    def test_wider_authored_mouth_range_does_not_change_the_editor_control(self):
        source = np.zeros((106, 2), np.float32)
        source[77, 0] = 40
        coefficients = np.ones((20, 3), np.float32)
        coefficients[:, 0] = np.arange(84, 104)
        params = dict(source=source, target=source, assets={"mouth_corner": coefficients})
        with self.assertRaisesRegex(ValueError, "degree"):
            mouth_corner_landmarks(**params, degree=-.2)
        moved = mouth_corner_landmarks(**params, degree=-.2, authored=True)
        self.assertNotEqual(moved[84, 0], 0)
        with self.assertRaisesRegex(ValueError, "degree"):
            mouth_corner_landmarks(**params, degree=-.201, authored=True)
