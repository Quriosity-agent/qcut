"""Generated fixtures for the displaced prism clock, curve reader and color passes."""

import unittest

from cpp_probe import run_cpp_probe
from import_time_prism import CURVES, curves
from test_ae_media import A, B, MediaFixture, np


class PrismGridTests(unittest.TestCase):
    def test_resolve_before_channel_offsets_and_use_portrait_shutter(self):
        run_cpp_probe(r"""
#include "ae-time-prism.hpp"
#include <cassert>
using namespace qcut::transitions;

int main() {
  ae::TimePrism prism;
  const Sampler frame(90, 13);
  auto pixels = [](const Sampler& grid) { return 4 * grid.width * grid.height; };
  ae::TimePrism::Buffer plate(pixels(prism.square)), viewport(pixels(frame));
  for (int y = 0; y < 720; ++y) {
    for (int x = 0; x < 720; ++x) {
      // White column 45 survives an 8:1 resolve. A single-pixel comb
      // between sample centers must not leak into the shifted channels.
      float value = x / 8 == 45 || x % 8 == 0 ? 255 : 0;
      storeColor(plate, 4 * (720 * y + x), {value, value, value, 255});
    }
  }
  prism.separate(frame, plate, viewport, 1.);
  assert(viewport[4 * 45] == 255 && plate[4 * 45 + 1] == 255);
  for (int x = 0; x < 90; ++x) {
    const float u = (x + .5f) / 90, offset = .064f * u * (1-u) * 90;
    for (int c = 0; c < 3; ++c) {
      const float weight = std::max(0.f, 1 - std::abs(x + (1 - c) * offset - 45));
      assert(std::abs(plate[x * 4 + c] - 255 * weight) <= 1);
    }
    assert(plate[x * 4 + 3] == 255);
  }

  ae::TimePrism::Buffer src(pixels(frame), 97), work(pixels(prism.portrait) + 4);
  prism.plane(frame, src, viewport, work, true);
  assert(work[4 * 720 * 1280 - 1] == 97 && work[4 * 720 * 1280] == 0);
}
""")


class TimePrismTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")
        self.layers = [dict(source="image", asset=asset) for asset in
                       ("time-prism-curves", "mask", "test", "test", "test")]
        self.recipe.update(seconds=1.35, graph=[dict(id="ripple", op="time-prism", layers=self.layers)])

    def test_reject_missing_or_invalid_maps(self):
        for layers in (self.layers[:-1], [dict(source="A"), *self.layers[1:]],
                       [*self.layers[:-1], dict(source="image", asset="test", blend="screen")]):
            self.recipe["graph"][0]["layers"] = layers
            with self.subTest(layers=layers), self.assertRaises(ValueError):
                self.build()

    @unittest.skipIf(np is None, "Requires Pillow and NumPy")
    def test_curve_dimensions_and_containment(self):
        from PIL import Image

        folder = self.resource / "image"
        folder.mkdir()
        path = folder / (CURVES[0] + ".png")
        Image.new("RGB", (511, 1)).save(path)
        with self.assertRaisesRegex(ValueError, "dimensions"):
            next(curves(self.resource))
        outside = self.root / "other.png"
        path.rename(outside)
        path.symlink_to(outside)
        with self.assertRaisesRegex(ValueError, "inside"):
            next(curves(self.resource))

    @unittest.skipIf(np is None, "Requires Pillow and NumPy")
    def test_map_selects_source_and_premultiplied_overlay(self):
        from PIL import Image

        folder = self.resource / "image"
        folder.mkdir()
        for name in CURVES:
            value = (0, 0, 0, 255)
            if name in ("scale", "input0_fallOff") or name.endswith("scaleStart"):
                value = (127, 127, 127, 255)
            if name == "motionBlur_positionX":
                value = (255, 0, 0, 255)
            Image.new("RGBA", (512, 1), value).save(folder / (name + ".png"))
        mask = self.seq.parent / "mask"
        mask.mkdir()
        Image.new("RGBA", (1, 1), (0, 0, 0, 128)).save(mask / "mask_0.png")
        Image.new("RGBA", (1, 1)).save(self.seq / "test_0.png")
        orange = self.seq.parent / "orange"
        orange.mkdir()
        Image.new("RGBA", (1, 1), (100, 20, 0, 128)).save(orange / "orange_0.png")
        self.layers[2]["asset"] = "orange"
        self.build()
        for width, height in ((1, 1), (12, 7), (7, 12)):
            frames = self.render(n=5, width=width, height=height)
            self.assertEqual(frames, [A, (230, 30, 0, 255), (50, 30, 200, 255), (50, 30, 200, 255), B])


if __name__ == "__main__":
    unittest.main()
