#include "smoke.hpp"

#import <Foundation/Foundation.h>
#import <Metal/Metal.h>

namespace qcut::transitions {
namespace {

NSString* const kernels = @R"(
#include <metal_stdlib>
using namespace metal;

struct Settings {
  float intensity, amplitude, y, scale, opacity, stops;
};

constexpr sampler linearTap(coord::normalized, address::clamp_to_edge, filter::linear);

kernel void zoom(texture2d<float> a [[texture(0)]],
                 texture2d<float, access::write> dst [[texture(1)]],
                 constant Settings& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  const float2 size(dst.get_width(), dst.get_height());
  const float2 uv = (float2(xy) + 0.5f) / size;
  const float2 bottom(uv.x, 1 - uv.y);
  const float2 delta = (bottom - float2(0.5f, 0)) * p.intensity;
  const float count = min(128.f, 5.f + 160.f * (0.9f * length(delta) + 0.1f));
  const float2 step = delta / count;
  float2 seed = fract(bottom * 13.517f);
  seed += dot(seed, seed.yx + 22.541f);
  const float2 start = bottom + step * (fract((seed.x + seed.y) * seed.y) - 0.5f);
  float4 sum = a.sample(linearTap, uv);
  for (uint i = 1; i <= uint(count); ++i) {
    const float2 tap = start - float(i) * step;
    sum += a.sample(linearTap, float2(tap.x, 1 - tap.y));
  }
  dst.write(sum / (floor(count) + 1), xy);
}

constant float2 taps[] = {
  {0, 0}, {.32f, .24f}, {-.24f, .32f}, {-.32f, -.24f}, {.24f, -.32f},
  {.39f, .52f}, {-.52f, .39f}, {-.39f, -.52f}, {.52f, -.39f}
};

kernel void warp(texture2d<float> radial [[texture(0)]],
                 texture2d<float, access::write> dst [[texture(1)]],
                 constant Settings& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  const float2 size(dst.get_width(), dst.get_height());
  float4 sum = 0;
  for (uint i = 0; i < 9; ++i) {
    float2 tap = float2(xy) + 0.5f + taps[i];
    const float2 distance = min(tap, size - tap);
    const float edge = min(distance.x, distance.y);
    if (edge < 0) continue;
    tap.y -= min(p.amplitude, edge / 1.2f) * sin(6.283185307f * fract(tap.x / 450));
    sum += radial.sample(linearTap, tap / size);
  }
  dst.write(sum / 9, xy);
}

kernel void composite(texture2d<float> wave [[texture(0)]],
                      texture2d<float, access::write> dst [[texture(1)]],
                      texture2d<float, access::read> b [[texture(2)]],
                      constant Settings& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  const float2 uv = (float2(xy) + 0.5f) / float2(dst.get_width(), dst.get_height());
  const float2 src = (uv - float2(.5f, p.y)) / p.scale + .5f;
  float4 front = wave.sample(linearTap, src) * p.opacity;
  if (any(src < 0) || any(src > 1)) front = 0;
  float4 back = b.read(xy);
  if (back.a == 0) back.rgb = 0;
  front.rgb *= min(1.f, front.a / 1e-5f);
  float4 value = front + back * (1 - front.a);
  if (p.stops > 0) {
    // Exposure samples an already quantized layer, including its highlights.
    value.rgb = rint(saturate(value.rgb) * 255) * (exp2(p.stops / 2.2f) / 255);
  }
  dst.write(value, xy);
}
)";

struct SmokeDevice {
  id<MTLDevice> device = MTLCreateSystemDefaultDevice();
  id<MTLCommandQueue> queue = [device newCommandQueue];
  id<MTLComputePipelineState> zoom = nil, warp = nil, composite = nil;

  SmokeDevice() {
    if (!queue) return;
    id<MTLLibrary> library = [device newLibraryWithSource:kernels options:nil error:nullptr];
    auto compile = [&](NSString* name) -> id<MTLComputePipelineState> {
      auto function = [library newFunctionWithName:name];
      return function ? [device newComputePipelineStateWithFunction:function error:nullptr] : nil;
    };
    zoom = compile(@"zoom");
    warp = compile(@"warp");
    composite = compile(@"composite");
  }
};

struct Targets {
  id<MTLTexture> a = nil, b = nil, radial = nil, wave = nil;

  bool prepare(id<MTLDevice> device, const Sampler& image) {
    if (a && b && radial && wave && a.width == image.width && a.height == image.height) return true;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                width:image.width height:image.height mipmapped:NO];
    desc.storageMode = MTLStorageModeShared;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    a = [device newTextureWithDescriptor:desc];
    b = [device newTextureWithDescriptor:desc];
    desc.storageMode = MTLStorageModePrivate;
    radial = [device newTextureWithDescriptor:desc];
    wave = [device newTextureWithDescriptor:desc];
    return a && b && radial && wave;
  }
};

}  // namespace

bool renderSmokeMetal(const Sampler& image, Pixels a, Pixels b, Output out,
                      const SmokeParameters& parameters) {
  static_assert(sizeof(SmokeParameters) == 6 * sizeof(float));
  @autoreleasepool {
    static const SmokeDevice gpu;
    if (!gpu.zoom || !gpu.warp || !gpu.composite) return false;
    static thread_local Targets targets;
    if (!targets.prepare(gpu.device, image)) return false;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    const auto stride = image.width * 4;
    [targets.a replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:stride];
    [targets.b replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:stride];

    auto commands = [gpu.queue commandBuffer];
    auto pass = [&](id<MTLComputePipelineState> kernel, id<MTLTexture> input,
                    id<MTLTexture> output) {
      auto encoder = [commands computeCommandEncoder];
      if (!encoder) return false;
      [encoder setComputePipelineState:kernel];
      [encoder setBytes:&parameters length:sizeof(parameters) atIndex:0];
      [encoder setTexture:input atIndex:0];
      [encoder setTexture:output atIndex:1];
      if (kernel == gpu.composite) [encoder setTexture:targets.b atIndex:2];
      const auto groups = MTLSizeMake((image.width + 15) / 16, (image.height + 7) / 8, 1);
      [encoder dispatchThreadgroups:groups threadsPerThreadgroup:MTLSizeMake(16, 8, 1)];
      [encoder endEncoding];
      return true;
    };
    // A is no longer sampled after the zoom pass. Reuse it for readback.
    if (!pass(gpu.zoom, targets.a, targets.radial) ||
        !pass(gpu.warp, targets.radial, targets.wave) ||
        !pass(gpu.composite, targets.wave, targets.a)) return false;
    [commands commit];
    [commands waitUntilCompleted];
    if (commands.status != MTLCommandBufferStatusCompleted) return false;
    [targets.a getBytes:out.data() bytesPerRow:stride fromRegion:region mipmapLevel:0];
    return true;
  }
}

}  // namespace qcut::transitions
