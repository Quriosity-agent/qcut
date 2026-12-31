"""Generated bolt plates exercise the 69-frame clock independently of footage."""

import unittest

from cpp_probe import run_cpp_probe
from test_ae_media import A, B, MediaFixture, np


class LightningSamplingTests(unittest.TestCase):
    def test_gate_half_bytes_and_alpha(self):
        run_cpp_probe(r"""
#include "sequence-lightning.hpp"
#include <cassert>
using namespace qcut::transitions;

int main() {
  assert(lightningGate(0) == lightningGate(20));
  assert(std::abs(lightningGate(.375 * 69) - 120.23383f) < .00002f);
  assert(std::abs(lightningGate(.416667 * 69) - 56.37699f) < .00002f);
  assert(lightningGate(32) == .0255f && lightningGate(69) == .0255f);

  const Color base{99, 124, 69, 255}, bolt{100.5f, 84.5f, 63.5f, 255};
  const Color opaque{0, 0, 0, 255};
  assert((lightningComposite(base, opaque, bolt, 1) == Color{200, 208, 133, 255}));
  assert(lightningComposite(base, {}, bolt, 1) == opaque);
  const Color halo{32, 255, 0, 128};
  assert((lightningComposite(base, halo, {}, .5f) == Color{58, 126, 35, 255}));
}
""")

    def test_warp_cache_seams_and_seek(self):
        run_cpp_probe(r"""
#include "sequence-lightning-field.hpp"
#include <cassert>
using namespace qcut::transitions;

int main() {
  using Pass = LightningField::Pass;
  LightningField sparse(Pass::Warp), dense(Pass::Warp);
  float previous = 0;
  for (float t : {.25f, .8f, .25f}) {
    sparse.prepare(Sampler(7, 11), t);
    dense.prepare(Sampler(640, 360), t);
    for (float x : {-277.25f, -276.5f, -21.25f, -21.f, .5f, 21.75f, 22.f, 274.5f, 275.f}) {
      for (float y : {-250.f, -21.25f, -3.5f, 21.5f, 22.f, 251.25f}) {
        assert(sparse(x, y) == dense(x, y));
      }
    }
    const float sample = dense(-19.25f, 20.5f);
    if (t == .8f) assert(sample != previous);
    else if (previous != 0) assert(sample == previous);
    else previous = sample;
  }
}
""")


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class LightningTests(MediaFixture):
    def plates(self, width=512):
        from PIL import Image

        self.recipe = dict(id="seq-unit", mode="lightning", frames=69,
                           resourceId="123", packageHash="a" * 32)
        folder = self.resource.parent / "xshader/resource1/seq/lightning"
        folder.mkdir(parents=True)
        for i in range(69):
            Image.new("RGB", (width, 512), (0, 2 * i, 0)).save(folder / f"lightning{i:02}.png")
        self.build()

    def test_clock_and_crossfade(self):
        self.plates()
        frames = self.render("seq-unit", n=41, width=19, height=11)
        for i in range(1, 40):
            with self.subTest(frame=i):
                r, g, b, alpha = frames[i]
                self.assertEqual((g, alpha), (20 + 2 * (69 * i // 40), 255))
                if i <= 11:
                    self.assertEqual((r, b), (A[0], A[2]))
                if i >= 25:
                    self.assertEqual((r, b), (B[0], B[2]))
        self.assertLessEqual(abs(frames[20][0] - 80), 1)
        self.assertLessEqual(abs(frames[20][2] - 112), 1)

    def test_transparent_footage_still_produces_opaque_output(self):
        self.plates()
        frames = self.render("seq-unit", n=11, width=1, height=1, colors=((0,) * 4,) * 2)
        self.assertEqual(frames[1:-1], [(0, 0, 0, 255)] * 9)

    def test_wrong_plate_dimensions(self):
        self.plates(width=511)
        self.probe_failure("seq-unit")


if __name__ == "__main__":
    unittest.main()
