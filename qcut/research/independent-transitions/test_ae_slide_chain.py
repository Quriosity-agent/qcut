"""Exercise the fused split-slide graph with generated plates, seeks and device failure."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import unittest
from unittest.mock import patch

from test_ae_media import MediaFixture, np


ROOT = Path(__file__).resolve().parent
PROBE = r"""
#include "ae-composition.hpp"
#include <cassert>

using namespace qcut::transitions;

#ifdef FAIL_GPU
static int attempts;
bool ae::SlideChain::render(const Sampler&, Pixels, Pixels, Plate plate, Output dst) const {
  ++attempts;
  assert(plate.size.width == 7 && plate.size.height == 5);
  std::fill(dst.begin(), dst.end(), 17);
  return false;
}
#else
#include "ae-metal.hpp"
#endif

using Frame = std::vector<std::uint8_t>;

Frame image(const Sampler& grid, Color color) {
  Frame result(grid.width * grid.height * 4);
  for (std::size_t i = 0; i < result.size(); i += 4) storeColor(result, i, color);
  return result;
}

void check(const Sampler& grid) {
  const auto a = image(grid, {180, 20, 0, 255});
  const auto b = image(grid, {0, 20, 200, 255});
  Frame out(a.size());
  ae::Composition effect(grid.width, grid.height, "ae-unit");
  effect.render(a, b, out, 0);
  assert(out == a);
  effect.render(a, b, out, 1);
  assert(out == b);
  effect.render(a, b, out, .25);
  assert(out == image(grid, {187, 27, 9, 255}));
  const auto before = out;
  effect.render(a, b, out, .75);
  assert(out == image(grid, {5, 27, 212, 255}));
  effect.render(a, b, out, .25);
  assert(out == before);
#ifdef FAIL_GPU
  assert(attempts == 3);
  for (auto id : {"ae-cover", "ae-screen", "ae-branch", "ae-gate"}) {
    ae::Composition other(grid.width, grid.height, id);
    other.render(a, b, out, .25);
  }
  assert(attempts == 3);
  attempts = 0;
#else
  const Sampler size(7, 5);
  const auto plate = image(size, {5, 7, 9, 255});
  ae::SlideChain direct{{1, 0, .5f, 0}, {1, -1, .5f, 0}, 3, .1f, 1};
  assert(direct.render(grid, a, b, {size, plate}, out));
  assert(out == before);
#endif
}

int main() {
#ifndef FAIL_GPU
  if (!ae::supportsSharedTextures(MTLCreateSystemDefaultDevice())) return 77;
#endif
  check({17, 9});
  check({9, 17});
}
"""


@unittest.skipUnless(np is not None, "numpy and Pillow required")
class SlideChainTests(MediaFixture):
    @classmethod
    def setUpClass(cls):
        """Each probe links a different backend instead of the full CLI."""

    def setUp(self):
        super().setUp()
        self.recipe.pop("layers")
        self.recipe.pop("base")
        travel = [[0, 0, "hold"], [.5, 1]]
        layer = dict(source="image", blend="add", crop="stretch", asset="test", fps=24)
        self.recipe["graph"] = [
            dict(id="slide", op="split-slide", travelA=travel, travelB=travel),
            dict(id="mist", op="layers", inputs=["slide", "slide"], base="A", layers=[layer]),
            dict(id="blur", op="gamma-blur-xy", inputs=["mist"], amount=3),
            dict(id="bulge", op="uniform-bulge", inputs=["blur"], height=.1),
            dict(id="finish", op="exposure", inputs=["bulge"], amount=0),
        ]
        self.plate = np.full((5, 7, 4), (5, 7, 9, 255), np.uint8)

    def pack(self, name):
        self.recipe["id"] = name
        with patch("import_ae_media.media_frames", return_value=[self.plate]):
            self.build()

    def run_probe(self, *, metal):
        self.pack("ae-unit")
        binary = self.root / "slide"
        args = [*shlex.split(os.environ.get("CXX") or "c++"), "-std=c++20", "-O2",
                "-DQCUT_AE_MEDIA", "-DQCUT_METAL_SLIDE_CHAIN", "-I", ROOT]
        if metal:
            args += ["-fobjc-arc", "-framework", "Metal", "-framework", "Foundation",
                     ROOT / "ae-slide-chain-metal.mm"]
        else:
            args.append("-DFAIL_GPU")
        # GNU ld --as-needed drops a library that precedes the objects using it.
        args += ["-x", "objective-c++" if metal else "c++", "-", "-lz", "-o", binary]
        subprocess.run(args, input=PROBE, text=True, check=True, timeout=150)
        run = subprocess.run([binary], env=self.env, timeout=30)
        if metal and run.returncode == 77:
            self.skipTest("Shared Metal textures unavailable")
        run.check_returncode()

    def test_dirty_gpu_failure_replays_cpu_and_rejects_incompatible_graphs(self):
        group = self.recipe["graph"][1]
        layer = group["layers"][0]
        layer["crop"] = "cover"
        self.pack("ae-cover")
        layer.update(crop="stretch", blend="screen")
        self.pack("ae-screen")
        layer["blend"] = "add"
        group["inputs"] = ["slide", "B"]
        self.pack("ae-branch")
        group["inputs"] = ["slide", "slide"]
        group["start"] = .5
        self.pack("ae-gate")
        group["start"] = 0
        self.run_probe(metal=False)

    @unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
    def test_opaque_plates_at_both_aspects_and_backwards_seek(self):
        self.run_probe(metal=True)


if __name__ == "__main__":
    unittest.main()
