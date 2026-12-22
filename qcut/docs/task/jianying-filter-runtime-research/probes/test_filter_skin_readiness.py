import runpy
from pathlib import Path
from unittest import TestCase, main

PROBE = Path(__file__).with_name("probe-filter-skin-readiness.py")
trace = runpy.run_path(str(PROBE))["trace"]
LOADED = "I ByteNN: ByteNN finish init with backend 10"
LATCHED = "skin_seg coreml is Ready!"


def fixture(*, motions):
    lines = ["QCUT\tREADY\t1"]
    for index, messages in enumerate(motions, start=1):
        lines.extend([f"QCUT\tSKIN_BEGIN\t{index}", *messages,
                      f"QCUT\tSKIN_END\t{index}", f"QCUT\tRESULT\t{index}\t0"])
    return [*lines, "QCUT\tSTOPPED\t0"]


class ReadinessTraceTest(TestCase):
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
