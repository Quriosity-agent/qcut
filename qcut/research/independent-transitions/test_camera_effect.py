"""Self-contained camera scene probes using synthetic RGBA frames."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "camera-effect.hpp"
#include "camera-poly-boxes.hpp"
#include <cassert>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

void check(std::string_view id, Color quarter, Color middle, Color late,
           double tolerance = .08) {
  constexpr unsigned pixels = 320 * 180;
  Frame a(4 * pixels), b(a.size()), output(a.size());
  for (std::size_t i = 0; i < a.size(); i += 4) {
    storeColor(a, i, {180, 20, 0, 255});
    storeColor(b, i, {0, 20, 200, 255});
  }
  assert(CameraEffect::supports(id));
  CameraEffect effect(320, 180, id);
  auto verify = [&](double p, Color expected) {
    effect.render(a, b, output, p);
    for (unsigned k = 0; k < 4; ++k) {
      unsigned sum = 0;
      for (std::size_t j = k; j < output.size(); j += 4) sum += output[j];
      assert(std::abs(double(sum) / pixels - expected[k]) < tolerance);
    }
  };
  verify(.5, middle);
  const auto first = output;
  verify(.75, late);
  verify(.25, quarter);
  // An edge-on photo has zero coverage irrespective of the source alpha.
  const double alphaPose = id == "camera-photo-flip" ? .25 : .5;
  effect.render(a, b, output, alphaPose);
  const auto opaque = output;
  for (std::size_t i = 3; i < a.size(); i += 4) {
    a[i] = 42;
    b[i] = 70;
  }
  effect.render(a, b, output, alphaPose);
  assert(opaque != output);
  effect.render(a, b, output, 0);
  assert(output == a);
  effect.render(a, b, output, 1);
  assert(output == b);
  for (std::size_t i = 3; i < a.size(); i += 4) a[i] = b[i] = 255;
  effect.render(a, b, output, .5);
  assert(first == output);
}

void tunnelCoordinates() {
  constexpr int side = 256;
  Frame ramp(4 * side * side), black(ramp.size()), out(ramp.size());
  for (int y = 0; y < side; ++y)
    for (int x = 0; x < side; ++x) {
      const auto offset = 4 * (side * y + x);
      storeColor(ramp, offset, {float(x), float(y), 255, 255});
      black[offset + 3] = 255;
    }
  CameraEffect effect(side, side, "camera-tunnel");
  effect.render(ramp, black, out, .4);
  const int sample[] = {116, 119, 123, 126, 129, 132, 135, 139};
  for (int i = 0; i < 8; ++i)
    assert(std::abs(out[4 * (124 * side + 36 * i)] - sample[i]) <= 1);
}

void prismHighlights() {
  const Sampler size(9, 9);
  Frame frame(4 * 9 * 9, 210), scratch(frame.size());
  for (std::size_t i = 3; i < frame.size(); i += 4) frame[i] = 255;
  camera::prismGlow(size, frame, scratch, .72f);
  // At this exposure the entire flat plate clears the extraction threshold.
  for (std::size_t i = 0; i < frame.size(); i += 4) {
    assert(scratch[i] == 210);
    assert(frame[i] > 210 && frame[i + 3] == 255);
  }
}

void plateTransforms() {
  const auto initial = camera::polyBoxes(0);
  assert(initial[0].amount == 0 && initial[0].clip[3][3] == 10);
  assert(initial[1].amount == 1 && initial[1].clip[3][3] == 20);
  // The side meshes are unit transforms. Scaling the thin axis before projection
  // can make the wrong side win a depth comparison.
  assert(std::abs(initial[2].clip[0][3] - 1) < .00001f);
  assert(std::abs(initial[5].clip[1][3] + 1) < .00001f);
  const auto plates = camera::polyBoxes(1250);
  constexpr float depths[] = {26.55434f, 37.16771f, 8.53328f, 45.98401f, 28.04589f, 29.01112f};
  for (std::size_t i = 0; i < plates.size(); ++i)
    assert(std::abs(plates[i].clip[3][3] - depths[i]) < .00005f);
  assert(std::abs(plates[0].amount - .55709344f) < .000001f);
  const auto last = camera::polyBoxes(2000);
  assert(last[0].amount == 1 && std::abs(last[0].clip[3][3] - 10) < .00001f);
}

void cubeEdges() {
  constexpr int w = 192, h = 108;
  Frame white(4 * w * h, 255), out(white.size());
  CameraEffect tunnel(w, h, "camera-tunnel");
  for (int frame : {20, 21, 22, 23}) {
    tunnel.render(white, white, out, frame / 48.);
    assert(out == white);
  }

  CameraEffect saw(w, h, "camera-saw-glitch");
  // A white plate isolates face coverage from the animated source UVs.
  for (auto [frame, alpha, peak] : {std::array{8, 253, 254}, {18, 233, 244}, {22, 230, 241}}) {
    saw.render(white, white, out, frame / 48.);
    int minAlpha = 255, maxLight = 0;
    for (std::size_t i = 0; i < out.size(); i += 4) {
      minAlpha = std::min(minAlpha, int(out[i + 3]));
      maxLight = std::max(maxLight, int(out[i]));
    }
    assert(std::abs(minAlpha - alpha) <= 1);
    assert(std::abs(maxLight - peak) <= 1);
  }
}

void fractionalCameraSamples() {
  constexpr int w = 192, h = 108;
  Frame a(w * h * 4), b(a.size()), out(a.size());
  for (int y = 0; y < h; ++y) {
    for (int x = 0; x < w; ++x) {
      const float red = 16 + x * 219 / (w - 1), green = 12 + y * 224 / (h - 1);
      const float blue = 28 + (x / 13 + y / 11) % 2 * 40 + (x * 41 + y * 79) % 31;
      const int offset = 4 * (y * w + x);
      storeColor(a, offset, {red, green, blue, 255});
      storeColor(b, offset, {252 - green, red, blue + 126, 255});
    }
  }

  // Native channel sums on the moving plates catch rounding before the mix and lens taps.
  auto checkSums = [&](std::string_view id, int index, std::array<int, 3> expected, int tolerance,
                       std::uint32_t seed = camera::ScatterStream::defaultSeed) {
    CameraEffect effect(w, h, id, 48, seed);
    effect.render(a, b, out, index / 48.);
    for (std::size_t c = 0; c < expected.size(); ++c) {
      int sum = 0;
      for (std::size_t i = c; i < out.size(); i += 4) sum += out[i];
      assert(std::abs(sum - expected[c]) <= tolerance);
    }
  };
  checkSums("camera-panel-slice", 22, {450188, 563884, 398633}, 60);
  checkSums("camera-poly-cube", 37, {1500155, 1492548, 2144831}, 160);
  checkSums("camera-film-drop", 16, {2926682, 2424704, 1956768}, 100);
  checkSums("camera-photo-flip", 4, {1787722, 1724224, 1246914}, 50);
  checkSums("camera-blocks", 30, {1775142, 1778060, 2569487}, 100);
  checkSums("camera-spring", 40, {2174764, 2130796, 2624960}, 8);
  checkSums("camera-crane", 26, {479726, 441869, 657518}, 100);
  checkSums("camera-screen-spin", 8, {2528552, 2507162, 1323688}, 50);
  checkSums("camera-screen-spin", 11, {2329921, 2298105, 1366854}, 50, 0);
  checkSums("camera-screen-spin", 13, {1957335, 1900969, 1418979}, 50, 2026);
  checkSums("camera-orbit", 1, {2591795, 2561087, 1307618}, 8);
  // Both plates are visible here. Rounding each picture to a whole byte before the material
  // mixes them moves at least one of these sums by more than a thousand.
  checkSums("camera-pivot", 36, {2024114, 1971922, 2800878}, 200);
  checkSums("camera-blinds", 31, {2626893, 2592220, 3865434}, 200);
  checkSums("camera-fly", 13, {1900341, 2117128, 1203318}, 200);
  checkSums("camera-steps", 21, {2876893, 2237466, 2224217}, 200);
  // The displacement noise leaves a larger remainder without the GPU's sine.
  checkSums("camera-ripple", 24, {3511193, 3264586, 3992921}, 500);
}

void rippleNoise() {
  // The displacement shader takes c - a and d - b before the hash loses its integer part.
  // Only the lower corners of a cell are rounded, by up to 1/512, and neighbours agree.
  float jump = 0;
  for (int j = 0; j < 21; ++j)
    for (int i = 0; i < 21; ++i) {
      const float right = std::nextafter(i + 1.f, 0.f), bottom = std::nextafter(j + 1.f, 0.f);
      assert(camera::displacementNoise(i, j) == camera::latticeNoise(i, j));
      assert(std::abs(camera::displacementNoise(right, bottom) -
                      camera::displacementNoise(i + 1, bottom)) < 1e-6f);
      jump = std::max(jump, std::abs(camera::displacementNoise(i, bottom) -
                                     camera::latticeNoise(i, j + 1)));
    }
  assert(jump > 1.f / 1024 && jump < 1.01f / 512);
}

void tileMask() {
  using namespace qcut::transitions::depth;
  Scene scene({0, 0, 10}, Composite::Replace, 0);
  const Frame a{200, 0, 0, 240}, b{20, 150, 80, 100};
  for (int i = 0; i < 63; ++i) scene.add(a, {0, 0, -1}, X * 5, Y * 5);
  scene.add(b, {0, 0, 1}, X * 5, Y * 5);
  Frame buffer, result(4);
  scene.draw(Sampler(1, 1), result, buffer, false);
  assert(result == b);
  try {
    scene.add(a, {}, X, Y);
    assert(false);
  } catch (const std::length_error&) {}
}

void craneReturnEdge() {
  constexpr unsigned width = 360, height = 640;
  Frame white(4 * width * height, 255), result(white.size());
  CameraEffect effect(width, height, "camera-crane");
  effect.render(white, white, result, 45.0 / 48);
  for (unsigned x : {20, 180, 330}) {
    const auto alpha = [&](unsigned y) { return result[4 * (y * width + x) + 3]; };
    assert(alpha(20) == 0 && alpha(21) == 229 && alpha(22) == 255);
  }
}

void verifyDepth() {
  constexpr int size = 1024;
  Frame ramp(4 * size * size), black(ramp.size()), out(ramp.size());
  for (int y = 0; y < size; ++y)
    for (int x = 0; x < size; ++x) {
      const auto p = (y * size + x) * 4;
      ramp[p] = std::nearbyint(x * 255.f / (size - 1));
      ramp[p + 1] = std::nearbyint(y * 255.f / (size - 1));
      ramp[p + 2] = ramp[p + 3] = black[p + 3] = 255;
    }
  CameraEffect effect(size, size, "camera-spring");
  effect.render(ramp, black, out, .18);
  // At this grazing angle the thin side and front round to the same depth.
  const auto edge = 4 * (290 * size + 290);
  assert(out[edge] == 0 && out[edge + 1] == 56 && out[edge + 2] == 255);

  // UV ramp, frame 3 of a 101-frame native orbit probe. The first row
  // follows the pending wipe. The touching faces below it share a depth bin.
  for (std::size_t i = 0; i < ramp.size(); i += 4) {
    ramp[i] = black[i] = (i / 4 % size) / 4;
    ramp[i + 1] = black[i + 1] = (i / 4 / size) / 4;
    ramp[i + 2] = 0;
    black[i + 2] = 255;
  }
  CameraEffect orbit(size, size, "camera-orbit");
  orbit.render(ramp, black, out, .03);
  assert((readColor(out, 694 * 4) == Color{173, 0, 255, 255}));
  assert((readColor(out, 4 * (102 * size + 614)) == Color{153, 25, 0, 255}));

  // Native UV probe. The adjacent columns exchange depth order during the orbit.
  for (int y = 0; y < size; ++y) {
    for (int x = 0; x < size; ++x) {
      const auto i = 4 * (y * size + x);
      ramp[i + 2] = ((10 * x / size + 10 * y / size) % 2) * 255;
    }
  }
  orbit.render(ramp, ramp, out, .65);
  assert((readColor(out, 4 * (265 * size + 290)) == Color{51, 44, 255, 255}));
  assert((readColor(out, 4 * (801 * size + 301)) == Color{52, 218, 0, 255}));
  orbit.render(ramp, ramp, out, .74);
  assert((readColor(out, 4 * (250 * size + 519)) == Color{126, 51, 0, 255}));

  Frame patch(512 * 512 * 4, 255), result(patch.size());
  CameraEffect fly(512, 512, "camera-fly");
  fly.render(patch, patch, result, .17);
  assert(result[4 * (261 * 512 + 256) + 3] == 0);
  assert(result[4 * (261 * 512 + 257) + 3] == 255);
}

void coplanarDepth() {
  using namespace qcut::transitions::depth;
  const Frame red{255, 0, 0, 255}, blue{0, 0, 255, 255};
  auto resolve = [&](DepthTest test, float z) {
    Scene scene({0, 0, 10}, Composite::Replace, 0, false, 2, test);
    scene.add(red, {}, X * 5, Y * 5);
    scene.add(blue, {0, 0, z}, X * 5, Y * 5);
    Frame buffer, out(4);
    scene.draw(Sampler(1, 1), out, buffer, true);
    return out;
  };
  assert(resolve(DepthTest::Less, 0) == red);
  assert(resolve(DepthTest::LessEqual, 0) == blue);
  assert(resolve(DepthTest::LessEqual, -.01f) == red);
  assert(resolve(DepthTest::LessEqual, .01f) == blue);
}

void shuttersRasterDepth() {
  // Two sides meet within one step of depth here, and the GPU's rounding picks the one that
  // shows: at frame 34 of 48 the rear of box 8, not the front of box 5, in a whole column, and
  // at frame 30 the lid of box 9, not its front, in one pixel. Red is the box, green the lid.
  constexpr int size = camera::Scene::extent;
  const Frame photo(4, 255);
  auto draw = [&](int frame) {
    Frame square;
    camera::shutters(photo, std::round(frame / 48. * 1e6) * .002)
        .drawSquare(square, true, [](const depth::Face& side, float, float) {
          return Color{std::round(side.offset * 10), side.inverseDepth.y != 0 ? 255.f : 0, 0, 255};
        });
    return square;
  };
  const auto column = draw(34), lid = draw(30);
  for (int y = 0; y < size; ++y) assert(column[4 * (y * size + 571)] == 8);
  assert((readColor(lid, 4 * (3 * size + 975)) == Color{9, 255, 0, 255}));
}

void sharedEdge() {
  using namespace qcut::transitions::depth;
  const Frame red{255, 0, 0, 255}, blue{0, 0, 255, 255};
  auto draw = [&](int reverse) {
    Scene scene({0, 0, 10}, Composite::Replace, 0);
    const auto axis = X.roll(pi * .25f);
    for (int i : {-1, 1}) {
      const int sign = i * reverse;
      scene.add(sign < 0 ? red : blue, axis * (sign * 5), axis * 5, Y.roll(pi * .25f) * 10);
    }
    Frame buffer, out(4);
    scene.draw(Sampler(1, 1), out, buffer, true);
    for (std::size_t i = 3; i < buffer.size(); i += 4) assert(buffer[i] == 255);
    return buffer;
  };
  assert(draw(1) == draw(-1));
}

// A corner of a plate as seen from z = 10: window position in 1/256 pixel steps, and depth.
struct Corner {
  static constexpr double half = 128 * camera::Scene::extent;
  static inline const double focal = half / std::tan(53.1 * std::numbers::pi / 360);
  double x, y, depth;
  camera::Vec world() const {
    const double scale = depth / focal;
    return {float((x - half) * scale), float((half - y) * scale), float(10 - depth)};
  }
};

// Pixels drawn on a clear square, and how many of them the material marked red.
std::array<int, 2> tally(const Frame& square) {
  std::array<int, 2> count{};
  for (std::size_t i = 0; i < square.size(); i += 4) {
    count[0] += square[i + 3] != 0;
    count[1] += square[i] != 0;
  }
  return count;
}

// Draws a plate and leads the picture coordinates of each pixel back to the window, the way
// a GPU interpolates them: between corners rounded to whole steps, in two triangles that meet
// on the diagonal from the top right to the bottom left. Counts the pixels drawn, and those
// that arrive at their own center.
std::array<int, 2> retrace(Corner tl, Corner tr, Corner bl, bool snapped = true) {
  using namespace qcut::transitions::depth;
  const double depth = tr.depth + bl.depth - tl.depth;
  auto fourth = [&](double Corner::*k) {
    auto offset = [&](const Corner& c) { return (c.*k - Corner::half) * c.depth; };
    return Corner::half + (offset(tr) + offset(bl) - offset(tl)) / depth;
  };
  const Corner corners[] = {tl, tr, {fourth(&Corner::x), fourth(&Corner::y), depth}, bl};
  const auto p = tl.world(), q = tr.world(), r = bl.world();
  const Frame photo(4);
  Scene scene({0, 0, 10}, Composite::Replace, 0);
  if (snapped) scene.useSnappedFilteredMix();
  scene.add(photo, (q + r) * .5f, (q - p) * .5f, (p - r) * .5f, 1, 0, 1, true);
  Frame square;
  scene.drawSquare(square, true, [&](const Face&, double u, double v) {
    const double share[] = {std::max(0., 1 - u - v), std::min(u, 1 - v), std::max(0., u + v - 1),
                            std::min(v, 1 - u)};
    double x = 0, y = 0, sum = 0;
    for (int i = 0; i < 4; ++i) {
      const double k = share[i] * corners[i].depth;
      x += k * std::round(corners[i].x), y += k * std::round(corners[i].y), sum += k;
    }
    auto centered = [&](double s) { return std::abs(std::remainder(s / sum - 128, 256)) < .2; };
    return Color{centered(x) && centered(y) ? 255.f : 0.f, 0, 0, 255};
  });
  return tally(square);
}

void snappedCoordinates() {
  // Plates turned about either axis. The near and the far edge lie .4 of a step past the
  // grid, so on the exact ray, as without the opt-in, every pixel misses its center by .4.
  const Corner turned[][3] = {
      {{20011.4, 47072, 8}, {230023.4, 83072, 14}, {20011.4, 215072, 8}},
      {{47072, 20011.4, 8}, {215072, 20011.4, 8}, {83072, 230023.4, 14}},
  };
  for (const auto& [tl, tr, bl] : turned) {
    const auto [drawn, centered] = retrace(tl, tr, bl);
    assert(drawn > 300000 && centered == drawn);
    assert((retrace(tl, tr, bl, false) == std::array{drawn, 0}));
  }
  // A rolled square. Its corners round so that the middles of the two diagonals end up half
  // a step apart, which tells them from each other.
  const auto [drawn, centered] =
      retrace({90000.3, 30000.3, 8}, {190000.7, 90000.9, 8}, {29999.7, 130000.7, 8});
  assert(drawn > 200000 && centered == drawn);
}

void degenerateQuads() {
  using namespace qcut::transitions::depth;
  // Squares seen nearly edge-on, along a row of pixel centers. Rounding pushes the far corner
  // across the line between the left and the right one, so only the near triangle keeps its
  // winding. It alone must supply the coordinates, whichever half of the picture it shows.
  constexpr double middle = Corner::half, row = middle + 128;
  const double reach = 6.5 / 8 * Corner::focal;
  const Corner left{middle - reach, row + .6, 8}, right{middle + reach, row + 1.6, 8};
  for (const Corner& tip : {Corner{middle, row - 1.8, 1.5}, Corner{middle, row + 1.4, 14.5}}) {
    for (bool mirrored : {false, true}) {
      const auto [drawn, centered] = retrace(tip, mirrored ? left : right, mirrored ? right : left);
      assert(drawn > 500 && centered == drawn);
    }
  }

  // A plate that rounds to a single point covers nothing, not its whole tile.
  const Frame photo(4);
  Scene point({0, 0, 10}, Composite::Replace, 0);
  point.add(photo, {0, 0, -990}, X * 1e-4f, Y * 1e-4f);
  Frame square;
  point.drawSquare(square, true, [](const Face&, float, float) { return Color{255, 0, 0, 255}; });
  assert((tally(square) == std::array{0, 0}));
}

void mixedBlending() {
  using namespace qcut::transitions::depth;
  for (bool multi : {false, true}) {
    Scene scene({0, 0, 10}, Composite::Replace, 0, multi);
    const Frame backing{100, 30, 80, 32}, card{150, 0, 0, 128};
    scene.add(backing, {0, 0, -1}, X * 6, Y * 6);
    scene.setBlend(Composite::Straight);
    scene.add(card, {}, X * 5, Y * 5);
    Frame buffer, out(4);
    scene.draw(Sampler(1, 1), out, buffer, false);
    assert((out == Frame{125, 15, 40, 80}));
  }
}

void cameraBoundaries() {
  Frame white(192 * 108 * 4, 255), out(white.size());
  CameraEffect blocks(192, 108, "camera-blocks");
  const auto edge = 4 * (192 + 180) + 3;
  blocks.render(white, white, out, .36);
  assert(out[edge] == 0);
  blocks.render(white, white, out, .37);
  assert(out[edge] == 255);

  CameraEffect flip(64, 64, "camera-photo-flip");
  Frame square(64 * 64 * 4, 255), card(square.size());
  auto center = [&](double progress) {
    flip.render(square, square, card, progress);
    return card[4 * (32 * 64 + 32)];
  };
  assert(center(.4975) == 255 && center(.498) == 0);
  assert(center(.502) == 0 && center(.5025) == 255);

  CameraEffect page(192, 108, "camera-page-glint");
  const auto side = 4 * (192 * 32) + 3;
  // The reference timeline computes 0.14 * 1500 just past the 210 ms hold.
  page.render(white, white, out, .14);
  assert(out[side] == 43);
  page.render(white, white, out, .139999);
  assert(out[side] == 255);
}

int main() {
  cameraBoundaries();
  mixedBlending();
  verifyDepth();
  craneReturnEdge();
  coplanarDepth();
  shuttersRasterDepth();
  sharedEdge();
  snappedCoordinates();
  degenerateQuads();
  assert(camera::phaseAt(210, 200, 400) == 0);
  assert(camera::phaseAt(211, 200, 400) == 11. / 400);
  assert(camera::ranked(210, 200, 400, 25) == 3. / 400);
  // Mean RGBA from the 41-frame native solid-color probe, sampled at frames 10, 20 and 30.
  check("camera-collapse", {12.778f, 1.587f, 1.667f, 20.238f},
        {7.947f, 2.408f, 14.931f, 20.469f}, {.222f, 4.441f, 44.183f, 56.617f});
  check("camera-blocks", {71.173f, 14.075f, 61.667f, 179.454f},
        {30.43f, 12.448f, 90.672f, 158.717f}, {24.969f, 18.441f, 157.2f, 235.122f});
  assert(camera::blockFocus(1110) == 20);
  assert(camera::blockFocus(1111) == 19);
  assert(camera::blockFocus(1205) == 20.33f);
  assert(camera::blockFocus(1240) == 19.96f);
  assert(camera::blockFocus(1270) == 20);
  check("camera-blue-flame", {180, 20.08f, .182f, 255}, {60.679f, 88.621f, 197.806f, 255},
        {0, 20, 200, 255});
  check("camera-photo-flip", {90.471f, 34.881f, 27.933f, 255}, {0, 0, 0, 255},
        {27.933f, 34.881f, 97.42f, 255});
  check("camera-film-drop", {79, 66, 52, 255}, {50.662f, 49.5f, 105.089f, 255},
        {0, 20, 200, 255});
  check("camera-page-glint", {14.924f, 1.736f, .744f, 22.084f},
        {4.65f, 2.698f, 15.737f, 25.279f}, {15.703f, 3.932f, 15.744f, 40.936f});
  check("camera-ripple", {200, 22, 0, 255}, {31, 23, 192, 255}, {0, 21, 208, 255});
  check("dissolving-cubes", {127.024f, 14.245f, .336f, 255},
        {29.596f, 9.753f, 63.39f, 255}, {.307f, 19.222f, 191.642f, 255});
  check("camera-shutters", {162.75f, 19.34f, 12.432f, 255},
        {107.564f, 19.294f, 73.528f, 255}, {5.281f, 14.9f, 143.107f, 255});
  check("camera-blinds", {114.09f, 14.819f, 21.487f, 255},
        {45, 20, 150, 255}, {0, 20, 200, 255});
  check("camera-crane", {62.271f, 6.919f, 0, 88.217f},
        {1.834f, 3.057f, 28.578f, 38.97f}, {0, 4.11f, 41.09f, 52.388f});
  check("camera-steps", {176.941f, 19.966f, 3.057f, 254.565f},
        {71.657f, 19.533f, 116.468f, 249.997f}, {0, 19.568f, 195.676f, 249.49f});
  check("camera-orbit", {72.954f, 8.106f, 0.004f, 103.356f},
        {17.647f, 4.018f, 20.57f, 51.227f}, {0, 10.468f, 104.677f, 133.463f});
  check("camera-fly", {130.78f, 16.043f, 15.071f, 204.544f},
        {45.66f, 11.532f, 64.57f, 147.032f}, {2.087f, 15.614f, 153.836f, 199.077f});
  check("camera-roll", {77.494f, 8.616f, 0.751f, 255},
        {0.03f, 4.211f, 42.25f, 255}, {0, 9.034f, 90.34f, 255});
  check("camera-pivot", {115.845f, 14.214f, 12.793f, 181.232f},
        {43.302f, 9.623f, 48.113f, 122.689f}, {13.047f, 15.342f, 139.65f, 195.66f});
  check("camera-voxel", {169.972f, 18.886f, 0, 255},
        {57.2f, 13.374f, 70.196f, 255}, {0, 18.386f, 183.86f, 255});
  check("camera-spring", {57.269f, 13.535f, 71.719f, 255},
        {45.406f, 12.821f, 77.757f, 255}, {44.148f, 13.184f, 82.79f, 255});
  check("camera-slices", {175, 20, 5.556f, 255},
        {90, 20, 100, 255}, {5, 20, 194.444f, 255});
  tunnelCoordinates();
  cubeEdges();
  plateTransforms();
  prismHighlights();
  fractionalCameraSamples();
  rippleNoise();
  check("camera-saw-glitch", {162.195f, 19.119f, 9, 251.19f},
        {62.411f, 16.284f, 93.45f, 242.413f}, {2, 19.115f, 187.101f, 251.183f}, .45);
  check("camera-tunnel", {180, 20, 0, 255}, {180, 20, 0, 255}, {0, 20, 200, 255});
  check("camera-panel-slice", {57.612f, 6.412f, 0, 255},
        {14.309f, 3.116f, 16.138f, 255}, {0, 6.422f, 65.565f, 255});
  check("camera-rebuild", {26.422f, 3.478f, 6.821f, 255},
        {8.653f, 3.979f, 32.901f, 255}, {0, 3.424f, 34.246f, 255});
  // Compare grain-bearing passes by channel means. Repeated seeks must still match bytes.
  check("camera-flash-fall", {195.264f, 35.328f, 15.328f, 255},
        {97.882f, 27.717f, 107.496f, 255}, {0, 20, 200, 255}, .35);
  check("camera-glass-flip", {132.842f, 31.829f, 44.608f, 181.988f},
        {127.252f, 48.449f, 138.467f, 255}, {41.66f, 31.823f, 145.8f, 181.988f}, .35);
  // The reference probe and these scenes share an initial layout seed.
  check("camera-tile-rise", {165.246f, 19.949f, 15.933f, 255},
        {94.682f, 19.644f, 91.256f, 255}, {18.15f, 19.486f, 174.702f, 255});
  check("camera-screen-spin", {129.546f, 16.502f, 21.079f, 255},
        {53.039f, 12.641f, 67.474f, 255}, {17.393f, 16.924f, 149.917f, 255});
  check("camera-space-collage", {25.0055f, 3.2481f, 4.7102f, 255},
        {6.5783f, 2.9155f, 22.1242f, 255}, {0, 2.9747f, 29.7462f, 255});
  check("camera-poly-cube", {37.147f, 5.011f, 10.187f, 64.052f},
        {8.771f, 3.786f, 29.282f, 52.415f}, {4.502f, 8.188f, 78.504f, 106.921f}, .5);
  tileMask();
  assert(!CameraEffect::supports("camera-test"));
  try {
    CameraEffect invalid(8, 8, "camera-test");
    assert(false);
  } catch (const std::invalid_argument&) {}
}
"""


class CameraTransitionTests(unittest.TestCase):
    def test_camera_coverage_depth_and_random_access(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "camera-probe"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
