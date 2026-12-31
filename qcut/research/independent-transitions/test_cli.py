"""End-to-end checks using the source CLI, C++20, and FFmpeg with libx264."""

import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[2]
INDEPENDENT = ("--engine", "independent")
WIDTH, HEIGHT, FPS = 160, 90, 12


class TransitionCliTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = tempfile.TemporaryDirectory(prefix="左移 CLI ")
        cls.addClassCleanup(folder.cleanup)
        cls.directory = Path(folder.name).resolve()
        empty = cls.directory / "empty"
        empty.mkdir()
        cls.env = {
            **os.environ,
            "TMPDIR": str(cls.directory),
            "QCUT_JIANYING_DISABLE_APP_BUNDLE": "1",
            "QCUT_JIANYING_RUNTIME_ROOT": str(empty),
            "JY_RUNTIME_ROOT": str(empty),
            "QCUT_JIANYING_TRANSITION_PACKAGE_ROOT": str(empty),
            "QCUT_JIANYING_TRANSITION_CACHE": str(empty),
            "QCUT_JIANYING_TRANSITION_BRIDGE": str(empty / "missing"),
        }
        cls.a, cls.b = cls.directory / "a.mp4", cls.directory / "b.mp4"
        for path, color in [(cls.a, "red"), (cls.b, "blue")]:
            subprocess.run([
                "ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                f"color={color}:s={WIDTH}x{HEIGHT}:r={FPS}:d=1",
                "-f", "lavfi", "-i", "sine=duration=1",
                "-c:v", "libx264", "-c:a", "aac", path,
            ], check=True, timeout=30)

    def setUp(self):
        self.output = self.directory / (self._testMethodName + ".mp4")

    def tearDown(self):
        for pattern in ("qcut-left-*", "qcut-stream-*", ".qcut-publish-*"):
            self.assertEqual(list(self.directory.glob(pattern)), [])

    def cli(self, command, *args, error=None):
        result = subprocess.run(
            ["bun", "--silent", "run", "qcut", "transition", command, *args, "--json"],
            cwd=ROOT, env=self.env, capture_output=True, text=True, timeout=90,
        )
        diagnostic = (result.stderr + result.stdout)[:1000]
        if error is not None:
            self.assertNotEqual(result.returncode, 0, diagnostic)
            self.assertIn(error, diagnostic)
            self.assertEqual(json.loads(result.stdout)["status"], "error")
            return
        self.assertEqual(result.returncode, 0, diagnostic)
        envelope = json.loads(result.stdout)
        self.assertEqual(envelope["status"], "ok")
        self.assertEqual(envelope["data"]["command"], f"transition-{command}")
        return envelope["data"]["data"]

    def render(self, *args, preset="move-left", output=None, error=None):
        return self.cli(
            "render", *INDEPENDENT, "--preset", preset,
            "--input-a", self.a, "--input-b", self.b, "--output", output or self.output,
            "--fps", str(FPS), *args, error=error,
        )

    def test_private_runtime_unavailable_and_independent_ready(self):
        self.assertEqual(self.cli("list")["backend"], "jianying-local")
        self.cli("doctor", error="transition-doctor:failed")
        catalog = self.cli("list", *INDEPENDENT)
        self.assertEqual(catalog["backend"], "independent")
        ids = [item["id"] for item in catalog["transitions"]]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertTrue({"move-left", "page-turn"}.issubset(ids))
        doctor = self.cli("doctor", *INDEPENDENT)
        self.assertEqual(doctor["backend"], "independent")
        self.assertEqual(doctor["state"], "ready")
        self.assertEqual(doctor["verifiedFrames"], 3)
        self.assertEqual(doctor["verifiedPresets"], ids)

    def test_auto_selection_and_odd_page_turn(self):
        request = ["--input-a", self.a, "--input-b", self.b, "--output", self.output]
        page = self.cli("render", "--preset", "page-turn", *request)
        self.assertEqual(page["backend"], "independent")
        self.assertEqual(page["frameCount"], 60)
        self.assertEqual(page["transitionFrames"], 15)
        self.assertEqual(page["duration"], 0.5)
        first = self.output.read_bytes()
        localized = self.cli("render", *INDEPENDENT, "--preset", "翻页", *request, "--force")
        self.assertEqual(localized["presetId"], "page-turn")
        self.assertEqual(self.output.read_bytes(), first)
        slide = self.cli("render", "--preset", "move-left", *request, "--force")
        self.assertEqual(slide["backend"], "independent")
        self.assertNotEqual(first, self.output.read_bytes())
        self.render(preset="jianying-local-page-turn", error="Unknown independent")
        self.render(preset="lab-page-curl", error="Unknown independent")

    def test_silent_join_and_leftward_seam(self):
        for duration, frames in [("1", 12), ("1.1", 13)]:
            with self.subTest(frames=frames):
                metadata = self.render("--duration", duration)
                self.assertEqual(metadata["backend"], "independent")
                self.assertEqual(metadata["presetId"], "move-left")
                self.assertEqual(metadata["frameCount"], FPS * 2)
                self.assertEqual(metadata["transitionFrames"], frames)
                self.assertFalse(metadata["audio"])
                self.assertEqual(metadata["streaming"], os.name == "posix")
                if metadata["streaming"]:
                    self.assertEqual(metadata["spillBytes"], 0)
                    for stage in ("decode", "render", "encode"):
                        self.assertLessEqual(metadata["timingsMs"][stage], metadata["timingsMs"]["total"])
                streams = json.loads(subprocess.check_output([
                    "ffprobe", "-v", "error", "-show_entries",
                    "stream=codec_name,width,height,r_frame_rate", "-of", "json",
                    self.output,
                ], timeout=15))["streams"]
                self.assertEqual(streams, [{
                    "codec_name": "h264", "width": WIDTH, "height": HEIGHT,
                    "r_frame_rate": f"{FPS}/1",
                }])
                video = subprocess.check_output([
                    "ffmpeg", "-v", "error", "-xerror", "-i", self.output,
                    "-pix_fmt", "rgb24", "-f", "rawvideo", "-",
                ], timeout=15)
                self.assertEqual(len(video), WIDTH * HEIGHT * 3 * FPS * 2)
                # Sample away from the seam to tolerate chroma subsampling.
                for offset, expected in [(-1, "RR"), (0, "RB"), (1, "BB")]:
                    row = (FPS + offset) * HEIGHT + HEIGHT // 2
                    for x, color in zip((WIDTH // 4, WIDTH * 3 // 4), expected):
                        i = (row * WIDTH + x) * 3
                        r, g, b = video[i:i + 3]
                        self.assertLess(g, 40)
                        self.assertGreater(r - b if color == "R" else b - r, 180)
                self.output.unlink()

    def test_version_matched_lab_ids_share_the_independent_move_left(self):
        self.render()
        expected = self.output.read_bytes()
        for alias in ("6726711499676455435", "jianying-local-6726711499676455435"):
            with self.subTest(alias=alias):
                metadata = self.render("--force", preset=alias)
                self.assertEqual(metadata["backend"], "independent")
                self.assertEqual(metadata["presetId"], "move-left")
                self.assertEqual(self.output.read_bytes(), expected)

    def test_seeded_camera_layout_replays_in_video(self):
        preset = "camera-screen-spin"
        def decoded(seed):
            result = self.render("--seed", str(seed), "--duration", "1", "--force", preset=preset)
            self.assertEqual(result["presetId"], preset)
            self.assertEqual(result["layoutSeed"], seed)
            return subprocess.check_output([
                "ffmpeg", "-nostdin", "-v", "error", "-i", self.output,
                "-pix_fmt", "rgb24", "-f", "rawvideo", "-",
            ], timeout=30)

        first = decoded(0)
        self.assertEqual(len(first), WIDTH * HEIGHT * FPS * 2 * 3)
        self.assertNotEqual(first, decoded(4294967295))
        self.assertEqual(first, decoded(0))
        self.render("--seed", "1", error="does not support a camera layout seed")

    def test_camera_draws_replay_without_the_native_runtime(self):
        preset = "camera-screen-spin"
        seed = 4294967295
        self.render("--seed", str(seed), "--duration", "1", preset=preset)
        first = self.output.read_bytes()
        values = []
        for _ in range(96):
            seed = (seed * 1664525 + 1013904223) % 2**32
            values.append(str(seed / 2**32))
        draws = ",".join(values)
        result = self.render("--layout-draws", draws, "--duration", "1", "--force", preset=preset)
        self.assertEqual(result["layoutDrawCount"], 96)
        self.assertEqual(result["presetId"], preset)
        self.assertEqual(first, self.output.read_bytes())
        self.render("--layout-draws", draws, "--seed", "0", "--force", preset=preset,
                    error="cannot be combined")
        self.render("--layout-draws", draws, "--force", error="does not support")
        self.assertEqual(first, self.output.read_bytes())

    def test_clock_replays_the_same_screen_layout_at_shifted_times(self):
        preset = "camera-screen-spin"
        clock = "0:4,2:6"
        args = ("--duration", "1", "--layout-draws", ",".join(["0.25"] * 96))
        self.render(*args, preset=preset)
        initial = self.output.read_bytes()
        result = self.render(*args, "--tween-clock", clock, "--force", preset=preset)
        self.assertEqual(result["layoutDrawCount"], 96)
        self.assertEqual(result["tweenClock"], clock)
        self.assertEqual(result["presetId"], preset)
        replay = self.output.read_bytes()
        self.assertNotEqual(initial, replay)
        self.render(*args, "--tween-clock", "3:1", "--force", preset=preset, error="indices")
        self.assertEqual(replay, self.output.read_bytes())

    def test_tween_clock_combines_with_grain_and_preserves_existing_export(self):
        preset = "camera-flash-fall"
        args = ("--seed", "43", "--duration", "1")
        self.render(*args, preset=preset)
        initial = self.output.read_bytes()
        clock = "1:1,4:2"
        replay = (*args, "--tween-clock", clock, "--force")
        result = self.render(*replay, preset=preset)
        self.assertEqual(result["tweenClock"], clock)
        self.assertEqual(result["layoutSeed"], 43)
        expected = self.output.read_bytes()
        self.assertNotEqual(initial, expected)
        self.render(*replay, preset=preset)
        self.assertEqual(expected, self.output.read_bytes())
        self.render("--tween-clock", "5:1", "--force", preset=preset, error="indices")
        self.render("--tween-clock", clock, "--force", error="does not support")
        self.render("--tunnel-clock", clock, "--tween-clock", clock, "--force",
                    preset="camera-tunnel", error="Use only one")
        self.assertEqual(expected, self.output.read_bytes())

    def test_tunnel_clock_replays_without_the_native_runtime(self):
        clock = "20:1,150:2"
        result = self.render("--tunnel-clock", clock, "--duration", "1", preset="camera-tunnel")
        self.assertEqual(result["tunnelClock"], clock)
        self.assertEqual(result["presetId"], "camera-tunnel")
        first = self.output.read_bytes()
        self.render("--tunnel-clock", clock, "--duration", "1", "--force", preset="camera-tunnel")
        self.assertEqual(first, self.output.read_bytes())
        self.render("--tunnel-clock", clock, "--force", error="requires camera-tunnel")
        self.render("--tunnel-clock", clock, "--seed", "0", "--force", preset="camera-tunnel",
                    error="without --seed")
        self.assertEqual(first, self.output.read_bytes())

    def test_invalid_requests_do_not_fall_back(self):
        self.cli("list", "--engine", "typo", error="--engine")
        self.render(preset="jianying-local-0000000000000000000", error="Unknown independent")
        self.render("--duration", "0.01", error="at least two frames")
        self.render("--width", "16385", error="16384")
        self.assertFalse(self.output.exists())

    def test_display_rotation_controls_default_size(self):
        rotated = self.directory / "portrait.mp4"
        subprocess.run([
            "ffmpeg", "-v", "error", "-display_rotation:v:0", "90", "-i",
            self.a, "-map", "0:v", "-c", "copy", rotated,
        ], check=True, timeout=15)
        result = self.cli(
            "render", *INDEPENDENT, "--preset", "lab-quint-move-left",
            "--input-a", rotated, "--input-b", self.b, "--output", self.output,
        )
        self.assertEqual((result["width"], result["height"]), (HEIGHT, WIDTH))
        self.assertEqual(result["frameCount"], 60)

    def test_truncated_stream_cannot_replace_a_good_output(self):
        broken = self.directory / "truncated.mp4"
        subprocess.run([
            "ffmpeg", "-v", "error", "-f", "lavfi", "-i",
            "testsrc2=s=320x180:r=30:d=2", "-c:v", "libx264",
            "-movflags", "+faststart", broken,
        ], check=True, timeout=15)
        with broken.open("r+b") as stream:
            stream.truncate(broken.stat().st_size * 3 // 4)
        self.output.write_bytes(b"existing")
        self.cli(
            "render", *INDEPENDENT, "--preset", "move-left",
            "--input-a", self.a, "--input-b", broken, "--output", self.output,
            "--force", error="ffmpeg",
        )
        self.assertEqual(self.output.read_bytes(), b"existing")

    def test_existing_output_survives_failures(self):
        self.output.write_bytes(b"existing")
        self.render(error="--force")
        self.render("--force=false", error="--force")
        self.render("--force", "false", error="false")
        self.assertEqual(self.output.read_bytes(), b"existing")
        self.render("--duration", "3", "--force", error="fit both clips")
        self.assertEqual(self.output.read_bytes(), b"existing")
        self.render("--force", preset="左移")
        self.assertGreater(self.output.stat().st_size, len(b"existing"))

    def test_force_cannot_replace_either_input_or_alias(self):
        hard = self.directory / "hard.mp4"
        soft = self.directory / "soft.mp4"
        os.link(self.a, hard)
        soft.symlink_to(self.b)
        for path in [self.a, self.b, hard, soft]:
            with self.subTest(path=path.name):
                self.render("--force", output=path, error="symlink" if path == soft else "input")
        self.assertTrue(hard.samefile(self.a))
        self.assertTrue(soft.is_symlink() and soft.samefile(self.b))


if __name__ == "__main__":
    unittest.main()
