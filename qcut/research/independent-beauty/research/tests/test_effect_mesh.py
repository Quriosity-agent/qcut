import io
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from alignment_temporal import update
from effect_face_worker import detail_layout, reader, serve, warp_fill_packet
from effect_mesh import CALIBRATION, calibration, crowd_packet, filter_arcs, mesh_packet, eye_packet, seed_mesh


class MeshTest(unittest.TestCase):
    def test_detail_modes_keep_camera_and_mesh_independent(self):
        flags = ["--managed-frames", "--detail-models", "detail", "--effect-models", "face"]
        mesh = ["--mesh-models", "mesh"]
        camera = ["--face-camera", "--scene-camera", "sprite"]
        self.assertEqual(detail_layout(flags=flags), (None, False, None, None))
        self.assertEqual(detail_layout(flags=flags + mesh), ("mesh", False, None, None))
        self.assertEqual(detail_layout(flags=flags + camera), (None, True, "sprite", None))
        self.assertEqual(detail_layout(flags=flags + mesh + ["--face-camera"]), ("mesh", True, None, None))
        self.assertEqual(detail_layout(flags=flags + camera + ["--camera-library", "path"]), (None, True, "sprite", None))
        for extra in (mesh[:1], camera[1:], camera[:-1], camera + camera, camera + ["--camera-library"],
                      ["--face-camera", "--scene-camera", "portrait"]):
            with self.assertRaises(ValueError):
                detail_layout(flags=flags + extra)

    def test_eye_mesh_requires_calibration_and_supports_camera(self):
        flags = ["--managed-frames", "--detail-models", "detail", "--effect-models", "face"]
        eyes = ["--mesh-models", "mesh", "--eye-surface"]
        self.assertEqual(detail_layout(flags=flags + eyes), ("mesh", False, None, "eyes"))
        camera = ["--face-camera", "--scene-camera", "sprite"]
        self.assertEqual(detail_layout(flags=flags + eyes + camera), ("mesh", True, "sprite", "eyes"))
        for extra in (["--eye-surface"], eyes + ["--eye-surface"], camera + ["--eye-surface"]):
            with self.assertRaises(ValueError):
                detail_layout(flags=flags + extra)

    def test_crowd_requires_both_model_sets_and_disallows_single_camera_packets(self):
        flags = ["--managed-frames", "--detail-models", "detail", "--effect-models", "face"]
        crowd = ["--mesh-models", "mesh", "--face-surfaces"]
        self.assertEqual(detail_layout(flags=flags + crowd), ("mesh", False, None, "crowd"))
        for extra in (["--face-surfaces"], crowd + ["--face-camera"], crowd + ["--eye-surface"],
                      crowd + ["--face-surfaces"]):
            with self.assertRaises(ValueError):
                detail_layout(flags=flags + extra)

    def test_lumi_fill_requires_a_complete_dedicated_capture(self):
        flags = ["--managed-frames", "--detail-models", "detail", "--effect-models", "face"]
        mesh = ["--mesh-models", "mesh"]
        fill = ["--lumi-face-fill"]
        self.assertEqual(detail_layout(flags=flags + mesh + fill), ("mesh", False, None, "fill"))
        warp = mesh + ["--lumi-warp-fill"]
        self.assertEqual(detail_layout(flags=flags + warp), ("mesh", False, None, "warp"))
        with self.assertRaises(ValueError):
            detail_layout(flags=flags + warp + ["--face-camera"])
        tracked = mesh + fill + ["--face-camera"]
        for suffix in ([], ["--camera-library", "solver"]):
            self.assertEqual(detail_layout(flags=flags + tracked + suffix), ("mesh", True, None, "fill"))
        for extra in (fill, mesh + fill * 2, mesh + fill + ["--eye-surface"],
                      tracked + ["--scene-camera", "sprite"], tracked + ["--camera-library"]):
            with self.assertRaises(ValueError):
                detail_layout(flags=flags + extra)
        for options in ({}, {"mesh_root": "mesh"}, {"model_root": "face"},
                        {"mesh_root": "mesh", "model_root": "face", "eyes": True}):
            with self.assertRaises(ValueError):
                reader(root=Path("/unused"), width=480, height=640, lumi_fill=True, **options)

    def test_lumi_contours_use_the_inner_scale_without_changing_other_meshes(self):
        from extra_sampling import initialize_extra
        points = np.zeros((106, 2), np.float32)
        fill = initialize_extra(seed=points, size=(360, 640), contour_scale=1)
        default = initialize_extra(seed=points, size=(360, 640))
        self.assertEqual(fill.first33.scale, .5)
        self.assertEqual(default.first33.scale, 5)
        self.assertEqual(fill.last73.scale, default.last73.scale)

    def test_warp_slots_follow_the_same_frame_as_the_painted_mesh(self):
        import struct
        faces = [dict(identifier=i, vertices=np.full((248, 2), i, np.float32),
                      faces=np.full((1, 106, 2), .25, np.float32), rolls=[0],
                      metadata={"yaw": [0], "pitch": [0]}) for i in (3, 0, 5)]
        for subjects in (faces, faces[1:], faces[2:], None):
            packet = warp_fill_packet(subjects, width=480, height=640)
            mesh = crowd_packet(subjects)
            self.assertEqual(packet[:len(mesh)], mesh)
            identifiers = [s["identifier"] + 1 for s in (subjects or [])]
            self.assertEqual(struct.unpack_from("<II", packet, len(mesh)), tuple((identifiers + [0, 0])[:2]))
            points = np.frombuffer(packet, "<f4", offset=len(mesh)+8).reshape(2, 216)
            for i, data in enumerate(points):
                if i < len(identifiers):
                    np.testing.assert_array_equal(data[:3], [1, 120, 480])
                else:
                    self.assertFalse(data.any())
        with self.assertRaises(ValueError):
            warp_fill_packet(faces[:1] * 2, width=480, height=640)

    def test_crowd_preserves_each_mesh_and_clears_departed_subjects(self):
        points = np.arange(496, dtype=np.float32).reshape(248, 2)
        people = [{"vertices": points + j * 10.25} for j in range(5)]
        for count in (1, 5, 2, 0):
            packet = np.frombuffer(crowd_packet(people[:count]), "<f4")
            self.assertEqual(packet.shape, (2481,))
            self.assertEqual(packet[0], count)
            for i in range(count):
                np.testing.assert_array_equal(packet[1 + i*496:1 + (i+1)*496], people[i]["vertices"].ravel())
            self.assertFalse(packet[1+count*496:].any())
        self.assertEqual(crowd_packet(None), bytes(2481 * 4))
        for invalid in (people * 2, [people[0], {"vertices": points[:174]}],
                        [people[0], {"vertices": points + np.inf}]):
            with self.assertRaises(ValueError):
                crowd_packet(invalid)

    def test_eye_packet_preserves_draw_order_and_clears_inactive_slots(self):
        points = np.arange(348, dtype=np.float32).reshape(174, 2)
        cases = [{"vertices": points + i} for i in range(5)]
        for count in range(6):
            packet = np.frombuffer(eye_packet(cases[:count]), "<f4")
            self.assertEqual(len(packet), 1741)
            self.assertEqual(packet[0], count)
            for i in range(count):
                np.testing.assert_array_equal(packet[1+i*348:1+(i+1)*348], (points + i).ravel())
            self.assertFalse(packet[1+count*348:].any())
        self.assertEqual(eye_packet(None), bytes(1741 * 4))
        with self.assertRaises(ValueError):
            eye_packet(cases * 2)
        for value in (points[:106], points.astype(float), points * np.nan, points + 65536):
            with self.assertRaises(ValueError):
                eye_packet([cases[0], {"vertices": value}])

    def test_single_pose_tracks_peers_and_resets_on_worker_reuse(self):
        for encoder, length in ((mesh_packet, 497), (crowd_packet, 2481)):
            with self.subTest(encoder=encoder):
                self.check_primary_camera(encoder=encoder, length=length)

    def check_primary_camera(self, *, encoder, length):
        from unittest.mock import Mock

        class Camera:
            frame = 0

            def __call__(self, *, points):
                self.frame = 0 if points is None else self.frame + 1
                return np.full(12, self.frame)

        def face(key):
            return dict(identifier=key, vertices=np.full((248, 2), key, np.float32),
                        faces=np.ones((1, 106, 2), np.float32), rolls=[0], metadata={"yaw": [0], "pitch": [0]})

        request = b"F" + bytes(4)
        source = io.BytesIO(request * 2 + b"R" + request * 2)
        sink = io.BytesIO()
        detect = Mock(side_effect=[[face(1), face(2), face(3)], [face(3)], [face(3)], None])
        serve(source=source, sink=sink, width=1, height=1, detect=detect, camera=Camera(), managed=True,
              multi_face=True, primary_camera=True, encode=encoder)
        sink.seek(0)

        def read():
            return np.frombuffer(sink.read((length + 228) * 4), "<f4")

        first, promoted = read(), read()
        if encoder is crowd_packet:
            self.assertEqual(tuple(first[[0, 1, 497, 993]]), (3, 1, 2, 3))
            self.assertEqual(promoted[0], 1)
            self.assertFalse(promoted[497:length].any())
        self.assertEqual((first[1], first[-1]), (1, 1))
        self.assertEqual((promoted[1], promoted[-1]), (3, 2))
        self.assertEqual(sink.read(1), b"R")
        self.assertEqual(read()[-1], 1)
        self.assertFalse(read().any())
        self.assertEqual(sink.read(), b"")
        detect.reset.assert_called_once()

    def test_missing_replaced_truncated_or_redirected_calibration(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            file = root / CALIBRATION
            for payload in (None, b"x", bytes(1072), bytes(1073)):
                if payload:
                    file.write_bytes(payload)
                with self.assertRaises(ValueError):
                    calibration(folder=root)
            file.rename(root / "other")
            file.symlink_to(root / "other")
            with self.assertRaises(ValueError):
                calibration(folder=root)

    def test_incompatible_capture_rejected_before_loading_models(self):
        with self.assertRaisesRegex(ValueError, "requires detail"):
            reader(root=Path("."), width=360, height=640, model_root=Path("."),
                   lumi=True, timeline=True, multi_face=True, mesh_root=Path("."))

    def test_arc_weights_are_per_axis_and_do_not_change_filter_history(self):
        size = (360, 640)
        state = seed_mesh(primary=None, size=size).features
        points = np.zeros((70, 2), np.float32)
        points[:7] = [.25, .75]
        points[0] = [.8, .3]
        points[7:13] = [5, .3]
        points[13:20] = [.3, -5]
        raw, _ = update(points=points, state=state, optimized=False)
        got, saved = filter_arcs(state=state, points=points, size=size)
        np.testing.assert_array_equal(saved.current, raw)
        np.testing.assert_array_equal(got[:7], raw[:7] * raw[:7].mean(axis=0))
        np.testing.assert_array_equal(got[7:], raw[7:])

    def test_slot_reuse_preserves_only_the_uncorrected_arc_positions(self):
        size = (640, 360)
        last = np.full((70, 2), [100, 110], np.float32)
        state = seed_mesh(primary=None, size=size, seed=last).features
        self.assertTrue(state.first)
        self.assertEqual(state.delta.size, 0)
        self.assertFalse(np.shares_memory(last, state.current))
        np.testing.assert_array_equal(state.current, last)
        _, moved = filter_arcs(state=state, points=last + 3, size=size)
        np.testing.assert_array_equal(moved.delta, np.full_like(last, 3))
        fresh = seed_mesh(primary=None, size=size).features
        self.assertFalse(fresh.current.any())
        with self.assertRaises(ValueError):
            seed_mesh(primary=None, size=size, seed=last[:-1])

    def test_mesh_packet_preserves_subpixels_and_emits_only_the_first_published_face(self):
        self.assertEqual(mesh_packet(None), bytes(1988))
        self.assertEqual(mesh_packet([]), bytes(1988))
        points = np.arange(496, dtype=np.float32).reshape(248, 2) - 12.25
        row = mesh_packet([{"vertices": points}, {"vertices": points + 100}])
        self.assertEqual(len(row), 1988)
        np.testing.assert_array_equal(np.frombuffer(row, "<f4"), np.r_[1, points.ravel()])
        for bad in (None, points[:-1], points.astype(np.float64), points + 65536,
                    np.full_like(points, np.inf), np.full_like(points, np.nan)):
            with self.assertRaises(ValueError):
                mesh_packet([{"vertices": bad}])


if __name__ == "__main__":
    unittest.main()
