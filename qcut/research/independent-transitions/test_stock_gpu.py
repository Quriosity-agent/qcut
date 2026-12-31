"""Exercise the actual stock shaders and force a failed GPU pass over a dirty surface."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent

PROBE = r"""
#include "axis-motion.hpp"
#include "geometry.hpp"
#include "move-left.hpp"
#include "motion-trail.hpp"
#include "page-turn.hpp"
#include <cassert>
#include <cstdio>
#include <random>

using namespace qcut::transitions;
using Frame = std::vector<std::uint8_t>;

#ifdef FAIL_GPU
static int motionRequests = 0;
bool dirtyPass(Output out) {
  ++motionRequests;
  std::fill(out.begin(), out.end(), 17);
  return false;
}
bool qcut::transitions::renderVerticalMetal(const Sampler&, Pixels, Pixels, Output out, float, int) {
  return dirtyPass(out);
}
bool qcut::transitions::renderSweepMetal(const Sampler&, Pixels, Output out, float, int, int) {
  return dirtyPass(out);
}
bool qcut::transitions::metalPushRows(std::span<float> rows, std::size_t) {
  std::fill(rows.begin(), rows.end(), -1.f);
  return false;
}
bool qcut::transitions::renderTrailMetal(const Sampler&, Pixels, Output out, float, int, int) {
  return dirtyPass(out);
}
static int pageRequests = 0;
bool qcut::transitions::metalPageTurn(const Sampler&, Pixels, Pixels, Output out, float, float) {
  ++pageRequests;
  std::fill(out.begin(), out.end(), 17);
  return false;
}
static int requests = 0;
bool qcut::transitions::renderRadialMetal(const Sampler&, Pixels, Pixels, Output out, float) {
  ++requests;
  std::fill(out.begin(), out.end(), 17);
  return false;
}
static int slideRequests = 0;
bool qcut::transitions::renderMoveRightMetal(const Sampler&, Pixels, Pixels, Output out, float) {
  ++slideRequests;
  std::fill(out.begin(), out.end(), 17);
  return false;
}
bool qcut::transitions::renderMoveLeftMetal(const Sampler&, Pixels, Pixels, Output out, float) {
  ++slideRequests;
  std::fill(out.begin(), out.end(), 17);
  return false;
}
bool qcut::transitions::renderStageMetal(const Sampler&, Pixels, Pixels, Output out, float) {
  std::fill(out.begin(), out.end(), 17);
  return false;
}
bool qcut::transitions::renderIrisMetal(const Sampler&, Pixels, Pixels, Output out, float) {
  std::fill(out.begin(), out.end(), 17);
  return false;
}
bool qcut::transitions::metalTextureRows(std::span<float> values, std::size_t) {
  std::fill(values.begin(), values.end(), -1.f);
  return false;
}
#elif defined(QCUT_METAL_RADIAL)
#include "ae-metal.hpp"
// The real shaders, but a horizontal push can be declined over a dirty surface.
#define renderMoveRightMetal rightPass
#define renderMoveLeftMetal leftPass
#include "radial-metal.mm"
#undef renderMoveRightMetal
#undef renderMoveLeftMetal
static bool declined = false;
bool decline(Output out) {
  if (declined) std::fill(out.begin(), out.end(), 17);
  return declined;
}
bool qcut::transitions::renderMoveRightMetal(const Sampler& grid, Pixels a, Pixels b, Output out,
                                             float t) {
  return !decline(out) && rightPass(grid, a, b, out, t);
}
bool qcut::transitions::renderMoveLeftMetal(const Sampler& grid, Pixels a, Pixels b, Output out,
                                            float t) {
  return !decline(out) && leftPass(grid, a, b, out, t);
}
#endif

#ifdef REFUSE_PUSH
// The real motion shaders, but single vertical pushes can be refused over a dirty surface.
#define renderVerticalMetal verticalPass
#include "motion-sweep-metal.mm"
#undef renderVerticalMetal
static bool refused = false;
bool qcut::transitions::renderVerticalMetal(const Sampler& grid, Pixels a, Pixels b, Output out,
                                            float t, int dy) {
  if (!refused) return verticalPass(grid, a, b, out, t, dy);
  std::fill(out.begin(), out.end(), 17);
  return false;
}

// Flat images differ only by the rows that the seam gives away. Interpolation rounds a row center
// on the seam to either side, depending on the size; these sizes cover both.
void refusedPushes() {
  for (const auto& [w, h] : {std::pair{1, 1}, {1, 3}, {5, 5}, {64, 96}, {90, 160}, {96, 64},
                             {128, 96}, {160, 160}, {320, 160}, {640, 480}, {852, 480}}) {
    Frame a(w * h * 4, 255), b(a), metal(a), out(a);
    for (int i = 0; i < w * h; ++i) {
      a[4 * i] = 10;
      b[4 * i] = 190;
    }
    for (const bool up : {true, false}) {
      AxisMotion push(w, h, up ? "move-up" : "move-down");
      const auto check = [&](double t) {
        refused = false;
        push.render(a, b, metal, t);
        refused = true;
        push.render(a, b, out, t);
        assert(out == metal);
      };
      for (int k = 1; k < 8; ++k) check(k / 8.);
      for (int y = 0; 2 * y < h; y += std::max(1, h / 16)) {
        const double t = std::pow((y + .5) / (16. * h), .2);
        for (const double center : {t, 1 - t})
          for (const int tick : {-1, 0, 1}) check(center + tick * 1e-6);
      }
      check(.5);
      if (h == 1) assert(out[0] == (up ? 10 : 190));
      std::fwrite(out.data(), 1, 4, stdout);
    }
  }
}
#endif

void motionBacking() {
  constexpr int w = 47, h = 29;
  Frame a(w * h * 4), b(a), out(a);
  for (int i = 0; i < w * h; ++i) {
    storeColor(a, 4 * i, {10, 12, 30, 128});
    storeColor(b, 4 * i, {40, 20, 15, 64});
  }
  const auto verify = [&](auto& effect, bool keepAlpha) {
    effect.render(a, b, out, 0);
    assert(out == a);
    effect.render(a, b, out, 1);
    assert(out == b);
    for (double t : {.25, .75, .25}) {
      effect.render(a, b, out, t);
      auto color = t < .5 ? Color{35, 28, 54, 232} : Color{78, 45, 52, 220};
      if (!keepAlpha) color[3] = 255;
      assert(readColor(out, 4 * (w * h / 2)) == color);
      std::fwrite(out.data(), 1, out.size(), stdout);
    }
  };
  for (const std::string_view id : {"move-up", "move-down", "sweep-left", "sweep-right",
                                    "sweep-up", "sweep-down"}) {
    AxisMotion effect(w, h, id);
    verify(effect, id.starts_with("move-") || id == "sweep-right");
  }
  for (const auto id : {"sweep-up-left", "sweep-up-right", "sweep-down-left",
                        "sweep-down-right", "spin-ccw", "spin-cw", "zoom-forward"}) {
    MotionTrail trail(w, h, id);
    verify(trail, false);
  }
#ifdef FAIL_GPU
  assert(motionRequests == 39);
#endif
}

void motionEdges() {
  constexpr int w = 256, h = 144;
  Frame a(w * h * 4, 255), b(a), out(a);
  for (int y = 0; y < h; ++y) {
    for (int x = 0; x < w; ++x) {
      a[(y * w + x) * 4] = 0;
      b[(y * w + x) * 4] = y * 255 / (h - 1);
    }
  }
  MotionTrail effect(w, h, "sweep-up-left");
  effect.render(a, b, out, .5);
  // The trail crosses the second mirror seam in the lower-left plate coordinates.
  assert(std::abs(int(out.front()) - 140) <= 1);
  assert(std::abs(int(out[out.size() - 4]) - 25) <= 1);
  std::fwrite(out.data(), 1, out.size(), stdout);
#if defined(QCUT_METAL_MOTION_SWEEP) && !defined(FAIL_GPU)
  const Sampler grid(w, h);
  Frame direct(out.size());
  assert(renderTrailMetal(grid, b, direct, .5f * 1.01f, 1, 1));
  assert(out == direct);
  AxisMotion(w, h, "sweep-right").render(a, b, out, .75);
  assert(renderSweepMetal(grid, b, direct, .75f, -1, 0));
  assert(out == direct);
  // A texel center touches the cut at the top of the incoming image.
  constexpr int sw = 90, sh = 160;
  a.assign(sw * sh * 4, 255);
  b.assign(a.size(), 0);
  for (std::size_t i = 3; i < b.size(); i += 4) b[i] = 255;
  out.resize(a.size());
  direct.resize(a.size());
  AxisMotion(sw, sh, "move-up").render(a, b, out, .75);
  assert(renderVerticalMetal(Sampler(sw, sh), a, b, direct, .75f, 1));
  assert(out == direct);
  assert(out[4 * (sw + 41)] == 255);
  assert(out[4 * (2 * sw + 41)] == 0);
#endif
}

void slides() {
  for (const auto& [w, h] : {std::pair{480, 270}, {480, 31}, {352, 31}}) {
    Frame a(w * h * 4, 255), b(a), out(a);
    for (int i = 0; i < w * h; ++i) {
      a[i * 4] = 10;
      b[i * 4] = 190;
      a[i * 4 + 1] = b[i * 4 + 1] = (i % w) & 255;
    }
    MoveLeft left(w, h);
    AxisMotion right(w, h, "move-right");
    left.render(a, b, out, .25);
    const auto x = 4 * (w - w / 64 - 1);
    assert(out[x] == 10);
#if defined(QCUT_METAL_SINE) && !defined(FAIL_GPU)
    assert(out[x + 1] == (w == 352 ? 95 : 0));
#endif
    std::fwrite(out.data(), 1, out.size(), stdout);
    right.render(a, b, out, .25);
    const auto edge = 4 * (w / 64);
#if defined(QCUT_METAL_SINE) && !defined(FAIL_GPU)
    // The same horizontal cut has opposite ownership on two viewport heights.
    assert(out[edge] == (h == 270 ? 190 : 10));
    assert(out[edge + 1] == (h == 270 ? 223 : 0));
#else
    assert(out[edge] == 10);
#endif
    std::fwrite(out.data(), 1, out.size(), stdout);
  }
}

void horizontalSampling() {
#ifdef FAIL_GPU
  const int before = slideRequests;
#endif
  constexpr int w = 1080, h = 36;
  Frame a(w * h * 4, 255), b(a), out(a.size());
  for (int i = 0; i < w * h; ++i) {
    a[i * 4] = b[i * 4] = 255 * (i % 2);
    b[i * 4 + 1] = 0;
  }
  AxisMotion slide(w, h, "move-right");
  slide.render(a, b, out, .4);
#if defined(QCUT_METAL_RADIAL) && !defined(FAIL_GPU)
  Frame direct(out.size());
  assert(renderMoveRightMetal(Sampler(w, h), a, b, direct, .4f));
  assert(direct == out);
  assert(out[4 * 176] == 255 && out[4 * 176 + 1] == 0 && out[4 * 177 + 1] == 255);
  assert(out[4 * 294] == 242 && out[4 * 295] == 13);
#endif
  std::fwrite(out.data(), 1, out.size(), stdout);
  MoveLeft reverse(w, h);
  const auto replay = out;
  slide.render(a, b, out, .9);
  slide.render(a, b, out, .4);
  assert(out == replay);

  reverse.render(a, b, out, .4);
#if defined(QCUT_METAL_RADIAL) && !defined(FAIL_GPU)
  assert(renderMoveLeftMetal(Sampler(w, h), a, b, direct, .4f));
  assert(direct == out);
#endif
  std::fwrite(out.data(), 1, out.size(), stdout);

  Frame x{10, 12, 30, 128, 10, 12, 30, 128}, y{40, 20, 15, 64, 40, 20, 15, 64};
  Frame pair(x.size());
  AxisMotion transparent(2, 1, "move-right");
  transparent.render(x, y, pair, .5);
  assert(pair == Frame({78, 45, 52, 255, 35, 28, 54, 255}));
  transparent.render(x, y, pair, 0);
  assert(pair == x);
  transparent.render(x, y, pair, 1);
  assert(pair == y);
  MoveLeft left(2, 1);
  left.render(x, y, pair, .5);
  assert(pair == Frame({35, 28, 54, 255, 78, 45, 52, 255}));
  left.render(x, y, pair, 0);
  assert(pair == x);
  left.render(x, y, pair, 1);
  assert(pair == y);
#ifdef FAIL_GPU
  assert(slideRequests == before + 6);
#endif
}

// Measured in the native lab, 256x144 and 24 frames: alpha 255 at every interior pixel, and the
// midpoint colors of the first two pairs. The colors of the other two are calculated.
void nativePushes() {
  constexpr int w = 256, h = 144;
  struct Pair {
    float alphaA, alphaB;
    Color a, b;
  };
  for (const auto& pair : {Pair{128, 64, {35, 28, 54, 255}, {78, 45, 52, 255}},
                           Pair{64, 128, {46, 34, 61, 255}, {64, 35, 35, 255}},
                           Pair{128, 128, {33, 26, 48, 255}, {63, 34, 33, 255}},
                           Pair{255, 255, {10, 12, 30, 255}, {40, 20, 15, 255}}}) {
    Frame a(w * h * 4), b(a), out(a);
    for (int i = 0; i < w * h; ++i) {
      storeColor(a, 4 * i, {10, 12, 30, pair.alphaA});
      storeColor(b, 4 * i, {40, 20, 15, pair.alphaB});
    }
    const auto check = [&](auto push, const Color& left, const Color& right) {
      for (int k = 1; k < 24; ++k) {
        push.render(a, b, out, k / 24.);
        for (int i = 0; i < w * h; ++i) {
          const auto color = readColor(out, 4 * i);
          assert(color[3] == 255);
          assert(color == left || color == right);
          if (k == 12) assert(color == (i % w < w / 2 ? left : right));
        }
      }
    };
    check(MoveLeft(w, h), pair.a, pair.b);
    check(AxisMotion(w, h, "move-right"), pair.b, pair.a);
  }
}

int over(int front, int back, int alpha) {
  return std::min(255L, front + std::lround(back * (255 - alpha) / 255.));
}

// Calculates a push without the product code. A drawn over itself and then B leave a backing, and
// each pixel samples one input drawn over it. Rows of one color and the seam column are exact.
// Elsewhere a filter may round by less than one, so a declined frame is at most one off Metal's.
void checkPush(const Frame& a, const Frame& b, const Frame& out, int w, double t, bool left) {
  const double eased = std::pow(2 * std::min(t, 1 - t), 5) / 2;
  const float moved = t < .5 ? eased : 1 - eased;
  // The rounding of a pixel center decides which image keeps a seam that runs through it.
  std::vector<float> centers(w);
  textureRows(centers, out.size() / 4 / w);
  for (std::size_t i = 0; i < out.size(); ++i) {
    if (i % 4 == 3) {
      assert(out[i] == 255);
      continue;
    }
    const std::size_t x = i / 4 % w;
    const float u = centers[x] + (left ? moved : -moved);
    const bool incoming = left ? u > 1 : u < 0;
    const double column = std::clamp((u - std::floor(u)) * double(w) - .5, 0., w - 1.);
    const auto texel = [&](std::size_t at) -> double {
      const auto k = i - 4 * x + 4 * at;
      const int alphaA = a[k | 3], alphaB = b[k | 3];
      const int backing = over(b[k], over(a[k], a[k], alphaA), alphaB);
      return incoming ? over(b[k], backing, alphaB) : over(a[k], backing, alphaA);
    };
    const double first = std::floor(column);
    const double expected = std::lerp(texel(first), texel(std::ceil(column)), column - first);
    assert(std::abs(out[i] - expected) < 1);
  }
}

// All 65536 pairs of alphas: A's counts the rows, B's the frames. The seam halves the middle column.
void alphaPairs() {
  constexpr int w = 3, h = 256;
  Frame a(w * h * 4), b(a), out(a);
  MoveLeft left(w, h);
  AxisMotion right(w, h, "move-right");
  for (int alpha = 0; alpha < 256; ++alpha) {
    for (int i = 0; i < w * h; ++i) {
      const int y = i / w;
      storeColor(a, 4 * i, {float((y * 37 + alpha) % 256), float(255 - y), 30, float(y)});
      storeColor(b, 4 * i, {float((y + alpha * 43) % 256), 20, float(alpha), float(alpha)});
    }
    left.render(a, b, out, .5);
    checkPush(a, b, out, w, .5, true);
    right.render(a, b, out, .5);
    checkPush(a, b, out, w, .5, false);
  }
}

// Noise in every channel, on widths whose seam runs through a pixel center at .5 or .25. A frame may
// depend neither on the one before it nor on what the buffer held.
void pushSeeks() {
  constexpr int h = 36;
  for (const int w : {1, 3, 31, 47, 257, 352}) {
    for (const bool opaque : {true, false}) {
      std::mt19937 noise(w);
      Frame a(w * h * 4), b(a), out(a), fresh(a);
      for (auto* image : {&a, &b}) {
        for (std::size_t i = 0; i < image->size(); ++i) {
          const int value = noise() % 256, extremes[] = {0, 1, 254, 255, value};
          (*image)[i] = i % 4 < 3 ? value : opaque ? 255 : extremes[noise() % 5];
        }
      }
      const auto seek = [&](auto make, bool left) {
        auto push = make();
        for (const double t : {.9, .5, .5, .25, 0., .25, 1., .5, .1}) {
          push.render(a, b, out, t);
          std::fill(fresh.begin(), fresh.end(), 17);
          make().render(a, b, fresh, t);
          assert(out == fresh);
          if (t == 0 || t == 1) assert(out == (t == 0 ? a : b));
          else checkPush(a, b, out, w, t, left);
          std::fwrite(out.data(), 1, out.size(), stdout);
        }
      };
      seek([&] { return MoveLeft(w, h); }, true);
      seek([&] { return AxisMotion(w, h, "move-right"); }, false);
    }
  }
}

// At these times a double puts the seam of move-left exactly on a column center. The native clock
// counts whole microseconds, and there the seam lies just left of that center, so B owns the column.
// Worked out with exact fractions. The Metal build puts the same question to the real pass.
void seamColumns() {
  struct Seam {
    int width, column;
    double time;
  };
  for (const auto& [w, column, t] : {Seam{33, 6, .58499255591617705},
                                     Seam{221, 114, .49632650742935408},
                                     Seam{355, 168, .5051765033301101}}) {
    Frame a(w * 4, 255), b(a), out(a);
    for (int x = 0; x < w; ++x) b[4 * x] = 0;
    MoveLeft(w, 1).render(a, b, out, t);
    for (int x = 0; x < w; ++x) assert(out[4 * x] == (x < column ? 255 : 0));
  }
}

void horizontalPushes() {
  nativePushes();
  alphaPairs();
  pushSeeks();
  seamColumns();
}

void irisEdge(int w, int h, double progress, int x, int y) {
  Frame a(w * h * 4, 47), b(a.size(), 221), out(a.size());
  Geometry iris(w, h, "circle-mask-in");
  iris.render(a, b, out, progress);
  assert(out.front() == 221 && out[4 * ((h / 2) * w + w / 2)] == 47);
#if defined(QCUT_METAL_RADIAL) && !defined(FAIL_GPU)
  for (int c = 0; c < 4; ++c) assert(out[4 * (y * w + x) + c] == 47);
#else
  (void)x; (void)y;
#endif
  std::fwrite(out.data(), 1, out.size(), stdout);
}

void stageEdges() {
  constexpr int w = 354, h = 198;
  Frame a(w * h * 4), b(a), out(a);
  for (int i = 0; i < w * h; ++i) {
    storeColor(a, 4 * i, {10, 20, 30, 128});
    storeColor(b, 4 * i, {40, 80, 100, 255});
  }
  Geometry stage(w, h, "stage-open");
  stage.render(a, b, out, 0);
  assert(out == a);
  stage.render(a, b, out, 1);
  assert(out == b);
  stage.render(a, b, out, .5);
  assert(readColor(out, 0) == Color({30, 60, 80, 255}));
  const auto middle = out;
  for (int k : {12, 15, 27}) {
    stage.render(a, b, out, k / 30.);
#if defined(QCUT_METAL_RADIAL) && !defined(FAIL_GPU)
    // One row switches between black, the incoming screen and its reflection.
    if (k == 12) assert(readColor(out, 4 * (145 * w + 106)) == Color({0, 0, 0, 255}));
    if (k == 15) assert(readColor(out, 4 * (148 * w + 89)) == readColor(b, 0));
    if (k == 27) assert(readColor(out, 4 * (181 * w + 30)) == readColor(b, 0));
#endif
    std::fwrite(out.data(), 1, out.size(), stdout);
  }
  stage.render(a, b, out, .5);
  assert(out == middle);
}

void pageBacking() {
  Frame a{10, 12, 30, 128}, b{40, 20, 15, 64}, out(4);
  PageTurn page(1, 1);
  page.render(a, b, out, 0);
  assert(out == a);
  page.render(a, b, out, 1);
  assert(out == b);
#ifdef FAIL_GPU
  assert(!pageRequests);
#endif
  page.render(a, b, out, .01);
  assert(out == Frame({35, 28, 54, 232}));
  const auto replay = out;
  page.render(a, b, out, .99);
  assert(out == Frame({78, 45, 52, 255}));
  page.render(a, b, out, .01);
  assert(out == replay);
#ifdef FAIL_GPU
  assert(pageRequests == 3);
#endif
  std::fwrite(out.data(), 1, out.size(), stdout);
}

void pageRim() {
  constexpr int w = 1920, h = 1080;
  Frame a(w * h * 4, 255), b(a), out(a);
  PageTurn page(w, h);
  page.render(a, b, out, 1. / 12.);
#if defined(QCUT_METAL_SINE) && !defined(FAIL_GPU)
  // One UV rounding step beyond the curl exposes the opaque second page.
  const auto i = 4 * (1075 * w + 1718);
  for (int c = 0; c < 4; ++c) assert(out[i + c] == 0);
#endif
  std::fwrite(out.data(), 1, out.size(), stdout);
}

int main() {
#if defined(QCUT_METAL_RADIAL) && !defined(FAIL_GPU)
  if (!ae::supportsSharedTextures(MTLCreateSystemDefaultDevice())) return 77;
#endif
#ifdef REFUSE_PUSH
  refusedPushes();
  return 0;
#endif
  motionBacking();
  motionEdges();
  slides();
  horizontalSampling();
  horizontalPushes();
#if defined(QCUT_METAL_RADIAL) && !defined(FAIL_GPU)
  // A declined frame has to meet the same expectations as the Metal frames around it.
  declined = true;
  horizontalPushes();
  declined = false;
#endif
  stageEdges();
  pageBacking();
  pageRim();
  irisEdge(1920, 1080, 17. / 24, 1034, 227);
  irisEdge(720, 1280, 1. / 24, 670, 8);
  irisEdge(640, 480, 11. / 24, 311, 23);
  irisEdge(640, 360, 7. / 30, 81, 329);
  constexpr int w = 320, h = 180;
  Frame a(w * h * 4, 255), b(a), out(a);
  for (int k : {0, 1}) {
    auto& frame = k ? b : a;
    for (int y = 0; y < h; ++y) {
      for (int x = 0; x < w; ++x) {
        const auto i = 4 * (y * w + x);
        frame[i] = (x * 37 + y * 11 + k * 43) % 256;
        frame[i + 1] = (x * 3 + y * 19 + 127 * k) % 256;
        frame[i + 2] = 255 * ((x / 3 + y / 5 + k) % 2);
      }
    }
  }
  Geometry effect(w, h, "radial-zoom");
  effect.render(a, b, out, 0);
  assert(out == a);
  effect.render(a, b, out, 1);
  assert(out == b);
  Geometry(w, h, "horizontal-curtain").render(a, b, out, .5);
#ifdef FAIL_GPU
  assert(requests == 0);
#endif
  auto inspect = [&](int frame, int x, int y, Color expected) {
    effect.render(a, b, out, frame / 24.);
#if defined(QCUT_METAL_RADIAL) && !defined(FAIL_GPU)
    Frame direct(out.size());
    assert(renderRadialMetal(Sampler(w, h), a, b, direct, timeProgress(frame / 24.)));
    assert(direct == out);
    const auto pixel = readColor(out, 4 * (y * w + x));
    for (int c = 0; c < 4; ++c) assert(std::abs(pixel[c] - expected[c]) <= 1);
#else
    (void)x; (void)y; (void)expected;
#endif
    std::fwrite(out.data(), 1, out.size(), stdout);
  };
  inspect(8, 313, 30, {132, 82, 116, 255});
  const auto replay = out;
  inspect(14, 12, 13, {119, 133, 127, 255});
  inspect(12, 8, 13, {113, 125, 128, 255});
  inspect(8, 313, 30, {132, 82, 116, 255});
  assert(replay == out);
#ifdef FAIL_GPU
  assert(requests == 4);
#endif
}
"""


class StockShaderTests(unittest.TestCase):
    def probe(self, *, metal=False, fail=False, refuse=False):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as work:
            binary = Path(work) / "edge"
            args = [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror", "-I", ROOT]
            if metal or fail:
                args.extend(["-DQCUT_METAL_SINE", "-DQCUT_METAL_RADIAL", "-DQCUT_METAL_PAGE",
                             "-DQCUT_METAL_MOTION_SWEEP"])
            if fail:
                args.append("-DFAIL_GPU")
            if metal:
                args.extend(["-fobjc-arc", "-framework", "Foundation", "-framework", "Metal",
                             ROOT / "noise-sine.mm", ROOT / "page-turn-metal.mm"])
                args.append("-DREFUSE_PUSH" if refuse else ROOT / "motion-sweep-metal.mm")
            args.extend(["-x", "objective-c++" if metal else "c++", "-", "-o", binary])
            subprocess.run(args, input=PROBE, text=True, check=True, timeout=90)
            run = subprocess.run([binary], stdout=subprocess.PIPE, timeout=30)
            if metal and run.returncode == 77:
                self.skipTest("Metal device unavailable")
            run.check_returncode()
            self.assertGreater(len(run.stdout), 0)
            return run.stdout

    def test_failed_gpu_matches_cpu_on_all_frames(self):
        self.assertEqual(self.probe(fail=True), self.probe())

    @unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
    def test_native_seams_page_iris_radial_phase_and_seek(self):
        self.probe(metal=True)

    @unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
    def test_refused_vertical_push_keeps_the_metal_seam(self):
        self.probe(metal=True, refuse=True)


if __name__ == "__main__":
    unittest.main()
