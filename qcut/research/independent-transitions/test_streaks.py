"""Regression probe for the sample position of wave-light (waveStreaks in flash-materials.hpp).

Every random seed of the effect hashes this position, so one wrong last bit changes whole rows or columns.
The probe compiles the position block of the real shader text as a small kernel and compares its floats
with the same steps on the CPU. It needs no reference frames; without a Metal device it is skipped.
"""
import os
import pathlib
import shlex
import subprocess
import sys
import tempfile
import unittest

SOURCE = r"""
#include "flash-materials.hpp"
#include <cmath>
#include <cstdio>
#include <vector>

using namespace qcut::transitions;

NSString* const prelude = @R"(
struct Stage { uint backdrop, mesh, envelope; float clock, scale, gain; };
struct Field { float2 uv; float t; float4 a, b; };
struct Place { float2 uv, p, shake; float power, drift; };
)";

// Each result is rounded to float once, independent of compiler contraction.
float times(float a, float b) { return float(double(a) * double(b)); }
float plus(float a, float b) { return float(double(a) + double(b)); }

int main() {
  @autoreleasepool {
    id<MTLDevice> device = MTLCreateSystemDefaultDevice();
    if (!device) return 77;
    // The block runs from the start of the effect up to its first random seed.
    NSString* text = projected::flashMaterials;
    const NSRange head = [text rangeOfString:@"float4 waveStreaks("];
    const NSRange body = [text rangeOfString:@"float w = " options:0 range:NSMakeRange(NSMaxRange(head), text.length - NSMaxRange(head))];
    const NSRange tail = [text rangeOfString:@"float3 offsets" options:0 range:NSMakeRange(NSMaxRange(body), text.length - NSMaxRange(body))];
    NSString* block = [text substringWithRange:NSMakeRange(body.location, tail.location - body.location)];
    // The UV arrives as data, like an interpolated input. Computing it here would let fast math regroup it.
    NSString* kernelText = [NSString stringWithFormat:@"%@\nkernel void place(device Place* out [[buffer(0)]], constant Stage& stage [[buffer(1)]],\n"
        "                  device const float2* uv [[buffer(2)]], uint i [[thread_position_in_grid]]) {\n"
        "  Field f{uv[i], stage.clock, float4(0), float4(0)};\n  float t = f.t;\n  %@\n"
        "  out[i] = {f.uv, p, shake, power, drift};\n}\n", prelude, block];
    NSError* error = nil;
    id<MTLLibrary> library = [device newLibraryWithSource:ae::shaderLibrary(kernelText) options:nil error:&error];
    id<MTLFunction> function = [library newFunctionWithName:@"place"];
    id<MTLComputePipelineState> pipe = function ? [device newComputePipelineStateWithFunction:function error:&error] : nil;
    if (!pipe) {
      std::printf("the position block does not compile: %s\n", error.localizedDescription.UTF8String);
      return 1;
    }
    struct Stage { unsigned backdrop = 0, mesh = 0, envelope = 2; float clock = 0, scale = 0, gain = 1; };
    struct Place { float uv[2], p[2], shake[2], power, drift; };
    const int count = 1024, clocks = 97;
    id<MTLCommandQueue> queue = [device newCommandQueue];
    id<MTLBuffer> buffer = [device newBufferWithLength:count * sizeof(Place) options:MTLResourceStorageModeShared];
    std::vector<float> uv;
    for (int i = 0; i < count; ++i) uv.insert(uv.end(), {(i + .5f) / count, 1 - (i + .5f) / count});
    id<MTLBuffer> input = [device newBufferWithBytes:uv.data() length:uv.size() * sizeof(float) options:MTLResourceStorageModeShared];
    int wrongX = 0, wrongY = 0, wrongPower = 0;
    for (int k = 0; k < clocks; ++k) {
      Stage stage;
      stage.clock = (k + .5f) / clocks;
      id<MTLCommandBuffer> commands = [queue commandBuffer];
      id<MTLComputeCommandEncoder> encoder = [commands computeCommandEncoder];
      [encoder setComputePipelineState:pipe];
      [encoder setBuffer:buffer offset:0 atIndex:0];
      [encoder setBytes:&stage length:sizeof stage atIndex:1];
      [encoder setBuffer:input offset:0 atIndex:2];
      [encoder dispatchThreadgroups:MTLSizeMake(count / 32, 1, 1) threadsPerThreadgroup:MTLSizeMake(32, 1, 1)];
      [encoder endEncoding];
      [commands commit];
      [commands waitUntilCompleted];
      if (commands.status != MTLCommandBufferStatusCompleted) {
        std::printf("the kernel did not run\n");
        return 1;
      }
      const auto* out = static_cast<const Place*>(buffer.contents);
      if (stage.clock >= .5f) {
        // The falling power is a fused mix from 1.2 to 0 with the square of the elapsed share.
        const float share = std::fmin(1.f, times(stage.clock - .5f, 1 / .3f));
        const float expected = std::fma(-1.2f, times(share, share), 1.2f);
        if (out[0].power != expected && !wrongPower++)
          std::printf("power at t=%.9g is %.9g, expected %.9g\n", stage.clock, out[0].power, expected);
      }
      for (int i = 0; i < count; ++i) {
        const auto& o = out[i];
        // The product is one value per frame. It is rounded before it moves the interpolated UV.
        const float push = times(o.power, .05f), scale = times(push, .2f);
        const float x = plus(o.uv[0], times(o.shake[0], scale));
        const float y = std::fma(times(o.drift, push), .5f, plus(o.uv[1], times(o.shake[1], scale)));
        if (o.p[0] != x && !wrongX++)
          std::printf("p.x at t=%.9g uv.x=%.9g is %.9g, expected %.9g\n", stage.clock, o.uv[0], o.p[0], x);
        if (o.p[1] != y && !wrongY++)
          std::printf("p.y at t=%.9g uv.y=%.9g is %.9g, expected %.9g\n", stage.clock, o.uv[1], o.p[1], y);
      }
    }
    std::printf("wrong: %d of %d in x, %d in y, power in %d of %d clocks\n", wrongX, count * clocks, wrongY, wrongPower, clocks);
    return wrongX || wrongY || wrongPower;
  }
}
"""


class StreaksTest(unittest.TestCase):
    def test_position_is_rounded_like_the_native_shader(self):
        if sys.platform != "darwin":
            self.skipTest("needs Metal")
        folder = pathlib.Path(__file__).resolve().parent
        with tempfile.TemporaryDirectory() as work:
            program = os.path.join(work, "probe")
            # Build in an empty folder: from here a quoted include would ignore -I.
            build = subprocess.run(
                shlex.split(os.environ.get("CXX", "c++"))
                + ["-std=c++20", "-O2", "-Wall", "-Wextra", "-Werror", "-I", str(folder), "-x", "objective-c++",
                   "-fobjc-arc", "-", "-o", program, "-framework", "Foundation", "-framework", "Metal"],
                input=SOURCE, text=True, capture_output=True, cwd=work, timeout=300)
            self.assertEqual(build.returncode, 0, build.stderr)
            run = subprocess.run([program], text=True, capture_output=True, cwd=work, timeout=60)
        if run.returncode == 77:
            self.skipTest("no Metal device")
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)


if __name__ == "__main__":
    unittest.main()
