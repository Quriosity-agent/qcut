import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import numpy as np

from verify_filter_v50 import TAIL, record_type, verify_capture
from verify_filter_v50_network import CHECKPOINTS, check_prediction, verify_network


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

    def test_network_is_fed_only_signed_inputs(self):
        self.measure()
        with patch("verify_filter_v50_network.observe_model") as observe:
            session = unittest.mock.Mock()
            observe.return_value = (session, "test")
            session.run.return_value = [self.record[name] for name in CHECKPOINTS]
            path = self.folder / "bytenn-0.bin"
            path.write_bytes(bytes([128, 255, 127]) * (224 * 128))
            report = verify_network(folder=self.folder, root=self.folder, refreshes=1)
            self.assertEqual(report["alphaBytes"], 224 * 128)
            self.assertTrue(report["independentNetwork"])
            self.assertFalse(report["control"]["independentNetwork"])
            names, feeds = session.run.call_args.args
            self.assertEqual(names, CHECKPOINTS)
            self.assertEqual(list(feeds), ["data"])
            np.testing.assert_array_equal(feeds["data"][0, 0, 0], [-128, -1, 127])
            path.write_bytes(b"short")
            with self.assertRaisesRegex(ValueError, "input size"):
                verify_network(folder=self.folder, root=self.folder, refreshes=1)
            session.run.assert_called_once()

    def test_network_rejects_hidden_integer_drift_and_nonfinite_output(self):
        for name in CHECKPOINTS:
            predicted = [self.record[key].copy() for key in CHECKPOINTS]
            predicted[CHECKPOINTS.index(name)].flat[0] = np.nan if name == "prob" else 1
            with self.subTest(name=name), self.assertRaises(ValueError):
                check_prediction(record=self.record[0], predicted=predicted)

    def test_network_rejects_alpha_change_inside_probability_tolerance(self):
        self.record["prob"] = np.float32(128 / 255)
        predicted = [self.record[name].copy() for name in CHECKPOINTS]
        predicted[-1].flat[0] -= np.float32(0.0000001)
        with self.assertRaisesRegex(ValueError, "alpha differs"):
            check_prediction(record=self.record[0], predicted=predicted)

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
