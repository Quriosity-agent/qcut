"""Run the Metal motion and grain passes directly so a shader failure cannot hide behind CPU fallback."""

import unittest

from cpp_probe import run_metal_probe


PROBE = r"""
#include "ae-centered-zoom.hpp"
#include "ae-graph-motion.hpp"
#include "ae-pan-shutter.hpp"
#include "ae-split-slide.hpp"
#include "ae-stretch-shutter.hpp"
#include "ae-fading-zoom.hpp"
#include "ae-gaussian.hpp"
#include "ae-ring-optics.hpp"
#include "ae-blur.hpp"
#include "ae-print-grain.hpp"
#include "ae-shutter-projection.hpp"
#include "sequence-pipeline.hpp"
#import <Metal/Metal.h>
#include <tuple>

using namespace qcut::transitions;
using namespace qcut::transitions::ae;

bool checkPlateOrigin() {
  const Sampler grid(256, 256);
  ShutterProjection camera;
  const float distance = camera.setLens(grid, grid, 39.6);
  camera.taps = 1;
  camera.twoSided = 1;
  camera.frames[0] = {{1.11f, 0, 0, 0}, {0, 1.09f, 0, 0}, {0, .02f, -distance, 1}};
  std::vector<float> red(grid.width * grid.height);
  std::vector<uint8_t> src(red.size() * 4, 255), base(src.size()), overlay(src.size());
  for (std::size_t i = 0; i < red.size(); ++i) src[4 * i] = (i * 41 + i / grid.width * 149) % 256;
  if (!camera.metalRed(grid, src, grid, red) ||
      !camera.metal(grid, src, grid, overlay, base)) return false;
  // A direct red sample and an opaque overlay differ only by the render target's quantization.
  for (std::size_t i = 0; i < red.size(); ++i) {
    if (!std::isfinite(red[i]) || std::abs(overlay[i * 4] - 255.f * red[i]) > .50002f) return false;
  }
  return true;
}

bool checkProjectedRed(const Sampler& grid) {
  const Sampler plate(13, 9);
  std::vector<std::uint8_t> src(plate.width * plate.height * 4, 255);
  for (std::size_t y = 0; y < plate.height; ++y)
    for (std::size_t x = 0; x < plate.width; ++x)
      src[4 * (y * plate.width + x)] = x + 10 * y;
  ShutterProjection camera;
  const float aspect = float(grid.width) / grid.height;
  const float distance = camera.setLens(grid, grid, 39.6);
  camera.frames[0] = {{aspect, 0, 0, 0}, {0, 1, 0, 0}, {0, 0, -distance, 1}};
  std::vector<float> red(grid.width * grid.height);
  if (camera.metalRed(plate, {}, grid, red) || camera.metalRed(plate, src, grid, {}) ||
      !camera.metalRed(plate, src, grid, red)) return false;
  for (std::size_t y = 0; y < grid.height; ++y) {
    for (std::size_t x = 0; x < grid.width; ++x) {
      const float u = (x + .5f) * plate.width / grid.width;
      const float v = (y + .5f) * plate.height / grid.height;
      const float expected = rgba8::sampleBytesXY(plate, src, u, v)[0];
      const float actual = red[y * grid.width + x] * 255;
      if (!std::isfinite(actual) || std::abs(actual - expected) > .07f) return false;
    }
  }
  return true;
}

template<class Style>
bool checkParticle(const Sampler& grid, Style style) {
  std::vector<float> noise(grid.width * grid.height), replay(noise.size());
  if (!metalParticleGrain(grid, noise, style) ||
      !metalParticleGrain(grid, replay, style) || noise != replay) return false;
  for (std::size_t y = 0; y < grid.height; ++y) {
    for (std::size_t x = 0; x < grid.width; ++x) {
      const float u = (x + .5f) / grid.width, v = (grid.height - y - .5f) / grid.height;
      const float expected = PrintGrain::PlateGrain(grid, u, v).particle(style);
      const float actual = noise[y * grid.width + x];
      if (!std::isfinite(actual) || std::abs(actual - expected) * 127 > 1) return false;
    }
  }
  return true;
}

bool checkScatterOrigins() {
  const Sampler layer(7, 1080), grid(7, 367);
  std::vector<uint8_t> src(layer.width * layer.height * 4), noise(grid.width * grid.height * 4);
  auto band = noise, footage = noise;
  // At this scanline the two texture origins resolve a subtexel tie differently.
  std::fill_n(src.begin() + 619 * 7 * 4, 7 * 4, 255);
  if (!metalConvergenceScatter(grid, noise, layer, src, band, {}, 1.f) ||
      !metalConvergenceScatter(grid, noise, layer, src, footage, {}, 1.f, ScatterInput::Footage))
    return false;
  for (std::size_t i = 0; i < band.size(); ++i) {
    const bool lit = i / (4 * grid.width) == 210;
    if (band[i] != (lit ? 243 : 0) || footage[i] != (lit ? 244 : 0)) return false;
  }
  return true;
}

bool checkScatter(const Sampler& grid) {
  const Sampler layer(19, 11);
  std::vector<std::uint8_t> src(4 * layer.width * layer.height), noise(4 * grid.width * grid.height);
  std::vector<std::uint8_t> out(noise.size());
  for (std::size_t i = 0; i < src.size(); ++i) src[i] = (i * 31 + 80) % 256;
  for (std::size_t i = 0; i < noise.size(); ++i) noise[i] = (i * 19 + 23) % 256;
  constexpr std::array shift{.17f, -.11f, .07f, -.18f};
  if (metalConvergenceScatter(grid, noise, layer, src, out, shift, 0) ||
      metalConvergenceScatter(grid, {}, layer, src, out, shift, 1) ||
      metalConvergenceScatter(grid, noise, layer, {}, out, shift, 1) ||
      metalConvergenceScatter(grid, noise, layer, src, {}, shift, 1)) return false;
  if (!metalConvergenceScatter(grid, noise, layer, src, out, shift, 1.2f)) return false;
  for (std::size_t y = 0; y < grid.height; ++y) {
    for (std::size_t x = 0; x < grid.width; ++x) {
      const auto i = 4 * (y * grid.width + x);
      const float u = .5f + ((x + .5f) / grid.width - .5f - (1 - noise[i] * 2.f / 255) * shift[0] -
                             shift[2]) / 1.2f;
      const float v = .5f + ((y + .5f) / grid.height - .5f + (1 - noise[i + 1] * 2.f / 255) * shift[1] +
                             shift[3]) / 1.2f;
      const auto expected = (u < 0 || u > 1 || v < 0 || v > 1)
                                ? Color{} : sequence::toBytes(sequence::sample(layer, src, u, v));
      for (int c = 0; c < 4; ++c)
        if (std::abs(out[i + c] - expected[c]) > 1) return false;
    }
  }
  return true;
}

bool checkFlow(const Sampler& grid) {
  const Sampler map(5, 5);
  std::vector<std::uint8_t> flow(map.width * map.height * 4), src(grid.width * grid.height * 4);
  std::vector<std::uint8_t> out(src.size());
  for (std::size_t i = 0; i < src.size(); ++i) src[i] = (i * 43 + i / 4) % 256;
  for (std::size_t i = 0; i < flow.size() / 4; ++i) {
    flow[i * 4] = 60 * (i % map.width);
    flow[i * 4 + 1] = 60 * (i / map.width);
  }
  if (metalConvergenceFlow(grid, src, map, {}, out, .5f) ||
      metalConvergenceFlow(grid, {}, map, flow, out, .5f) ||
      metalConvergenceFlow(grid, src, map, flow, {}, .5f) ||
      metalConvergenceFlow(grid, src, map, flow, out, NAN)) return false;
  if (!metalConvergenceFlow(grid, src, map, flow, out, 0) || src != out) return false;

  const float extent = std::max(grid.width, grid.height);
  constexpr float warp = .75f;
  if (!metalConvergenceFlow(grid, src, map, flow, out, warp)) return false;
  for (std::size_t y = 0; y < grid.height; ++y) {
    for (std::size_t x = 0; x < grid.width; ++x) {
      const float u = (x + .5f) / grid.width, v = (y + .5f) / grid.height;
      auto d = sequence::sample(map, flow, .5f + (u - .5f) * grid.width / extent,
                                .5f + (v - .5f) * grid.height / extent);
      auto expected = sequence::sample(grid, src, mirror(u + (d[0] / 255 - .5f) * warp * 3),
                                       mirror(v - (d[1] / 255 - .5f) * warp * 3));
      for (int c = 0; c < 4; ++c) {
        const auto actual = out[(y * grid.width + x) * 4 + c];
        if (std::abs(actual - sequence::toByte(expected[c] / 255)) > 1) return false;
      }
    }
  }
  return true;
}

bool checkDisplacement(const Sampler& grid) {
  using Offset = std::array<float, 2>;
  bool secondaryLattice = false, retainsPrecision = false;
  std::vector<Offset> field(grid.width * grid.height), next(field.size()), replay(field.size());
  if (metalConvergenceOffsets(grid, std::span(field).first(field.size() - 1), 0)) return false;
  for (float seed : {0.f, 16.667f, 75.f}) {
    if (!metalConvergenceOffsets(grid, field, seed) ||
        !metalConvergenceOffsets(grid, next, seed + 2) ||
        !metalConvergenceOffsets(grid, replay, seed) || field != replay) return false;
    for (std::size_t y = 0; y < grid.height; ++y) {
      for (std::size_t x = 0; x < grid.width; ++x) {
        const std::size_t i = y * grid.width + x;
        secondaryLattice |= field[i][1] != next[i][0];
        const float u = (x + .5f) / grid.width, v = (grid.height - y - .5f) / grid.height;
        const auto expected = PrintGrain::PlateGrain(grid, u, v).displacement(seed);
        for (int k = 0; k < 2; ++k) {
          const float bytes = field[i][k] * 255;
          // A byte-scaled cache changes half-byte ties in the subsequent blend.
          retainsPrecision |= field[i][k] != bytes / 255;
          if (!std::isfinite(bytes) || std::abs(bytes - expected[k]) > .5f) return false;
        }
      }
    }
  }
  return grid.width == 1 || (secondaryLattice && retainsPrecision);
}

bool checkRadialPhase() {
  const Sampler size{256, 144};
  std::vector<uint8_t> source(4 * size.width * size.height), output(source.size());
  for (std::size_t y = 0; y < size.height; ++y) {
    for (std::size_t x = 228; x < size.width; ++x) {
      const auto index = 4 * (y * size.width + x);
      source[index] = 255;
      source[index + 3] = y < size.height / 2 ? 0 : 255;
    }
  }
  const MotionBlur radial{.zoomAmount = .25f};
  if (!radial.metal(size, source, output)) return false;
  // At this sample the two interpolation origins straddle the jitter wrap.
  const auto edge = 4 * (72 * size.width + 240);
  if (std::abs(output[edge] - 120) > 1 || std::abs(output[edge + 3] - 117) > 1) return false;
  if (!radial.metal(size, source, output, MotionBlur::RadialTarget::Canvas)) return false;
  return std::abs(output[edge] - 113) <= 1 && std::abs(output[edge + 3] - 110) <= 1;
}

int main() {
  if (!MTLCreateSystemDefaultDevice()) return 77;
  if (@available(macOS 10.15, *)) {
    if ([MTLCreateSystemDefaultDevice() supportsFamily:MTLGPUFamilyApple1]) {
      if (!checkRadialPhase()) return 80;
      if (!checkPlateOrigin()) return 51;
      if (!checkScatterOrigins()) return 52;
    }
  }
  const Sampler size{65, 37};
  std::vector<uint8_t> source(4 * size.width * size.height), output(source.size());
  for (std::size_t i = 0; i < source.size(); ++i) source[i] = (17 * i + 29) % 251;
  PanShutter::Trajectory poses;
  poses.fill({.5f, .5f, 1});
  if (!PanShutter::metal(size, source, output, poses, 8, 8, true)) return 1;
  if (output != source) return 2;
  poses.fill({1.5f, .5f, 1});
  if (!PanShutter::metal(size, source, output, poses, 64, 64, true)) return 3;
  for (std::size_t y = 0; y < size.height; ++y) {
    for (std::size_t x = 0; x < size.width; ++x) {
      const auto row = y * size.width;
      if (readColor(output, 4 * (row + x)) != readColor(source, 4 * (row + size.width - 1 - x)))
        return 4;
    }
  }
  for (unsigned i = 0; i < poses.size(); ++i) poses[i] = {.5f + .02f * i, .5f, 1};
  if (!PanShutter::metal(size, source, output, poses, 64, 64, true)) return 5;
  if (output == source) return 6;
  std::vector<uint8_t> repeated(source.size());
  if (!PanShutter::metal(size, source, repeated, poses, 64, 64, true) || repeated != output) return 7;
  for (unsigned i = 0; i < poses.size(); ++i) poses[i] = {.5f + .0125f * i, .5f, 1};
  if (!PanShutter::metal(size, source, output, poses, 64, 35.949f, false)) return 60;
  if (!PanShutter::metal(size, source, repeated, poses, 55, 55, false) || output != repeated)
    return 61;
  if (!PanShutter::metal(size, source, output, poses, 24, 12, true)) return 62;
  if (!PanShutter::metal(size, source, repeated, poses, 20, 20, true) || output != repeated)
    return 63;
  if (!PanShutter::metal(size, source, repeated, poses, 20, 20, false) || output == repeated)
    return 64;
  if (!metalCenteredZoom(size, source, output, 0, .5f) || output != source) return 8;

  const float pivot = 1 - 8.5f / size.height;
  const auto center = 4 * (8 * size.width + size.width / 2);
  if (!metalCenteredZoom(size, source, output, .9f, pivot) || output == source) return 9;
  if (readColor(output, center) != readColor(source, center)) return 10;
  if (!metalCenteredZoom(size, source, repeated, .9f, pivot) || repeated != output) return 11;
  if (!metalPaperGrain(size, source, output, {0, 512, .09f, .66f}) || output != source) return 13;
  if (!metalPaperGrain(size, source, output, {.9f, 512, .09f, .66f}) || output == source) return 14;
  for (std::size_t i = 3; i < source.size(); i += 4)
    if (source[i] != output[i]) return 15;
  PrintGrain::draw(size, source, repeated, .2f);
  if (!metalPaperGrain(size, source, repeated, {.9f, 512, .09f, .66f}) || output != repeated)
    return 16;
  constexpr float power = 2 / .21f;
  if (metalParticleGrain(size, {}, power)) return 37;
  std::vector<float> highPower(size.width * size.height, -1.f);
  if (metalParticleGrain(size, highPower, 24.f) || highPower.front() != -1.f) return 50;
  if (!metalParticleGrain(size, highPower, 20.f)) return 51;
  for (const Sampler grid : {Sampler{65, 37}, Sampler{37, 65}, Sampler{1, 1}}) {
    if (!checkDisplacement(grid)) return 46;
    if (!checkFlow(grid)) return 49;
    if (!checkScatter(grid)) return 50;
    if (!checkProjectedRed(grid)) return 47;
    if (!checkParticle(grid, power)) return 35;
    if (!checkParticle(grid, ParticleGrain{.21f})) return 36;
    if (!checkParticle(grid, ParticleGrain{.28f, -.2f, .5f})) return 48;
  }
  std::array<StretchShutter::Pose, 6> stretch;
  stretch.fill({{.5f, .5f}, {1, 1}});
  if (!StretchShutter::metal(size, source, output, stretch, 2, 64) || output != source) return 17;
  stretch.back().inverse.v = .4f;
  if (!StretchShutter::metal(size, source, output, stretch, 2, 64) || output == source) return 18;
  if (!StretchShutter::metal(size, source, repeated, stretch, 2, 64) || output != repeated) return 19;
  if (!metalFadingZoom(size, source, output, .66f, -8) || output == source) return 20;
  if (!metalFadingZoom(size, source, repeated, .66f, -8) || output != repeated) return 21;
  if (!metalFullGaussian(size, source, output, 9, 8.5f) || output == source) return 22;
  std::vector<uint8_t> scratch(source.size());
  for (int radius : {0, 1, 22, 64}) {
    gammaBlurAxis(size, source, scratch, radius, false, false);
    gammaBlurAxis(size, scratch, repeated, radius, false, true);
    if (!metalGammaBlur(size, source, output, radius)) return 26;
    for (std::size_t i = 0; i < output.size(); ++i) {
      if (std::abs(output[i] - repeated[i]) > 1 || output[i] > output[i | 3]) return 27;
    }
  }
  if (!metalMovingZoom(size, source, output, {.25f, .75f}, 0) || output != source) return 34;
  if (!metalRingPrism(size, source, output, 1, 1) || output != source) return 35;
  if (!metalMovingZoom(size, source, output, {.25f, .75f}, .5f) || output == source) return 36;
  if (!metalMovingZoom(size, source, repeated, {.25f, .75f}, .5f) || repeated != output) return 37;
  if (!metalRingPrism(size, source, output, 1.6f, .8f) || output == source) return 38;
  if (!metalRingPrism(size, source, repeated, 1.6f, .8f) || repeated != output) return 39;

  // The red band includes the one-third sample for these two interval counts.
  const Sampler edge{61, 17};
  std::vector<uint8_t> step(4 * edge.width * edge.height), filtered(step.size());
  for (const auto& [scale, cut, red] : {std::tuple{1.43f, 51u, 37}, std::tuple{1.87f, 48u, 32}}) {
    for (std::size_t i = 0; i < step.size(); i += 4) {
      step[i] = i / 4 % edge.width >= cut ? 255 : 0;
      step[i + 3] = 255;
    }
    if (!metalRingPrism(edge, step, filtered, scale, 1)) return 40;
    if (std::abs(filtered[4 * (8 * edge.width + 56)] - red) > 1) return 41;
  }

  SplitSlide::Trajectory taps;
  taps.fill({1, 0});
  if (!SplitSlide::metal(size, source, output, 1, 0, taps)) return 28;
  for (std::size_t i = 0; i < output.size(); ++i) {
    const float expected = std::min(255.f, std::nearbyint(source[i] * taps.size() / SplitSlide::count));
    if (std::abs(output[i] - expected) > 1) return 29;
  }
  if (!SplitSlide::metal(size, source, output, 1, .25f, taps)) return 30;
  for (std::size_t i = 0; i < 9 * size.width * 4; ++i)
    if (output[i] != 0) return 31;
  for (unsigned i = 0; i < taps.size(); ++i) taps[i] = {1 + .003f * i, -.01f * i};
  if (!SplitSlide::metal(size, source, repeated, 1.5f, -.35f, taps) || repeated == output) return 32;
  if (!SplitSlide::metal(size, source, output, 1.5f, -.35f, taps) || repeated != output) return 33;

  std::fill(source.begin(), source.end(), 0);
  source[center + 3] = 255;
  if (!metalFullGaussian(size, source, output, 3, 3) ||
      output[center + 3] == 0 || output[center + 3] == 255 ||
      output[center + 7] == 0 || output[center + 7] != output[center + 3 + size.width * 4] ||
      output[center + 3 + 4 * 4] != 0 || output[center] != 0) return 23;
  std::fill(source.begin(), source.end(), 93);
  if (!metalFullGaussian(size, source, output, 75, 64) || output != source) return 24;
  if (!metalFadingZoom(size, source, output, .66f, -8) || output != source) return 25;
  if (!metalCenteredZoom(size, source, output, 1.25f, -1) || output != source) return 12;
}
"""


class PanMetalTests(unittest.TestCase):
    def test_identity_reflection_and_repeatability(self):
        run_metal_probe(PROBE, implementation="ae-motion-metal.mm", feature="AE_MOTION")
