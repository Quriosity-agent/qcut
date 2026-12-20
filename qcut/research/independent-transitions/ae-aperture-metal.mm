#include "ae-circle-bokeh.hpp"
#include "ae-metal.hpp"

namespace qcut::transitions::ae {
namespace {
NSString* const diskSource = @R"(
struct Disk { uint count; float light; };

kernel void resolveDisk(texture2d<float> source [[texture(0)]],
                        texture2d<float, access::write> result [[texture(1)]],
                        constant Disk& disk [[buffer(0)]],
                        device const packed_float3* taps [[buffer(1)]],
                        uint2 index [[thread_position_in_grid]]) {
  const uint2 size(result.get_width(), result.get_height());
  if (any(index >= size)) return;
  const float2 point = float2(index) + .5f;
  float4 peak = 0, sum = 0, total = .0001f;
  for (uint i = 0; i < disk.count; ++i) {
    const float3 tap = taps[i];
    const float4 color = source.sample(linear, (point + tap.xy) / float2(size));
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
  static_assert(sizeof(Tap) == 12);
  @autoreleasepool {
    static const DiskGPU gpu;
    if (!gpu.resolve || taps_.empty()) return false;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                                                  width:size.width height:size.height mipmapped:NO];
    desc.usage = MTLTextureUsageShaderRead;
    auto input = [gpu.device newTextureWithDescriptor:desc];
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
    const struct { unsigned count; float light; } disk{unsigned(taps_.size()), light};
    [encoder setComputePipelineState:gpu.resolve];
    [encoder setTexture:input atIndex:0];
    [encoder setTexture:output atIndex:1];
    [encoder setBytes:&disk length:sizeof(disk) atIndex:0];
    [encoder setBuffer:taps offset:0 atIndex:1];
    Compute::dispatch(encoder, size.width, size.height);
    if (!Compute::complete(command)) throw std::runtime_error("Cannot render disk aperture");
    [output getBytes:dst.data() bytesPerRow:size.width * 4 fromRegion:region mipmapLevel:0];
    return true;
  }
}
}  // namespace qcut::transitions::ae
