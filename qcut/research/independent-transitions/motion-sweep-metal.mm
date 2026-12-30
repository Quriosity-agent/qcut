#include "metal-surfaces.hpp"
#include "motion-trail.hpp"

namespace qcut::transitions {
namespace {

struct Motion {
  float progress, dx, dy, step = 0;
};

struct MotionGPU final : ae::Compute {
  id<MTLRenderPipelineState> slide, rows, diagonal, spin, zoom;
  id<MTLRenderPipelineState> resize, reflect, shift, blurX, blurY;

  MotionGPU()
      : Compute(@R"(
struct Vertex {
  float4 position [[position]];
  float2 uv;
};

struct Motion {
  float progress, dx, dy, step;
};

vertex Vertex corner(uint i [[vertex_id]]) {
  float2 uv = float2(i & 1, 1 - (i >> 1));
  return {float4(2 * uv.x - 1, 1 - 2 * uv.y, .5f, 1), uv};
}

vertex Vertex reflected(uint i [[vertex_id]]) {
  float2 uv = float2(i & 1, i >> 1);
  return {float4(2 * uv.x - 1, 1 - 2 * uv.y, .5f, 1), float2(uv.x, 1 - uv.y)};
}

float ease(float t) {
  float s = min(t, 1 - t);
  float x = s * s;
  float q = 16 * x * x;
  return t < .5f ? q * s : fma(-q, s, 1.f);
}

fragment float4 vertical(Vertex v [[stage_in]], texture2d<float> a [[texture(0)]],
                         texture2d<float> b [[texture(1)]], constant Motion& m [[buffer(0)]]) {
  bool up = m.dy > 0;
  float t = ease(m.progress);
  // The shared edge belongs to the upper part of the image, even at exact half-pixels.
  float y = v.uv.y - (up ? t : 1 - t);
  bool incoming = up ? y < 0 : y >= 0;
  float2 uv = float2(v.uv.x, 1 - fract(y));
  return incoming ? b.sample(linear, uv) : a.sample(linear, uv);
}

// The coordinate that the pass above compares, bit for bit, in the four bytes of an RGBA8 pixel.
fragment float4 rowBits(Vertex v [[stage_in]]) {
  return unpack_unorm4x8_to_float(as_type<uint>(v.uv.y));
}

fragment float4 resizePlate(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]]) {
  return src.sample(linear, v.uv);
}

fragment float4 shiftPlate(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                           constant Motion& m [[buffer(0)]]) {
  bool horizontal = m.dx != 0;
  bool incoming = m.progress > .5f;
  float shift = (horizontal ? m.dx : m.dy) * (2 * ease(m.progress) - (incoming ? 1 : 0));
  float d = abs((horizontal ? v.uv.x : v.uv.y) + shift);
  float q = incoming ? abs(1.f - d) : 1.f - abs(1.f - d);
  return src.sample(linear, horizontal ? float2(q, v.uv.y) : float2(v.uv.x, q));
}

fragment float4 blurAxis(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                         constant Motion& m [[buffer(0)]]) {
  float t = ease(m.progress);
  float2 delta = m.dx != 0 ? float2(m.step, 0) : float2(0, m.step);
  delta *= min(t, 1 - t);
  float4 sum = 0;
  float total = 0;
  for (int i = 15; i >= -15; --i) {
    float weight = exp(-abs(float(i)) / 800.f);
    sum += weight * src.sample(linear, v.uv + delta * i);
    total += weight;
  }
  sum /= total;
  if (m.dx >= 0) sum.a = 1;
  return sum;
}

// Beyond the second edge the plate repeats the reversed tile.
float2 fold(float2 uv) {
  float2 d = abs(uv);
  return select(d, 1 - fract(d), d > 1);
}

fragment float4 diagonal(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                         constant Motion& m [[buffer(0)]]) {
  float s = min(m.progress, 1 - m.progress);
  float distance = (m.progress > .5f ? -8 : 8) * s * s * s;
  float step = 3 * distance / length(float2(src.get_width(), src.get_height()));
  float2 uv = float2(v.uv.x, 1 - v.uv.y);
  float2 direction = float2(m.dx, -m.dy);
  float3 sum = 0;
  for (int i = -20; i <= 20; ++i) {
    float2 q = fold(uv + direction * (distance + step * i));
    sum += src.sample(linear, float2(q.x, 1 - q.y)).rgb;
  }
  return float4(sum / 41, 1);
}

fragment float4 spin(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                     constant Motion& m [[buffer(0)]]) {
  float s = min(m.progress, 1 - m.progress);
  float amount = 4 * s * s * s;
  if (m.progress > .5f) amount = 1 - (m.dx < 0 ? 2 * s * s : amount);
  float rotation = amount * m.dx * 6.28318530718f;
  float aspect = float(src.get_width()) / src.get_height();
  float2 uv = (v.uv - .5f) * float2(aspect, 1);
  float3 sum = 0;
  for (int i = 1; i <= 15; ++i) {
    float a = rotation - s * .02f * i;
    float c = cos(a), d = sin(a);
    float2 q = float2((uv.x * c - uv.y * d) / aspect, uv.x * d + uv.y * c);
    sum += src.sample(linear, fold(q + .5f)).rgb;
  }
  return float4(sum / 15, 1);
}

fragment float4 forwardZoom(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                            constant Motion& m [[buffer(0)]]) {
  float t = ease(m.progress);
  float scale = (t < .5f - 1e-6f ? 1.f : 2.f) - t;
  float step = min(t, 1 - t) / 36;
  float3 sum = 0;
  for (int i = -10; i <= 10; ++i) {
    float2 q = (v.uv - .5f) * scale * (1 + step * i);
    sum += src.sample(linear, fold(q + .5f)).rgb;
  }
  return float4(sum / 21, 1);
}
)"),
        slide(raster(@"reflected", @"vertical")),
        rows(raster(@"reflected", @"rowBits")),
        diagonal(raster(@"corner", @"diagonal")),
        spin(raster(@"corner", @"spin")),
        zoom(raster(@"corner", @"forwardZoom")),
        resize(raster(@"corner", @"resizePlate")),
        reflect(raster(@"reflected", @"resizePlate")),
        shift(raster(@"reflected", @"shiftPlate")),
        blurX(raster(@"reflected", @"blurAxis")),
        blurY(raster(@"corner", @"blurAxis")) {}

  bool render(const Sampler& grid, Pixels pixels, Output out, const Motion& motion,
              id<MTLRenderPipelineState> trail = nil) const {
    if (!ae::supportsSharedTextures(device)) return false;
    const auto src = ae::rgbaSurface(device, grid, MTLTextureUsageShaderRead, pixels);
    const auto dst = ae::rgbaSurface(device, grid, MTLTextureUsageRenderTarget);
    if (!src || !dst) return false;
    auto command = [queue commandBuffer];
    const auto pass = [&](id<MTLRenderPipelineState> state, id<MTLTexture> input,
                          id<MTLTexture> target) {
      if (!state || !input || !target) return false;
      auto encoder = ae::targetEncoder(command, target);
      if (!encoder) return false;
      [encoder setRenderPipelineState:state];
      [encoder setFragmentTexture:input atIndex:0];
      [encoder setFragmentBytes:&motion length:sizeof(motion) atIndex:0];
      [encoder drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
      [encoder endEncoding];
      return true;
    };
    if (trail) {
      if (!pass(trail, src, dst)) return false;
    } else {
      const Sampler half(std::max<std::size_t>(1, grid.width / 2),
                         std::max<std::size_t>(1, grid.height / 2));
      const auto usage = MTLTextureUsageRenderTarget | MTLTextureUsageShaderRead;
      const auto a = ae::rgbaSurface(device, half, usage);
      const auto b = ae::rgbaSurface(device, half, usage);
      // Horizontal blur resolves a half-size input first. Vertical blur flips on upsample.
      const bool horizontal = motion.dx != 0;
      if ((horizontal && !pass(resize, src, a)) ||
          !pass(shift, horizontal ? a : src, b) ||
          !pass(horizontal ? blurX : blurY, b, a) ||
          !pass(horizontal ? resize : reflect, a, dst)) return false;
    }
    if (!complete(command)) return false;
    [dst getBytes:out.data() bytesPerRow:grid.width * 4
       fromRegion:MTLRegionMake2D(0, 0, grid.width, grid.height) mipmapLevel:0];
    return true;
  }
};

const MotionGPU& motionGPU() {
  static const MotionGPU device;
  return device;
}

}  // namespace

bool renderVerticalMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t, int dy) {
  @autoreleasepool {
    const auto& gpu = motionGPU();
    return ae::drawPair(gpu, gpu.slide, grid, a, b, out, Motion{t, 0, float(dy)});
  }
}

bool metalPushRows(std::span<float> rows, std::size_t width) {
  @autoreleasepool {
    const auto& gpu = motionGPU();
    if (!gpu.rows || !ae::supportsSharedTextures(gpu.device)) return false;
    const auto column = ae::rgbaSurface(gpu.device, Sampler(1, rows.size()), MTLTextureUsageRenderTarget);
    if (!column) return false;
    auto command = [gpu.queue commandBuffer];
    auto encoder = ae::targetEncoder(command, column);
    if (!encoder) return false;
    // Interpolation depends on the viewport. One column of the full-width pass is enough.
    [encoder setViewport:MTLViewport{0, 0, double(width), double(rows.size()), 0, 1}];
    [encoder setRenderPipelineState:gpu.rows];
    [encoder drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
    [encoder endEncoding];
    if (!MotionGPU::complete(command)) return false;
    [column getBytes:rows.data() bytesPerRow:sizeof(float)
          fromRegion:MTLRegionMake2D(0, 0, 1, rows.size()) mipmapLevel:0];
    return true;
  }
}

bool renderSweepMetal(const Sampler& grid, Pixels src, Output out, float t, int dx, int dy) {
  @autoreleasepool {
    const float interval = 3.125f / (dx ? grid.width : grid.height);
    return motionGPU().render(grid, src, out, {t, float(dx), float(dy), interval});
  }
}

bool renderTrailMetal(const Sampler& grid, Pixels src, Output out, float t, int dx, int dy) {
  @autoreleasepool {
    const auto& gpu = motionGPU();
    const auto pipeline = dy ? gpu.diagonal : dx ? gpu.spin : gpu.zoom;
    return pipeline && gpu.render(grid, src, out, {t, float(dx), float(dy)}, pipeline);
  }
}

}  // namespace qcut::transitions
