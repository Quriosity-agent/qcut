"""Check luminance band separation and the premultiplied glow without CPU fallback."""

import unittest

from cpp_probe import run_cpp_probe, run_metal_probe


PROBE = r"""
#include "sequence-convergence-resolve.hpp"
#include <cassert>

using namespace qcut::transitions;
using Buffer = std::vector<std::uint8_t>;

#ifdef QCUT_METAL_CONVERGENCE
#include "ae-metal.hpp"
#include "sequence-convergence-blur.hpp"
using Blur = ConvergenceBlur;

void masks() {
  const Sampler image(7, 11), small(2, 3);
  const std::array cut{85.f, 170.f, 140.f, 210.f};
  Buffer src(7 * 11 * 4), key(src.size()), mid(2 * 3 * 4), shadow(mid.size());
  for (int level : {0, 72, 100, 149, 200, 242}) {
    std::fill(src.begin(), src.end(), level);
    assert(Blur::metalMasks(image, small, src, cut, key, mid, shadow));
    for (auto v : key) assert(v == (level < 85 ? 0 : level));
    for (std::size_t i = 0; i < mid.size(); i += 4) {
      assert(shadow[i] == (level < 90 ? 255 : 0));
      assert(mid[i + 1] == (level < 170 ? 255 : 0));
      assert(mid[i + 2] == (level >= 140 ? 255 : 0));
      assert(mid[i + 3] == (level >= 210 ? 255 : 0));
    }
  }
  assert(!Blur::metalMasks(image, small, Pixels(src).subspan(4), cut, key, mid, shadow));
  assert(!Blur::metalMasks(image, small, src, cut, mid, key, shadow));
  assert(!Blur::metalMasks(image, small, src, cut, key, mid, Output(shadow).subspan(1)));
}

void verticalMaskSampling() {
  const Sampler image(7, 1080), small(2, 367);
  Buffer src(7 * 1080 * 4), key(src.size()), mid(2 * 367 * 4), shadow(mid.size());
  // The scaled center of row 210 falls within one float ULP of the tie
  // between 244/256 and 245/256 coverage of a single white scanline.
  std::fill_n(src.begin() + 619 * 7 * 4, 7 * 4, 255);
  const std::array cut{243.5f, 170.f, 243.5f, 244.5f};
  assert(Blur::metalMasks(image, small, src, cut, key, mid, shadow));
  const auto center = 210 * 2 * 4;
  assert(mid[center + 2] > 0 && mid[center + 3] == 0);
  assert(mid[(366 - 210) * 2 * 4 + 2] == 0);
  assert(key[619 * 7 * 4] > 0);
}

void glow() {
  const Sampler image(23, 9), small(6, 2);
  Buffer field(23 * 9 * 4);
  const auto empty = field;
  assert(Blur::metalHalo(image, small, field, false, .25f) && field == empty);
  assert(!Blur::metalHalo(image, small, field, false, NAN));
  assert(!Blur::metalHalo(image, small, field, false, 0));
  assert(!Blur::metalHalo(image, small, Output(field).subspan(1), true, .5f));
  for (std::size_t i = 0; i < field.size(); i += 4) {
    if (i / 4 % 23 >= 11) continue;
    field[i] = 173;
    field[i + 1] = 120;
    field[i + 2] = 60;
    field[i + 3] = 180;
  }
  auto saved = field, repeat = field;
  assert(Blur::metalHalo(image, small, field, false, .25f));
  assert(Blur::metalHalo(image, small, repeat, false, .25f) && repeat == field);
  assert(Blur::metalHalo(image, small, saved, true, .25f) && saved != field);
  assert(field[0] >= field[1] && field[1] >= field[2]);
  assert(field[3] > 127 && field[3] < 255);
  assert(field[11 * 4 + 3] > 0);
  for (std::size_t i = 0; i < field.size(); i += 4)
    for (int j = 0; j < 3; ++j) assert(field[i + j] <= field[i + 3]);
}

void maskedBands() {
  const Sampler image(27, 21), mask(7, 5), reduced(9, 7);
  Buffer src(27 * 21 * 4, 200), alpha(7 * 5 * 4, 0), out(src.size());
  for (std::size_t i = 0; i < alpha.size(); i += 4) {
    alpha[i] = 255;
    alpha[i + 1] = 255;
  }
  assert(Blur::metalBand(image, mask, src, alpha, image, out, 1, 0) && out == src);
  assert(Blur::metalBand(image, mask, src, alpha, image, out, 2, 0));
  assert(out == Buffer(src.size()));
  assert(Blur::metalBand(image, mask, src, alpha, reduced, out, 0, 0));
  assert(out[(3 * 9 + 4) * 4] == 200 && out[0] < 200);
  assert(Blur::metalBand(image, mask, src, alpha, reduced, out, 0, 2));
  assert(!Blur::metalBand(image, mask, src, alpha, reduced, out, 1, 2));
  assert(!Blur::metalBand(image, mask, src, alpha, image, out, 4, 2));
  assert(!Blur::metalBand(image, mask, src, alpha, image, out, 0, -1));
  assert(!Blur::metalBand(image, mask, src, alpha, image, alpha, 0, 0));
}

#endif

void resolve(const ConvergenceResolve& pass, const Sampler& image, Output out) {
#ifdef QCUT_METAL_CONVERGENCE
  assert(pass.metal(image, out));
#else
  pass.render(image, out);
#endif
}

void composite() {
  const Sampler image(7, 5);
  Buffer left(7 * 5 * 4), right(left.size()), background(left.size()), out(left.size());
  Buffer grade(512 * 512 * 4), sparks(720 * 720 * 4), matte(500 * 500 * 4, 255);
  for (std::size_t i = 0; i < left.size(); i += 4) {
    background[i] = i;
    background[i + 1] = 20;
    background[i + 3] = 255;
  }
  ConvergenceResolve pass{left, right, background, grade, sparks, matte, 0, 0, 1, 1};
  resolve(pass, image, out);
  assert(out == background);
  std::fill(matte.begin() + matte.size() / 2, matte.end(), 0);
  resolve(pass, image, out);
  for (std::size_t i = 0; i < out.size(); i += 4) {
    const auto y = i / (7 * 4);
    if (y < 2) assert(out[i] == 0 && out[i + 1] == 0);
    if (y == 2) assert(out[i + 1] == 10);
    if (y > 2) assert(out[i] == background[i] && out[i + 1] == 20);
  }
  for (std::size_t i = 0; i < right.size(); i += 4) {
    right[i] = i;
    right[i + 3] = 255;
  }
  resolve(pass, image, out);
  assert(out == right);
#ifdef QCUT_METAL_CONVERGENCE
  assert(!pass.metal(image, Output(out).subspan(4)));
  pass.fill = NAN;
  assert(!pass.metal(image, out));
  pass.fill = 1;
  pass.matte = Pixels(matte).subspan(4);
  assert(!pass.metal(image, out));
#endif
}

void zoomTies() {
  const Sampler image(3, 4);
  Buffer clear(3 * 4 * 4), background(clear.size()), out(clear.size());
  Buffer grade(512 * 512 * 4), sparks(720 * 720 * 4), matte(500 * 500 * 4, 255);
  for (std::size_t i = 0; i < background.size(); i += 4)
    background[i] = (i / 12) % 2 ? 224 : 0;
  ConvergenceResolve pass{clear, clear, background, grade, sparks, matte, 0, 0, 256.f / 213, 1};
  resolve(pass, image, out);
  // The first row lands on a 1/256-texel tie, rounding to 25% of the next row.
  assert(out[0] == 56);
}

int main() {
#ifdef QCUT_METAL_CONVERGENCE
  if (!ae::supportsSharedTextures(MTLCreateSystemDefaultDevice())) return 77;
  masks();
  if (@available(macOS 10.15, *)) {
    if ([MTLCreateSystemDefaultDevice() supportsFamily:MTLGPUFamilyApple1]) verticalMaskSampling();
  }
  glow();
  maskedBands();
#endif
  composite();
  zoomTies();
}
"""


class ConvergenceMetalTests(unittest.TestCase):
    def test_cpu_composite(self):
        run_cpp_probe(PROBE)

    def test_thresholds_and_light_passes(self):
        run_metal_probe(PROBE, implementation="sequence-convergence-metal.mm",
                        feature="CONVERGENCE")


if __name__ == "__main__":
    unittest.main()
