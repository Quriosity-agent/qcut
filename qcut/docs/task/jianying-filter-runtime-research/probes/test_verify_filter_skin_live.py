import asyncio
import json
from pathlib import Path
import sys
import tempfile
import unittest

import numpy as np

from verify_filter_skin_live import compare, load_capture, measure, read_image, sha256

PPM = b"P6\n2 1\n255\n\x01\x02\x03\x10\x20\x30"
PGM = b"P5\n128 224\n255\n" + bytes(128 * 224)
WORKER = r"""
import os, struct, sys
assert not ({"PYTHONHOME", "PYTHONPATH", "DYLD_LIBRARY_PATH"} & os.environ.keys())
while header := sys.stdin.buffer.read(8):
    assert struct.unpack("<II", header) == (2, 1)
    assert sys.stdin.buffer.read(8) == b"\x01\x02\x03\xff\x10\x20\x30\xff"
    sys.stdout.buffer.write(struct.pack("<II", 128, 224) + bytes(128 * 224))
    sys.stdout.buffer.flush()
"""


class LiveFilterTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.source = self.root / "source.ppm"
        self.source.write_bytes(PPM)
        self.meta = {
            "events": ["READY\t1", "SKIN_BEGIN\t1", "SKIN_END\t1", "RESULT\t1\t0", "STOPPED\t0"],
            "loaded": False, "latchedAfterIndex": None, "fps": "30000/1001",
            "frames": [{"inputPpm": sha256(PPM), "outputPpm": sha256(PPM), "maskPgm": sha256(PGM)}],
        }
        (self.root / "host.log").write_text("".join(f"QCUT\t{e}\n" for e in self.meta["events"]))
        (self.root / "0.ppm").write_bytes(PPM)
        (self.root / "0.pgm").write_bytes(PGM)

    def load(self):
        (self.root / "trace.json").write_text(json.dumps(self.meta))
        return load_capture(folder=self.root, inputs=[self.source])

    def run_worker(self, source):
        _, fps, frames = self.load()
        return asyncio.run(measure(args=[sys.executable, "-B", "-s", "-c", source],
                                   scratch=str(self.root), frames=frames * 2, fps=fps))

    def test_real_pipe_round_trip_and_timing(self):
        first, second = self.run_worker(WORKER)
        self.assertEqual(first[0], bytes(128 * 224))
        self.assertEqual(second[0], first[0])
        self.assertEqual([first[1]["index"], second[1]["index"]], [0, 1])
        self.assertGreater(second[1]["sentMs"], first[1]["replyMs"])

    def test_wrong_orientation_truncated_and_trailing_output(self):
        for change, error in [
            (WORKER.replace("128, 224", "224, 128"), ValueError),
            ("import sys; sys.stdout.buffer.write(bytes(7))", asyncio.IncompleteReadError),
            (WORKER + "\nprint('extra')", RuntimeError),
        ]:
            with self.subTest(error=error), self.assertRaises(error):
                self.run_worker(change)

    def test_capture_checks_source_native_rgb_and_mask(self):
        for name, data in [("source.ppm", PPM), ("0.ppm", PPM), ("0.pgm", PGM)]:
            with self.subTest(name=name):
                path = self.root / name
                path.write_bytes(data[:-1] + b"!")
                with self.assertRaisesRegex(ValueError, "hash mismatch"):
                    self.load()
                path.write_bytes(data)

    def test_legacy_rate_and_invalid_events(self):
        del self.meta["fps"]
        self.assertEqual(self.load()[1], 30)
        self.meta["latchedAfterIndex"] = 0
        with self.assertRaisesRegex(ValueError, "native events"):
            self.load()

    def test_bad_rate_and_frame_count(self):
        self.meta["fps"] = "1/100000000"
        with self.assertRaisesRegex(ValueError, "playback rate"):
            self.load()
        self.meta["frames"] = []
        with self.assertRaisesRegex(ValueError, "lengths"):
            self.load()

    def test_rejects_invalid_netpbm_headers_shapes_and_lengths(self):
        for data in (PGM[:-1], PGM + b"!", PGM.replace(b"128", b"129"), PPM, b"P5\n128 224\n256\n"):
            with self.subTest(size=len(data)), self.assertRaises(ValueError):
                self.source.write_bytes(data)
                read_image(path=self.source, expected=sha256(data), mask=True)

    def test_difference_is_signed_before_subtraction(self):
        actual = np.array([0, 255, 20], np.uint8)
        native = np.array([255, 0, 20], np.uint8)
        result = compare(actual=actual, native=native)
        self.assertEqual((result["peak"], result["mae"], result["changed"]), (255, 170, 2))
        with self.assertRaisesRegex(ValueError, "dimensions"):
            compare(actual=actual, native=native[:1])


if __name__ == "__main__":
    unittest.main()
