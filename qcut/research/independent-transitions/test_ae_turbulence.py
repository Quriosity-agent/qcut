"""Synthetic regressions for animated plate placement and displacement fields."""

import unittest
from unittest.mock import patch

from cpp_probe import run_cpp_probe
from test_ae_media import A, B, MediaFixture, np


class TurbulenceGridTests(unittest.TestCase):
    def test_octave_centers_and_displacement_rounding(self):
        run_cpp_probe(r"""
#include "ae-turbulence.hpp"
#include <cassert>
using namespace qcut::transitions;
using Axis = ae::Turbulence::Axis;

float position(const Axis& axis, int index) {
  const auto sample = axis.cells.at(index);
  return axis.coordinates.at(sample.index) + sample.fraction;
}

void test_normalized_mirror() {
  using Field = ae::Turbulence;
  const Sampler frame(1920, 1080);
  const auto uv = ae::RasterGrid(frame).seed(100, 843, false);
  const float amount = .27f * 3 * 1080;
  // The authored half-period shift rounds across a 1/256 texel boundary.
  const float u = Field::mirrorDisplacement(uv.u, 110.25f, 44.125f, amount / 1920);
  const float v = Field::mirrorDisplacement(uv.v, 122.5f, 106.0625f, amount / 1080);
  assert(ae::plateCoordinate(u, 1920) == 41.91796875f);
  assert(1080 - ae::plateCoordinate(v, 1080) == 859.2265625f);
  assert(Field::mirrorDisplacement(.25f, 0, 0, 1) == .25f);
  assert(Field::mirrorDisplacement(.75f, 255, 0, 1) == .75f);
  assert(Field::mirrorDisplacement(.25f, 255, 0, 4) == .25f);
}

void test_texel_tie() {
  const Sampler frame(76, 16), field(19, 4);
  std::vector<std::uint8_t> source(frame.width * frame.height * 4);
  std::vector<std::uint8_t> output(source.size());
  std::vector<std::uint8_t> grid(field.width * field.height * 4);
  for (std::size_t y = 0; y < frame.height; ++y)
    source[4 * (y * frame.width + 31)] = 255;
  for (std::size_t y = 0; y < field.height; ++y) {
    for (std::size_t x = 0; x < field.width; ++x) {
      const auto i = 4 * (y * field.width + x);
      grid[i] = x % 2 ? 220 + 2 * (y % 2) : 36;
      grid[i + 2] = 127;
      grid[i + 3] = 128;
    }
  }
  ae::Turbulence{1, 0, 1, .25f, false}.warp(frame, source, output, field, grid, 255, frame);
  // At (7.5, 2.5) the high byte is 151.15625, a half-step. Rounding up
  // gives a source x of 31.1875, so the stripe contributes 11/16 of 255.
  assert(output[4 * (2 * frame.width + 7)] == 175);
}

void test_unsigned_octaves() {
  using Field = ae::Turbulence;
  const Sampler plane(32, 18);
  Field field{1, 1.5f, 3.5f, .25f, true, 10, false, .02f};
  auto constant = [](float, float, float, float) -> Field::Pair { return {.25f, .5f}; };
  std::vector<std::uint8_t> bytes(4 * plane.width * plane.height);
  // A constant gradient isolates the low-byte tie from hash and trig precision.
  const auto i = 4 * (plane.width + 31);
  field.displacement(plane, bytes, constant, true);
  assert(bytes[i + 1] == 191 && bytes[i + 3] == 191);
  field.accumulation = Field::Accumulation::Unit;
  field.displacement(plane, bytes, constant, true);
  assert(bytes[i + 1] == 190 && bytes[i + 3] == 190);
}

void test_particle_raster_origin() {
  const ae::RasterGrid wide(Sampler(480, 270)), tall(Sampler(270, 480));
  const Axis horizontal(480, 1280, 3.5f, 0, false, 1, 0, &wide);
  const Axis vertical(270, 720, 3.5f, 0, true, 270.f / 480, 0, &wide);
  const Axis offset(480, 1280, 3.5f, 0, true, 480.f / 270, .02f, &tall);
  // These coordinates straddle opposite rounding boundaries before hashing.
  assert(position(horizontal, 285) == -125.8247604370f);
  assert(position(vertical, 117) == -71.1047668457f);
  assert(position(offset, 120) == -127.1550369263f);
}

void test_particle_frequency_order() {
  for (auto image : {Sampler(256, 144), Sampler(144, 256)}) {
    const Sampler field(image.width / 4, image.height / 4);
    const ae::Turbulence noise{1, 1.5f, 3.5f, .25f, true, 10, false, .02f};
    std::vector<std::uint8_t> src(4 * image.width * image.height), dst(src.size()), scratch;
    std::vector<std::uint8_t> separate(4 * field.width * field.height), folded(separate.size());
    noise.displacement(field, separate);
    noise.displacement(field, folded, ae::Turbulence::gradient, true);
    assert(folded != separate);
    noise.draw(image, src, dst, scratch, true);
    assert(scratch == folded);
    noise.draw(image, src, dst, scratch);
    assert(scratch == separate);
  }
}

int main() {
  test_particle_raster_origin();
  test_particle_frequency_order();
  test_unsigned_octaves();
  test_texel_tie();
  test_normalized_mirror();
  // Both axes use the same centered transform on an exact square grid.
  const Axis x(256, 720, 3.5f, 9, false, 1);
  const Axis y(256, 720, 3.5f, 9, true, 1);
  for (int i = 0; i < 256; ++i) assert(position(x, i) == position(y, i));

  // Lattice coordinates before hashing. Dividing an already rounded aspect
  // produces the wrong high-octave phase on both wide and tall targets.
  const Axis wide(270, 720, 3.5f, 9, true, 270.f / 480);
  const Axis tall(80, 1600, 3.5f, 9, true, 80.f / 36);
  assert(position(wide, 33) == -13246.40625f);
  assert(position(tall, 40) == -29113.9296875f);
}
""")


@unittest.skipIf(np is None, "Requires NumPy")
class AnimatedPlateTests(MediaFixture):
    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")

    def frames(self, *graph, plate=None, width=37, height=23):
        self.recipe["graph"] = list(graph)
        with patch("import_ae_media.media_frames", return_value=[plate]):
            self.build(replace=True)
        self.render(width=width, height=height, n=7)
        return np.fromfile(self.root / "ae-unit.rgba", np.uint8).reshape(7, height, width, 4)

    def test_mirrored_turbulence_is_deterministic_and_evolves(self):
        plate = np.full((23, 37, 4), A, np.uint8)
        plate[:, 18:] = B
        source = dict(id="image", op="layers", layers=[dict(source="image", asset="test")])
        wave = dict(id="wave", op="turbulence", inputs=["image"], pitch=2, quality=.25,
                    evolution=[[0, 0], [1, 360]], amount=.7, mirror=True)
        pixels = self.frames(source, wave, plate=plate)
        self.assertTrue(np.all(pixels[..., 3] == 255))
        self.assertFalse(np.array_equal(pixels[2], pixels[3]))
        np.testing.assert_array_equal(pixels, self.frames(source, wave, plate=plate))
        wave["amount"] = 0
        np.testing.assert_array_equal(plate, self.frames(source, wave, plate=plate)[3])

    def test_clear_border_and_small_plane(self):
        wave = dict(id="wave", op="turbulence", amount=1, quality=.5)
        self.assertTrue(np.any(self.frames(wave)[3, :, :, 3] == 0))
        wave.update(mirror=True, quality=.25)
        self.assertEqual(tuple(self.frames(wave, width=1, height=1)[3, 0, 0]), A)

    def test_saturation_track_preserves_alpha(self):
        node = dict(id="sat", op="saturation", amount=[[0, 0, "hold"], [.5, -1]])
        pixels = self.frames(node)
        self.assertEqual(tuple(pixels[1, 0, 0]), A)
        self.assertEqual(tuple(pixels[4, 0, 0]), (52, 52, 52, 255))

    def test_pan_is_measured_in_output_fractions(self):
        plate = np.full((8, 8, 4), B, np.uint8)
        motion = dict(panX=[[0, 0], [1, .5]], panY=.25)
        layer = dict(source="image", asset="test", motion=motion)
        source = dict(id="image", op="layers", base="A", layers=[layer])
        middle = self.frames(source, plate=plate, width=8, height=8)[3]
        self.assertEqual(tuple(middle[1, 2]), A)
        self.assertEqual(tuple(middle[2, 1]), A)
        self.assertEqual(tuple(middle[2, 2]), B)
        motion["clamp"] = True
        self.assertEqual(tuple(self.frames(source, plate=plate)[3, 0, 0]), B)

    def test_reject_invalid_parameters(self):
        for values in (dict(quality=0), dict(pitch=.9), dict(mirror=1), dict(amount=2),
                       dict(evolution=float("inf"))):
            with self.subTest(values=values), self.assertRaises(ValueError):
                self.frames(dict(id="wave", op="turbulence", **values))
        for motion in (dict(panX=17), dict(panY=-20), dict(clamp="off")):
            layer = dict(source="image", asset="test", motion=motion)
            with self.subTest(motion=motion), self.assertRaises(ValueError):
                self.frames(dict(id="image", op="layers", layers=[layer]))
