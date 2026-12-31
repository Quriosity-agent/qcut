"""Generated plates exercise the shutter, fixed portrait target and exact center cut."""

import unittest

from cpp_probe import run_cpp_probe
from test_ae_media import MediaFixture, np


class BoxSamplingTests(unittest.TestCase):
    def test_sparse_canvas_glow_and_guarded_screen(self):
        run_cpp_probe(r"""
#include "sequence-box-zoom.hpp"
#include <cassert>
using namespace qcut::transitions;

void checkAxis(std::size_t source, std::size_t target) {
  const Sampler axis(source, 1);
  const auto visible = sequence::boxCanvasAxis(source, target);
  assert(visible.size() == std::min(source, 2 * target));
  std::vector<std::uint8_t> full(4 * source);
  for (std::size_t i = 0; i < full.size(); ++i)
    full[i] = (i * 79 + i / 7) % 251;

  std::vector<std::uint8_t> sparse(4 * source, 255);
  for (std::size_t i = 0; i < visible.size(); ++i) {
    const auto x = visible[i];
    assert(x < source && (!i || visible[i - 1] < x));
    storeColor(sparse, 4 * x, readColor(full, 4 * x));
  }
  for (std::size_t i = 0; i < target; ++i) {
    const float u = (i + .5f) / target;
    assert(sequence::sample(axis, full, u, .5f) == sequence::sample(axis, sparse, u, .5f));
  }
}

int main() {
  for (std::size_t source : {720, 1280}) {
    for (std::size_t width = 1; width <= source / 2 + 1; ++width) checkAxis(source, width);
    for (std::size_t width : {719, 720, 721, 1080, 1280, 1920, 3840}) checkAxis(source, width);
  }

  for (int i = 0; i <= 255 * 16; ++i) {
    const float value = i / 16.f;
    const float linear = std::pow(value / 255, 2.4f);
    assert(sequence::linearGlow(value) == linear);
    if (i % 16 == 8) {
      const float encoded = 255 * std::pow(linear, 1.f / 2.4f);
      assert(std::nearbyint(sequence::encodedGlow(linear)) == std::nearbyint(encoded));
    }
  }
  // Nearest-even iris coordinates and half-up sprite coordinates differ at ties.
  for (int i = 0; i < 256; ++i) {
    const float half = 1 + (i + .5f) / 256;
    const float snapped = 1 + (i + i % 2) / 256.f;
    assert(sequence::boxIrisPixel(half / 4, 4) == snapped);
    assert(sequence::boxIrisPixel(-half / 4, 4) == snapped);
    assert(sequence::boxIrisPixel(2 - half / 4, 4) == snapped);
    assert(sequence::boxPlatePixel(half) == 1 + (i + 1) / 256.f);
  }
  using sequence::screenBoxPlate;
  constexpr Color clear{}, base{17, 194, 28, 255}, dot{3.75f, 2.125f, .5625f, 255};
  assert((screenBoxPlate(base, dot, 1) == Color{20, 194, 28, 255}));
  assert(screenBoxPlate(base, dot, 0) == base);
  assert(screenBoxPlate(base, clear, 1) == base);
  assert(screenBoxPlate(clear, dot, 1) == clear);
  const Color matte{0, 64, 128, 128}, light{128, 128, 0, 128};
  assert((screenBoxPlate(matte, light, .5f) == Color{32, 80, 128, 128}));
}
""")


@unittest.skipIf(np is None, "Requires NumPy and Pillow")
class BoxZoomTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe = dict(id="seq-unit", mode="box-zoom", frames=44,
                           resourceId="123", packageHash="a" * 32)
        self.folder = self.resource.parent / "seq" / "src1"
        self.folder.mkdir(parents=True, exist_ok=True)

    def plates(self, center=None, glints=None):
        from PIL import Image

        for index in range(44):
            image = Image.new("RGBA", glints.size if glints else (18, 32))
            if index == 21 and glints:
                image = glints
            if index == 21 and center:
                image.paste(center, (0, 0, 18, 16))
            image.save(self.folder / f"src1_{index:05d}.png")
        self.build()

    def test_optional_palette_preserves_flat_frames(self):
        from PIL import Image

        image = self.resource.parent / "image"
        image.mkdir()
        Image.new("RGBA", (8, 8), (255, 0, 0, 255)).save(image / "warmColor.png")
        self.plates()
        gray = (60, 60, 60, 255)
        frames = self.render("seq-unit", n=3, width=24, height=16, colors=(gray, gray))
        self.assertEqual(frames[0], gray)
        self.assertEqual(frames[-1], gray)
        self.assertEqual(frames[1][0], frames[1][1])
        self.assertEqual(frames[1][1], frames[1][2])

    def test_colored_glints_are_local(self):
        from PIL import Image

        folder = self.resource.parent / "image"
        folder.mkdir()
        palette = Image.new("RGBA", (8, 8), (255, 0, 0, 255))
        palette.paste((0, 0, 255, 255), (0, 4, 8, 8))
        palette.save(folder / "warmColor.png")
        plate = Image.new("RGBA", (180, 320), (0, 0, 0, 255))
        for y in range(4, 320, 24):
            for x in range(4, 180, 20):
                plate.paste((225, 225, 225, 255), (x, y, x + 5, y + 6))
        self.plates(glints=plate)
        gray = (40, 40, 40, 255)
        self.render("seq-unit", n=3, width=180, height=320, colors=(gray, gray))
        data = (self.root / "seq-unit.rgba").read_bytes()
        frame = np.frombuffer(data, np.uint8).reshape(3, 320, 180, 4)[1]
        red_gain = frame[..., 0].astype(int) - frame[..., 1]
        self.assertGreater(int(red_gain.max()), 20)
        self.assertLess(np.count_nonzero(red_gain), red_gain.size // 3)
        blue_gain = frame[..., 2].astype(int) - frame[..., 1]
        self.assertEqual(int(red_gain[:130].max()), 0)
        self.assertGreater(int(blue_gain[:130].max()), 20)
        self.assertGreater(int(red_gain[210:].max()), 20)
        self.assertEqual(int(blue_gain[210:].max()), 0)

    def test_center_is_last_a_then_first_b(self):
        self.plates()
        frames = self.render("seq-unit", n=5, width=32, height=18)
        np.testing.assert_allclose(frames[1:4], [(184, 20, 0, 255),
                                                (211, 23, 0, 255),
                                                (0, 21, 206, 255)], atol=1)

    def test_plate_orientation_and_transparency(self):
        self.plates((255, 255, 255, 255))
        black = (0, 0, 0, 255)
        for w, h, bright, dark in [(18, 32, (5, 9), (26, 9)), (32, 18, (9, 5), (9, 26))]:
            with self.subTest(width=w):
                self.render("seq-unit", n=3, width=w, height=h, colors=(black, black))
                data = (self.root / "seq-unit.rgba").read_bytes()
                center = np.frombuffer(data, np.uint8).reshape(3, h, w, 4)[1]
                self.assertGreater(center[bright][0], 245)
                self.assertLess(center[dark][0], 5)
        clear = (0,) * 4
        self.assertEqual(self.render("seq-unit", n=3, width=1, height=1,
                                     colors=(clear, clear))[1], clear)

    def test_rejects_incomplete_timeline(self):
        self.recipe["frames"] = 43
        with self.assertRaisesRegex(ValueError, "broadcast timing"):
            self.build()


if __name__ == "__main__":
    unittest.main()
