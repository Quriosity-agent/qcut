#include "ae-circle-bokeh.hpp"
#include "ae-metal.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {
namespace {
NSString* const diskSource = @R"(
struct Disk { uint count; float light, centerWeight; };

kernel void resolveDisk(texture2d<float> source [[texture(0)]],
                        texture2d<float, access::write> result [[texture(1)]],
                        constant Disk& disk [[buffer(0)]],
                        device const packed_float3* taps [[buffer(1)]],
                        uint2 index [[thread_position_in_grid]]) {
  const uint2 size(result.get_width(), result.get_height());
  if (any(index >= size)) return;
  const float2 sourceSize(source.get_width(), source.get_height());
  const float2 point = (float2(index) + .5f) * (sourceSize / float2(size));
  float4 peak = 0, sum = 0, total = disk.centerWeight;
  for (uint i = 0; i < disk.count; ++i) {
    const float3 tap = taps[i];
    const float4 color = source.sample(linear, (point + tap.xy) / sourceSize);
    peak = max(peak, color * (.7f + .3f * tap.z));
    const float4 cube = color * color * color;
    const float4 weight = (.4f + 539.45f * cube * cube * cube) * tap.z;
    sum += color * weight;
    total += weight;
  }
  const float4 base = sum / total;
  result.write(mix(base, peak, saturate(base * disk.light)), index);
}
)";

struct DiskGPU : Compute {
  id<MTLComputePipelineState> resolve;
  DiskGPU() : Compute(diskSource), resolve(compile(@"resolveDisk")) {}
};
}  // namespace

bool CircleBokeh::metal(const Sampler& size, Pixels src, Output dst, float light) const {
  return metalDisk(size, size, src, dst, light, .0001f);
}

bool CircleBokeh::metalDisk(const Sampler& size, const Sampler& target, Pixels src, Output dst,
                            float light, float centerWeight) const {
  static_assert(sizeof(Tap) == 12);
  @autoreleasepool {
    static const DiskGPU gpu;
    if (!gpu.resolve || taps_.empty()) return false;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                                                  width:size.width height:size.height mipmapped:NO];
    desc.usage = MTLTextureUsageShaderRead;
    auto input = [gpu.device newTextureWithDescriptor:desc];
    desc.width = target.width;
    desc.height = target.height;
    desc.usage = MTLTextureUsageShaderWrite;
    auto output = [gpu.device newTextureWithDescriptor:desc];
    auto taps = [gpu.device newBufferWithBytes:taps_.data() length:taps_.size() * sizeof(Tap)
                                      options:MTLResourceStorageModeShared];
    if (!input || !output || !taps) return false;
    const auto region = MTLRegionMake2D(0, 0, size.width, size.height);
    [input replaceRegion:region mipmapLevel:0 withBytes:src.data() bytesPerRow:size.width * 4];
    auto command = [gpu.queue commandBuffer];
    auto encoder = [command computeCommandEncoder];
    if (!encoder) return false;
    const struct { unsigned count; float light, centerWeight; } disk{
        unsigned(taps_.size()), light, centerWeight};
    [encoder setComputePipelineState:gpu.resolve];
    [encoder setTexture:input atIndex:0];
    [encoder setTexture:output atIndex:1];
    [encoder setBytes:&disk length:sizeof(disk) atIndex:0];
    [encoder setBuffer:taps offset:0 atIndex:1];
    Compute::dispatch(encoder, target.width, target.height);
    if (!Compute::complete(command)) throw std::runtime_error("Cannot render disk aperture");
    const auto canvas = MTLRegionMake2D(0, 0, target.width, target.height);
    [output getBytes:dst.data() bytesPerRow:target.width * 4 fromRegion:canvas mipmapLevel:0];
    return true;
  }
}
}  // namespace qcut::transitions::ae

namespace qcut::transitions {
namespace {
NSString* const spiralSource = @R"(
kernel void goldSpiral(texture2d<float> source [[texture(0)]],
                       texture2d<float, access::write> result [[texture(1)]],
                       constant float2* offsets [[buffer(0)]],
                       constant uint& count [[buffer(1)]],
                       uint2 index [[thread_position_in_grid]]) {
  const uint2 size(result.get_width(), result.get_height());
  if (any(index >= size)) return;
  const float2 uv = (float2(index) + .5f) / float2(size);
  const float2 pixel = 1.f / float2(source.get_width(), source.get_height());
  float3 sum = 0, weights = 0;
  for (uint i = 0; i < count; ++i) {
    const float3 color = source.sample(linear, uv + offsets[i] * pixel).rgb;
    const float3 cube = color * color * color;
    const float3 weight = .4f + 539.35f * cube * cube * cube;
    sum += color * weight;
    weights += weight;
  }
  result.write(float4(sum / weights, source.sample(linear, uv).a), index);
}

kernel void goldSoften(texture2d<float> source [[texture(0)]],
                       texture2d<float, access::write> result [[texture(1)]],
                       constant float2& step [[buffer(0)]],
                       constant int* taps [[buffer(1)]],
                       uint2 index [[thread_position_in_grid]]) {
  const uint2 size(result.get_width(), result.get_height());
  if (any(index >= size)) return;
  const float2 uv = (float2(index) + .5f) / float2(size);
  float total = taps[0];
  float4 sum = source.sample(linear, uv) * total;
  for (int i = 1; i <= 8; ++i) {
    const float2 offset = float(i) * step;
    const float weight = taps[i];
    sum += (source.sample(linear, uv - offset) + source.sample(linear, uv + offset)) * weight;
    total += 2 * weight;
  }
  result.write(sum / total, index);
}
)";

struct SpiralGPU : ae::Compute {
  id<MTLComputePipelineState> aperture, soften;
  SpiralGPU() : Compute(spiralSource), aperture(compile(@"goldSpiral")), soften(compile(@"goldSoften")) {}

  id<MTLTexture> texture(const Sampler& size) const {
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                                                  width:size.width height:size.height mipmapped:NO];
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    return [device newTextureWithDescriptor:desc];
  }
};
}  // namespace

bool metalSpiral(const Sampler& image, Output pixels, const Sampler& target, float step,
                            const std::array<ae::UV, 120>& taps, const int (&kernel)[9]) {
  static_assert(sizeof(ae::UV) == 2 * sizeof(float) && sizeof(taps) <= 4096);
  @autoreleasepool {
    static const SpiralGPU gpu;
    if (!gpu.aperture || !gpu.soften) return false;
    auto full = gpu.texture(image), small = gpu.texture(target), temp = gpu.texture(image);
    if (!full || !small || !temp) return false;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    [full replaceRegion:region mipmapLevel:0 withBytes:pixels.data() bytesPerRow:image.width * 4];
    auto command = [gpu.queue commandBuffer];
    auto encoder = [command computeCommandEncoder];
    if (!encoder) return false;
    const unsigned count = taps.size();
    [encoder setComputePipelineState:gpu.aperture];
    [encoder setTexture:full atIndex:0];
    [encoder setTexture:small atIndex:1];
    [encoder setBytes:taps.data() length:sizeof(taps) atIndex:0];
    [encoder setBytes:&count length:sizeof(count) atIndex:1];
    ae::Compute::dispatch(encoder, target.width, target.height);
    for (bool horizontal : {true, false}) {
      auto pass = [command computeCommandEncoder];
      if (!pass) return false;
      const ae::UV stride = horizontal ? ae::UV{step / image.width, 0} : ae::UV{0, step / image.height};
      [pass setComputePipelineState:gpu.soften];
      [pass setTexture:horizontal ? small : temp atIndex:0];
      [pass setTexture:horizontal ? temp : full atIndex:1];
      [pass setBytes:&stride length:sizeof(stride) atIndex:0];
      [pass setBytes:kernel length:sizeof(kernel) atIndex:1];
      ae::Compute::dispatch(pass, image.width, image.height);
    }
    // Keep the CPU source intact until all three passes have finished.
    if (!ae::Compute::complete(command)) return false;
    [full getBytes:pixels.data() bytesPerRow:image.width * 4 fromRegion:region mipmapLevel:0];
    return true;
  }
}
}  // namespace qcut::transitions
