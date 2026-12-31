#pragma once

#include <cstddef>
#import <Foundation/Foundation.h>
#import <Metal/Metal.h>

namespace qcut::transitions::ae {

inline NSString* shaderLibrary(NSString* kernels) {
  return [@R"(
#include <metal_stdlib>
using namespace metal;

constexpr sampler linear(coord::normalized, address::clamp_to_edge, filter::linear);

float4 quantize(float4 v) { return rint(saturate(v) * 255) / 255; }

float2 place(float2 uv, float2 center, float scale) { return (uv - center) / scale + .5f; }

float4 normal(float4 back, float4 front) {
  if (back.a == 0) back.rgb = 0;
  front.rgb *= min(1.f, front.a / 1e-5f);
  return front + back * (1 - front.a);
}

float4 straightMix(float4 base, float4 top) {
  float3 rgb = mix(base.rgb / (base.a + .0001f), top.rgb / (top.a + .0001f), top.a);
  top.a += (1 - top.a) * base.a;
  top.rgb = saturate(rgb) * top.a;
  return top;
}

float jitter(float2 seed) {
  seed = fract(seed);
  seed += dot(seed, seed.yx + 22.541f);
  return fract((seed.x + seed.y) * seed.y) - 0.5f;
}

)" stringByAppendingString:kernels];
}

inline bool supportsSharedTextures(id<MTLDevice> device) {
  // Intel integrated GPUs can share buffers, but only Apple GPUs support shared textures.
  if (@available(macOS 10.15, *)) return [device supportsFamily:MTLGPUFamilyApple1];
  return false;
}

enum class MetalBlend { Replace, Premultiplied, Straight };

class Compute {
  id<MTLLibrary> library_;

 protected:
  explicit Compute(NSString* source) {
    if (queue) library_ = [device newLibraryWithSource:shaderLibrary(source) options:nil error:nullptr];
  }

  id<MTLRenderPipelineState> raster(NSString* vertex, NSString* fragment,
                                  MTLFunctionConstantValues* values = nil,
                                  MTLPixelFormat depth = MTLPixelFormatInvalid,
                                  unsigned samples = 1,
                                  MetalBlend blend = MetalBlend::Replace,
                                  MTLPixelFormat color = MTLPixelFormatRGBA8Unorm) const {
    if (!library_) return nil;
    auto desc = [MTLRenderPipelineDescriptor new];
    desc.vertexFunction = [library_ newFunctionWithName:vertex];
    desc.fragmentFunction = values
        ? [library_ newFunctionWithName:fragment constantValues:values error:nullptr]
        : [library_ newFunctionWithName:fragment];
    desc.colorAttachments[0].pixelFormat = color;
    desc.depthAttachmentPixelFormat = depth;
    desc.rasterSampleCount = samples;
    if (blend != MetalBlend::Replace) {
      auto target = desc.colorAttachments[0];
      target.blendingEnabled = YES;
      const auto source = blend == MetalBlend::Straight ? MTLBlendFactorSourceAlpha : MTLBlendFactorOne;
      target.sourceRGBBlendFactor = source;
      target.sourceAlphaBlendFactor = source;
      target.destinationRGBBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
      target.destinationAlphaBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
    }
    if (!desc.vertexFunction || !desc.fragmentFunction) return nil;
    return [device newRenderPipelineStateWithDescriptor:desc error:nullptr];
  }

  id<MTLComputePipelineState> compile(NSString* name) const {
    auto fn = [library_ newFunctionWithName:name];
    return fn ? [device newComputePipelineStateWithFunction:fn error:nullptr] : nil;
  }

 public:
  id<MTLDevice> device = MTLCreateSystemDefaultDevice();
  id<MTLCommandQueue> queue = [device newCommandQueue];

  static void dispatch(id<MTLComputeCommandEncoder> encoder, std::size_t width, std::size_t height) {
    const auto groups = MTLSizeMake((width + 15) / 16, (height + 7) / 8, 1);
    [encoder dispatchThreadgroups:groups threadsPerThreadgroup:MTLSizeMake(16, 8, 1)];
    [encoder endEncoding];
  }

  static bool complete(id<MTLCommandBuffer> cmd) {
    [cmd commit];
    [cmd waitUntilCompleted];
    return cmd.status == MTLCommandBufferStatusCompleted;
  }
};

}  // namespace qcut::transitions::ae
