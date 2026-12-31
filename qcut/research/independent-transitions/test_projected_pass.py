"""Check CPU square projection against the full-resolution sampling path."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "camera-puzzle.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;
using depth::Scene;

constexpr int side = Scene::extent;
const Sampler square(side, side);

Frame fullProjection(const Sampler& target, Pixels source) {
  Frame projected(4 * target.width * target.height);
  ae::parallelPass(target, projected, [&](float x, float y, std::size_t) {
    return Scene::sample(square, source, x * side / target.width, y * side / target.height);
  });
  return projected;
}

void checkSamples(const Sampler& target, Pixels source) {
  Frame partial(source.size(), 0xac);
  std::vector<std::uint8_t> hits(source.size() / 4);
  depth::projectedPass<side>(target, partial, [&](float x, float y, std::size_t id) {
    assert(id == 4 * (std::size_t(y) * side + std::size_t(x)));
    ++hits[id / 4];
    return readColor(source, id);
  });
  const auto count = std::min<std::size_t>(2 * target.width, side)
                   * std::min<std::size_t>(2 * target.height, side);
  assert(std::size_t(std::count(hits.begin(), hits.end(), 1)) == count);
  assert(std::count(hits.begin(), hits.end(), 0) == std::ptrdiff_t(hits.size() - count));
  Frame output(4 * target.width * target.height);
  camera::projectSquare(target, partial, output);
  assert(output == fullProjection(target, source));
}

void checkLens(const Frame& original, camera::Lens settings) {
  const Sampler target(239, 137);
  auto surface = original;
  Frame scratch, reduced(4 * target.width * target.height), full(original.size());
  camera::applyLens(square, surface, full, scratch, settings);
  surface = original;
  camera::applyLens(target, surface, reduced, scratch, settings);
  assert(reduced == fullProjection(target, full));
  if (!settings.redX && !settings.redY && !settings.amount) assert(original == full);
}

int main() {
  Frame source(4 * side * side);
  std::uint32_t state = 91;
  for (auto& byte : source) {
    state = state * 1664525u + 1013904223u;
    byte = state >> 24;
  }
  for (const Sampler target : {Sampler(1, 1), Sampler(1, 1080), Sampler(180, 319),
                               Sampler(256, 144), Sampler(511, 513), Sampler(512, 512),
                               Sampler(1027, 127), Sampler(1920, 1080)})
    checkSamples(target, source);
  checkLens(source, {0, 0, 0, 0, 0, 12});
  checkLens(source, {.013f, -.021f, 0, 0, 0, 10});
  checkLens(source, {.019f, .027f, 6, .4f, .3f, 14});
}
"""


class ProjectedPassTests(unittest.TestCase):
    def test_projection_and_lens_match_full_surface(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "projected-pass"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
