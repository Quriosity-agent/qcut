import unittest

import numpy as np

from effect_face_worker import detail_layout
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
