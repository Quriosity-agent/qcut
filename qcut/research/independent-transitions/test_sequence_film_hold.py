"""Exercise the frame latch, exposure order and film clock with generated media."""

import subprocess
import unittest
from unittest.mock import patch

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class FilmHoldTests(MediaFixture):
    def pack(self, width=512):
        self.recipe = dict(id="seq-unit", mode="film-hold", frames=30,
                           resourceId="123", packageHash="a" * 32)

        def textures(stream, package, timing, *, line, write_texture, sequence_frames):
            line(stream, *timing)
            clear = np.zeros((600, 600, 4), dtype=np.uint8)
            clear[:, :, 3] = 255
            white = np.full_like(clear, 255)
            write_texture(stream, (white if i == 14 else clear for i in range(30)))
            grade = np.full((512, 512, 4), 255, dtype=np.uint8)
            grade[:, :, :3] = (82, 120, 40)
            write_texture(stream, [grade])
            exposure = np.full((512, width, 4), 255, dtype=np.uint8)
            exposure[:, :, :3] = (20, 191, 210)
            write_texture(stream, [exposure])
            return True

        with patch("import_broadcast.write_broadcast", textures):
            self.build()

    def test_grade_before_exposure_and_noise_after_plate(self):
        self.pack()
        frames = self.render("seq-unit", n=41, width=11, height=9)
        self.assertEqual(frames[1], (20, 191, 210, 255))
        self.assertEqual(frames[3], A)
        self.assertEqual(frames[8][1] - frames[8][2], 80)
        self.assertEqual(frames[20][:3], (frames[20][3],) * 3)
        self.assertEqual(frames[36][2] - frames[36][0], 190)
        self.assertEqual(frames[39], B)

    def test_short_cut_skips_capture_while_longer_cut_latches_a(self):
        self.pack()
        for count in (12, 15):
            with self.subTest(count=count):
                frame = self.render("seq-unit", n=count)[1]
                self.assertEqual(frame, (0, 0, 0, 255))
        self.assertEqual(self.render("seq-unit", n=16)[1], A)

    def test_film_is_opaque_before_grain_even_over_translucent_inputs(self):
        self.pack()
        frames = self.render("seq-unit", n=41, colors=((5, 15, 30, 64), (85, 75, 40, 128)))
        self.assertEqual(frames[3][3], 255)
        self.assertGreaterEqual(frames[32][3], 236)
        self.assertEqual(frames[39][3], 255)

    def test_capture_closes_after_third_frame_on_41_frame_clock(self):
        self.pack()
        left, right, out = (self.root / n for n in ("left", "right", "result"))
        left.write_bytes(bytes(A) * 2 + bytes((72, 29, 32, 255)) + bytes(B) * 17)
        right.write_bytes(bytes(B) * 21)
        subprocess.run([
            self.binary, "--preset", "seq-unit", "--frames", "41", "--width", "1",
            "--height", "1", "--input-a", left, "--input-b", right, "--output", out,
        ], check=True, env=self.env, timeout=10)
        self.assertEqual(out.read_bytes()[12:16], bytes((72, 29, 32, 255)))

    def test_malformed_exposure_cube(self):
        self.pack(width=511)
        self.probe_failure("seq-unit")
