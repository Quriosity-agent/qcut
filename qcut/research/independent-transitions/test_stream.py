"""Compare the FIFO host to sequential file-based cuts on the same RGBA frames."""

from contextlib import ExitStack
import json
import os
from pathlib import Path
import select
import shlex
import subprocess
import sys
import tempfile
import unittest


WIDTH, HEIGHT = 17, 9
STRIDE = WIDTH * HEIGHT * 4


def clip(frames):
    return bytes((29 * i + 17 * (i // STRIDE)) % 256 for i in range(frames * STRIDE))


@unittest.skipUnless(os.name == "posix", "POSIX named pipes required")
class StreamTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        build = tempfile.TemporaryDirectory()
        cls.addClassCleanup(build.cleanup)
        cls.binary = Path(build.name) / "transition"
        source = Path(__file__).resolve().with_name("transition-cli.cpp")
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        media = ["-DQCUT_AE_MEDIA", "-lz"] if sys.platform == "darwin" else []
        subprocess.run(
            [*compiler, "-std=c++20", "-O2", source, *media, "-o", cls.binary],
            check=True, timeout=90,
        )

    def setUp(self):
        folder = tempfile.TemporaryDirectory(prefix="流式 RGBA ")
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.a, self.b, self.out = (self.root / key for key in ("a", "b", "out"))
        for pipe in (self.a, self.b, self.out):
            os.mkfifo(pipe)

    def reference(self, source, cuts):
        left, right = self.root / "left", self.root / "right"
        for index, (preset, cut, frames) in enumerate(cuts):
            output = self.root / f"joined-{index}"
            left.write_bytes(source[:cut * STRIDE])
            right.write_bytes(source[cut * STRIDE:])
            subprocess.run([
                self.binary, "--input-a", left, "--input-b", right, "--output", output,
                "--preset", preset, "--width", str(WIDTH), "--height", str(HEIGHT),
                "--frames", str(frames),
            ], check=True, timeout=10)
            source = output.read_bytes()
            output.unlink()
        return source

    def stream(self, source, cuts, *, pair=False, before_eof=False, invalid=False):
        mode = "--stream-pair" if pair else "--stream-timeline"
        command = [self.binary, mode, str(WIDTH), str(HEIGHT), self.a, self.out]
        if pair:
            (preset, cut, frames), = cuts
            command.extend([self.b, preset, str(frames)])
            inputs = [(self.a, source[:cut * STRIDE]), (self.b, source[cut * STRIDE:])]
        else:
            command.extend(str(value) for cut in cuts for value in cut)
            inputs = [(self.a, source)]

        with ExitStack() as stack:
            def start(args, **options):
                process = stack.enter_context(subprocess.Popen(args, **options))
                # A rejected request can leave a peer waiting in open(2).
                stack.callback(process.kill)
                return process

            reader = start(["cat", self.out], stdout=subprocess.PIPE)
            writers = []
            for pipe, data in inputs:
                file = pipe.with_suffix(".raw")
                file.write_bytes(data)
                # Keep stdin open after the fixture so the decoder can withhold EOF.
                writers.append(start(
                    ["sh", "-c", 'exec cat "$1" - > "$2"', "feed", file, pipe],
                    stdin=subprocess.PIPE if before_eof else subprocess.DEVNULL,
                ))
            host = start(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            if invalid:
                _, error = host.communicate(timeout=10)
                self.assertEqual(host.returncode, 1, error)
                self.assertTrue(error.strip())
                return

            if before_eof:
                self.assertTrue(select.select([reader.stdout], [], [], 5)[0],
                                "No output until input EOF")
                self.assertIsNone(writers[0].poll())
                for writer in writers:
                    writer.stdin.close()
            data, _ = reader.communicate(timeout=10)
            report, error = host.communicate(timeout=10)
            self.assertEqual(host.returncode, 0, error)
            self.assertEqual(reader.returncode, 0)
            for writer in writers:
                self.assertEqual(writer.wait(timeout=5), 0)
            self.assertIn(f"frames {len(source) // STRIDE}", report.splitlines())
            if not pair:
                self.assertEqual(
                    [line for line in report.splitlines() if line.startswith("cut ")],
                    [f"cut {index}" for index in range(len(cuts))],
                )
            return data

    def test_prefix_is_available_while_both_inputs_remain_open(self):
        source = clip(230)
        cuts = [("move-left", 201, 8)]
        expected = self.reference(source, cuts)
        for pair in (True, False):
            with self.subTest(pair=pair):
                result = self.stream(source, cuts, pair=pair, before_eof=True)
                self.assertEqual(result, expected)

    def test_odd_even_and_exact_fit(self):
        for frames, cut, total in [(2, 1, 2), (5, 2, 5), (8, 9, 18), (9, 12, 19)]:
            with self.subTest(frames=frames):
                source = clip(total)
                cuts = [("page-turn", cut, frames)]
                expected = self.reference(source, cuts)
                self.assertEqual(self.stream(source, cuts, pair=True), expected)
                self.assertEqual(self.stream(source, cuts), expected)

    def test_smoke_stream_matches_changing_rgba_layers(self):
        source = clip(9)
        cuts = [("smoke", 4, 9)]
        rendered = self.stream(source, cuts, pair=True)
        self.assertEqual(rendered, self.stream(source, cuts))
        self.assertEqual(rendered[:STRIDE], source[:STRIDE])
        self.assertEqual(rendered[-STRIDE:], source[-STRIDE:])
        # Bridge pixels with partially transparent backing on both sides of the cut.
        for frame, x, y, rgba in [
            (1, 14, 7, (255, 255, 255, 193)),
            (2, 7, 7, (224, 238, 242, 196)),
            (4, 5, 6, (163, 188, 213, 205)),
            (5, 9, 8, (249, 243, 255, 148)),
            (6, 5, 6, (247, 245, 205, 125)),
            (7, 2, 0, (251, 250, 252, 184)),
        ]:
            with self.subTest(frame=frame, x=x, y=y):
                offset = frame * STRIDE + (y * WIDTH + x) * 4
                for actual, expected in zip(rendered[offset:offset + 4], rgba):
                    self.assertAlmostEqual(actual, expected, delta=1)

    def test_ae_overlaps_and_odd_even_band_windows(self):
        source = clip(55)
        for frames in (15, 16):
            with self.subTest(frames=frames):
                cuts = [("band-slide", 8, frames)]
                self.assertEqual(self.stream(source, cuts, pair=True),
                                 self.reference(source, cuts))
        mixed = [("smoke", 9, 13), ("band-slide", 16, 16),
                 ("circle-split", 21, 11), ("band-slide", 36, 15)]
        self.assertEqual(self.stream(source, mixed), self.reference(source, mixed))

    def test_installed_ae_batch_matches_sequential_overlapping_cuts(self):
        presets = ["thriller-flash", "horizontal-blur"]
        if sys.platform == "darwin":
            directory = Path(__file__).resolve().parents[2] / "electron/native-pipeline/transitions"
            catalog = [row for filename in ("ae-media-recipes.json", "sequence-recipes.json")
                       for row in json.loads((directory / filename).read_text())]
            default = Path.home() / "Library/Application Support/QCut/TransitionMedia/v1"
            media = Path(os.environ.get("QCUT_TRANSITION_MEDIA_ROOT") or default)
            presets.extend(row["id"] for row in catalog if (media / (row["id"] + ".qcae")).is_file())
        # The timeline protocol accepts at most 64 cuts per invocation.
        for start in range(0, len(presets), 64):
            group = presets[start:start + 64]
            cuts = [(preset, 5 + i * 7, 9 if i % 2 else 10) for i, preset in enumerate(group)]
            source = clip(cuts[-1][1] + 6)
            self.assertEqual(self.stream(source, cuts), self.reference(source, cuts))

    def test_overlaps_reuse_previous_output_in_cut_order(self):
        source = clip(42)
        cuts = [
            ("dissolve", 4, 4),
            ("move-left", 15, 5),
            ("page-turn", 16, 14),  # Starts earlier than the preceding window.
            ("wipe-left", 16, 7),
            ("strobe", 24, 9),
            ("strobe", 36, 8),
        ]
        expected = self.reference(source, cuts)
        self.assertNotEqual(expected, source)
        self.assertEqual(self.stream(source, cuts), expected)

    def test_rejects_short_window_and_partial_tail_after_cut(self):
        cuts = [("move-left", 5, 7)]
        for source in (clip(8), clip(14)[:-1]):
            for pair in (True, False):
                with self.subTest(bytes=len(source), pair=pair):
                    self.stream(source, cuts, pair=pair, invalid=True)


if __name__ == "__main__":
    unittest.main()
