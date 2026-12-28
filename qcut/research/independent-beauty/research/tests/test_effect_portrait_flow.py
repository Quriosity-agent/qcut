import hashlib
import io
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import MagicMock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from effect_portrait_attributes import Attributes
from effect_baoman import load_style, portrait_texture
from effect_portrait_flow import CONTOUR_BYTES, PLANE_BYTES, PortraitFlow, cartoon_affine, portrait_input, run


def landmarks():
    points = np.zeros((106, 2), np.float32)
    points[52:64] = (60, 20)
    points[14:19] = (60, 120)
    points[47:52] = (60, 120 - 53.2042265)
    points[[0, 1]] = (10, 50)
    points[[31, 32]] = (110, 50)
    return points


class PortraitTransferTests(unittest.TestCase):
    def test_cartoon_normalizes_the_chin_axis_and_cheek_center(self):
        points = landmarks()
        matrix = cartoon_affine(points=points)
        np.testing.assert_allclose(matrix[:, :2], np.eye(2)*(.34*512/100), atol=1e-5)
        np.testing.assert_allclose(matrix @ [60, 40, 1], [256, 256], atol=1e-4)
        rotated = np.column_stack((-points[:, 1], points[:, 0]))
        other = cartoon_affine(points=rotated)
        np.testing.assert_allclose(other @ [-40, 60, 1], [256, 256], atol=1e-4)
        np.testing.assert_allclose(other[:, :2] @ [-100, 0], [0, .34*512], atol=1e-4)

    def test_invalid_landmarks_never_reach_inference(self):
        for invalid in [np.zeros((105, 2)), np.zeros((106, 2)), np.full((106, 2), np.nan)]:
            with self.assertRaises(ValueError):
                cartoon_affine(points=invalid)
        invalid = landmarks()
        invalid[47:52] = invalid[14]
        with self.assertRaises(ValueError):
            cartoon_affine(points=invalid)

    def test_gpu_clamps_while_cpu_pads_and_both_keep_rgb_order(self):
        frame = np.full((8, 8, 4), [255, 0, 127, 77], np.uint8)
        matrix = np.eye(2, 3, dtype=np.float32)
        for gpu in [False, True]:
            tensor = portrait_input(frame=frame, matrix=matrix, gpu=gpu)
            self.assertEqual(tensor.shape, (1, 3, 512, 512))
            self.assertTrue(tensor.flags.c_contiguous)
            expected = [1, -1, -1/255]
            np.testing.assert_allclose(tensor[0, :, 2, 2], expected, atol=1e-6)
            np.testing.assert_allclose(tensor[0, :, -1, -1], expected if gpu else [-1]*3, atol=1e-6)

    def test_flow_gain_can_reverse_motion_and_preserve_both_axes(self):
        data = np.zeros((1, 2, 512, 512), np.float32)
        data[0, :, 0, 0] = [1, -1]
        texture = portrait_texture(result=data, channels=2, gain=-2)
        np.testing.assert_array_equal(texture[0, 0], [0, 255])
        with self.assertRaises(ValueError):
            portrait_texture(result=data)
        data[0, 0, 0, 0] = np.inf
        with self.assertRaises(ValueError):
            portrait_texture(result=data, channels=2)

    def test_missing_faces_clear_both_aged_planes_and_reset_the_tracker(self):
        detect = MagicMock()
        frame = np.zeros((8, 8, 4), np.uint8)
        subject = {"algorithm_size": (8, 8), "camera_points": landmarks(), "faces": landmarks()[None],
                   "rolls": [0], "metadata": {"yaw": [0], "pitch": [0]}}
        contour = MagicMock(return_value=b"C"*CONTOUR_BYTES)
        detect.side_effect = [[subject]*3, [subject], []]
        with patch("effect_portrait_flow._read_model", return_value=bytes(848)), \
                patch("effect_portrait_flow.load_style"):
            worker = PortraitFlow(detect=detect, mode="aged", folder=".", head=".", width=8, height=8,
                                  contour=contour)
        with patch.object(worker, "encode", return_value=b"X"*PLANE_BYTES):
            full = worker(rgba=frame)
            partial = worker(rgba=frame)
            empty = worker(rgba=frame)
        header = 4 + 2 * CONTOUR_BYTES
        self.assertEqual(len(full), header + 2 * PLANE_BYTES)
        self.assertEqual(contour.call_count, 3)
        self.assertEqual(partial[4:4 + CONTOUR_BYTES], b"C"*CONTOUR_BYTES)
        self.assertEqual(partial[4 + CONTOUR_BYTES:header], bytes(CONTOUR_BYTES))
        self.assertEqual(full[:4], b"\x02\x00\x00\x00")
        self.assertEqual(partial[:4], b"\x01\x00\x00\x00")
        self.assertEqual(partial[header + PLANE_BYTES:], bytes(PLANE_BYTES))
        self.assertEqual(empty, bytes(len(full)))
        worker.reset()
        detect.reset.assert_called_once_with()

    def test_cartoon_art_style_switches_with_the_track_and_reverses_flow(self):
        detect = MagicMock()
        frame = np.zeros((8, 8, 4), np.uint8)
        primary, secondary = MagicMock(), MagicMock()
        texture = np.zeros((1, 4, 512, 512), np.float32)
        motion = np.full((1, 2, 512, 512), .1, np.float32)
        primary.run.return_value = secondary.run.return_value = (texture, motion)
        with patch("effect_portrait_flow._read_model", return_value=bytes(848)), \
                patch("effect_portrait_flow.load_style", side_effect=[primary, secondary]) as load, \
                patch("effect_portrait_attributes.PortraitAttributes.load") as attribute_loader:
            worker = PortraitFlow(detect=detect, mode="cartoon", folder=".", head=".", width=8, height=8)
            for gender in [1, 2, 2, 1]:
                attr = Attributes(0, gender, 3)
                plane = worker.encode(frame=frame, points=landmarks(), attributes=attr)
                self.assertEqual(len(plane), PLANE_BYTES)
                self.assertEqual(plane[-1], 142 if gender == 2 else 112)
            self.assertEqual(load.call_count, 2)
            self.assertEqual(primary.run.call_count, 2)
            self.assertEqual(secondary.run.call_count, 2)
            detect.return_value = []
            self.assertEqual(worker(rgba=frame), bytes(216*4 + (248*5*2+1)*4 + 12 + PLANE_BYTES))
            worker.reset()
            self.assertEqual(attribute_loader.return_value.reset.call_count, 2)

    def test_cartoon_limits_tracking_to_one_subject_before_running_the_attribute_models(self):
        args = ["360", "640", ".", "--managed-frames", "--detail-models", "detail", "--effect-models", "face",
                "--mesh-models", "mesh", "--head-models", "head", "--portrait-mode", "cartoon",
                "--portrait-models", "style"]
        with patch("effect_portrait_flow.managed_face_root", return_value=Path("face")), \
                patch("effect_portrait_flow.reader") as reader, patch("effect_portrait_flow.PortraitFlow"), \
                patch("effect_portrait_flow.serve") as stream:
            run(arguments=args, source=io.BytesIO(), sink=io.BytesIO())
            self.assertTrue(reader.call_args.kwargs["single_face"])
            self.assertTrue(stream.call_args.kwargs["multi_face"])
            self.assertEqual(reader.call_args.kwargs["detail_root"], "detail")
            self.assertEqual(reader.call_args.kwargs["mesh_root"], "mesh")

    def test_style_loads_verified_bytes_with_a_bounded_thread_pool(self):
        data = b"test model"
        with TemporaryDirectory() as folder, patch("effect_style_session.cpu_session") as create, \
                patch.dict(os.environ, QCUT_EFFECT_STYLE_BACKEND="cpu"):
            path = Path(folder, "network.onnx")
            path.write_bytes(data)
            result = load_style(folder=folder, name=path.name, digest=hashlib.sha256(data).hexdigest(),
                                size=len(data))
            create.assert_not_called()
            result.run(["image"], {"data": b"pixels"})
            create.return_value.run.assert_called_once_with(["image"], {"data": b"pixels"})
            create.assert_called_once_with(data=data, optimize=True, intra_threads=3)

    def test_corrupt_model_and_flags_are_rejected_before_loading(self):
        with TemporaryDirectory() as folder:
            path = Path(folder, "bad.onnx")
            path.write_bytes(b"invalid")
            with self.assertRaisesRegex(ValueError, "integrity"):
                load_style(folder=folder, name=path.name, digest="0"*64, size=7)
            link = Path(folder, "alias.onnx")
            link.symlink_to(path)
            with self.assertRaisesRegex(ValueError, "invalid"):
                load_style(folder=folder, name=link.name, digest="0"*64, size=7)
        with self.assertRaisesRegex(ValueError, "arguments"):
            run(arguments=["8", "8", "."], source=io.BytesIO(), sink=io.BytesIO())


if __name__ == "__main__":
    unittest.main()
