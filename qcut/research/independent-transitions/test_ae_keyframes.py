"""AE interpolation and transition timing checks without a private runtime."""

import os
from pathlib import Path
import random
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-layers.hpp"
#include "ae-split-easing.hpp"
#include "band-slide-animation.hpp"
#include "circle-split-animation.hpp"
#include "smoke-animation.hpp"
#include <iomanip>
#include <iostream>
#include <string>
#include <string_view>

using namespace qcut::ae;

template<class F>
bool rejects(F action) {
  try {
    action();
    return false;
  } catch (const std::invalid_argument&) {
    return true;
  }
}

int main(int argc, char** argv) {
  if (argc < 2) return 1;
  std::cout << std::setprecision(17);
  const std::string_view mode(argv[1]);
  constexpr Easing diagonal{0, 0, 1, 1};
  const Segment<1> hold{0, 1, {2}, {5}, diagonal, true};
  if (mode == "invalid") {
    std::cout << rejects([] { Track<1> empty({}); }) << ' '
              << rejects([&] { Track<1> t{{0, 0, {0}, {1}, diagonal}}; }) << ' '
              << rejects([&] { Track<1> t{{2, 1, {0}, {1}, diagonal}}; }) << ' '
              << rejects([&] { Track<1> t{{0, INFINITY, {0}, {1}, diagonal}}; }) << ' '
              << rejects([&] { Track<1> t{hold, {.9, 2, {0}, {1}, diagonal}}; }) << ' '
              << rejects([&] { Track<1>{hold}.at(NAN); }) << '\n';
  } else if (mode == "intervals") {
    const Track<1> track{hold, {1, 2, {7}, {8}, diagonal, true},
                        {3, 4, {9}, {11}, diagonal, true}};
    for (double t : {-1., 0., .9999, 1., 1.9, 2., 2.99, 3., 4., 5.}) {
      const auto value = track.at(t);
      if (value) std::cout << value->front() << ' ';
      else std::cout << "gap ";
    }
  } else if (mode == "split-easing") {
    using qcut::transitions::ae::restoreSplitEasing;
    // The whole curve has controls -8 and 9. Its extrema are at .2 and .8.
    std::array<Segment<1>, 3> split{{
      {0, .2, {0}, {-2.2}, {1./3, 8./11, 2./3, 1}},
      {.2, .8, {-2.2}, {3.2}, {1./3, 0, 2./3, 1}},
      {.8, 1, {3.2}, {1}, {1./3, 0, 2./3, 3./11}},
    }};
    const auto restored = restoreSplitEasing(split);
    if (!restored || restored->segments().size() != 1) return 1;
    const Easing original{1./3, -8, 2./3, 9};
    for (double t : {.91, .01, .3, .8, .63, .2, .91})
      std::cout << restored->at(t).value()[0] - original.sample(t) << ' ';
    // Sharing extrema alone is insufficient to prove a common cubic.
    split[1].easing.x1 += .001;
    if (restoreSplitEasing(split)) return 2;
    split[1].easing.x1 -= .001;
    const auto invalid = [&](auto modify) {
      auto copy = split;
      modify(copy[1]);
      return restoreSplitEasing(copy).has_value();
    };
    if (invalid([](auto& key) { key.hold = true; }) ||
        invalid([](auto& key) { key.additive = true; }) ||
        invalid([](auto& key) { key.axes.emplace(); }) ||
        invalid([](auto& key) { key.path.emplace(key.from, key.from, key.to, key.to); }) ||
        invalid([](auto& key) { key.easing.y1 = .2; key.easing.y2 = .8; }) ||
        invalid([](auto& key) { key.easing.x1 = 0; key.easing.x2 = 1; }) ||
        invalid([](auto& key) { key.start += .01; key.end -= .01; }) ||
        invalid([](auto& key) { key.from = key.to = {0}; })) return 3;
  } else if (mode == "curves") {
    const Track<3> axes{{
      .start = 0, .end = 1, .from = {0,0,0}, .to = {1,1,1}, .easing = diagonal,
      .axes = std::array{diagonal, Easing{0,.95,1,1}, Easing{0,.2,1,.15}}}};
    const auto v = axes.at(.25).value();
    const Track<1> pulse{{
      .start = 0, .end = 1, .from = {4}, .to = {4},
      .easing = {0,2,1,3}, .additive = true}};
    std::cout << v[0] << ' ' << v[1] << ' ' << v[2] << ' ' << pulse.at(.25)->front();
  } else if (mode == "orbit-motion") {
    const MotionPath<1> scale({50}, {50}, {50}, {50}, std::sqrt(3.));
    const MotionPath<1> depth({2160}, {2160}, {3297.140009215}, {3297.140009215});
    const auto t = Easing{.35, 0, .62, .71}.sample(.65 * 1.79999 / 1.2);
    std::cout << scale.sample(t)[0] << ' ' << depth.sample(.725)[0]
              << ' ' << scale.sample(0)[0] << ' ' << scale.sample(1)[0];
  } else if (mode == "spatial") {
    const MotionPath<2> path({0,0}, {0,1}, {8,6}, {8,0});
    const Track<2> track{{
      .start = 0, .end = 1, .from = {0,0}, .to = {8,0},
      .easing = diagonal, .path = path}};
    const auto p = track.at(.25).value();
    const auto start = path.sample(-.1), end = path.sample(1.1);
    std::cout << p[0] << ' ' << p[1] << ' ' << start[0] << ' ' << start[1]
              << ' ' << end[0] << ' ' << end[1];
  } else if (mode == "band-slide") {
    const qcut::transitions::BandSlideAnimation slide;
    for (int i = 2; i < argc; ++i) {
      const auto p = slide.sample(std::stod(argv[i]));
      std::cout << p.base << ' ' << p.outgoing << ' ' << p.x << ' ' << p.y << ' ' << p.scale;
      for (const auto& m : p.bands)
        std::cout << ' ' << m.position << ' ' << m.previousPosition << ' '
                  << m.anchor << ' ' << m.previousAnchor;
      std::cout << '\n';
    }
  } else if (mode == "circle-split") {
    const qcut::transitions::CircleSplitAnimation split;
    for (int i = 2; i < argc; ++i) {
      const auto v = split.sample(std::stod(argv[i]));
      std::cout << v.offset << ' ' << v.offsetB << ' ' << v.gaussian << ' '
                << v.spin << ' ' << v.radial << ' ' << v.incoming << ' '
                << v.overlay << ' ' << v.outgoing << '\n';
    }
  } else if (mode == "smoke") {
    const qcut::transitions::SmokeAnimation smoke;
    for (int i = 2; i < argc; ++i) {
      const auto v = smoke.sample(std::stod(argv[i]));
      std::cout << v.zoomBlur << ' ' << v.wavePixels << ' ' << v.positionY << ' '
                << v.scale << ' ' << v.opacity << ' ' << v.exposure << '\n';
    }
  } else {
    return 2;
  }
}
"""


class AEKeyframeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        build = tempfile.TemporaryDirectory()
        cls.addClassCleanup(build.cleanup)
        cls.binary = Path(build.name) / "ae-probe"
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        subprocess.run(
            [*compiler, "-std=c++20", "-O3", "-I", Path(__file__).resolve().parent,
             "-x", "c++", "-", "-o", cls.binary],
            text=True, input=PROBE, check=True, timeout=90,
        )

    def probe(self, mode, *args):
        return subprocess.check_output(
            [self.binary, mode, *map(str, args)], text=True, timeout=10,
        ).splitlines()

    def test_band_visibility_on_composition_clock(self):
        times = [0, .217392, .217393, .869570, .869571, 1]
        states = [line.split()[:2] for line in self.probe("band-slide", *times)]
        self.assertEqual(states, [["0", "1"]] * 2 + [["1", "1"]] * 2 + [["1", "0"]] * 2)

    def test_band_parent_and_previous_shutter_positions(self):
        row = list(map(float, self.probe("band-slide", .5)[0].split()))
        self.assertEqual(len(row), 29)
        expected = [
            .54086417, .53064811, 1.19308138,
            .84222430, .90591615, .5, .5,
            .14440751, .07822769, .5, .5,
            .84222430, .90591615, .5, .5,
            .55172414, .55172414, .89117265, .73115236,
            .43103448, .43103448, .09354717, .25981826,
            .55172414, .55172414, .89117265, .73115236,
        ]
        for actual, target in zip(row[2:], expected):
            self.assertAlmostEqual(actual, target, delta=1e-7)

    def test_orbit_spatial_scale_and_camera_depth(self):
        scale, depth, start, end = map(float, self.probe("orbit-motion")[0].split())
        # The equal-valued scale keys still run through the arc-length table.
        self.assertAlmostEqual(scale, 49.99609375, delta=1e-5)
        self.assertAlmostEqual(depth, 2984.4255822571, delta=1e-8)
        self.assertEqual((start, end), (50, 50))

    def test_invalid_intervals_and_nonfinite_seek(self):
        self.assertEqual(self.probe("invalid"), ["1 1 1 1 1 1"])

    def test_hold_gap_clamping_and_half_open_intervals(self):
        self.assertEqual(self.probe("intervals")[0].split(),
                         "2 2 2 7 7 gap gap 9 11 11".split())

    def test_split_shutter_easing_inverts_time_once(self):
        errors = list(map(float, self.probe("split-easing")[0].split()))
        self.assertEqual(len(errors), 7)
        self.assertLess(max(map(abs, errors)), 1e-10)

    def test_independent_axes_and_equal_endpoint_pulse(self):
        values = list(map(float, self.probe("curves")[0].split()))
        expected = [0.250406815438, 0.672501276556, 0.156051361113, 5.535269728047]
        self.assertEqual(len(values), len(expected))
        for value, target in zip(values, expected):
            self.assertAlmostEqual(value, target, places=10)

    def test_spatial_interpolation_follows_arc_length(self):
        x, y, *ends = map(float, self.probe("spatial")[0].split())
        self.assertAlmostEqual(x, 2.010423370837, places=9)
        self.assertAlmostEqual(y, 1.741706041981, places=9)
        self.assertEqual(ends, [0, 0, 8, 0])

    def test_smoke_tracks_against_captured_values(self):
        # Native 1,001-frame probe, before rasterization. Positions and zoom normalized.
        samples = {
            .05: (.0225914251, 1.00406337, .495452166, 1.00910521, .949796856, .467103124),
            .1: (.0450699255, 2.00310779, .477053583, 1.04589593, .899844587, 2.35089231),
            .2: (.0897759944, 3.99004412, .340079606, 1.31984389, .800497770, 1.05557811),
            .5: (.224725336, 9.98779297, .0661370084, 1.86772382, .500610352, 0),
            .75: (.337708235, 15.0092545, .0127359526, 1.97452879, .249537274, 0),
        }
        lines = self.probe("smoke", *samples)
        self.assertEqual(len(lines), len(samples))
        for (progress, expected), row in zip(samples.items(), lines):
            with self.subTest(progress=progress):
                values = list(map(float, row.split()))
                self.assertEqual(len(values), len(expected))
                for actual, target in zip(values, expected):
                    self.assertAlmostEqual(actual, target, delta=3e-7)

    def test_microsecond_seek_precedes_composition_end_offset(self):
        low, before, middle, high = self.probe("smoke", .5, .50000349, .5000035, .500004)
        self.assertEqual(low, before)
        self.assertEqual(middle, high)
        self.assertNotEqual(low, high)

    def test_circle_split_tracks_against_captured_values(self):
        # Native float32 UV displacements, post-gain blur values and visible spin.
        samples = {
            .25: (.013495777733623981, -.9865041971206665, 2.1605069637298584,
                  4.861118316650391, .6481517553329468),
            .479: (.47077929973602295, -.529220700263977, 75.32373046875,
                   169.4783935546875, 22.597118377685547),
            .48: (.5, -.5, 79.99994659423828, 180.0001220703125, 23.999982833862305),
            .481: (.5042420625686646, -.49575796723365784, 79.3204574584961,
                   189.4872283935547, 22.735036849975586),
            .5: (.5735034942626953, -.4264964461326599, 68.23870849609375,
                 237.81985473632812, 16.290685653686523),
            .75: (.9732948541641235, -.026705170050263405, 4.27286434173584,
                  354.95050048828125, .6732661724090576),
            .85: (1, 0, 0, 360, 0),
        }
        lines = self.probe("circle-split", *samples)
        self.assertEqual(len(lines), len(samples))
        for (progress, expected), row in zip(samples.items(), lines):
            with self.subTest(progress=progress):
                self.assertEqual(tuple(map(float, row.split()[:5])), expected)

    def test_circle_split_mattes_share_one_tick_and_end_inclusively(self):
        # Flags in order: incoming background, overlay enabled, outgoing matte.
        for seam, before, at, after in [
            (.48, "0 1 1", "1 1 1", "1 1 0"),
            (.85, "1 1 0", "1 1 0", "1 0 0"),
        ]:
            with self.subTest(seam=seam):
                times = [seam + dt / 1_000_000 for dt in (-1, -.49, 0, .49, 1)]
                lines = self.probe("circle-split", *times)
                self.assertEqual([line.split(" ", 5)[5] for line in lines],
                                 [before, at, at, at, after])
                self.assertEqual(lines[1], lines[2])
                self.assertEqual(lines[2], lines[3])

    def test_random_seeks_are_stateless(self):
        ordered = sorted({i / ticks for ticks in (24, 44, 100) for i in range(ticks + 1)})
        indices = list(range(len(ordered))) * 2
        random.Random(47).shuffle(indices)
        for mode in ("smoke", "circle-split", "band-slide"):
            with self.subTest(mode=mode):
                expected = self.probe(mode, *ordered)
                self.assertEqual(len(expected), len(ordered))
                values = self.probe(mode, *(ordered[i] for i in indices))
                self.assertEqual(values, [expected[i] for i in indices])


if __name__ == "__main__":
    unittest.main()
