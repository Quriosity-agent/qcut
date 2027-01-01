"""Convergence shares the dark target across layers but keeps separate tap clocks."""

import unittest

from cpp_probe import run_cpp_probe


PROBE = r"""
#include "sequence-convergence.hpp"
#include "sequence-color-cube.hpp"
#include "sequence-pipeline.hpp"
#include <cassert>

using namespace qcut::transitions;
using Blur = ConvergenceBlur;

void clocks() {
  const Sampler frame(256, 144);
  const auto dark = Blur::reduced(frame, 15);
  assert(dark.width == 115 && dark.height == 64);
  assert(Blur::taps(true, 15) == 27);
  assert(Blur::taps(false, 12.5) == 19);
  assert(Blur::reduced(frame, 40).width == 116);
  assert(Blur::reduced(frame, 58).height == 144);
  assert(Blur::taps(true, 58) == 0);
  assert(Blur::taps(false, 58) == 27);
  assert(Blur::reduced(Sampler(1, 1), 0).width == 1);
  const Sampler mask(87, 48);
  assert(Blur::spacing(frame, mask, true) == 1);
  assert(std::abs(Blur::spacing(frame, mask, false) - 1.01953125f) < 1e-6);
  assert(Blur::spacing(Sampler(144, 256), Sampler(48, 87), false) == 1);
}

void delayedControls() {
  constexpr double step = 1. / 24;
  constexpr double frame = 3. / 24;
  const float previous = 60 * convergenceTime(frame - step);
  assert(previous < 5 && previous > 4.9999f);
  assert(ConvergenceMotion::outgoing(previous)[1].bloom == 0);
  assert(ConvergenceMotion::outgoing(5)[1].bloom > 0);
  assert(convergenceTime(frame) == frame);
  assert(convergenceTime(0) == 0);
}

void displacementPrecision() {
  using Motion = ConvergenceMotion;
  constexpr auto curve = Motion::smooth;
  const double from = -11.4, to = 1.04;
  assert(Motion::offset(-1, 0, 10, curve, from, to) == float(from / 1080. * 1.2));
  assert(Motion::offset(10, 0, 10, curve, from, to) == float(to / 1080. * 1.2));
  const double value = std::lerp(from, to, curve.sample(.4));
  assert(Motion::offset(4, 0, 10, curve, from, to) == float(value / 1080. * 1.2));
  assert(Motion::incoming(60)[3].y == float(450. / 1080. * 1.2));
  assert(Motion::outgoing(60)[2].x == float(2000. / 1080. * 1.2));
}

void initialHighlight() {
  constexpr int taps[] = {16, 255, 0, 0, 0, 4, 4, 4};
  constexpr float spacing[] = {1, 1, 1, 1, 1, 16, 32, 64};
  for (int k = 0; k < Blur::levels; ++k) {
    const auto seed = Blur::haloKernel(k, true);
    assert(seed.taps == taps[k] && seed.step == spacing[k]);
    const auto normal = Blur::haloKernel(k, false);
    assert(normal.taps >= 0 && normal.taps <= 4);
    assert(normal.step >= 1 && normal.step <= 25);
  }
  assert(Blur::haloKernel(0, false).taps == 0);
  assert(Blur::haloKernel(1, false).taps == 1);
  assert(Blur::haloKernel(7, false).step == 25);
}

template <bool Glow>
void compare(const Sampler& image, const Sampler& target, int taps) {
  std::vector<std::uint8_t> src(4 * image.width * image.height);
  std::vector<std::uint8_t> dst(4 * target.width * target.height);
  for (unsigned i = 0; i < src.size() / 4; ++i) {
    const int x = i % image.width, y = i / image.width;
    storeColor(src, i * 4, {x % 2 ? 255.f : 0.f, y % 3 ? 0.f : 180.f,
                            x % 5 == y % 7 ? 240.f : 0.f, 227.f});
  }
  Blur::horizontal<Glow>(image, src, target, dst, taps);
  const float step = std::min(image.width, image.height) / 720.f * (Glow ? Blur::glowX : 1.f);
  const double exponent = Glow ? 2.4 : 2.2;
  for (unsigned y = 0; y < target.height; ++y) {
    for (unsigned x = 0; x < target.width; ++x) {
      const float u = (x + .5f) / target.width * image.width;
      const float v = (y + .5f) / target.height * image.height;
      double norm = 0, sum[4]{};
      for (int j = -taps; j <= taps; ++j) {
        const double z = taps ? j * (Glow ? 4. : 3.75) / taps : 0;
        const double w = std::exp(-.5 * z * z);
        const auto c = sequence::sampleXY(image, src, u + step * j, v);
        norm += w;
        for (int i = 0; i < 4; ++i) sum[i] += w * std::pow(c[i] / 255., exponent);
      }
      for (int i = 0; i < 4; ++i) {
        const double level = 255 * std::pow(sum[i] / norm, 1 / exponent);
        assert(std::abs(dst[4 * (y * target.width + x) + i] - level) < .501);
      }
    }
  }
}

void lutFiltering() {
  std::vector<std::uint8_t> lut(512 * 512 * 4);
  lut[4] = 255;
  const Color c{1, 0, 0, 255};
  assert(std::abs(sequenceColorCube(lut, c, 1)[0] - 63) < .001);
  assert(sequenceColorCube<true>(lut, c, 1)[0] == 62.75f);
  assert(sequenceColorCube<true>(lut, c, 0) == c);
}

void glowTransfer() {
  const auto check = [](float y) {
    const float reference = 255 * std::pow(y, 1.f / 2.4f);
    assert(std::nearbyint(Blur::encodedGlow(y)) == std::nearbyint(reference));
  };
  for (int i = 0; i <= 524288; ++i) check(i / 524288.f);
  for (int i = 0; i < 255; ++i) {
    const float half = std::pow((i + .5f) / 255, 2.4f);
    check(std::nextafter(half, 0.f));
    check(half);
    check(std::nextafter(half, 1.f));
  }
  assert(Blur::encodedGlow(-.01f) == 0);
  assert(Blur::encodedGlow(1.01f) == 255);
}

int main() {
  glowTransfer();
  lutFiltering();
  clocks();
  delayedControls();
  displacementPrecision();
  initialHighlight();
  compare<false>(Sampler(137, 73), Sampler(61, 32), 27);
  compare<false>(Sampler(47, 83), Sampler(21, 37), 0);
  compare<true>(Sampler(47, 83), Sampler(14, 24), 16);
  compare<true>(Sampler(1, 1), Sampler(1, 1), 16);
  compare<false>(Sampler(1, 37), Sampler(1, 16), 19);
}
"""


class ConvergenceBlurTests(unittest.TestCase):
    def test_shared_target_and_full_resolution_sampling(self):
        run_cpp_probe(PROBE)


if __name__ == "__main__":
    unittest.main()
