#include "ae-deep-glow.hpp"
#include "ae-metal.hpp"

namespace qcut::transitions::ae {
namespace {
enum class Step : unsigned { Threshold, Reduce, Horizontal, Vertical, Combine, Screen };
struct Params {
  Step step;
  float exposure, interval, samples, opacity, threshold;
};

NSString* const shader = @R"(
struct Params {
  uint step;
  float exposure, interval, samples, opacity, threshold;
};

kernel void glow(texture2d<float> input [[texture(0)]],
                 texture2d<float> second [[texture(1)]],
                 texture2d<float, access::write> target [[texture(2)]],
                 constant Params& p [[buffer(0)]],
                 uint2 pos [[thread_position_in_grid]]) {
  const uint2 size(target.get_width(), target.get_height());
  if (any(pos >= size)) return;
  const float2 uv = (float2(pos) + .5f) / float2(size);
  float4 color = input.sample(linear, uv);
  if (p.step == 0) {
    if (p.threshold > 0) {
      color.rgb = select(color.rgb, color.rgb * color.rgb * (.5f / p.threshold),
                         color.rgb < p.threshold);
    }
    color *= color;
  } else if (p.step == 2 || p.step == 3) {
    const float2 delta = p.step == 2 ? float2(p.interval, 0) : float2(0, p.interval);
    float3 sum = color.rgb * color.rgb;
    float norm = 1;
    for (int tap = 1; tap < int(p.samples); ++tap) {
      const float t = tap * 3.75f / p.samples;
      const float weight = exp(-.5f * t * t);
      const float3 near = input.sample(linear, uv - tap * delta).rgb;
      const float3 far = input.sample(linear, uv + tap * delta).rgb;
      sum += weight * (near * near + far * far);
      norm += 2 * weight;
    }
    color = float4(sqrt(sum / norm), 1);
  } else if (p.step == 4) {
    const float3 base = color.rgb * color.rgb;
    const float3 halo = second.sample(linear, uv).rgb;
    const float3 blend = p.opacity * (1 - base / max(color.a, .001f));
    const float3 result = color.a > 0 ? base + halo * halo * (1 - color.a + blend) : halo * halo;
    color = float4(sqrt(max(result * p.exposure, 0.f)), p.exposure);
  } else if (p.step == 5) {
    const float3 halo = second.read(pos).rgb;
    color += float4(halo, max3(halo.r, halo.g, halo.b)) * (1 - color);
  }
  target.write(color, pos);
}
)";

struct GlowGPU : Compute {
  id<MTLComputePipelineState> glow;
  GlowGPU() : Compute(shader), glow(compile(@"glow")) {}
};
}  // namespace

struct DeepGlow::Textures {
  id<MTLTexture> input, odd, even, small, scratch;

  Textures(id<MTLDevice> device, const Sampler& full, const Sampler& reduced) {
    auto allocate = [&](const Sampler& image) {
      auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                       width:image.width height:image.height mipmapped:NO];
      desc.storageMode = MTLStorageModeShared;
      desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
      return [device newTextureWithDescriptor:desc];
    };
    input = allocate(full);
    odd = allocate(full);
    even = allocate(full);
    small = allocate(reduced);
    scratch = allocate(reduced);
    if (!input || !odd || !even || !small || !scratch)
      throw std::runtime_error("Cannot allocate AE glow textures");
  }
};

bool DeepGlow::applyMetal(const Sampler& image, const Sampler& reduced, Pixels src,
                          Output out, float exposure, float threshold, float radius) {
  @autoreleasepool {
    static const GlowGPU gpu;
    if (!gpu.glow) return false;
    if (textures_.use_count() != 1 ||
        textures_->input.width != image.width || textures_->input.height != image.height ||
        textures_->small.width != reduced.width || textures_->small.height != reduced.height)
      textures_ = std::make_shared<Textures>(gpu.device, image, reduced);
    auto& f = *textures_;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    [f.input replaceRegion:region mipmapLevel:0 withBytes:src.data() bytesPerRow:image.width * 4];
    auto cmd = [gpu.queue commandBuffer];
    Params p{Step::Threshold, exposure, 0, 0, 0, threshold};
    auto encode = [&](Step step, id<MTLTexture> from, id<MTLTexture> to, id<MTLTexture> extra = nil) {
      auto enc = [cmd computeCommandEncoder];
      if (!enc) throw std::runtime_error("Cannot encode AE glow");
      [enc setComputePipelineState:gpu.glow];
      [enc setTexture:from atIndex:0];
      [enc setTexture:extra ? extra : from atIndex:1];
      [enc setTexture:to atIndex:2];
      p.step = step;
      [enc setBytes:&p length:sizeof(p) atIndex:0];
      Compute::dispatch(enc, to.width, to.height);
    };
    encode(Step::Threshold, f.input, f.even);
    for (int i = 1; i <= 7; ++i) {
      const auto [spacing, samples, opacity] = stage(i, radius);
      auto from = i % 2 ? f.even : f.odd;
      auto to = i % 2 ? f.odd : f.even;
      p.samples = samples;
      p.opacity = opacity;
      encode(Step::Reduce, from, f.small);
      p.interval = spacing / image.width;
      encode(Step::Horizontal, f.small, f.scratch);
      p.interval = spacing / image.height;
      encode(Step::Vertical, f.scratch, f.small);
      encode(Step::Combine, from, to, f.small);
    }
    encode(Step::Screen, f.input, f.even, f.odd);
    if (!Compute::complete(cmd)) throw std::runtime_error("AE glow rendering failed");
    [f.even getBytes:out.data() bytesPerRow:image.width * 4 fromRegion:region mipmapLevel:0];
    return true;
  }
}
}  // namespace qcut::transitions::ae
