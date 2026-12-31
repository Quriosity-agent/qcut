"""The Gaussian blur adds whole runs of pixels at once, and each still gets what it would alone."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-gaussian.hpp"
#include <bitset>
#include <cassert>
#include <random>

using namespace qcut::transitions;
using namespace qcut::transitions::ae;
using Frame = std::vector<std::uint8_t>;

// Footage is blurred as light, and taps outside the picture are left out. A glow blurs the stored
// levels instead. A matte does so too, but the picture continues mirrored behind its borders.
enum class Kind { footage, glow, matte };

// Every blur is made for this amount. It halves the frame and takes 26.4 taps on either side.
constexpr float amount = 60;
constexpr double usualTaps = 26.4;

GaussianBlur make(Kind kind, const Sampler& full) {
  if (kind == Kind::matte) return GaussianBlur::matte(full, amount, .5f);
  if (kind == Kind::glow) return GaussianBlur::glow(full, amount);
  return GaussianBlur(full, amount);
}

// One pass by its definition: a pixel at a time, each tap read at its real position.
class Pass {
  struct Tap { double steps, weight; };
  std::vector<Tap> taps_;
  Kind kind_;
  bool vertical_;

 public:
  Pass(Kind kind, bool vertical, double taps, double radius, double falloff = 3.125)
      : kind_(kind), vertical_(vertical) {
    for (int i = 1; i <= taps; ++i) {
      // Taps snap to 1/256 pixel. They keep clear of half a step, so no case depends on a tie.
      const double t = i / taps, steps = t * radius * 256;
      assert(std::abs(steps - std::floor(steps) - .5) > .002);
      taps_.push_back({std::nearbyint(steps), std::exp(-falloff * t * t)});
    }
  }

  // The shift is in steps too. It moves all taps but the one in the center.
  double level(const Sampler& size, const Frame& image, int x, int y, int channel,
               int shift = 0) const {
    const int extent = int(vertical_ ? size.height : size.width), at = vertical_ ? y : x;
    const bool light = kind_ == Kind::footage && channel < 3;
    const auto texel = [&](int n) -> double {
      if (kind_ != Kind::matte) n = std::clamp(n, 0, extent - 1);
      while (n < 0 || n >= extent) n = n < 0 ? -1 - n : 2 * extent - 1 - n;
      return image[((vertical_ ? n : y) * size.width + (vertical_ ? x : n)) * 4 + channel];
    };
    double sum = 0, weights = 0;
    const auto add = [&](double place, double weight) {
      if (kind_ != Kind::matte && (place < -.5 || place > extent - .5)) return;
      const int low = int(std::floor(place));
      double value = texel(low) + (place - low) * (texel(low + 1) - texel(low));
      // The texture unit keeps four more bits than a byte.
      if (light) value = std::pow(std::floor(value * 16 + .5) / (255 * 16), 2.2);
      sum += weight * value;
      weights += weight;
    };
    add(at, 1);
    for (const Tap& tap : taps_)
      for (int side : {-1, 1}) add(at + (side * tap.steps + shift) / 256, tap.weight);
    return light ? 255 * std::pow(sum / weights, 1 / 2.2) : sum / weights;
  }
};

// The stored byte is the nearest one. An exact half may go either way, and float sums stray a bit.
bool nearest(int byte, double level, double stray = .001) {
  return std::abs(byte - level) <= .5 + stray;
}

bool matches(const Pass& pass, const Sampler& size, const Frame& image, const Frame& out) {
  for (int y = 0, i = 0; y < int(size.height); ++y)
    for (int x = 0; x < int(size.width); ++x)
      for (int channel = 0; channel < 4; ++channel, ++i)
        if (!nearest(out[i], pass.level(size, image, x, y, channel))) return false;
  return true;
}

void blurs(Kind kind, int width, int height, double radius, const Frame& image) {
  const Sampler full(2 * width, 2 * height);
  auto blur = make(kind, full);
  assert(int(blur.size.width) == width && int(blur.size.height) == height);
  // Here the amount sets nothing but the radius. The blur runs across first and then down.
  const float reach = float(2 * radius / GaussianBlur::radiusFor(full, 1));
  Frame across(image.size()), down = image;
  blur.apply(full, reach, down, across);
  const double exact = GaussianBlur::radiusFor(full, reach) / 2.;
  assert(matches(Pass(kind, false, usualTaps, exact), blur.size, image, across));
  assert(matches(Pass(kind, true, usualTaps, exact), blur.size, across, down));
}

Frame noisy(int width, int height) {
  std::mt19937 random;
  Frame image(width * height * 4);
  for (auto& byte : image) byte = std::uint8_t(random() >> 24);
  return image;
}

// Runs end after 64 pixels, at the end of a row and next to the borders.
void runs(Kind kind) {
  for (const auto& [length, other] : {std::pair{63, 5}, {64, 4}, {65, 5}, {127, 3}, {128, 2},
                                      {129, 3}, {70, 1}, {1, 1}, {2, 2}, {3, 2}})
    for (const auto& [width, height] : {std::pair{length, other}, {other, length}})
      for (double radius : {.7, 7.3, 41.9}) {
        blurs(kind, width, height, radius, noisy(width, height));
        // Transparent, first everywhere and then around a single opaque pixel.
        Frame clear(width * height * 4);
        blurs(kind, width, height, radius, clear);
        const int pixel = height / 2 * width + std::min(width - 1, 64);
        std::fill_n(clear.begin() + pixel * 4, 4, 255);
        blurs(kind, width, height, radius, clear);
      }
}

struct Dithered {
  Sampler size;
  Frame input, output;
  double radius;
};

constexpr float dither = .5f;

// A tenth of the taps, as far apart as dithering is meant for.
Dithered dithered(Kind kind, bool vertical, const Sampler& full, const Frame& image) {
  auto blur = make(kind, full);
  Dithered result{blur.size, Frame(blur.size.width * blur.size.height * 4), {}, 0};
  result.output = result.input;
  Frame out(image.size());
  blur.filter(full, image, out, result.input, result.output, amount, 1, 0, dither, vertical);
  result.radius = GaussianBlur::radiusFor(full, amount) / 2.;
  return result;
}

void shifts(Kind kind, bool vertical) {
  // Both frames have the same radius, and the second one is the left part of the first.
  const Sampler full(256, 128), part(160, 128);
  const auto waves = [](const Sampler& size) {
    Frame image;
    for (int y = 0; y < int(size.height); ++y)
      for (int x = 0; x < int(size.width); ++x)
        for (int phase : {0, 13, 27, 41}) image.push_back(8 * std::abs((x + y + phase) % 62 - 31));
    return image;
  };
  const auto whole = dithered(kind, vertical, full, waves(full));
  const auto left = dithered(kind, vertical, part, waves(part));
  const auto flat = dithered(kind, vertical, full, Frame(256 * 128 * 4, 200));
  assert(flat.output == flat.input);

  // The shift itself is not known here. Try all, and keep those that explain all four channels.
  const int width = int(whole.size.width), height = int(whole.size.height);
  const Pass pass(kind, vertical, usualTaps / 10, whole.radius);
  const int most = int(dither * whole.radius / (usualTaps / 10) * 256) + 2;
  int own = 0;
  for (int y = 0; y < height; ++y) {
    std::bitset<1024> before;
    for (int x = 0; x < width; ++x) {
      const int i = (y * width + x) * 4;
      std::bitset<1024> possible;
      assert(2 * most < int(possible.size()));
      for (int shift = -most; shift <= most; ++shift) {
        bool same = true;
        // A shift halfway between two steps may move some taps by one step more than others.
        for (int channel = 3; same && channel >= 0; --channel)
          same = nearest(whole.output[i + channel],
                         pass.level(whole.size, whole.input, x, y, channel, shift), .07);
        possible[shift + most] = same;
      }
      assert(possible.any());
      own += (possible & before).none();
      before = possible;
    }
  }
  // Neighbors rarely share a shift. A run with a single one would have it in common.
  assert(own > width * height * 3 / 4);

  // Noise goes by the position alone, so nothing changes out of reach of the cut.
  const int kept = int(left.size.width);
  for (int y = 0; y < height; ++y)
    assert(std::equal(left.output.begin() + y * kept * 4,
                      left.output.begin() + (y * kept + kept - 8) * 4,
                      whole.output.begin() + y * width * 4));
}

void directional(bool vertical) {
  const Sampler full(270, 174);
  GaussianBlur blur(full, amount, true);
  const auto src = noisy(270, 174);
  Frame out(src.size()), reduced(4*135*87), filtered(reduced.size());
  blur.filter(full, src, out, reduced, filtered, amount, 1, .5f, 0, vertical);
  // Directions use UV distance for falloff but sample encoded RGBA like glow.
  const double uvScale = vertical ? 1. : 174./270;
  const Pass pass(Kind::glow, vertical, usualTaps, 87*.06, 4.5*uvScale*uvScale);
  assert(matches(pass, blur.size, reduced, filtered));
}

int main() {
  directional(false);
  directional(true);
  for (Kind kind : {Kind::matte, Kind::glow, Kind::footage}) {
    runs(kind);
    for (bool vertical : {false, true}) shifts(kind, vertical);
  }
  // Large enough for several threads.
  blurs(Kind::matte, 320, 256, 7.3, noisy(320, 256));
}
"""


class GaussianRunsTests(unittest.TestCase):
    def test_every_pixel_of_a_run_matches_its_definition(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "gaussian-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
                cwd=directory,  # Headers in the current folder would come before those beside this file.
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
