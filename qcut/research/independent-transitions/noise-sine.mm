#include "noise-sine.hpp"

#import <Foundation/Foundation.h>
#import <Metal/Metal.h>

#include <algorithm>
#include <numeric>
#include <cstring>
#include <vector>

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

struct VerticalSampling {
  id<MTLDevice> device = MTLCreateSystemDefaultDevice();
  id<MTLCommandQueue> queue = [device newCommandQueue];
  id<MTLRenderPipelineState> pipeline = nil;

  VerticalSampling() {
    if (!queue) return;
    NSString* source = @R"(
      #include <metal_stdlib>
      using namespace metal;
      struct ScreenPoint {
        float4 position [[position]];
        float v;
      };
      vertex ScreenPoint corner(uint index [[vertex_id]]) {
        const float2 pos[4] = {float2(-1, 1), float2(1, 1), float2(-1, -1), float2(1, -1)};
        return ScreenPoint{float4(pos[index], 0.5, 1), index < 2 ? 0.f : 1.f};
      }
      fragment float vertical(ScreenPoint in [[stage_in]]) {
        return in.v;
      }
    )";
    id<MTLLibrary> library = [device newLibraryWithSource:source options:nil error:nullptr];
    MTLRenderPipelineDescriptor* config = [MTLRenderPipelineDescriptor new];
    config.vertexFunction = [library newFunctionWithName:@"corner"];
    config.fragmentFunction = [library newFunctionWithName:@"vertical"];
    config.colorAttachments[0].pixelFormat = MTLPixelFormatR32Float;
    if (config.vertexFunction && config.fragmentFunction)
      pipeline = [device newRenderPipelineStateWithDescriptor:config error:nullptr];
  }

  bool fill(std::span<float> values, std::size_t width) const {
    if (!pipeline || values.empty() || values.size() > 16384 || !width || width > 16384)
      return false;
    MTLTextureDescriptor* desc =
        [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatR32Float
                                                           width:1
                                                          height:values.size()
                                                       mipmapped:NO];
    desc.usage = MTLTextureUsageRenderTarget;
    desc.storageMode = MTLStorageModeShared;
    id<MTLTexture> texture = [device newTextureWithDescriptor:desc];
    if (!texture) return false;
    MTLRenderPassDescriptor* pass = [MTLRenderPassDescriptor renderPassDescriptor];
    pass.colorAttachments[0].texture = texture;
    pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
    pass.colorAttachments[0].storeAction = MTLStoreActionStore;
    auto commands = [queue commandBuffer];
    auto encoder = [commands renderCommandEncoderWithDescriptor:pass];
    if (!encoder) return false;
    [encoder setViewport:MTLViewport{0, 0, double(width), double(values.size()), 0, 1}];
    [encoder setRenderPipelineState:pipeline];
    [encoder drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
    [encoder endEncoding];
    [commands commit];
    [commands waitUntilCompleted];
    if (commands.status != MTLCommandBufferStatusCompleted) return false;
    [texture getBytes:values.data()
          bytesPerRow:sizeof(float)
           fromRegion:MTLRegionMake2D(0, 0, 1, values.size())
          mipmapLevel:0];
    return true;
  }
};

}  // namespace

// UV interpolation depends on the viewport area. Rasterize only one column
// and cache it across frames with the same dimensions.
bool metalTextureRows(std::span<float> values, std::size_t width) {
  @autoreleasepool {
    static const VerticalSampling kernel;
    static thread_local std::vector<float> rows;
    static thread_local std::size_t previousWidth = 0;
    if (rows.size() != values.size() || width != previousWidth) {
      if (!kernel.fill(values, width)) return false;
      rows.assign(values.begin(), values.end());
      previousWidth = width;
    } else {
      std::copy(rows.begin(), rows.end(), values.begin());
    }
    return true;
  }
}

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
