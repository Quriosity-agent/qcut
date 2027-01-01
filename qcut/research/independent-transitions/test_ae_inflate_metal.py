"""Verify GPU UV reuse and replacement without relying on private assets."""

import unittest

from cpp_probe import run_metal_probe


PROBE = r"""
#include "ae-inflate.hpp"
#include "ae-metal.hpp"
#include <cassert>
#include <cstring>

using namespace qcut::transitions;
using namespace qcut::transitions::ae;
using Buffer = std::vector<std::uint8_t>;

WarpUV grid(float border) {
  Buffer coords(WarpUV::width * WarpUV::height * 4);
  std::size_t offset = 0;
  for (int j = 0; j <= WarpUV::rows; ++j) {
    for (int i = 0; i <= WarpUV::columns; ++i) {
      for (float coord : {float(i) / WarpUV::columns, float(j) / WarpUV::rows}) {
        const float value = border + (1 - 2 * border) * coord;
        std::memcpy(coords.data() + offset, &value, sizeof(value));
        offset += sizeof(value);
      }
    }
  }
  return WarpUV(coords);
}

int main() {
  if (!supportsSharedTextures(MTLCreateSystemDefaultDevice())) return 77;
  const Sampler image(257, 65);
  Buffer data(257 * 65 * 4), a(data.size()), b(data.size()), out(data.size());
  for (std::size_t i = 0; i < data.size(); i += 4) {
    data[i] = ((i / 4) % 257) % 2 ? 0 : 255;
    data[i + 3] = 255;
  }
  auto texture = grid(0);
  assert(texture == grid(0) && texture != WarpUV{});
  assert(metalInflate(image, data, a, .45f, texture));
  assert(metalInflate(image, data, out, .45f, texture) && out == a);
  texture = grid(.0002f);
  assert(texture != grid(0));
  assert(metalInflate(image, data, b, .45f, texture) && a != b);
  assert(metalInflate(image, data, out, .45f, {}));
  assert(metalInflate(image, data, out, .45f, texture) && out == b);
  texture = grid(0);
  assert(metalInflate(image, data, out, .45f, texture) && out == a);
}
"""


class MetalMeshTests(unittest.TestCase):
    def test_replacing_texture_coordinates(self):
        run_metal_probe(PROBE, implementation="ae-twist-metal.mm", feature="AE_TWIST")


if __name__ == "__main__":
    unittest.main()
