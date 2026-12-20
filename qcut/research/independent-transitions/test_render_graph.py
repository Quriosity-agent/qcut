"""Exercise render graph lifetimes, validation and branched execution."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parent


PROBE = r"""
#include "channel-blur.hpp"
#include <cassert>
#include <limits>

using namespace qcut::transitions;
using namespace qcut::transitions::channel;
using Frame = std::vector<std::uint8_t>;

template<class Error = std::invalid_argument, class Action>
void rejects(Action action) {
  try {
    action();
    assert(false);
  } catch (const Error&) {}
}

void checkMaskedBranch() {
  struct Blend {
    bool masked;
    void validate(bool) const {
      if (masked) throw std::invalid_argument("Expected matte");
    }
    void validateMasked() const {
      if (!masked) throw std::invalid_argument("Unexpected matte");
    }
  };
  using Group = RenderGraph<Blend, 6, 4>;
  Group group;
  auto matte = group.add({false}, Group::b);
  auto front = group.add({false}, Group::a);
  rejects([&] { group.add({true}, front, Group::b); });
  rejects([&] { group.addMasked({true}, front, Group::b, {4}); });
  rejects([&] { group.addMasked({false}, front, Group::b, matte); });
  const auto plan = group.compile(group.addMasked({true}, front, Group::b, matte));
  const auto steps = plan.steps();
  assert(steps.size() == 3 && steps[2].mask == steps.front().output);
  assert(steps[2].mask != steps[1].output && steps[2].mask != plan.output());
  assert(steps[2].input == steps[1].output && steps[2].other == 1);
}

void checkValidation() {
  checkMaskedBranch();
  Graph graph;
  rejects([&] { graph.compile(Graph::a); });
  rejects([&] { graph.compile({2}); });
  rejects([&] { graph.add({Filter::soften, 1}, {2}); });
  rejects([&] { graph.add({Filter::overlay, 0}, Graph::a, Graph::Image{3}); });
  rejects([&] { graph.add({Filter::wipe, 1}, Graph::a); });
  rejects([&] { graph.add({Filter::radial, 0}, Graph::a, Graph::b); });
  rejects([&] { graph.add({Filter::twist, 1, 0}, Graph::a); });
  rejects([&] { graph.add({static_cast<Filter>(123), 0}, Graph::a); });
  rejects([&] { graph.add({Filter::zoom, std::numeric_limits<float>::infinity()}, Graph::a); });
  rejects([&] { graph.add({Filter::zoom, 1, NAN}, Graph::b); });
  auto source = Graph::a;
  for (int i = 0; i < 10; ++i) source = graph.add({Filter::soften, 1}, source);
  rejects<std::length_error>([&] { graph.add({Filter::soften, 1}, source); });
  assert(graph.compile(source).steps().size() == 10);

  using Small = RenderGraph<Pass, 2, 2>;
  Small small;
  auto first = small.add({Filter::soften, 1}, Small::a);
  auto pair = small.add({Filter::wipe, 0}, first, Small::b);
  rejects<std::length_error>([&] { small.compile(pair); });
  assert(small.compile(first).steps().size() == 1);
}

void checkBindings() {
  Graph graph;
  auto unused = graph.add({Filter::soften, 1}, Graph::b);
  auto blur = graph.add({Filter::soften, 2}, Graph::a);
  auto red = graph.add({Filter::splitRed, 5}, blur);
  auto selected = graph.add({Filter::dissolve, .25f, 1, 1}, red, blur);
  graph.add({Filter::overlay, .5f}, selected, unused);
  const auto plan = graph.compile(selected);
  assert(plan.reads(Graph::a) && !plan.reads(Graph::b));
  auto dispatches = plan.steps();
  assert(dispatches.size() == 3);
  assert(dispatches[0].op.x == 2 && dispatches[0].input == 0);
  assert(dispatches[1].input == dispatches[0].output);
  assert(dispatches[2].other == dispatches[0].output);
  assert(dispatches[2].input == dispatches[1].output);
  assert(dispatches[2].output == plan.output());
  for (const auto& step : dispatches) {
    assert(step.input != step.output && step.other != step.output);
    assert(step.output < Graph::surfaces);
  }

  const Sampler image(125, 217);
  const auto overlay = foreground(image, .5f, true);
  const auto steps = overlay.steps();
  assert(steps.size() == 10 && overlay.reads(Graph::a) && overlay.reads(Graph::b));
  const auto bg = steps.front().output;
  for (std::size_t i = 1; i < steps.size(); ++i) {
    assert(steps[i].output != bg && steps[i].output != steps[i].input);
  }
  assert(steps.back().other == bg);
  const auto split = directional(image, .5f, false);
  assert(split.steps().size() == 9 && split.steps().back().input == split.steps()[3].output);
  assert(split.steps().back().other == split.steps()[7].output);
  assert(!zoom(image, .8f).reads(Graph::a));
  assert(!radial(image, .7f, true).reads(Graph::b));
}

void checkAliasing() {
  Frame a(37*25*4), b(a.size()), expected(a.size());
  for (std::size_t i = 0; i < a.size(); ++i) {
    a[i] = i % 4 == 3 ? 255 : (i * 17 + 15) % 251;
    b[i] = i % 4 == 3 ? 255 : (i * 23 + 9) % 197;
  }
  for (auto id : {"abstract-foreground", "diagonal-blur", "zoom-back", "chroma-cw"}) {
    for (double time : {.375, .5, .75}) {
      auto run = [&](Pixels x, Pixels y, Output out) {
        ChannelBlur effect(37, 25, id);
        Frame ignored(a.size());
        effect.render(x, y, ignored, time - .1);
        effect.render(x, y, out, time);
      };
      run(a, b, expected);
      Frame left = a, right = b;
      run(left, b, left);
      run(a, right, right);
      assert(left == expected && right == expected);
      Frame shifted = a;
      shifted.resize(a.size()+4);
      run(Pixels(shifted).first(a.size()), b, Output(shifted).subspan(4));
      assert(std::equal(expected.begin(), expected.end(), shifted.begin()+4));
    }
  }
}

int main() {
  checkValidation();
  checkBindings();
  checkAliasing();
}
"""


class RenderGraphTests(unittest.TestCase):
    def test_dispatch_and_cpu_execution(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "probe.cpp"
            binary = root / "check"
            source.write_text(PROBE)
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", ROOT, source, "-o", binary],
                check=True, timeout=60,
            )
            subprocess.run([binary], check=True, timeout=30)


if __name__ == "__main__":
    unittest.main()
