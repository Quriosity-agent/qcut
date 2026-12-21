#include "ae-metal.hpp"
#include "spin-blur.hpp"

namespace qcut::transitions::spin {
namespace {
NSString* const source = @R"(
struct Exposure {
  float2 size;
  float arc, units;
  float4 taps[64];
};

kernel void shutter(texture2d<float> src [[texture(0)]],
                    texture2d<float, access::write> dst [[texture(1)]],
                    constant Exposure& p [[buffer(0)]], uint2 ij [[thread_position_in_grid]]) {
  if (ij.x >= dst.get_width() || ij.y >= dst.get_height()) return;
  float2 origin = float2(dst.get_width(), dst.get_height()) * .5f;
  float2 d = float2(ij) + .5f - origin;
  float2 point = p.size + float2(d.x, -d.y) * p.units;
  float2 perpendicular(-point.y, point.x);
  float4 sum = 0;
  for (int i = 0; i < 64; ++i) {
    float4 m = p.taps[i];
    float2 uv = (m.x * point + m.y * perpendicular + m.zw) / p.size;
    float2 folded = fract(1 - abs(2 * fract(uv * .5f) - 1));
    sum += src.sample(linear, float2(folded.x, 1 - folded.y));
  }
  dst.write(sum / 64, ij);
}

float4 sweep(texture2d<float> src, float2 xy, float2 invSize, constant Exposure& p) {
  float4 sum = src.sample(linear, xy * invSize + .5f);
  if (!p.arc) return sum;
  float steps = ceil(p.arc * length(xy) * p.units / 5);
  float delta = p.arc / (steps + .1f);
  int count = int(min(1000.f, steps + 1));
  float2 perpendicular(-xy.y, xy.x);
  for (int i = 1; i <= count; ++i) {
    float c, s = sincos(i * delta, c);
    float2 sx = c * xy, sy = s * perpendicular;
    sum += src.sample(linear, (sx + sy) * invSize + .5f);
    sum += src.sample(linear, (sx - sy) * invSize + .5f);
  }
  return quantize(sum / (1 + 2 * count));
}

kernel void crop(texture2d<float> src [[texture(0)]],
                 texture2d<float, access::write> dst [[texture(1)]],
                 constant Exposure& p [[buffer(0)]], uint2 ij [[thread_position_in_grid]]) {
  const uint2 size(dst.get_width(), dst.get_height());
  if (any(ij >= size)) return;
  float2 invSize = 1.f / float2(src.get_width(), src.get_height());
  const uint2 odd = size & 1u;
  const float2 start = float2(ij) + .5f - float2(size + odd) * .5f;
  float4 sum = 0;
  for (uint i = 0; i <= odd.x; ++i) {
    for (uint j = 0; j <= odd.y; ++j) {
      sum += sweep(src, start + float2(i, j), invSize, p);
    }
  }
  dst.write(sum / float((1 + odd.x) * (1 + odd.y)), ij);
}
)";

struct SpinDevice : ae::Compute {
  id<MTLComputePipelineState> shutter, crop;
  SpinDevice() : Compute(source), shutter(compile(@"shutter")), crop(compile(@"crop")) {}
};

struct Surfaces {
  id<MTLTexture> frame = nil, motion = nil;
  bool ensure(id<MTLDevice> device, id<MTLTexture> __strong& tex,
              const Sampler& image, MTLStorageMode mode) {
    if (tex.width == image.width && tex.height == image.height) return true;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                width:image.width height:image.height mipmapped:NO];
    desc.storageMode = mode;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    tex = [device newTextureWithDescriptor:desc];
    return tex != nil;
  }
};
}  // namespace

bool renderMetal(const Sampler& image, const Sampler& canvas, Pixels src, Output out,
                 const Exposure& p) {
  @autoreleasepool {
    static_assert(sizeof(Exposure) == 65 * 16);
    static const SpinDevice gpu;
    static thread_local Surfaces pool;
    if (!gpu.shutter || !gpu.crop ||
        !pool.ensure(gpu.device, pool.frame, image, MTLStorageModeShared) ||
        !pool.ensure(gpu.device, pool.motion, canvas, MTLStorageModePrivate)) return false;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    const auto stride = 4 * image.width;
    [pool.frame replaceRegion:region mipmapLevel:0 withBytes:src.data() bytesPerRow:stride];
    auto cmd = [gpu.queue commandBuffer];
    const auto run = [&](id<MTLComputePipelineState> pipeline, id<MTLTexture> from,
                         id<MTLTexture> to) {
      auto enc = [cmd computeCommandEncoder];
      if (!enc) return false;
      [enc setComputePipelineState:pipeline];
      [enc setTexture:from atIndex:0];
      [enc setTexture:to atIndex:1];
      [enc setBytes:&p length:sizeof(p) atIndex:0];
      ae::Compute::dispatch(enc, to.width, to.height);
      return true;
    };
    if (!run(gpu.shutter, pool.frame, pool.motion) || !run(gpu.crop, pool.motion, pool.frame) ||
        !ae::Compute::complete(cmd)) return false;
    [pool.frame getBytes:out.data() bytesPerRow:stride fromRegion:region mipmapLevel:0];
    return true;
  }
}
}  // namespace qcut::transitions::spin
