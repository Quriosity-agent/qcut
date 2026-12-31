"""Validate authored camera layout replay independently of the reference runtime."""

import os
from pathlib import Path
import shlex
import subprocess
import tempfile
import unittest


PROBE = r"""
#include "camera-effect.hpp"
#include <cassert>
#include <cstdio>

using namespace qcut::transitions;
using camera::ScatterStream;

template<class Action>
void rejects(Action action) {
  try {
    action();
    assert(false);
  } catch (const std::invalid_argument&) {}
}

std::string draws(std::uint32_t seed, int count) {
  ScatterStream stream(seed);
  std::string hex;
  for (int i = 0; i < count; ++i) {
    char word[17];
    const auto bits = std::bit_cast<std::uint64_t>(stream.next());
    std::snprintf(word, sizeof(word), "%016llx", static_cast<unsigned long long>(bits));
    hex += word;
  }
  return hex;
}

void check(std::string_view id, int count) {
  constexpr int w = 96, h = 54;
  using Frame = std::vector<std::uint8_t>;
  Frame a(w*h*4), b(a.size()), ref(a.size()), test(a.size());
  for (std::size_t i = 0; i < a.size(); ++i) {
    a[i] = (i * 31) & 255;
    b[i] = (i * 19) & 255;
  }
  const std::uint32_t seed = 0xffffffff;
  const auto hex = draws(seed, count);
  const auto scene = [&](const std::string& record) {
    return CameraEffect(w, h, id, 48, ScatterStream::replay(record));
  };
  auto original = CameraEffect(w, h, id, 48, seed);
  auto recovered = scene(hex);
  for (double p : {.25, .875, .5, .25, .125}) {
    original.render(a, b, ref, p);
    recovered.render(a, b, test, p);
    assert(ref == test);
  }
  rejects([&] { scene(hex.substr(0, hex.size() - 16)); });
  rejects([&] { scene(hex + "0000000000000000"); });
}

int main() {
  for (auto bad : {"", "ff", "000000000000000g", "3ff0000000000000",
                   "7ff0000000000000", "7ff8000000000000", "bfe0000000000000"})
    rejects([&] { ScatterStream::replay(bad); });
  rejects([] { ScatterStream::replay(std::string(16 * 2401, '0')); });
  auto top = ScatterStream::replay("3fefffffffffffff");
  int pair[] = {0, 1};
  top.shuffle(pair, 2);
  assert(pair[0] == 0 && pair[1] == 1);
  rejects([&] { top.next(); });
  check("camera-screen-spin", 96);
  check("camera-tile-rise", 102);
  check("camera-flash-fall", 94);
  for (auto seed : {0U, 27U, 0xffffffffU}) {
    const ScatterStream random(seed);
    auto sequential = random;
    for (int i = 0; i < 2400; ++i) assert(random.at(i) == sequential.next());
  }
  ScatterStream stream(0xffffffff);
  const auto reference = stream;
  camera::collageRanks(stream);
  auto cursor = reference;
  const auto after = stream.next();
  int count = 36;
  while (cursor.next() != after) {
    assert(count < 800);
    ++count;
  }
  check("camera-space-collage", count);
}
"""


class LayoutDrawsTests(unittest.TestCase):
    def test_replay_and_seek(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "layout-draws"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-I", Path(__file__).resolve().parent, "-x", "c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            subprocess.run([binary], check=True, timeout=45)


if __name__ == "__main__":
    unittest.main()
