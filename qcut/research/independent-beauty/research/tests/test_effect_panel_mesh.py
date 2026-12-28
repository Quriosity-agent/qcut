import hashlib
import struct
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from effect_face_worker import main
from effect_panel_mesh import contour_vertices, prepare_panel_mesh, scene_controls
from slimface_mesh import generate_degree_mesh
from test_slimface_mesh import fixture


def scene_fixture():
    weights = np.zeros((65, 3), "<f4")
    weights[:, 0] = np.arange(65)
    degrees = np.zeros(23, "<f4")
    degrees[20] = 2
    degrees[22] = -.07

    def vector(array):
        return struct.pack("<III", 0xcf7a586e, 24, array.size) + array.tobytes()

    return vector(weights) + vector(degrees)


class PanelContourTest(unittest.TestCase):
    def test_mesh_requires_a_cold_projected_portrait(self):
        base = ["worker", "48", "64", "/base", "--managed-frames", "--effect-models", "/models",
                "timeline", "--multi-face", "--lumi-face"]
        panel = ["--panel-alignment", "--face-camera"]
        for flags in (panel[:1], panel[1:], [*panel, "--await-layout"], panel, [*panel, "--scene-camera", "sprite"]):
            argv = [*base, *flags, "--panel-mesh", "/scene", "1" * 64]
            with self.subTest(flags=flags), patch.object(sys, "argv", argv), \
                    patch("effect_face_worker.managed_face_root", return_value=Path("/models")), \
                    self.assertRaisesRegex(ValueError, "panel mesh requires"):
                main()

    def test_private_default_keeps_asymmetric_jaw_at_oblique_angles(self):
        points, mesh = fixture()
        degrees = np.zeros(23, np.float32)
        degrees[13], degrees[20] = .1, 2
        settings = dict(points=points, size=(640, 480), intensity=0, assets=mesh, degrees=degrees, yaw=20.,
                        shape_assets={"jaw": np.float32([[7, .5, .1], [25, .5, .1]])})
        default = generate_degree_mesh(**settings)
        explicit = generate_degree_mesh(**settings, jaw_asymmetry=True)
        panel = generate_degree_mesh(**settings, jaw_asymmetry=False)
        np.testing.assert_array_equal(default["clip_positions"], explicit["clip_positions"])
        self.assertGreater(np.linalg.norm(default["positions"][7] - panel["positions"][7]), .1)
        np.testing.assert_array_equal(default["positions"][25], panel["positions"][25])

    def test_last_degree_lifts_six_brow_supports_without_moving_texture_coordinates(self):
        points, mesh = fixture()
        _, degrees, brow = scene_controls(data=scene_fixture())
        self.assertEqual(degrees[22], 0.)
        options = dict(points=points, size=(640, 480), yaw=0., pitch=0., mesh=mesh,
                       shape=None, organs=None, degrees=degrees)
        base = contour_vertices(**options, brow=0.)
        lifted = contour_vertices(**options, brow=brow)
        self.assertEqual(lifted.shape, (311, 4))
        np.testing.assert_array_equal(lifted[:, 2:], base[:, 2:])
        np.testing.assert_array_equal(np.flatnonzero((lifted != base).any(axis=1)), np.arange(189, 195))
        self.assertGreater(lifted[189, 1], base[189, 1])
        self.assertAlmostEqual(lifted[189, 1] - base[189, 1], lifted[194, 1] - base[194, 1])

    def test_truncation_duplicates_and_out_of_range_controls_are_rejected(self):
        data = scene_fixture()
        for value in (data[:-1], data + data, b""):
            with self.assertRaisesRegex(ValueError, "panel vector"):
                scene_controls(data=value)
        for index, value in ((0, -1), (0, .5), (0, 1), (0, 106), (1, float("nan")), (2, 9)):
            invalid = bytearray(data)
            struct.pack_into("<f", invalid, 12 + index * 4, value)
            with self.subTest(index=index, value=value), self.assertRaises(ValueError):
                scene_controls(data=bytes(invalid))

    def test_booth_omits_the_eye_group_without_moving_other_supports_or_empty_slots(self):
        points, mesh = fixture()
        with (tempfile.TemporaryDirectory() as tmp,
              patch("effect_panel_mesh.load_mesh", return_value=mesh),
              patch("effect_panel_mesh.load_shape", return_value=None),
              patch("effect_panel_mesh.load_organs", return_value=None),
              patch("features_assets.load_assets", return_value=None)):
            data = scene_fixture()
            scene = Path(tmp) / "main.scene"
            scene.write_bytes(data)
            flags = ["--panel-mesh", str(scene), hashlib.sha256(data).hexdigest()]
            row = np.zeros((5, 228), "<f4")
            row[:2, 0] = 1
            row[0, 1:213] = points.ravel()
            row[1, 1:213] = (points + [10, 0]).ravel()

            def draw(layout):
                encode = prepare_panel_mesh(root=Path(tmp), flags=flags, layout=layout)
                raw = encode(packed=row.tobytes(), width=640, height=480)
                return np.frombuffer(raw, "<f4").reshape(5, 311, 4)

            eyes = draw("makeup")
            booth = draw("booth")
            self.assertTrue(np.all(booth[:2, 120:198] == [-1, 1, 0, 1]))
            self.assertFalse(np.array_equal(booth, eyes))
            np.testing.assert_array_equal(booth[:, :120], eyes[:, :120])
            np.testing.assert_array_equal(booth[:, 198:], eyes[:, 198:])
            self.assertFalse(booth[2:].any())
            with self.assertRaisesRegex(ValueError, "layout"):
                draw("unknown")

    def test_mesh_transport_requires_a_pinned_scene_and_keeps_empty_slots_zero(self):
        points, mesh = fixture()
        with tempfile.TemporaryDirectory() as tmp, patch("effect_panel_mesh.load_mesh", return_value=mesh), \
                patch("effect_panel_mesh.load_organs", return_value=None), patch("effect_panel_mesh.load_shape"):
            scene = Path(tmp) / "main.scene"
            data = scene_fixture()
            scene.write_bytes(data)
            flags = ["--panel-mesh", str(scene), hashlib.sha256(data).hexdigest()]
            build = prepare_panel_mesh(root=Path(tmp), flags=flags)
            row = np.zeros((5, 228), "<f4")
            row[0, 0] = 1
            row[0, 1:213] = points.ravel()
            result = build(packed=row.tobytes(), width=640, height=480)
            self.assertEqual(len(result), 311 * 16 * 5)
            self.assertNotEqual(result[:311 * 16], bytes(311 * 16))
            self.assertEqual(result[311 * 16:], bytes(311 * 16 * 4))
            with self.assertRaises(ValueError):
                build(packed=row[:2].tobytes(), width=640, height=480)
            scene.write_bytes(data + b" ")
            with self.assertRaisesRegex(ValueError, "identity mismatch"):
                prepare_panel_mesh(root=Path(tmp), flags=flags)
            with self.assertRaisesRegex(ValueError, "one panel scene"):
                prepare_panel_mesh(root=Path(tmp), flags=flags * 2)


if __name__ == "__main__":
    unittest.main()
