"""An upright rounded card with one animated axis follows a straight spatial path."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "ae-animated-window.hpp"
#include <cassert>

using namespace qcut::transitions;
using namespace qcut::transitions::ae;
using Spot = std::array<double, 2>;
using Paint = std::array<std::uint8_t, 4>;

// Fractions of the picture and seconds, all exact in binary.
constexpr double from = -2.5, to = 3.5, still = .75, start = .5, stop = 2;
constexpr double cardWidth = .75, cardHeight = .5, scaleFrom = 1.5, scaleTo = 2;
constexpr Spot parentFrom{.625, .4375}, parentTo{.25, .6875};
// Poses are floats and stay below 8, where a float step is at most 2^-21.
constexpr double tolerance = 4. / (1 << 21);
// In 1/128 second after the start. Near its ends the path differs most from plain interpolation.
constexpr int telling[] = {1, 2, 5, 6, 12, 180, 186, 187, 190, 191};

struct Card {
  bool across;  // Animates cx, otherwise cy.
  int flags = 8 | 16;  // Parent path and parent scale.
  double degrees = 0, radius = 24, feather = 0;
  Easing curve{.375, .125, .625, .875};
  double lead = .125;  // The parent starts this much earlier and stops this much later.
  double width = cardWidth, height = cardHeight;
  Spot parentStop = parentTo;
  bool stationary = false, hold = false;
};

void line(std::ostream& out, std::initializer_list<double> numbers) {
  for (double number : numbers) out << number << ' ';
  out << '\n';
}

void keys(std::ostream& out, double begin, double end, double first, double last, const Easing& e, bool hold = false) {
  line(out, {2, first});
  line(out, {begin, first, double(hold), e.x1, e.y1, e.x2, e.y2});
  line(out, {end, last, 0, e.x1, e.y1, e.x2, e.y2});
}

AnimatedWindow decode(const std::string& text, const std::string& name = "ae-probe",
                      const std::string& version = std::string(32, '0')) {
  std::ostringstream head;
  head << "QCUTAE1 " << name << " " << version << ' ' << 128 + text.size();
  std::string title = head.str();
  title.resize(127, ' ');
  std::ofstream file(name + ".qcae", std::ios::binary);
  file << title << '\n' << text;
  file.close();
  MediaArchive archive(name);
  AnimatedWindow window;
  window.read(archive);
  archive.finishIndex();
  return window;
}

AnimatedWindow load(const Card& card, bool animateFeather = false, bool hold = false) {
  const double begin = start - card.lead, end = stop + card.lead;
  const Spot a = parentFrom, b = card.parentStop;
  std::ostringstream body;
  body.precision(17);
  line(body, {double(card.flags)});
  line(body, {1});
  line(body, {begin, end, .25, .25, .75, .75, a[0], a[1], a[0], a[1], b[0], b[1], b[0], b[1]});
  keys(body, begin, end, scaleFrom, scaleTo, {.25, .25, .75, .75});
  for (bool across : {true, false}) {
    if (card.stationary) {
      constexpr double resting = 1403.506864377 / 1280;
      if (across == card.across) keys(body, start, stop, resting, resting, card.curve, card.hold);
      else line(body, {0, .5});
    } else if (across == card.across) keys(body, start, stop, from, to, card.curve);
    else line(body, {0, still});
  }
  for (double value : {card.width, card.height, card.degrees, card.radius}) line(body, {0, value});
  if (animateFeather) keys(body, start, stop, card.feather, card.feather, card.curve, hold);
  else line(body, {0, card.feather});
  // Opacity and a crop that keeps everything.
  for (double value : {1., 0., 0., 1., 1.}) line(body, {0, value});
  return decode(body.str());
}

WindowPose pose(const AnimatedWindow& window, double t, bool backing = false) {
  return window.placement(Sampler{1920, 1080}, t, window.degrees.at(t), 1, backing);
}

double plain(double p) { return from * (1 - p) + to * p; }

// Straight, with handles at 1/6 and 5/6 of the way.
double spatial(double p) {
  const double sixth = (to - from) / 6;
  const MotionPath<2> path({from, still}, {from + sixth, still},
                           {to - sixth, still}, {to, still}, 1080);
  return path.sample(p)[0];
}

double eased(const Card& card, double t) {
  return card.curve.sample((t - start) / (stop - start));
}

bool matches(double a, double b) { return std::abs(a - b) <= tolerance; }

// The parent's translation comes before its scale, which works around the center.
bool follows(const AnimatedWindow& window, const Card& card, double t, double child) {
  const auto seen = pose(window, t);
  const auto parent = window.path->at(t).value();
  const double scale = window.parentScale->at(t);
  const double x = .5 + ((card.across ? child : still) + parent[0] / 1080 - 1) * scale;
  const double y = .5 + ((card.across ? still : child) + parent[1] / 1080 - 1) * scale;
  assert(std::abs(x) < 8 && std::abs(y) < 8);
  return matches(seen.cx, x) && matches(seen.cy, y) &&
         matches(seen.width, cardWidth * scale) && matches(seen.height, cardHeight * scale);
}

void padding(const Card& card) {
  const auto window = load(card);
  for (double t : {1., 0., 3.}) assert(pose(window, t).localPadding);
}

void inflated(const Card& card) {
  auto window = load(card);
  const auto before = pose(window, 1);
  assert(before.degrees == 0 && before.horizontalFov == 0);
  window.inflatedPlate = true;
  const auto after = pose(window, 1);
  assert(after.localPadding && after.horizontalFov == 39.6);
  assert(after.cx == before.cx && after.cy == before.cy);
}

void childPath(const Card& card) {
  const auto window = load(card);
  for (int step : telling) {
    const double t = start + step / 128., p = eased(card, t);
    // Otherwise plain interpolation could pass by accident.
    assert(std::abs(spatial(p) - plain(p)) * window.parentScale->at(t) >= 10 * tolerance);
    assert(follows(window, card, t, spatial(p)));
  }
  for (double t = .625; t < stop; t += .125)
    assert(follows(window, card, t, spatial(eased(card, t))));
}

// An inset mask pads the same way, but its card keeps plain interpolation.
void inset(Card card) {
  card.flags |= 1;
  const auto window = load(card);
  for (int step : telling) {
    const double t = start + step / 128.;
    assert(follows(window, card, t, plain(eased(card, t))));
  }
  for (double t : {1., 0., 3.}) assert(pose(window, t).localPadding);
}

std::vector<std::uint8_t> filled(const Sampler& size, const Paint& paint) {
  std::vector<std::uint8_t> pixels(size.width * size.height * 4);
  for (std::size_t i = 0; i < pixels.size(); ++i) pixels[i] = paint[i % 4];
  return pixels;
}

// The card rests in the center, its edges 2^-12 px beyond the centers of pixels 95 and 160.
// Padding relative to the card takes about half of that, relative to the picture over twice that.
void boundary(Card card) {
  constexpr Paint ink{200, 120, 40, 255}, paper{16, 32, 64, 255};
  const Sampler size{256, 256};
  card.flags |= 1;
  card.width = card.height = (65 + 1. / 2048) / 256 / scaleTo;
  card.parentStop = card.across ? Spot{1 - to, 1 - still} : Spot{1 - still, 1 - to};
  Card maskless = card;
  maskless.radius = 0;
  const auto masked = load(card), bare = load(maskless);
  const auto rest = masked.placement(size, 3, 0.f, 1, false);
  assert(rest.cx == .5 && rest.cy == .5);
  assert(rest.width * 256 == 65 + 1. / 2048 && rest.height == rest.width);
  // Halfway along the row, far from the rounded corners.
  const auto middle = [&](const AnimatedWindow& window, std::size_t row) {
    const auto front = filled(size, ink);
    auto out = filled(size, paper);
    std::vector<std::uint8_t> crop, scratch;
    window.draw(size, front, out, 3, crop, scratch);
    Paint seen{};
    std::copy_n(out.begin() + (row * size.width + size.width / 2) * 4, 4, seen.begin());
    return seen;
  };
  for (const auto* window : {&masked, &bare}) {
    assert(middle(*window, 159) == ink);
    assert(middle(*window, 161) == paper);
  }
  assert(middle(bare, 160) == paper);
  assert(middle(masked, 160) == ink);
}

void endpoints(Card card) {
  // The time solver never returns 0. This curve keeps its first progress below a float step.
  card.curve = {.5, 0, .75, 0};
  card.lead = -.25;  // The parent rests while the child is on a key.
  const auto window = load(card);
  const auto rests = [&](double t, double child, const Spot& parent, double scale) {
    const auto seen = pose(window, t);
    return seen.cx == .5 + ((card.across ? child : still) + parent[0] - 1) * scale &&
           seen.cy == .5 + ((card.across ? still : child) + parent[1] - 1) * scale &&
           seen.width == cardWidth * scale && seen.height == cardHeight * scale;
  };
  for (double t : {0., start}) assert(rests(t, from, parentFrom, scaleFrom));
  for (double t : {stop, 3.}) assert(rests(t, to, parentTo, scaleTo));
}

void stationaryEdge(Card card) {
  card.flags |= 512;
  card.stationary = true;
  card.curve = {.166667, .166667, .833333, .833333};
  const auto window = load(card);
  const double nearEnd = stop - (stop - start) / 50000;
  const Spot rest = card.across ? Spot{1403.506864377 / 1280, .5} : Spot{.5, 1403.506864377 / 1280};
  const Spot pinned = window.originAt(nearEnd);
  // Native design-plane coordinates just before the stationary key ends.
  assert(pinned[card.across ? 0 : 1] * 1280 == 1403.515625);
  assert(pinned[card.across ? 1 : 0] * 1280 == 639.984375);
  for (double t : {0., stop, 3.}) assert(window.originAt(t) == rest);
  card.hold = true;
  assert(load(card).originAt(nearEnd) == rest);
  card.hold = false;
  card.flags |= 1;
  assert(matches(load(card).originAt(nearEnd)[card.across ? 0 : 1], 1403.506864377 / 1280));
}

void featherOffset(Card card) {
  card.flags |= 1 | 512;  // Inset mask with half-open edges.
  card.feather = 5;
  card.curve = {.25, .5, .75, .5};
  const auto window = load(card, true);
  const double mid = (start + stop) / 2;
  assert(window.feather.at(0) == 5 && window.feather.at(stop) == 5);
  assert(std::abs(window.feather.at(mid) - 5.375) < 1e-5);
  assert(load(card, true, true).feather.at(mid) == 5);
  for (int flag : {1, 512}) {
    Card other = card;
    other.flags &= ~flag;
    assert(load(other, true).feather.at(mid) == 5);
  }
  card.curve = {.25, .25, .75, .75};
  assert(load(card, true).feather.at(mid) == 5);
}

void controls(const Card& family) {
  Card inner = family, maskless = family, mirrored = family, turned = family;
  inner.flags |= 1;
  inner.radius = maskless.radius = 0;
  mirrored.flags |= 2;
  turned.degrees = 30;
  for (const Card& card : {inner, maskless, mirrored, turned}) {
    const auto window = load(card);
    for (int step : telling) {
      const double t = start + step / 128.;
      assert(!pose(window, t).localPadding);
      assert(follows(window, card, t, plain(eased(card, t))));
    }
  }
  assert(!pose(load(family), 1, true).localPadding);
}

void seeking(const Card& card) {
  const auto window = load(card);
  std::vector<WindowPose> forward;
  for (int step = 0; step <= 96; ++step) forward.push_back(pose(window, step / 32.));
  for (int step = 96; step >= 0; --step) {
    const auto a = pose(window, step / 32.), b = forward[step];
    assert(a.cx == b.cx && a.cy == b.cy && a.width == b.width && a.height == b.height &&
           a.localPadding == b.localPadding);
  }
}

void anchoredStrip(bool known) {
  std::ostringstream data;
  data.precision(17);
  line(data, {8 | 16 | 1});  // Moving parent anchor, scaled inset card.
  line(data, {1});
  line(data, {0, 1, .6, 0, .3, 1, .5, .5, .5, .5, -.5, .5, -.5, .5});
  line(data, {0, .6});
  keys(data, 0, 1, .5, .75, {.4, 0, .6, 1});
  for (double value : {.5, 1., .75, 0., 45., 0., 1., 0., 0., 1., 1.})
    line(data, {0, value});
  const auto card = decode(data.str(), "ae-carousel-click",
                           known ? "a1e04b9df980c4ab6e328845640f01b5" : std::string(32, '0'));
  assert(card.center.has_value() == known);
  for (const auto size : {Sampler{180, 320}, Sampler{256, 144}}) {
    const auto p = card.placement(size, 1, 0.f, 1, false);
    assert(p.parentCamera.has_value() == known);
    assert(p.bottomUp == known && p.bottomTexture == known);
    if (!known) continue;
    const auto lead = card.placement(size, -1, 0.f, 1, false);
    assert(lead.bottomUp && !lead.bottomTexture);
    // Parent anchor at 1280, child at 320 and uniform parent scale of 60%.
    assert(matches(p.parentCamera->x, -.9 * size.width / size.height));
    assert(matches(p.parentCamera->y, 0));
    assert(matches(p.parentCamera->width, .6));
    // Normalize the child percentage before multiplying by the parent's scale.
    assert(p.parentCamera->height == .6f * .75f);
    assert(matches(p.horizontalFov, 39.6));
  }
}

void portrait(bool known) {
  std::ostringstream data;
  data.precision(17);
  line(data, {5});
  line(data, {.5, 1});
  for (double coordinate : {.5532407407407408, .8285114457875})
    keys(data, .4, .6, coordinate, coordinate, {.71, .71, .29, .29});
  for (double value : {.55, .55, 11., 50., 2., 1., 0., 0., 1., 1.})
    line(data, {0, value});
  const auto card = decode(data.str(), "ae-trending-stickers",
                           known ? "64a3b2e735262ad491dabe9c7d2bba79" : std::string(32, '0'));
  const auto p = pose(card, .541666);
  assert(p.localPadding == known);
  assert(p.horizontalFov == (known ? 39.6 : 0));
  if (known) {
    // Translation of the stationary, bottom-anchored card in camera space.
    assert(matches(2 * (p.cx - .5) * 16 / 9, .29423252));
    assert(matches(1 - 2 * p.cy, -.11710376));
  }
}

int main(int argc, char** argv) {
  assert(argc == 3);
  const std::string_view name = argv[1], axis = argv[2];
  const Card card{axis == "cx"};
  if (name == "padding") padding(card);
  else if (name == "inflated") inflated(card);
  else if (name == "child path") childPath(card);
  else if (name == "inset") inset(card);
  else if (name == "boundary") boundary(card);
  else if (name == "endpoints") endpoints(card);
  else if (name == "stationary") stationaryEdge(card);
  else if (name == "feather") featherOffset(card);
  else if (name == "controls") controls(card);
  else if (name == "strip") anchoredStrip(card.across);
  else if (name == "portrait") portrait(card.across);
  else if (name == "seeking") seeking(card);
  else return 2;
}
"""


class WindowTrackTests(unittest.TestCase):
    def test_card_with_one_animated_axis(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "track-probe"
            # Code from stdin looks for headers in the current folder first.
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary, "-lz"],
                input=PROBE, text=True, check=True, timeout=90, cwd=directory,
            )
            media = {**os.environ, "QCUT_TRANSITION_MEDIA_ROOT": directory}
            for name in ("padding", "inflated", "child path", "inset", "boundary", "endpoints", "controls",
                         "feather", "stationary", "portrait", "strip", "seeking"):
                for axis in ("cx", "cy"):
                    with self.subTest(name, axis=axis):
                        run = subprocess.run([binary, name, axis], cwd=directory, env=media,
                                             stderr=subprocess.PIPE, text=True, timeout=45)
                        self.assertEqual(run.returncode, 0, run.stderr)


if __name__ == "__main__":
    unittest.main()
