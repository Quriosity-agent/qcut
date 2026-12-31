"""Verify row ownership and guard bytes across CPU preview and export tile boundaries."""

import unittest

from cpp_probe import run_cpp_probe


class ParallelPassTests(unittest.TestCase):
    def test_adaptive_tiles_cover_odd_and_singleton_surfaces_once(self):
        run_cpp_probe(r"""
#include "ae-layers.hpp"
#include <atomic>
#include <cassert>

using namespace qcut::transitions;

static void check(const Sampler& image) {
  const auto bytes = 4 * image.width * image.height;
  std::vector<std::atomic<unsigned>> visits(image.height);
  ae::parallelRows<16384, 4096>(image, [&](std::size_t start, std::size_t end) {
    assert(start < end && end <= image.height);
    for (auto y = start; y < end; ++y) ++visits[y];
  });
  for (auto& count : visits) assert(count == 1);

  const auto shade = [](float x, float y, std::size_t offset) -> Color {
    return {float(int(x) & 255), float(int(y) & 255), float(offset % 251), 127.5f};
  };
  std::vector<std::uint8_t> expected(bytes + 2, 77), actual(bytes + 2, 77);
  ae::pass(image, Output(expected).subspan(1, bytes), shade);
  ae::parallelPass(image, Output(actual).subspan(1, bytes), shade);
  assert(actual == expected);
}

int main() {
  for (auto size : {Sampler(1, 1), Sampler(1, 16384), Sampler(16384, 1),
                    Sampler(127, 64), Sampler(128, 64), Sampler(256, 144),
                    Sampler(181, 321), Sampler(387, 513), Sampler(1920, 1080)}) {
    check(size);
  }
}
""")
