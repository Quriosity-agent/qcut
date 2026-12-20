#include "noise-sine.hpp"

#import <Foundation/Foundation.h>
#import <Metal/Metal.h>

#include <numeric>
#include <cstring>

namespace qcut::transitions {
namespace {

struct SineKernel {
  id<MTLDevice> device = MTLCreateSystemDefaultDevice();
  id<MTLCommandQueue> queue = [device newCommandQueue];
  id<MTLComputePipelineState> pipeline = nil;

  SineKernel() {
    if (!queue) return;
    NSString* source = @R"(
      #include <metal_stdlib>
      using namespace metal;
      kernel void sine(device float* angles [[buffer(0)]],
                       uint i [[thread_position_in_grid]]) {
        angles[i] = sin(angles[i]);
      }
    )";
    id<MTLLibrary> library = [device newLibraryWithSource:source options:nil error:nullptr];
    id<MTLFunction> function = [library newFunctionWithName:@"sine"];
    if (function) pipeline = [device newComputePipelineStateWithFunction:function error:nullptr];
  }
};

}  // namespace

bool metalSine(std::span<float> values) {
  if (values.empty()) return true;
  @autoreleasepool {
    static const SineKernel kernel;
    if (!kernel.pipeline) return false;
    auto buffer = [kernel.device newBufferWithBytes:values.data()
                                           length:values.size_bytes()
                                          options:MTLResourceStorageModeShared];
    if (!buffer) return false;
    auto commands = [kernel.queue commandBuffer];
    auto encoder = [commands computeCommandEncoder];
    if (!encoder) return false;
    [encoder setComputePipelineState:kernel.pipeline];
    [encoder setBuffer:buffer offset:0 atIndex:0];
    const auto count = std::gcd(values.size(), kernel.pipeline.threadExecutionWidth);
    [encoder dispatchThreadgroups:MTLSizeMake(values.size() / count, 1, 1)
       threadsPerThreadgroup:MTLSizeMake(count, 1, 1)];
    [encoder endEncoding];
    [commands commit];
    [commands waitUntilCompleted];
    if (commands.status != MTLCommandBufferStatusCompleted) return false;
    std::memcpy(values.data(), buffer.contents, values.size_bytes());
    return true;
  }
}

}  // namespace qcut::transitions
