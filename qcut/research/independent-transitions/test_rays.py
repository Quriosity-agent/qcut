"""Light rays against a plain transcription of the shader passes, without a GPU."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-rays.hpp"
#include <cstdio>
#include <random>
#include <string_view>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

// One texture fetch. The unit scales the coordinate in single precision, rounds it to 1/256
// texel with halves going up, and keeps 1/16 byte of the filtered value.
Color fetch(const Sampler& image, const Frame& data, float u, float v) {
  const auto place = [](float at, std::size_t extent) {
    const float scaled = at * extent * 256;
    return std::clamp(std::floor(double(scaled) + .5) / 256 - .5, 0., extent - 1.);
  };
  const double x = place(u, image.width), y = place(v, image.height);
  const double s = x - std::floor(x), t = y - std::floor(y);
  Color color;
  for (int c = 0; c < 4; ++c) {
    const auto texel = [&](double col, double row) {
      return double(data[(std::size_t(row) * image.width + std::size_t(col)) * 4 + c]);
    };
    const auto line = [&](double row) {
      return texel(std::floor(x), row) * (1 - s) + texel(std::ceil(x), row) * s;
    };
    const double value = line(std::floor(y)) * (1 - t) + line(std::ceil(y)) * t;
    color[c] = float(std::floor(value * 16 + .5) / (16 * 255));
  }
  return color;
}

// One draw into an RGBA8 target.
template<class Shader>
Frame draw(const Sampler& target, Shader shade) {
  Frame out(target.width * target.height * 4);
  for (std::size_t i = 0; i < out.size(); i += 4) {
    const auto x = i / 4 % target.width, y = i / 4 / target.width;
    const Color color = shade((x + .5f) / target.width, (y + .5f) / target.height);
    for (int c = 0; c < 4; ++c)
      out[i + c] = std::uint8_t(std::nearbyint(255. * std::clamp(color[c], 0.f, 1.f)));
  }
  return out;
}

double track(double from, double to, double start, double end, double seconds) {
  constexpr ae::Easing ease{.166666667, .166666667, .833333333, .833333333};
  return std::lerp(from, to, ease.sample((seconds - start) / (end - start)));
}

// The light between .25 and .5 s: the source magnified around the center, sixteen contraction
// steps against the projection, brightness falling with the distance.
Frame rays(const Sampler& full, const Sampler& half, const Frame& src, double seconds) {
  const double cx = track(.124137931, .417241379, .25, .5, seconds);
  const double cy = 1 - track(.844827586, .920689655, .25, .5, seconds);
  const double softness = track(64.818182, 92, .25, 1, seconds);
  const double gain = track(5.4, 5.185714, .125, .75, seconds) * (1 - softness / 120);
  const double aspect = double(full.width) / full.height;
  return draw(half, [&](float u, float v) {
    const double x = (u - cx) * aspect, y = v - cy, d = std::hypot(x, y), q = d * d / (.57 * .57);
    const double lens = 1 + q * (.849 + q * (.269 - .128 * q));
    const double projection = 432.5 * std::pow(1 - softness / 100, 5) / lens;
    const double radius = std::hypot(x * aspect, y) * std::abs(projection);
    double shrink = 1;
    for (int j = 0; j < 16; ++j)
      shrink *= std::pow(1 + std::pow(2 * radius * shrink, 1.2), -std::pow(47 * .0059375, 3));
    const double s = cx + projection * shrink * x, t = cy + projection * shrink * y;
    if (s < 0 || t < 0 || s > 1 || t > 1) return Color{};
    Color color = fetch(full, src, float(s), float(t));
    for (float& c : color) c *= float(gain * .173 / (.0865 + d));
    return color;
  });
}

// Each of the 195 filtered samples is decoded by itself; their mean is encoded again.
Frame diffuse(const Sampler& size, const Frame& light, float du, float dv) {
  return draw(size, [&](float u, float v) {
    std::array<double, 4> sum{};
    double total = 0;
    for (int j = -97; j <= 97; ++j) {
      const double x = 3.75 * j / 97, weight = std::exp(-.5 * x * x);
      const Color tap = fetch(size, light, u + j * du, v + j * dv);
      for (int c = 0; c < 4; ++c) sum[c] += weight * std::pow(double(tap[c]), 2.2);
      total += weight;
    }
    Color color;
    for (int c = 0; c < 4; ++c) color[c] = float(std::pow(sum[c] / total, 1 / 2.2));
    return color;
  });
}

// Amounts from 10 to 50 blur a texture of .7 the size, read directly by the full-size draw.
Frame streak(const Sampler& full, const Frame& src, float amount) {
  const Sampler size(std::max(1., full.width * .7), std::max(1., full.height * .7));
  const Frame reduced = draw(size, [&](float u, float v) { return fetch(full, src, u, v); });
  const float unit = ae::GaussianBlur::radiusFor(full, 1000), angle = -8 * .017453293f;
  const float ux = unit * std::cos(angle) / full.width, uy = unit * std::sin(angle) / full.height;
  const float radius = ae::GaussianBlur::radiusFor(full, amount) / unit;
  const float count = ae::GaussianBlur::directionalSamples(amount) * std::pow(10.f, 2 * .27741935f - 1);
  return draw(full, [&](float u, float v) {
    Color sum = fetch(size, reduced, u, v);
    float total = 1;
    for (int j = 1; j <= count; ++j) {
      const float t = j / count, weight = std::exp(-4.5f * t * t * std::fma(ux, ux, uy * uy));
      for (int sign : {-1, 1}) {
        const float dx = sign * t * radius * ux, dy = sign * t * radius * uy;
        const float x = u + dx, y = v + dy;
        if (x < 0 || y < 0 || x > 1 || y > 1) continue;
        const Color tap = fetch(size, reduced, x, y);
        for (int c = 0; c < 4; ++c) sum[c] = std::fma(tap[c], weight, sum[c]);
        total += weight;
      }
    }
    for (float& c : sum) c /= total;
    return sum;
  });
}

Frame noise(const Sampler& size, unsigned seed) {
  std::mt19937 random(seed);
  Frame frame(size.width * size.height * 4, 255);
  for (std::size_t i = 0; i < frame.size(); ++i)
    if (i % 4 < 3) frame[i] = std::uint8_t(random() >> 24);
  return frame;
}

struct Difference { int peak = 0, count = 0; };
Difference compare(const Frame& a, const Frame& b) {
  Difference result;
  for (std::size_t i = 0; i < a.size(); ++i) {
    result.peak = std::max(result.peak, std::abs(a[i] - b[i]));
    result.count += a[i] != b[i];
  }
  return result;
}

// In magnified noise a bright texel often lies next to a dark one. There it matters whether
// samples are filtered before or after they are decoded.
bool light(std::size_t width, std::size_t height) {
  const Sampler full(width, height), half(width / 2, height / 2);
  const Frame a = noise(full, 1), b = noise(full, 2);
  const double seconds = .26;
  const float step = std::min(half.width, half.height) / 720.f;
  Frame glow = rays(full, half, a, seconds);
  glow = diffuse(half, glow, step / half.width, 0);
  glow = diffuse(half, glow, 0, step / half.height);
  const Frame lit = draw(full, [&](float u, float v) {
    Color color = fetch(half, glow, u, v);
    const Color base = fetch(full, a, u, v);  // Pixel centers read the source bytes.
    for (int c = 0; c < 4; ++c) color[c] += base[c];
    return color;
  });
  const float amount = track(0, 160, 0, .875, seconds);
  const Frame wanted = streak(full, lit, amount);
  Frame out(a.size());
  LightRays(width, height).render(a, b, out, seconds / 1.5);
  const auto [peak, count] = compare(out, wanted);
  const int added = compare(streak(full, a, amount), wanted).peak;
  std::printf("%zux%zu: peak %d, %d values differ; the light adds up to %d\n",
              width, height, peak, count, added);
  return peak <= 1 && added >= 32;
}

// After 1.25 s only the blur remains. 256 columns read a texture of 179 texels, so that each
// center falls exactly between two coordinate steps.
bool ties() {
  const Sampler full(256, 2);
  const Frame a = noise(full, 3), b = noise(full, 4);
  const double seconds = 1.335;
  const Frame wanted = streak(full, b, track(160, 0, .875, 1.375, seconds));
  Frame out(a.size());
  LightRays(256, 2).render(a, b, out, seconds / 1.5);
  const auto [peak, count] = compare(out, wanted);
  std::printf("256x2: peak %d, %d values differ\n", peak, count);
  return count <= 8;
}

int main(int, char** argv) {
  if (std::string_view(argv[1]) == "ties") return !ties();
  const bool odd = light(17, 29), wide = light(61, 35), even = light(96, 54);
  return !(odd && wide && even);
}
"""


class LightRaysTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        directory = tempfile.TemporaryDirectory()
        cls.addClassCleanup(directory.cleanup)
        cls.binary = Path(directory.name) / "rays-probe"
        folder = Path(__file__).resolve().parent
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        # For a source on stdin, quoted includes are first looked up in the working directory.
        subprocess.run(
            [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
             "-I", folder, "-x", "c++", "-", "-o", cls.binary],
            input=PROBE, text=True, check=True, timeout=90, cwd=folder,
        )

    def check(self, name):
        result = subprocess.run([self.binary, name], capture_output=True, text=True, timeout=45)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_light_is_filtered_before_it_is_decoded(self):
        self.check("light")

    def test_coordinate_ties_round_up(self):
        self.check("ties")


if __name__ == "__main__":
    unittest.main()
