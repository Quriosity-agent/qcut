#include "ae-metal.hpp"
#include "bokeh.hpp"

namespace qcut::transitions {
namespace {
NSString* const source = @R"(
float4 prefilter(texture2d<float> src, float2 uv, float2 step) {
  constexpr float weights[] = {.2f, .19f, .17f, .15f, .13f, .11f, .08f, .05f, .02f};
  float4 sum = 0;
  float norm = weights[0];
  for (int i = 1; i <= 8; ++i) {
    float2 d = float(i) * step;
    sum += weights[i] * src.sample(linear, uv + d);
    sum += weights[i] * src.sample(linear, uv - d);
    norm += 2 * weights[i];
  }
  return (sum + weights[0] * src.sample(linear, uv)) / norm;
}

float4 highlights(texture2d<float> src, float2 uv, float intensity, float2 size) {
  float ratio = size.x / size.y;
  float2 offset = float2(0, .875f * intensity * max(ratio, 1.f / ratio) / size.y);
  constexpr int samples = 98;
  float limit = 1;
  for (int i = 0; i < samples; ++i) limit += 1.f / limit;

  float3 sum = 0, total = 0;
  float radius = 1;
  for (int i = 0; i < samples; ++i) {
    // Rotate in square-pixel space and sample only the outer annulus.
    offset.x *= ratio;
    offset = -.73735f * offset + .67539f * float2(-offset.y, offset.x);
    offset.x /= ratio;
    float t = radius / limit;
    if (t > .8f) {
      float2 delta = offset * ((radius - 1) * mix(1.5f, 1.f, t));
      float3 color = src.sample(linear, uv + float2(delta.x, -delta.y)).rgb;
      float3 weight = (.4f + 539.35f * pow(color, 9.f)) *
                      smoothstep(.8f, .9f, t) * smoothstep(-1.f, -.9f, -t);
      sum += color * weight;
      total += weight;
    }
    radius += 1.f / radius;
  }
  return float4(sum / total, src.sample(linear, uv).a);
}

kernel void bokehPass(texture2d<float> src [[texture(0)]], texture2d<float> other [[texture(1)]],
                      texture2d<float, access::write> dst [[texture(2)]],
                      texture2d<float> base [[texture(3)]], constant float4& params [[buffer(0)]],
                      uint2 xy [[thread_position_in_grid]]) {
  float2 size = float2(dst.get_width(), dst.get_height());
  if (any(xy >= uint2(size))) return;
  float2 uv = (float2(xy) + .5f) / size;
  float2 aperture = params.zw;
  float4 c;
  switch (int(params.x)) {
    case 0:
    case 1:
      c = prefilter(src, uv, float2(.6f * params.y / aperture.x, 0));
      if (params.x == 1) c += other.read(xy) * (1 - c.a);
      break;
    case 2:
      c = prefilter(src, uv, float2(0, .6f * params.y / aperture.y));
      break;
    case 3:
      c = highlights(src, uv, params.y, aperture);
      break;
    default:
      c = mix(src.read(xy), other.read(xy), params.y);
      c = mix(base.read(xy), c, c.a);
  }
  dst.write(c, xy);
}
)";

struct BokehDevice : ae::Compute {
  id<MTLComputePipelineState> apply;
  BokehDevice() : Compute(source), apply(compile(@"bokehPass")) {}
};

enum class Step { Horizontal, Accumulate, Vertical, Highlights, Composite };
}  // namespace

struct Bokeh::Frames {
  id<MTLTexture> left, right, history, next, temp, foreground;
  bool hasHistory = false;

  Frames(id<MTLDevice> device, const Sampler& image) {
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                 width:image.width height:image.height mipmapped:NO];
    desc.storageMode = MTLStorageModeShared;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    left = [device newTextureWithDescriptor:desc];
    right = [device newTextureWithDescriptor:desc];
    history = [device newTextureWithDescriptor:desc];
    next = [device newTextureWithDescriptor:desc];
    temp = [device newTextureWithDescriptor:desc];
    foreground = [device newTextureWithDescriptor:desc];
    if (!left || !right || !history || !next || !temp || !foreground)
      throw std::runtime_error("Cannot allocate bokeh textures");
  }
};

Bokeh::Bokeh(std::size_t width, std::size_t height) : image_(width, height) {}
Bokeh::~Bokeh() = default;

void Bokeh::render(Pixels a, Pixels b, Output out, double progress) {
  if (ae::copyEndpoint(image_, a, b, out, progress)) {
    if (frames_) frames_->hasHistory = false;
    return;
  }
  inputs_.prepare(a, b);
  @autoreleasepool {
    static const BokehDevice gpu;
    if (!gpu.apply) throw std::runtime_error("Bokeh needs Metal");
    if (!frames_) frames_ = std::make_unique<Frames>(gpu.device, image_);
    auto& f = *frames_;
    const auto width = image_.width, height = image_.height;
    const auto region = MTLRegionMake2D(0, 0, width, height);
    [f.left replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:width * 4];
    [f.right replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:width * 4];
    const double scale = 720. / std::min(width, height);
    const float w = std::ceil(width * scale), h = std::ceil(height * scale);
    const double t = timeProgress(progress);
    const float strength = 2 * std::min(t, 1 - t);
    const float blend = std::clamp((t - .4) * 5, 0., 1.);
    auto cmd = [gpu.queue commandBuffer];
    auto run = [&](Step op, id<MTLTexture> src, id<MTLTexture> dst, id<MTLTexture> other = nil) {
      auto enc = [cmd computeCommandEncoder];
      if (!enc) throw std::runtime_error("Missing bokeh encoder");
      [enc setComputePipelineState:gpu.apply];
      [enc setTexture:src atIndex:0];
      [enc setTexture:other ? other : src atIndex:1];
      [enc setTexture:dst atIndex:2];
      [enc setTexture:f.left atIndex:3];
      const float args[]{float(op), op == Step::Composite ? blend : strength, w, h};
      [enc setBytes:args length:sizeof(args) atIndex:0];
      ae::Compute::dispatch(enc, width, height);
    };

    // Only A's horizontal target retains the previous frame under translucent pixels.
    run(f.hasHistory ? Step::Accumulate : Step::Horizontal, f.left, f.next, f.history);
    if (blend < 1) {
      run(Step::Vertical, f.next, f.temp);
      run(Step::Highlights, f.temp, f.foreground);
    }
    if (blend > 0) {
      run(Step::Horizontal, f.right, f.temp);
      run(Step::Vertical, f.temp, f.history);
      run(Step::Highlights, f.history, f.right);
    }
    run(Step::Composite, blend == 1 ? f.right : f.foreground, f.temp, f.right);
    f.hasHistory = false;
    if (!ae::Compute::complete(cmd)) throw std::runtime_error("Bokeh render failed");
    [f.temp getBytes:out.data() bytesPerRow:width * 4 fromRegion:region mipmapLevel:0];
    std::swap(f.next, f.history);
    f.hasHistory = true;
  }
}
}  // namespace qcut::transitions

#include "soft-halo-metal.hpp"

#include "sticky-note-metal.hpp"

#include "legacy-shutter-metal.hpp"
