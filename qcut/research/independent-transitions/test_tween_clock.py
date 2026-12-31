"""Exercise tween offsets and seekable callback draws without a graphics device."""

import unittest

from cpp_probe import run_cpp_probe


class TweenClockTests(unittest.TestCase):
    def test_samples_are_indexed_by_track_not_render_order(self):
        run_cpp_probe(r"""
#include "camera-effect.hpp"
#include "projected-tween.hpp"
#include <cassert>
#include <sstream>
#include <iomanip>

using namespace qcut::transitions;
using camera::TweenClock;
using projected::Backdrop;
using projected::Material;
using projected::sampleStage;

void projection() {
  constexpr Material ring{"ring-pulse", "", Backdrop::Black};
  constexpr Material pan{"stagger-pan", "", Backdrop::Black};
  assert(projected::trackCount(ring.id) == 7 && projected::trackCount(pan.id) == 6);
  assert(projected::trackCount("other") == 0);
  const auto regular = sampleStage(ring, .125, {});
  const auto delayed = TweenClock::parse("5:1", 7);
  const auto replay = sampleStage(ring, .125, delayed);
  assert(regular.scale == replay.scale && regular.gain == replay.gain);
  assert(regular.phase == replay.phase && replay.clock == 249.f);
  assert(regular.clock == 249.994f);
  const auto late = TweenClock::parse("3:75", 7);
  const auto first = sampleStage(ring, 1. / 48, late);
  assert(first.useAspect == 0 && first.clock == 0 && first.gain == 1);
  const auto second = sampleStage(ring, 2. / 48, late);
  assert(second.useAspect && second.clock > 8 && second.clock < 9);
  const auto other = sampleStage(pan, .125, delayed);
  assert(other.clock == .249f && other.phase < .0001f);
  assert(other.scale > 0 && other.gain > 0);
  try {
    TweenClock::parse("6:1", projected::trackCount(pan.id));
    assert(false);
  } catch (const std::invalid_argument&) {}
}

void screenSpin() {
  const auto slow = TweenClock::parse("0:4,2:6", 3);
  const auto steady = camera::spinCamera(1250);
  const auto shifted = camera::spinCamera(1250, slow);
  assert(shifted.t < steady.t && shifted.eye.x < steady.eye.x);
  camera::ScreenSpinTrack sequential(48), seek(48);
  for (int i = 1; i < 48; ++i) {
    const double p = i / 48.;
    const auto transform = sequential.at(p, slow).project({}, {}).clip;
    if (i % 5) continue;
    assert(seek.at(p, slow).project({}, {}).clip == transform);
    seek.at(.0625, slow);
    assert(seek.at(p, slow).project({}, {}).clip == transform);
  }
  const auto offset = TweenClock::parse("2:6", 3);
  const auto first = [&](double ms, const TweenClock& clock) {
    float x = 0;
    camera::spinPanels(ms, 43, [&](auto point, auto, auto, int, int, bool) {
      if (!x) x = point.x;
    }, clock);
    return x;
  };
  assert(first(625, {}) == first(625, offset));
  assert(first(1875, {}) != first(1875, offset));
}

void seek() {
  const auto stalled = TweenClock::parse("2:6", 5);
  camera::GrainTrack grain;
  grain.prepare(48, stalled);
  assert(grain.countThrough(1) == 1 && grain.countThrough(9) == 9);
  assert(grain.countThrough(10) == 11 && grain.countThrough(47) == 85);
  grain.prepare(48, TweenClock::parse("0:4"));
  assert(grain.countThrough(5) == 0 && grain.countThrough(6) == 1);
  grain.prepare(48, {});
  assert(grain.countThrough(47) == 94);

  using Frame = std::vector<std::uint8_t>;
  constexpr int w = 64, h = 36;
  Frame a(w * h * 4, 80), b(a.size(), 32), out(a.size()), expected(a.size());
  for (std::size_t i = 3; i < a.size(); i += 4) a[i] = b[i] = 255;
  camera::ScatterStream draws(43);
  std::ostringstream bits;
  bits << std::hex << std::setfill('0');
  for (int i = 0; i < 85; ++i)
    bits << std::setw(16) << std::bit_cast<std::uint64_t>(draws.next());
  const auto replay = camera::ScatterStream::replay(bits.str());
  const auto id = "camera-flash-fall";
  CameraEffect seeded(w, h, id, 48, 43, stalled);
  CameraEffect recorded(w, h, id, 48, replay, stalled);
  for (const int i : {1, 8, 9, 10, 16, 31, 47, 48, 0, 10, 9, 1}) {
    recorded.render(a, b, out, i / 48.);
    seeded.render(a, b, expected, i / 48.);
    assert(out == expected);
    if (i == 0) assert(out == a);
    if (i == 48) assert(out == b);
  }
  try {
    CameraEffect invalid(w, h, id, 48, replay);
    assert(false);
  } catch (const std::invalid_argument&) {}
}

int main() {
  projection();
  screenSpin();
  seek();
}
""")
