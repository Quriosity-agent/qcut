import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import effect_doodle_worker as doodle


def table():
    return {
        "groups": [{"stickers": [[i, 150, 100], [i + 10, 150, 100]], "order": [0, 1]}
                   for i in range(6)],
        "turns": [[0], [0], [0]],
        "offsets": [[.5], [.5]],
        "scale": [.9],
    }


def sample():
    rgba = np.zeros((176, 128, 4), np.uint8)
    rgba[0, 2, 2] = 7
    rgba[0, 3, 2] = 1
    rgba[8:140, 10:80, 0] = 255
    rgba[:, :, 1] = 123
    return rgba


def header(packet):
    return np.frombuffer(packet, "<f4", count=296)


class DoodleWorkerTests(unittest.TestCase):
    def test_private_table_is_integrity_checked(self):
        with tempfile.TemporaryDirectory() as root:
            target = Path(root) / doodle.TABLE
            for payload in [b"{}", b"{}" + b" " * 20707]:
                target.write_bytes(payload)
                with self.assertRaises(ValueError):
                    doodle.load_table(root)

    def test_scan_prefers_first_maximum_and_can_require_landscape_space(self):
        mask = np.zeros((20, 20), np.uint8)
        self.assertIsNone(doodle.free_rectangle(mask))
        mask[:, :8] = 255
        mask[:, 12:] = 255
        self.assertEqual(doodle.free_rectangle(mask), (0, 0, 8, 20))
        self.assertEqual(doodle.free_rectangle(mask, wide=True), (0, 0, 8, 8))
        mask[:8, :] = 255
        self.assertEqual(doodle.free_rectangle(mask, wide=True), (0, 0, 20, 8))

    def test_rotation_pivot_truncates_odd_texture_dimensions(self):
        config = table()
        config["groups"][0]["stickers"][0] = [0, 141, 101]
        config["turns"][0] = [10]
        empty = np.zeros((176, 128), np.uint8)
        empty[:67] = 255
        quad = doodle.arrange(empty, config, 0)[0]
        self.assertAlmostEqual((quad[5] - quad[1]) * 128, 40)

    def test_rotated_corners_round_before_grid_occupancy(self):
        config = table()
        config["turns"][0] = [2]
        empty = np.zeros((176, 128), np.uint8)
        empty[:67] = 255
        empty[67:89, :30] = 255
        slots = doodle.arrange(empty, config, 0)
        self.assertEqual([row[0] for row in slots], [0, 11, 1])

    def test_connectivity_and_minimum_area(self):
        mask = np.zeros((30, 30), np.uint8)
        mask[1:11, 1:11] = 255
        mask[11:21, 11:21] = 255
        self.assertEqual(doodle.components(mask, 4, 100)[1].size, 2)
        self.assertEqual(doodle.components(mask, 4, 101)[1].size, 0)
        self.assertEqual(doodle.components(mask, 8, 200)[1].size, 1)

    def test_little_endian_header_and_big_endian_contour_texture(self):
        tracker = doodle.DoodleTracker(table())
        packet = tracker(rgba=sample())
        self.assertEqual(len(packet), 17568)
        count, near, far, brightness, top, bottom = header(packet)[:6]
        self.assertTrue(0 < count <= 32)
        self.assertGreater(near, 0)
        self.assertGreater(far, 0)
        self.assertAlmostEqual(brightness, 123)
        self.assertGreater(top, bottom)
        points = np.frombuffer(packet, ">u2", offset=296 * 4).reshape(-1, 2)
        self.assertLess(points[:int(near), 0].max(), .7 * 65535)
        self.assertGreater(points[:int(near), 0].max(), .6 * 65535)
        np.testing.assert_equal(points[int(near + far):], 0)

    def test_hold_pins_drawings_but_contours_follow_and_reset_empties(self):
        tracker = doodle.DoodleTracker(table())
        rgba = sample()
        first = header(tracker(rgba=rgba))
        rgba[0, 3, 2] = 0
        rgba[:, :, 0] = 255
        held = header(tracker(rgba=rgba))
        self.assertNotEqual(held[1], first[1])
        np.testing.assert_equal(held[8:], first[8:])
        tracker.reset()
        empty = header(tracker(rgba=rgba))
        self.assertEqual(empty[0], 0)
        np.testing.assert_equal(empty[8:], 0)

    def test_missing_person_reserves_center_and_changes_slots_with_seed(self):
        tracker = doodle.DoodleTracker(table())
        rgba = sample()
        rgba[:, :, 0] = 0
        first = header(tracker(rgba=rgba))
        self.assertGreater(first[0], 0)
        np.testing.assert_equal(first[1:6], 0)
        self.assertLess(first[10:17:2].max(), .32)
        rgba[0, 0, 2] = 1
        changed = header(tracker(rgba=rgba))
        self.assertEqual(changed[8], first[8] + 10)
        rgba[0, 2, 2] = 21
        with self.assertRaises(ValueError):
            tracker(rgba=rgba)


if __name__ == "__main__":
    unittest.main()
