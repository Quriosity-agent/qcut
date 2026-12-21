"""Compare the arc's cached sampling paths to full evaluation on generated data."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "arc-edges.hpp"
#include "arc-spectrum.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

void compareNoise(ArcSpectrum& cache, const Sampler& grid, float pitch, float bias) {
  std::vector<ae::Turbulence::Octave> layers;
  float weight = 0;
  for (int j = 0; j < 10; ++j) {
    layers.emplace_back(grid, pitch, -1, j, std::pow(.6f, j), ArcSpectrum::gradient);
    ArcSpectrum::quintic(layers.back().x);
    ArcSpectrum::quintic(layers.back().y);
    weight += layers.back().weight;
  }
  Frame expected(grid.width * grid.height * 4), actual(expected.size());
  ae::pass(grid, expected, [&](float x, float y, std::size_t) {
    float u = 0;
    for (const auto& l : layers)
      u += l.weight * l.sample(int(x), int(grid.height - y))[0];
    const float light = 255 * (.49952f + (bias + .5f * u / weight) * 16.28f);
    return Color{light, light, light, 255};
  });
  cache.draw(grid, pitch, bias, actual);
  assert(actual == expected);
}

void compareEdges(ArcEdges& edges, const Sampler& size) {
  const Sampler grid(std::max<std::size_t>(1, size.width * 7 / 10),
                     std::max<std::size_t>(1, size.height * 7 / 10));
  Frame src(size.width * size.height * 4), mask(src.size()), expected(src.size());
  unsigned seed = 4;
  for (auto& value : src) {
    seed = seed * 1664525u + 1013904223u;
    value = seed >> 24;
  }
  const float d = std::min(size.width, size.height) / 720.f;
  ae::pass(size, expected, [&](float x, float y, std::size_t) {
    auto at = [&](int i, int j) {
      auto c = size.sampleXY(src, x + d*i, y + d*j);
      return (c[0] + c[1] + c[2]) * (.333f / 255);
    };
    float gx = at(-1,-1) - at(1,-1) + at(-1,1) - at(1,1) + 2*(at(-1,0)-at(1,0));
    float gy = at(-1,-1) + at(1,-1) - at(-1,1) - at(1,1) + 2*(at(0,-1)-at(0,1));
    float z = gx*gx + gy*gy >= 1 ? 255 : 0;
    return Color{z,z,z,255};
  });
  edges.sobel(size, grid, src, mask);
  assert(mask == expected);
  if (size.width > 4096) mask = src;
  Frame filtered(grid.width * grid.height * 4);
  expected.resize(filtered.size());
  for (bool horizontal : {true, false}) {
    const auto& input = horizontal ? size : grid;
    const float step = std::min(input.width, input.height) / 720.f;
    ae::pass(grid, expected, [&](float x, float y, std::size_t) {
      float total = 0, norm = 0;
      for (int j = -4; j <= 4; ++j) {
        float weight = std::exp(-.5f * j * j * std::pow(15.f/16, 2.f));
        float a = x * input.width/grid.width + (horizontal ? j*step : 0);
        float b = y * input.height/grid.height + (horizontal ? 0 : j*step);
        total += sequenceLinearLight(input.sampleXY(mask, a, b)[0]) * weight;
        norm += weight;
      }
      float value = std::pow(total/norm, 1/2.2f) * 255;
      return Color{value,value,value,255};
    });
    edges.soften(grid, mask, filtered, horizontal);
    assert(filtered == expected);
    mask = filtered;
  }
}

int main() {
  ArcSpectrum spectrum;
  for (const auto& size : {Sampler(147,89), Sampler(65,117), Sampler(147,89)}) {
    compareNoise(spectrum, size, .7f, -.22f);
    compareNoise(spectrum, size, .6f, 0);
    compareNoise(spectrum, size, .647f, -.047f);
    compareNoise(spectrum, size, .7f, -.22f);
  }
  ArcEdges edges;
  for (const auto& size : {Sampler(641,360), Sampler(361,641), Sampler(1,7), Sampler(7103,9), Sampler(641,360)})
    compareEdges(edges, size);
}
"""


class ArcFieldTests(unittest.TestCase):
    def test_noise_bounds_and_resampled_edge_convolution(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as folder:
            executable = Path(folder) / "fields"
            subprocess.run(
                [*compiler, "-std=c++20", "-Wall", "-Wextra", "-Werror", "-O2",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", executable],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([executable], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
