import json
from pathlib import Path
import tempfile
import unittest

import numpy as np

from verify_filter_v50 import TAIL, record_type, verify_capture


class TestFilterV50Capture(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)
        metadata = [[str(i), "unused", 1, 7, 1, 128, 224, 3] for i in range(158)]
        metadata[0][1] = "data"
        for i, (name, size, fraction, divisor, channels) in enumerate(TAIL, start=152):
            metadata[i] = [i, name, size, fraction, 1, 128 // divisor, 224 // divisor, channels]
        self.metadata = metadata
        self.record = np.zeros(1, dtype=record_type(metadata=metadata))
        self.record["prob"] = 0.5

    def measure(self):
        (self.folder / "metadata.json").write_text(json.dumps(self.metadata))
        self.record.tofile(self.folder / "activations.bin")
        return verify_capture(folder=self.folder, refreshes=1)

    def test_boundary_is_always_explicit(self):
        report = self.measure()
        self.assertFalse(report["independentNetwork"])
        self.assertEqual(report["matchedElements"]["alpha"], 128 * 224)
        self.assertEqual(report["maxProbabilityDelta"], 0.0)

    def test_missing_record_and_invalid_limits(self):
        self.measure()
        for count in (0, 2, 257):
            with self.assertRaises(ValueError):
                verify_capture(folder=self.folder, refreshes=count)

    def test_classifier_scale_and_dimensions(self):
        for column in (3, 5, 6, 7):
            self.metadata[155][column] += 1
            with self.assertRaisesRegex(ValueError, "classifier"):
                self.measure()
            self.metadata[155][column] -= 1

    def test_disagrees_with_activation(self):
        for name in ("up3", "up4", "prob"):
            self.record[name].flat[0] = 1
            with self.assertRaises(ValueError):
                self.measure()
            self.record[name].flat[0] = 0
        self.record["prob"].flat[0] = np.nan
        with self.assertRaisesRegex(ValueError, "invalid probability"):
            self.measure()


if __name__ == "__main__":
    unittest.main()
