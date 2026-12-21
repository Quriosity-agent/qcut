"""Synthetic motion, backing and plate-clock regressions for the sequence host."""

import os
from pathlib import Path
import shlex
import subprocess
import unittest

from test_ae_media import A, B, MediaFixture, np


@unittest.skipIf(np is None, "Requires Pillow and NumPy")
class SequenceComposites(MediaFixture):
    def strips(self, mode, count, names, active=None):
        from PIL import Image

        self.recipe = dict(id="seq-unit", resourceId="123", packageHash="a" * 32,
                           mode=mode, frames=count)
        for name in names:
            folder = self.resource.parent / "seq" / name
            folder.mkdir(parents=True)
            for i in range(count):
                lit = active and active(name, i)
                color = (255, 255, 255, 255) if lit else (0, 0, 0, 0)
                Image.new("RGBA", (4, 3), color).save(folder / f"{name}_{i:03}.png")

    def test_reel_aspect_and_gate(self):
        from PIL import Image

        self.strips("reel-roll", 45, ["screen"])
        folder = self.resource.parent / "image"
        folder.mkdir()
        names = ("9-16", "3-4", "1-1", "4-3", "16-9")
        for i, name in enumerate(names):
            Image.new("RGBA", (2, 3), (20 + i, 66, 99, 255)).save(folder / (name + ".png"))
        Image.new("RGBA", (2, 3)).save(folder / "label.png")
        self.build()
        for i, (w, h) in enumerate(((9, 16), (3, 4), (1, 1), (4, 3), (16, 9))):
            with self.subTest(size=(w, h)):
                frames = self.render("seq-unit", n=91, width=w, height=h)
                self.assertEqual(frames[7], A)
                self.assertEqual(frames[9:62], [(20 + i, 66, 99, 255)] * 53)
                self.assertEqual(frames[64], B)

    def test_flash_cover_and_asymmetric_dissolve(self):
        self.strips("flash-bokeh", 36, ["Untitled_2"], lambda _, i: i == 22)
        self.build()
        for w, h in ((1, 1), (12, 7), (7, 12)):
            with self.subTest(size=(w, h)):
                frames = self.render("seq-unit", n=73, width=w, height=h)
                self.assertEqual(frames[11], A)
                self.assertLess(frames[19][0], A[0])
                self.assertGreater(frames[19][2], B[2] // 3)
                self.assertEqual(frames[27], B)
                self.assertEqual(frames[45], (255, 255, 255, 255))
                self.assertEqual(frames[47], B)

    def test_projector_blackout_keeps_plate_alpha(self):
        self.strips("projector", 26, ["X"], lambda name, i: i == 12)
        self.build()
        frames = self.render("seq-unit", n=41, width=14, height=8)
        self.assertEqual(frames[18], (0, 0, 0, 0))
        self.assertEqual(frames[20], (255, 255, 255, 255))
        self.assertEqual(frames[22], (0, 0, 0, 0))

    def prepare_panorama(self):
        from PIL import Image

        self.strips("projector-ii", 40, ["blackframe"], lambda name, i: i == 10)
        lights = self.resource.parent / "seq" / "LVSE"
        lights.mkdir()
        for i in range(30):
            Image.new("L", (3, 4), 255 if i == 9 else 0).save(lights / f"glow_{i}.jpg")
        self.build()

    def test_projector_independent_matte_and_jpeg_clocks(self):
        self.prepare_panorama()
        for w, h in ((1, 1), (8, 14), (14, 8)):
            with self.subTest(size=(w, h)):
                frames = self.render("seq-unit", n=41, width=w, height=h)
                self.assertEqual(frames[10], (255, 255, 255, 255))
                self.assertEqual(frames[12], (255, 255, 255, 255))
                self.assertEqual(frames[14], A)
                self.assertEqual(frames[28], B)

    def test_retro_frame_color_cubes_and_layout(self):
        from PIL import Image

        for i, count in enumerate((16, 21, 11, 24), 1):
            self.strips("retro-frame", count, [f"src{i}"])
        self.strips("retro-frame", 3, [f"src{i}{k}" for i in (5, 6) for k in "abc"],
                    lambda name, _: name == "src5a")
        self.recipe["frames"] = 16
        folder = self.resource.parent / "image"
        folder.mkdir()
        for name in ("filter1", "exposure1", "exposure2"):
            Image.new("RGB", (512, 512), (0, 255, 0)).save(folder / (name + ".png"))
        self.build()
        for w, h in ((9, 16), (16, 9)):
            with self.subTest(size=(w, h)):
                frames = self.render("seq-unit", n=41, width=w, height=h)
                self.assertEqual(frames[3], (0, 255, 0, 255))
                self.assertEqual(frames[15][2] == 255, w < h)
                self.assertEqual(frames[37], B)

    def test_mist_uses_separate_clocks_and_resets_light(self):
        def active(name, i):
            return (name == "mask" and i >= 26) or (name == "light" and i in (9, 23))

        self.strips("snow-mist", 52, ("mask", "light", "snow"), active)
        self.build()
        for width, height in ((1, 1), (16, 9), (9, 16)):
            with self.subTest(size=(width, height)):
                frames = self.render("seq-unit", n=41, width=width, height=height)
                self.assertEqual(frames[12], (255, 255, 255, 255))
                self.assertEqual(frames[19], A)
                self.assertEqual(frames[20], B)
                self.assertEqual(frames[31], B)

    def test_paper_patch_holds_incoming_video_until_strip_changes(self):
        self.strips("paper-ball", 10, "abcy", lambda name, _: name == "a")
        self.build()
        w = h = 17
        n = 41
        left, right, target = (self.root / name for name in ("a", "b", "out"))
        left.write_bytes(bytes(A) * (20 * w * h))
        right.write_bytes(b"".join(bytes((0, 0, 10 * i, 255)) * (w * h) for i in range(21)))
        subprocess.run([
            self.binary, "--preset", "seq-unit", "--frames", str(n), "--width", str(w),
            "--height", str(h), "--input-a", left, "--input-b", right, "--output", target,
        ], check=True, env=self.env, timeout=20)
        result = np.fromfile(target, np.uint8).reshape(n, h, w, 4)
        self.assertEqual(result[1, 0, 0, 3], 0)
        self.assertEqual(result[1, 8, 8, 3], 255)
        self.assertEqual(result[21:29, 8, 8, 2].tolist(), [10] * 4 + [50] * 4)
        self.assertEqual(result[37:40, 0, 0, 2].tolist(), [170] * 3)
        self.assertEqual(result[40, 0, 0, 2], 200)

    def test_sub_microsecond_projector_seek(self):
        self.prepare_panorama()
        binary = self.root / "projector-seek"
        source = r"""
#include "sequence.hpp"
#include <cassert>

int main() {
  using namespace qcut::transitions;
  constexpr ae::Easing ease{.25, .25, .75, .75};
  assert(sequenceCurve(0, ease) == 0);
  assert(scriptedSequenceCurve(0, ease) > 0);
  Sequence projector(3, 5, "seq-unit");
  std::vector<std::uint8_t> a(60, 255), b(60, 127), output(60), last(60);
  projector.render(a, b, last, .999999);
  projector.render(a, b, output, .9999999);
  assert(output == last);
  projector.render(a, b, output, 1);
  assert(output == b);
}
"""
        subprocess.run([
            *shlex.split(os.environ.get("CXX") or "c++"), "-std=c++20", "-O1",
            "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-lz", "-o", binary,
        ], input=source, text=True, check=True, timeout=90)
        subprocess.run([binary], check=True, env=self.env, timeout=15)


if __name__ == "__main__":
    unittest.main()
