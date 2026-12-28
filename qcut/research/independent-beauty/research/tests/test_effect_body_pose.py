import io
import struct
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import effect_body_pose as pose
import effect_body_worker as worker
from body_skeleton_kernels import find_candidate_limbs, resize_cubic
from effect_body_affinity import _score_order, candidate_limbs
from effect_body_peaks import _cubic, _seeds, decode_joints


def joints(*, count=18):
    return [[60 + j * 7, 135 + j * 10, .875, 1] if j < count else [-1, -1, -1., 0]
            for j in range(18)]


class DecoderTests(unittest.TestCase):
    def test_batched_cubic_reproduces_each_rounded_tap(self):
        rng = np.random.default_rng(911)
        data = rng.integers(-128, 128, (3, 24, 18)).astype('f4') / 128
        expected = [resize_cubic(layer, 96, 72) for layer in data]
        np.testing.assert_array_equal(_cubic(data), expected)

    def test_right_edge_and_three_row_centroid(self):
        raw = np.zeros((2, 6, 5), 'i1')
        raw[0, 2, -1] = 26
        raw[0, 4, 0] = 25
        raw[1, 2, 2] = 50
        raw[1, 1, 1] = 24
        c, y, x = _seeds(raw)
        self.assertEqual(list(zip(c, y, x)), [(0, 2, 4), (1, 1, 1)])

    def test_background_and_sparse_noise_do_not_seed_poses(self):
        heat = np.zeros((1, 24, 18, 19), 'i1')
        heat[..., -1] = 127
        heat[0, 5, 3, :2] = 115
        self.assertEqual(decode_joints(heatmap=heat), [])

    def test_affinity_matches_ten_float32_samples_including_rejected_pairs(self):
        fields = np.full((1, 8, 8, 38), 64, 'i1')
        xy = [[2, 1], [7, 5], [24, 21], [18, 13], [4, 2], [0, 4]]
        ids = [[] for _ in range(18)]
        ids[1], ids[2] = [0, 1], [2, 3, 4, 5]
        maps = fields[0].transpose(2, 0, 1).astype('f4') / 128
        ref = find_candidate_limbs(maps.repeat(4, 1).repeat(4, 2), xy, ids)
        self.assertTrue(0 < len(ref[0]) < 8)
        self.assertEqual(candidate_limbs(fields=fields, xy=xy, indices=ids), ref)

    def test_matching_score_does_not_break_ties_by_joint_id(self):
        def order(n):
            return [r[0] for r in _score_order([[i, 0, (i * 7 % 5) / 4] for i in range(n)])]
        self.assertEqual(order(23), sorted(range(23), key=lambda i: -(i * 7 % 5)))
        self.assertEqual(order(24), [2, 22, 7, 17, 12, 14, 4, 19, 9, 1, 21, 6, 11, 16, 23, 13, 18, 8, 3, 15, 10, 20, 5, 0])
        self.assertEqual(sorted(order(160)), list(range(160)))
        self.assertEqual(order(160)[:16], [67, 2, 152, 7, 147, 142, 12, 137, 17, 132, 127, 22, 122, 27, 117, 112])


class TrackerTests(unittest.TestCase):
    def setUp(self):
        self.frame = np.zeros((640, 360, 4), 'u1')
        self.tracker = pose.EffectPose(models={'coarse': None, 'refine': None})

    def test_first_frame_refines_loss_reacquires_and_layout_change_resets(self):
        seed = joints()
        one = ([15, 12, 200, 310], joints())
        with patch.object(pose, 'detect', return_value=seed) as detect, patch.object(
                pose, 'refine', side_effect=[one, None, one, one, one]) as refine:
            self.assertIs(self.tracker.update(algorithm=self.frame), one)
            self.assertIs(refine.call_args.kwargs['previous'], seed)
            self.assertIsNone(self.tracker.update(algorithm=self.frame))
            self.assertIs(refine.call_args.kwargs['previous'], one[1])
            self.assertEqual(detect.call_count, 1)
            self.tracker.update(algorithm=self.frame)
            self.tracker.update(algorithm=self.frame.transpose(1, 0, 2))
            self.tracker.reset()
            self.tracker.update(algorithm=self.frame)
            self.assertEqual(detect.call_count, 4)

    def test_no_target_does_not_publish_the_coarse_network(self):
        with patch.object(pose, 'detect', return_value=None), patch.object(pose, 'refine') as refine:
            self.assertIsNone(self.tracker.update(algorithm=self.frame))
            refine.assert_not_called()

    def test_lost_crop_runs_a_single_coarse_pass_and_discards_its_seed(self):
        tracker = self.tracker
        tracker.size = (360, 640)
        tracker.previous = joints(count=0)
        stale, fresh = joints(), joints()
        result = ([0, 0, 250, 360], fresh)
        with patch.object(pose, 'detect', side_effect=[stale, fresh]) as detect, patch.object(
                pose, 'refine', return_value=result) as refine:
            self.assertIsNone(tracker.update(algorithm=self.frame))
            detect.assert_not_called()
            self.assertIsNone(tracker.update(algorithm=self.frame))
            detect.assert_called_once()
            refine.assert_not_called()
            self.assertIs(tracker.update(algorithm=self.frame), result)
            self.assertEqual(detect.call_count, 2)
            self.assertIs(refine.call_args.kwargs['previous'], fresh)

    def test_reset_and_resize_restore_same_frame_refinement_after_lost_crop(self):
        with patch.object(pose, 'detect', return_value=joints()), patch.object(
                pose, 'refine', return_value=([0, 0, 20, 30], joints())):
            for reset in (True, False):
                self.tracker.size = (360, 640)
                self.tracker.previous = joints(count=0)
                self.assertIsNone(self.tracker.update(algorithm=self.frame))
                if reset:
                    self.tracker.reset()
                frame = self.frame if reset else self.frame[:320, :180].copy()
                self.assertIsNotNone(self.tracker.update(algorithm=frame))

    def test_compact_coarse_raster_preserves_the_unpaired_border(self):
        rgb = np.full((227, 128, 3), [224, 128, 1], 'u1')
        for image in (rgb, rgb.transpose(1, 0, 2)):
            tensor = pose.coarse_tensor(rgb=image)
            if image.shape[0] < image.shape[1]:
                tensor = tensor.transpose(1, 0, 2)
            self.assertEqual(tensor.shape, (224, 128, 3))
            self.assertTrue((tensor[:, :127] == [-127, 0, 96]).all())
            self.assertFalse(tensor[:, 127].any())

    def test_full_pose_frame_still_centers_exact_integer_content(self):
        tensor = pose.coarse_tensor(rgb=self.frame[..., :3])
        self.assertEqual(tensor.shape, (224, 128, 3))
        self.assertFalse(tensor[:, [0, -1]].any())
        self.assertTrue((tensor[:, 1:-1] == -128).all())

    def test_hips_then_neck_and_midpoint_fallback(self):
        points = joints()
        box, center = pose.tracking_window(previous=points, size=(360, 640))
        self.assertEqual(center, (126.5, box[1] + box[3] / 2))
        points[11][3] = 0
        _, center = pose.tracking_window(previous=points, size=(360, 640))
        self.assertEqual(center[0], points[1][0])
        points[1][3] = 0
        box, center = pose.tracking_window(previous=points, size=(360, 640))
        self.assertEqual(center[0], box[0] + box[2] / 2)

    def test_missing_knee_extends_crop_by_five_nose_neck_distances(self):
        points = joints()
        points[0][1], points[1][1] = 102, 150
        points[9][3] = 0
        box, _ = pose.tracking_window(previous=points, size=(360, 640))
        self.assertEqual(box[1], 0)
        self.assertGreater(pose.tracking_body_box(points, (360, 640))[1], 0)

    def test_coarse_threshold_precedes_intermittent_joint_gate(self):
        points = joints(count=8)
        points[2][2], points[6][2], points[7][2] = .25, .18, .49
        with patch.object(pose, '_run', return_value=[None]), patch.object(
                pose, 'decode_joints', return_value=[None]), patch.object(
                pose, 'map_local_to_global', return_value=[points]):
            _, selected = pose.refine(rgb=self.frame[..., :3], previous=joints(count=7), model=None)
            self.assertEqual([selected[i][3] for i in (2, 6, 7)], [1, 0, 0])
            points[7] = [-1, -1, -1, 0]
            self.assertIsNone(pose.refine(rgb=self.frame[..., :3], previous=joints(count=7), model=None))

    def test_single_precision_exponential_precedes_joint_truncation(self):
        before, after = joints(), joints()
        before[1] = [269, 123, .8788378834724426, 1]
        after[1] = [277, 123, .8517184257507324, 1]
        # Capture the ARM64 expf result independently of the host running the test.
        exp32 = Mock(return_value=.7372561693191528)
        with patch.object(pose, 'tracking_window', return_value=([187, 0, 156, 483], (270, 241.5))), patch.object(
                pose, '_run', return_value=[None]), patch.object(pose, 'decode_joints', return_value=[None]), patch.object(
                pose, 'map_local_to_global', return_value=[after]), patch.object(pose, 'scalar_exp', return_value=exp32):
            _, selected = pose.refine(rgb=self.frame[..., :3], previous=before, model=None)
        exp32.assert_any_call(-.30481982231140137)
        self.assertEqual(selected[1][:2], [270, 122])
        if sys.platform == "darwin" and sys.implementation.name == "cpython":
            import platform
            if platform.machine() == "arm64":
                self.assertEqual(pose.scalar_exp()(-.30481982231140137), .7372561693191528)

    def test_model_sizes_and_digests_checked_before_inference(self):
        with tempfile.TemporaryDirectory() as temp, patch.object(pose, 'cpu_session') as build:
            root = Path(temp)
            with self.assertRaisesRegex(ValueError, 'missing'):
                pose.load_pose_models(root=root)
            file, size, _ = pose.MODELS['coarse']
            real = root / 'untrusted'
            real.write_bytes(bytes(size))
            path = root / file
            path.symlink_to(real)
            with self.assertRaisesRegex(ValueError, 'invalid'):
                pose.load_pose_models(root=root)
            path.unlink()
            real.rename(path)
            with self.assertRaisesRegex(ValueError, 'unrecognized'):
                pose.load_pose_models(root=root)
            build.assert_not_called()


class WorkerTests(unittest.TestCase):
    def test_normalization_and_no_pose(self):
        self.assertEqual(worker.packet(result=None, size=(360, 640)), bytes(304))
        points = joints(count=13)
        points[0][:2] = [138, 254]
        data = worker.packet(result=([78, 149, 282, 491], points), size=(360, 640))
        values = np.frombuffer(data, '<f4').reshape(19, 4)
        np.testing.assert_array_equal(values[0], np.float32([78 / 360, 0, 282 / 360, 491 / 640]))
        self.assertEqual(values[1, 0], np.float32(.38333336))
        self.assertEqual(values[1, 1], np.float32(.60312504))
        self.assertEqual(values[18, 3], 0)

    def test_full_and_compact_packets_have_identical_pixel_sampling(self):
        raw = np.arange(1080 * 1920 * 4, dtype='u1').reshape(1920, 1080, 4)
        compact = raw[1::3, 1::3].tobytes()
        tracker, sink = Mock(), io.BytesIO()
        tracker.update.return_value = None
        source = io.BytesIO(b'F' + raw.tobytes() + b'RS' + compact)
        worker.serve(source=source, sink=sink, width=1080, height=1920, tracker=tracker)
        tracker.reset.assert_called_once()
        self.assertEqual(sink.getvalue(), bytes(304) + b'R' + bytes(304))
        self.assertEqual([call.kwargs['algorithm'].tobytes() for call in tracker.update.call_args_list],
                         [compact, compact])

    def test_malformed_and_truncated_streams_fail_closed(self):
        for data, error in [(b'Z', ValueError), (b'F', EOFError), (b'S' + bytes(3), EOFError)]:
            with self.subTest(command=data), self.assertRaises(error):
                worker.serve(source=io.BytesIO(data), sink=io.BytesIO(), width=120, height=240, tracker=Mock())

    def test_deferred_layout_consumes_only_the_header(self):
        stream, sink = io.BytesIO(struct.pack('<HH', 360, 640) + b'R'), io.BytesIO()
        with patch.object(worker, 'load_pose_models', return_value={}), patch.object(
                sys, 'stdin', Mock(buffer=stream)), patch.object(sys, 'stdout', Mock(buffer=sink)), patch.object(
                sys, 'argv', ['worker', 'models', '--await-layout']):
            worker.main()
        self.assertEqual(sink.getvalue(), b'R')


class PairedPoseTests(unittest.TestCase):
    def setUp(self):
        self.tracker = pose.PairedPose(models={'coarse': object(), 'refine': object()})
        self.frame = np.zeros((640, 360, 4), dtype=np.uint8)

    def test_split_shared_region_preserves_unsplit_centers_and_input_order(self):
        left, right = joints(), joints()
        left[1][0], right[1][0] = 177, 314
        original = [([166, 138, 194, 502], (260., 389.)), ([62, 123, 281, 513], (168., 379.5))]
        with patch.object(pose, 'tracking_window', side_effect=original):
            windows = pose.paired_windows(people=[right, left], size=(360, 640))
        self.assertEqual(windows, [([216, 138, 144, 502], (260., 389.)), ([62, 123, 212, 513], (168., 379.5))])

    def test_non_intersecting_and_failed_windows_pass_through(self):
        first = ([20, 30, 80, 160], (60., 110.))
        for second in (None, ([100, 30, 80, 160], (140., 110.))):
            with patch.object(pose, 'tracking_window', side_effect=[first, second]):
                self.assertEqual(pose.paired_windows(people=[joints(), joints()], size=(360, 640)), [first, second])

    def test_left_seed_refines_first_and_slots_alternate_without_reordering(self):
        a, b = joints(), joints()
        for point in a:
            point[0] += 80

        def keep(*, previous, window, **_):
            return window[0], previous
        with patch.object(pose, 'detect_people', return_value=[a, b]) as detect, patch.object(
                pose, 'refine', side_effect=keep) as refine:
            for expected in [b, a, b, a]:
                slots = self.tracker.update(algorithm=self.frame)
                self.assertEqual([result[1] for result in slots], [a, b])
                self.assertIs(refine.call_args.kwargs['previous'], expected)
            self.assertEqual(detect.call_count, 1)
            self.tracker.reset()
            self.tracker.update(algorithm=self.frame)
            self.assertEqual(detect.call_count, 2)
            self.assertIs(refine.call_args.kwargs['previous'], b)
        self.tracker.reset()
        with patch.object(pose, 'detect_people', return_value=[b, a]), patch.object(
                pose, 'refine', side_effect=keep) as refine:
            self.tracker.update(algorithm=self.frame)
            self.assertIs(refine.call_args.kwargs['previous'], b)

    def test_refresh_publishes_old_slot_then_merges_before_next_refinement(self):
        a, b, c = joints(), joints(), joints()
        b[1][0] = 160
        self.assertGreater(pose.pose_similarity(current=b, previous=a, scale=640), 0)
        self.assertLess(pose.pose_similarity(current=b, previous=a, scale=640),
                        pose.pose_similarity(current=c, previous=a, scale=640))
        prior = ([0, 0, 240, 640], a)
        self.tracker.targets = [prior]
        self.tracker.size = (360, 640)
        self.tracker.age = 30
        with patch.object(pose, 'detect_people', return_value=[b, c]), patch.object(
                pose, 'refine', return_value=prior) as refine:
            self.assertEqual(self.tracker.update(algorithm=self.frame), [prior])
            refine.assert_not_called()
            slots = self.tracker.update(algorithm=self.frame)
            self.assertEqual(len(slots), 2)
            self.assertIs(slots[1][1], c)
            self.assertEqual(self.tracker.age, 1)

    def test_refresh_skips_candidates_without_six_shared_joints(self):
        previous = joints(count=10)
        unpaired = joints()
        unpaired[:5] = [[-1, -1, 0., 0] for _ in range(5)]
        tracked = joints()
        self.tracker.targets = [([0, 0, 240, 640], previous)]
        self.tracker.size = (360, 640)
        with patch.object(pose, 'detect_people', return_value=[unpaired, tracked]):
            self.tracker._refresh(rgb=self.frame[..., :3])
        self.assertIs(self.tracker.targets[1][1], unpaired)
        self.assertEqual(self.tracker.targets[0][1], tracked)

    def test_unmatched_refresh_keeps_previous_track_and_first_new_person(self):
        prior = ([0, 0, 240, 640], joints(count=8))
        self.tracker.targets = [prior]
        self.tracker.size = (360, 640)
        first = list(reversed(joints(count=8)))
        with patch.object(pose, 'detect_people', return_value=[first, list(reversed(joints(count=9)))]):
            self.tracker._refresh(rgb=self.frame[..., :3])
        self.assertEqual(self.tracker.targets, [prior, (None, first)])

    def test_lost_refresh_discards_one_coarse_only_frame(self):
        a = joints()
        prior = ([0, 0, 240, 640], a)
        self.tracker.targets = [prior]
        self.tracker.size = (360, 640)
        self.tracker.age = 30
        with patch.object(pose, 'detect_people', side_effect=[[], [a], [a]]), patch.object(
                pose, 'refine', return_value=prior) as refine:
            self.assertEqual(self.tracker.update(algorithm=self.frame), [prior])
            self.assertEqual(self.tracker.update(algorithm=self.frame), [])
            refine.assert_not_called()
            self.assertEqual(self.tracker.update(algorithm=self.frame), [prior])

    def test_correspondence_requires_six_common_joints(self):
        for count, expected in [(5, 0.), (6, 1.)]:
            self.assertEqual(pose.pose_similarity(current=joints(count=count), previous=joints(), scale=640), expected)

    def test_pair_wire_format_padding_and_reset(self):
        first = ([4, 8, 90, 100], joints())
        args = {'size': (360, 640)}
        zero = bytes(304)
        one = worker.packet(result=first, **args)
        self.assertEqual(worker.paired_packet(results=[], **args), zero * 2)
        self.assertEqual(worker.paired_packet(results=[first], **args), one + zero)
        self.assertEqual(worker.paired_packet(results=[first, first], **args), one * 2)
        with self.assertRaises(ValueError):
            worker.paired_packet(results=[first] * 3, **args)
        tracker = Mock()
        tracker.update.return_value = [first]
        sink = io.BytesIO()
        worker.serve(source=io.BytesIO(b'S' + self.frame.tobytes() + b'R'), sink=sink, width=1080,
                     height=1920, tracker=tracker, paired=True)
        tracker.reset.assert_called_once()
        self.assertEqual(sink.getvalue(), one + zero + b'R')
