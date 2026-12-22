from argparse import ArgumentTypeError
from fractions import Fraction
from pathlib import Path
import runpy
from unittest import TestCase, main

PROBE = Path(__file__).with_name("probe-filter-skin-readiness.py")
module = runpy.run_path(str(PROBE))
trace = module["trace"]
frame_rate = module["frame_rate"]
LOADED = "I ByteNN: ByteNN finish init with backend 10"
LATCHED = "skin_seg coreml is Ready!"


def fixture(*, motions):
    lines = ["QCUT\tREADY\t1"]
    for index, messages in enumerate(motions, start=1):
        lines.extend([f"QCUT\tSKIN_BEGIN\t{index}", *messages,
                      f"QCUT\tSKIN_END\t{index}", f"QCUT\tRESULT\t{index}\t0"])
    return [*lines, "QCUT\tSTOPPED\t0"]


class ReadinessTraceTest(TestCase):
    def test_constant_rate_timestamps(self):
        for source, count, elapsed in [
            ("24", 96, 4), ("30", 30, 1), ("29.97", 2997, 100),
            ("30000/1001", 30, Fraction(1001, 1000)),
        ]:
            with self.subTest(source=source):
                self.assertEqual(count / frame_rate(source), elapsed)

    def test_invalid_rates(self):
        for value in ("", "0", "-30", "1/0", "nan", "1e100000000", "30\n", "24\t1"):
            with self.subTest(value=value), self.assertRaises(ArgumentTypeError):
                frame_rate(value)

    def test_resource_wait_is_independent_of_coreml_handoff(self):
        lines = ["QCUT\tRESOURCE\t50000\t14921\t0", *fixture(motions=[[], []])]
        info = trace(lines=lines, count=2, resource_timeout_us=50000)
        self.assertEqual(info["resourceTimeoutUs"], 50000)
        self.assertEqual(info["resourceWaitUs"], 14921)
        self.assertFalse(info["loaded"])
        self.assertIsNone(info["latchedAfterIndex"])

    def test_resource_wait_requires_one_matching_success_before_ready(self):
        lines = fixture(motions=[[]])
        ready = "QCUT\tRESOURCE\t50000\t1234\t0"
        for bad in (lines, [ready, ready, *lines], [lines[0], ready, *lines[1:]],
                    [ready[:-1] + "-1", *lines], [ready.replace("50000", "40000"), *lines],
                    [ready.replace("1234", "-1"), *lines], [ready[:-2], *lines]):
            with self.subTest(lines=bad), self.assertRaises(ValueError):
                trace(lines=bad, count=1, resource_timeout_us=50000)
        with self.assertRaises(ValueError):
            trace(lines=[ready, *lines], count=1)

    def test_load_and_handoff_are_distinct(self):
        lines = fixture(motions=[[], [LOADED], [], [LATCHED]])
        self.assertEqual(trace(lines=lines, count=4)["latchedAfterIndex"], 3)

    def test_bootstrap_handoff(self):
        lines = [LOADED, LATCHED, *fixture(motions=[[], []])]
        self.assertEqual(trace(lines=lines, count=2)["latchedAfterIndex"], 0)

    def test_load_without_motion_never_implies_latch(self):
        for before in ([], [LOADED]):
            with self.subTest(before=before):
                info = trace(lines=[*before, *fixture(motions=[[], []])], count=2)
                self.assertEqual(info["loaded"], bool(before))
                self.assertIsNone(info["latchedAfterIndex"])

    def test_incomplete_and_ambiguous_traces(self):
        lines = fixture(motions=[[], []])
        for malformed in (
            lines[:-1], lines[1:], lines[:2] + lines[3:], [*lines, lines[-1]],
            [*lines[:1], LATCHED, *lines[1:]], fixture(motions=[[LATCHED], [LATCHED]]),
            [*lines[:3], "QCUT\tRESULT\t1\t14", *lines[4:]],
            [*lines[:1], "QCUT\tERROR\t2", *lines[1:]],
        ):
            with self.subTest(malformed=malformed), self.assertRaises(ValueError):
                trace(lines=malformed, count=2)


if __name__ == "__main__":
    main()
