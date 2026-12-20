#include "circle-split.hpp"

#import <Foundation/Foundation.h>
#import <Metal/Metal.h>

namespace qcut::transitions {
namespace {

struct Uniforms {
  float offset, cosine, sine, radius, arc;
  unsigned masked, first;
};

NSString* const source = @R"(
#include <metal_stdlib>
using namespace metal;

struct Uniforms {
  float offset, cosine, sine, radius, arc;
  uint masked, first;
};

constexpr sampler linear(coord::normalized, address::clamp_to_edge, filter::linear);

float4 slideBlur(texture2d<float> src, float2 uv, float spacing, float radius) {
  float4 sum = pow(src.sample(linear, uv), 2.2f);
  float total = 1;
  for (uint i = 1; i <= uint(radius); ++i) {
    float z = 3.75f * i / radius;
    float weight = exp(-0.5f * z * z);
    float2 shift(spacing * i, 0);
    sum += (pow(src.sample(linear, uv + shift), 2.2f)
          + pow(src.sample(linear, uv - shift), 2.2f)) * weight;
    total += 2 * weight;
  }
  float4 value = pow(sum / total, 1.f / 2.2f);
  return min(value, value.aaaa);
}

float4 arcBlur(texture2d<float> src, float2 uv, float2 size, float amount) {
  float2 point = (uv - 0.5f) * size;
  float taps = ceil(amount * 7.9f * length(uv - 0.5f) * 1.56f * size.x / 720.f) + 1;
  uint count = min(1000u, uint(taps));
  float span = amount * 1.7775f;
  float4 sum = 0;
  for (uint i = 0; i < count; ++i) {
    float angle = (span * 0.5f - i * (span / taps)) * 0.01745329252f;
    float c;
    float s = sincos(angle, c);
    float2 pos = point * c + float2(-point.y, point.x) * s;
    sum += src.sample(linear, 0.5f + pos / size);
  }
  return sum / count;
}

kernel void blur(texture2d<float> src [[texture(0)]],
                 texture2d<float, access::write> dst [[texture(1)]],
                 constant Uniforms& p [[buffer(0)]], uint2 pos [[thread_position_in_grid]]) {
  if (pos.x >= dst.get_width() || pos.y >= dst.get_height()) return;
  float2 size(dst.get_width(), dst.get_height());
  float2 uv = (float2(pos) + .5f) / size;
  float step = min(size.x, size.y) / (1008.f * size.x);
  dst.write(p.masked ? arcBlur(src, uv, size, p.arc) : slideBlur(src, uv, step, p.radius), pos);
}

float4 quantize(float4 v) { return rint(saturate(v) * 255) / 255; }

kernel void draw(texture2d<float> blurred [[texture(0)]],
                 constant Uniforms& p [[buffer(0)]], device uchar4* output [[buffer(1)]],
                 device const uchar* matte [[buffer(2)]], uint2 pos [[thread_position_in_grid]]) {
  uint width = blurred.get_width(), height = blurred.get_height();
  if (pos.x >= width || pos.y >= height) return;
  uint index = pos.y * width + pos.x;
  float2 size(width, height), xy = float2(pos) + .5f;
  float4 top;
  if (p.masked) {
    if (!matte[index]) return;
    float2 d = xy - size * .5f;
    float2 uv = .5f + (d * p.cosine + float2(d.y, -d.x) * p.sine) / size;
    if (any(uv < 0) || any(uv > 1)) return;
    top = quantize(blurred.sample(linear, uv));
    top = quantize(top * (float(matte[index]) / 255));
  } else {
    float2 uv = xy / size;
    uv.x = 1.f - abs(1.f - abs(uv.x - p.offset));
    top = quantize(blurred.sample(linear, uv));
  }
  if (!p.first) {
    float4 base = float4(output[index]) / 255;
    float3 rgb = mix(base.rgb / (base.a + .0001f), top.rgb / (top.a + .0001f), top.a);
    top.a += (1 - top.a) * base.a;
    top.rgb = saturate(rgb) * top.a;
  }
  output[index] = uchar4(rint(saturate(top) * 255));
}
)";

struct Pipelines {
  id<MTLDevice> device = MTLCreateSystemDefaultDevice();
  id<MTLCommandQueue> queue = [device newCommandQueue];
  id<MTLComputePipelineState> blur = nil, draw = nil;

  Pipelines() {
    if (!queue) return;
    auto library = [device newLibraryWithSource:source options:nil error:nullptr];
    auto compile = [&](NSString* name) -> id<MTLComputePipelineState> {
      auto fn = [library newFunctionWithName:name];
      return fn ? [device newComputePipelineStateWithFunction:fn error:nullptr] : nil;
    };
    blur = compile(@"blur");
    draw = compile(@"draw");
  }
};

struct Frames {
  id<MTLTexture> left = nil, right = nil, blurred = nil;
  id<MTLBuffer> mask = nil, output = nil;

  bool prepare(id<MTLDevice> device, const Sampler& image, Pixels matte) {
    if (left && right && blurred && mask && output &&
        left.width == image.width && left.height == image.height) return true;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                width:image.width height:image.height mipmapped:NO];
    desc.usage = MTLTextureUsageShaderRead;
    desc.storageMode = MTLStorageModeShared;
    left = [device newTextureWithDescriptor:desc];
    right = [device newTextureWithDescriptor:desc];
    desc.storageMode = MTLStorageModePrivate;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    blurred = [device newTextureWithDescriptor:desc];
    mask = [device newBufferWithBytes:matte.data() length:matte.size() options:MTLResourceStorageModeShared];
    output = [device newBufferWithLength:4 * matte.size() options:MTLResourceStorageModeShared];
    return left && right && blurred && mask && output;
  }
};

}  // namespace

bool renderCircleMetal(const Sampler& image, Pixels a, Pixels b, Output out,
                       Pixels matte, const CircleSplitParameters& p, const CircleStack& stack) {
  static_assert(sizeof(Uniforms) == 28);
  @autoreleasepool {
    static const Pipelines gpu;
    static thread_local Frames textures;
    if (!gpu.blur || !gpu.draw || !textures.prepare(gpu.device, image, matte)) return false;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    const auto stride = image.width * 4;
    if (p.outgoing || !stack.layers[0].inputB) {
      [textures.left replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:stride];
    }
    if (p.incoming) {
      [textures.right replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:stride];
    }
    const auto cmd = [gpu.queue commandBuffer];
    const auto groups = MTLSizeMake((image.width + 15) / 16, (image.height + 7) / 8, 1);
    const float spin = p.spin * 0.01745329252f;
    for (std::size_t i = 0; i < stack.count; ++i) {
      const auto& layer = stack.layers[i];
      const Uniforms u{layer.offset, std::cos(spin), std::sin(spin), std::floor(p.gaussian),
                       p.radial, unsigned(layer.masked), unsigned(i == 0)};
      for (bool draw : {false, true}) {
        auto encoder = [cmd computeCommandEncoder];
        if (!encoder) return false;
        [encoder setComputePipelineState:draw ? gpu.draw : gpu.blur];
        [encoder setBytes:&u length:sizeof(u) atIndex:0];
        if (draw) {
          [encoder setTexture:textures.blurred atIndex:0];
          [encoder setBuffer:textures.output offset:0 atIndex:1];
          [encoder setBuffer:textures.mask offset:0 atIndex:2];
        } else {
          [encoder setTexture:layer.inputB ? textures.right : textures.left atIndex:0];
          [encoder setTexture:textures.blurred atIndex:1];
        }
        [encoder dispatchThreadgroups:groups threadsPerThreadgroup:MTLSizeMake(16, 8, 1)];
        [encoder endEncoding];
      }
    }
    [cmd commit];
    [cmd waitUntilCompleted];
    if (cmd.status != MTLCommandBufferStatusCompleted) return false;
    std::copy_n(static_cast<const std::uint8_t*>(textures.output.contents), out.size(), out.begin());
    return true;
  }
}

}  // namespace qcut::transitions
