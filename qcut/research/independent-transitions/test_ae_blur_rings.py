"""Exercise CPU blur paths without media packages or Metal."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "circle-split.hpp"
#include <cassert>
#include <random>
#include <utility>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

Frame noise(const Sampler& size) {
  Frame frame(size.width * size.height * 4);
  std::mt19937 random(527);
  for (auto& byte : frame) byte = std::uint8_t(random() >> 24);
  return frame;
}

// A single pixel, with neither shared angles nor a crop.
Color angularPixel(const Sampler& size, Pixels input, float x, float y, float amount) {
  const float w = size.width, h = size.height, dx = x - w / 2, dy = y - h / 2;
  const float density = amount * 7.9f * 1.56f * w / 720;
  const int steps = 1 + int(std::ceil(density * std::hypot(dx / w, dy / h)));
  const int n = std::min(steps, 1000);
  Color sum{};
  for (int i = 0; i < n; ++i) {
    const float angle = amount * 1.7775f * ae::radians * (.5f - float(i) / steps);
    const float c = std::cos(angle), s = std::sin(angle);
    const auto sample = ae::texture(size, input, {.5f + (c * dx - s * dy) / w,
                                                 .5f + (s * dx + c * dy) / h});
    for (int k = 0; k < 4; ++k) sum[k] += sample[k];
  }
  for (auto& channel : sum) channel /= n;
  return sum;
}

// The extent of a clamped tap is a single texel regardless of its fraction.
Color gammaPixel(const Sampler& size, Pixels input, int x, int y, int radius, bool expanded,
                 bool vertical) {
  const float spacing = std::min(size.width, size.height) / (expanded ? 1008.f : 720.f);
  const auto pixel = [&](int offset) {
    const int column = std::clamp(x + (vertical ? 0 : offset), 0, int(size.width) - 1);
    const int row = std::clamp(y + (vertical ? offset : 0), 0, int(size.height) - 1);
    return readColor(input, 4 * (row * size.width + column));
  };
  Color result{};
  float total = 0;
  for (int i = -radius; i <= radius; ++i) {
    const float shift = i * spacing;
    const int a = int(std::floor(shift));
    const int fraction = int(std::nearbyint((shift - a) * 256));
    const float t = i * 3.75f / std::max(1, radius);
    const float weight = std::exp(-.5f * t * t);
    const auto lo = pixel(a), hi = pixel(a + 1);
    for (int c = 0; c < 4; ++c) {
      const float level = (lo[c] * (256 - fraction) + hi[c] * fraction) / 65280.f;
      result[c] += std::pow(level, 2.2f) * weight;
    }
    total += weight;
  }
  for (auto& v : result) v = 255 * std::pow(v / total, 1 / 2.2f);
  for (int c = 0; c < 3; ++c) result[c] = std::min(result[c], result[3]);
  return result;
}

void compare(const Sampler& size) {
  const auto input = noise(size);
  Frame output(input.size()), expected(input.size());
  for (float amount : {0.f, .125f, 9.f, 24.f}) {
    ae::angular(size, input, output, amount);
    ae::pass(size, expected, [&](float x, float y, auto) {
      return angularPixel(size, input, x, y, amount);
    });
    assert(output == expected);
  }
  for (bool expanded : {false, true}) {
    for (bool vertical : {false, true}) {
      for (int radius : {0, 8, 80}) {
        ae::gammaBlurAxis(size, input, output, radius, expanded, vertical);
        ae::pass(size, expected, [&](float x, float y, auto) {
          return gammaPixel(size, input, int(x), int(y), radius, expanded, vertical);
        });
        assert(output == expected);
      }
    }
  }
}

void croppedCircle(const Sampler& size) {
  auto source = noise(size);
  for (std::size_t i = 3; i < source.size(); i += 4) source[i] = 255;
  const auto mask = CircleMatte::rasterize(size);
  CircleSplit effect(size.width, size.height);
  Frame output(source.size()), expected(output), base(output), full(output);
  // Either side of the cut, one opaque base and a single spinning layer.
  for (double time : {.17, .4799, .52, .31, .84}) {
    const auto p = CircleSplitAnimation().sample(time);
    const ae::Rotation turn(p.spin);
    const float offset = p.incoming ? p.offsetB : p.offset;
    ae::horizontal(size, source, base, int(p.gaussian));
    ae::angular(size, source, full, p.radial);
    ae::pass(size, expected, [&](float x, float y, std::size_t index) {
      const ae::UV uv{ae::mirror(x / size.width - offset), y / size.height};
      const auto back = ae::quantize(ae::texture(size, base, uv));
      const auto front = turn.inverse(size, x, y);
      if (!mask[index / 4] || !front.inside()) return back;
      const auto layer = ae::applyMatte(ae::quantize(ae::texture(size, full, front)),
                                        mask[index / 4]);
      return ae::straightMix(back, ae::quantize(layer));
    });
    effect.render(source, source, output, time);
    assert(output == expected);
  }
}

int main() {
  for (auto [w, h] : {std::pair{1, 1}, {1, 63}, {64, 1}, {65, 7}, {127, 5}, {129, 79}})
    compare(Sampler(w, h));
  // Exceeding the sample cap must keep the original angular spacing.
  const Sampler wide(127, 3);
  const auto source = noise(wide);
  Frame result(source.size()), expected(source.size());
  ae::angular(wide, source, result, 1024);
  ae::pass(wide, expected, [&](float x, float y, auto) {
    return angularPixel(wide, source, x, y, 1024);
  });
  assert(result == expected);
  for (auto [w, h] : {std::pair{1, 3}, {33, 64}, {67, 69}, {175, 79}, {13, 139}})
    croppedCircle(Sampler(w, h));
}
"""


class BlurRingsTests(unittest.TestCase):
    def test_scalar_taps_and_full_circle_coverage(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "blur-rings"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, cwd=directory, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
