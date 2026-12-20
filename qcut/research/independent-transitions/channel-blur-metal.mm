#include "ae-metal.hpp"
#include "channel-blur.hpp"

namespace qcut::transitions::channel {
namespace {
NSString* const source = @R"(
float4 soften(texture2d<float> tex, float2 uv, float2 step, bool mirror) {
  constexpr float radius[] = {1.407333f, 3.294215f, 5.351806f, 7.302940f};
  constexpr float weight[] = {.233308f, .135928f, .051383f, .012595f};
  float4 value = tex.sample(linear, uv) * .133571f;
  for (uint i = 0; i < 4; ++i) {
    float2 d = step * radius[i];
    float2 lo = mirror ? fract(1 - abs(2 * fract((uv - d) * .5f) - 1)) : uv - d;
    float2 hi = mirror ? fract(1 - abs(2 * fract((uv + d) * .5f) - 1)) : uv + d;
    value += (tex.sample(linear, lo) + tex.sample(linear, hi)) * weight[i];
  }
  return value;
}

float4 exposed(float4 c, float gain) {
  return float4(min(c.rgb * gain, c.a), c.a);
}

float4 radial(texture2d<float> tex, float2 xy, float2 uv, float strength) {
  float seed = dot(float3(xy.x, tex.get_height() - xy.y, .5f), float3(12.9898f, 78.233f, 151.7182f));
  float phase = fract(sin(seed) * 43758.546875f);
  float3 value = 0;
  float total = 0;
  for (int i = 0; i <= 40; ++i) {
    float t = (i + phase) * .025f;
    float weight = t * (1 - t);
    value += weight * tex.sample(linear, uv + (uv - .5f) * (strength * t)).rgb;
    total += weight;
  }
  return float4(value / total, tex.read(uint2(xy)).a);
}

float4 twist(texture2d<float> tex, float2 d, float2 size, float4 args) {
  float angle = args.x * (length(d) / args.y + args.z);
  float c, s = sincos(angle, c);
  float2 point = c * d + s * float2(d.y, -d.x);
  return tex.sample(linear, .5f + point * args.w / size);
}

float4 zoom(texture2d<float> tex, float2 uv, float2 args) {
  float2 delta = (uv - .5f) * args.x;
  float3 sum = 0;
  for (int k = -10; k <= 10; ++k) {
    float2 point = .5f + delta * (1 + k * args.y);
    sum += tex.sample(linear, 1 - abs(1 - abs(point))).rgb;
  }
  return float4(sum / 21, 1);
}

float4 overlay(texture2d<float> src, float4 bg, float2 uv, float4 p) {
  if (!p.y) uv.y = .5f + (uv.y - .5f) / 1.05f;
  float u = .5f + (uv.x - p.x) * p.z;
  float left = .2f * (1 - uv.y), right = .1f * (p.y ? uv.y : 1 - uv.y);
  float mask = smoothstep(0.f, p.y ? .9f : 1.1f, u * p.w - left) *
               smoothstep(0.f, p.y ? .7f : 1.38f, (1 - u) * p.w - right);
  float4 top = src.sample(linear, float2(u, uv.y));
  top *= mask;
  const float alpha = top.a;
  top.a *= alpha;
  return bg * (1 - alpha) + top;
}

kernel void applyPass(texture2d<float> src [[texture(0)]],
                      texture2d<float, access::write> dst [[texture(1)]],
                      texture2d<float> other [[texture(2)]],
                      constant uint& filter [[buffer(0)]],
                      constant float4& args [[buffer(1)]],
                      uint2 ij [[thread_position_in_grid]]) {
  if (ij.x >= dst.get_width() || ij.y >= dst.get_height()) return;
  const float2 size = float2(dst.get_width(), dst.get_height());
  const float2 xy = float2(ij) + .5f, uv = xy / size;
  float4 c;
  switch (filter) {
    case 0: c = soften(src, uv, args.xy / size, !args.z); break;
    case 1: c = mix(exposed(src.read(ij), args.y), exposed(other.read(ij), args.z), args.x); break;
    case 2: c = radial(src, xy, uv, args.x); break;
    case 3: c = twist(src, xy - .5f * size, size, args); break;
    case 4:
      c = src.read(ij);
      c.r = src.sample(linear, uv + float2(args.x / size.x, 0)).r;
      break;
    case 5: c = zoom(src, uv, args.xy); break;
    case 6:
      c = (args.y ? uv.x >= args.x : uv.x <= args.x) ? other.read(ij) : src.read(ij);
      c += src.read(ij) * (1 - c.a);
      break;
    case 7: c = soften(src, args.xy + (uv - .5f) * args.zw, float2(20.f / size.x, 0), false); break;
    case 8: c = overlay(src, other.read(ij), uv, args); break;
    default: return;
  }
  dst.write(c, ij);
}
)";

struct BlurDevice : ae::Compute {
  id<MTLComputePipelineState> pipeline;
  BlurDevice() : Compute(source), pipeline(compile(@"applyPass")) {}
};

struct Surfaces {
  id<MTLTexture> slots[3]{};
  bool prepare(id<MTLDevice> device, const Sampler& image) {
    for (auto& slot : slots) {
      if (slot.width == image.width && slot.height == image.height) continue;
      auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                  width:image.width height:image.height mipmapped:NO];
      desc.storageMode = MTLStorageModeShared;
      desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
      slot = [device newTextureWithDescriptor:desc];
      if (!slot) return false;
    }
    return true;
  }
};
}  // namespace

bool renderMetal(const Sampler& image, Pixels a, Pixels b, Output out, const Stack& passes) {
  @autoreleasepool {
    static const BlurDevice gpu;
    static thread_local Surfaces pool;
    if (passes.visible().empty()) return false;
    if (!gpu.pipeline || !pool.prepare(gpu.device, image)) return false;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    const auto stride = 4 * image.width;
    auto& textures = pool.slots;
    [textures[0] replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:stride];
    [textures[1] replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:stride];
    auto cmd = [gpu.queue commandBuffer];
    for (const auto& pass : passes.visible()) {
      auto enc = [cmd computeCommandEncoder];
      if (!enc) return false;
      const unsigned filter = static_cast<unsigned>(pass.filter);
      const float args[]{pass.x, pass.y, pass.z, pass.w};
      [enc setComputePipelineState:gpu.pipeline];
      [enc setTexture:textures[pass.input] atIndex:0];
      [enc setTexture:textures[pass.output] atIndex:1];
      unsigned aux = pass.input;
      if (pass.filter == Filter::dissolve || pass.filter == Filter::wipe) aux = 1;
      if (pass.filter == Filter::overlay) aux = 2;
      [enc setTexture:textures[aux] atIndex:2];
      [enc setBytes:&filter length:sizeof(filter) atIndex:0];
      [enc setBytes:args length:sizeof(args) atIndex:1];
      ae::Compute::dispatch(enc, image.width, image.height);
    }
    if (!ae::Compute::complete(cmd)) return false;
    auto result = textures[passes.visible().back().output];
    [result getBytes:out.data() bytesPerRow:stride fromRegion:region mipmapLevel:0];
    return true;
  }
}
}  // namespace qcut::transitions::channel
