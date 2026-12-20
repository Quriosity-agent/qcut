"""Exercise cut-relative emission and ballistic motion directly on Metal."""

import os
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest


PROBE = r"""
#include "particle-life.hpp"
#include <cassert>
#include <cmath>
using namespace qcut::transitions;

struct Probe : ae::Compute {
  Probe() : Compute([projected::particleLife stringByAppendingString:@R"(
kernel void sampleLife(device float4* out [[buffer(0)]], uint i [[thread_position_in_grid]]) {
  const float times[] = {0, .25f, .375f, .5f, .625f, .75f, 1, .375f, .375f, .375f};
  if (i >= 10) return;
  Life particle = emitAt(times[i], .25f, i == 8 ? 0.f : i == 9 ? -1.f : .5f);
  float2 origin = float2(3, -1);
  float2 xy = particle.move(origin, float2(-2, 4), float2(0, -8));
  float2 drift = randomVelocity(float2(13, 4), 1.5f);
  out[3*i] = float4(particle.age, particle.phase, particle.alive, particle.envelope(.5f, .5f));
  out[3*i+1] = float4(xy, particle.move(origin, drift));
  out[3*i+2] = float4(drift, randomVelocity(float2(14, 4), 1.5f));
}
)"]) {}

  void check() const {
    auto state = compile(@"sampleLife");
    assert(state);
    auto samples = [device newBufferWithLength:10 * 12 * sizeof(float)
                                        options:MTLResourceStorageModeShared];
    auto cmd = [queue commandBuffer];
    auto encoder = [cmd computeCommandEncoder];
    [encoder setComputePipelineState:state];
    [encoder setBuffer:samples offset:0 atIndex:0];
    [encoder dispatchThreadgroups:MTLSizeMake(1, 1, 1) threadsPerThreadgroup:MTLSizeMake(16, 1, 1)];
    [encoder endEncoding];
    assert(complete(cmd));
    const auto* data = static_cast<const float*>([samples contents]);
    const float age[] = {0, 0, .125f, .25f, .375f, .5f, .5f, .125f, 0, 0};
    const float opacity[] = {0, 0, .5f, 1, .5f, 0, 0, .5f, 0, 0};
    for (unsigned i = 0; i < 10; ++i) {
      const auto* row = data + 12 * i;
      const float t = age[i];
      assert(row[0] == t && row[1] == t * 2);
      assert(row[2] == ((i >= 1 && i <= 4) || i == 7));
      assert(row[3] == opacity[i]);
      assert(row[4] == 3 - 2 * t && row[5] == -1 + 4 * t - 4 * t * t);
      assert(std::abs(row[6] - (3 + row[8] * t)) < 1e-6f);
      assert(std::abs(row[7] - (-1 + row[9] * t)) < 1e-6f);
      assert(row[8] != row[10] || row[9] != row[11]);
      for (unsigned k = 8; k < 12; ++k) assert(row[k] == data[k] && std::abs(row[k]) <= .75f);
    }
    for (unsigned k = 0; k < 12; ++k) assert(data[24 + k] == data[84 + k]);
  }
};

int main() {
  @autoreleasepool {
    if (!MTLCreateSystemDefaultDevice()) return 77;
    Probe().check();
  }
}
"""


@unittest.skipUnless(sys.platform == "darwin", "Metal requires macOS")
class ParticleLifeTests(unittest.TestCase):
    def test_birth_death_envelope_motion_and_seek(self):
        compiler = shlex.split(os.environ.get("CXX") or "c++")
        root = Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as directory:
            binary = Path(directory) / "particle-life"
            subprocess.run(
                [*compiler, "-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror",
                 "-fobjc-arc", "-framework", "Metal", "-framework", "Foundation",
                 "-I", root, "-x", "objective-c++", "-", "-o", binary],
                input=PROBE, text=True, check=True, timeout=90,
            )
            result = subprocess.run([binary], timeout=30)
            if result.returncode == 77:
                self.skipTest("Metal device unavailable")
            result.check_returncode()


if __name__ == "__main__":
    unittest.main()
