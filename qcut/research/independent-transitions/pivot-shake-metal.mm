#include "ae-keyframes.hpp"
#include "ae-metal.hpp"
#include "pivot-shake.hpp"

namespace qcut::transitions {
namespace {
struct Pose {
  float ax, ay, tx, ty, c, s, cx, cy;
  float arc, unit, extra, opacity;
  unsigned startX, startY, width, height;
};

struct Ease {
  double x1 = .33333333, x2 = .66666667, lead = 0, trail = 0;

  double sample(double fraction, double start, double end) const {
    if (fraction <= 0) return start;
    if (fraction >= 1) return end;
    double lo = 0, hi = 1;
    // The shake clocks use 1e-5 inverse tolerance and absolute handle heights.
    for (int i = 0; i < 17; ++i) {
      const double mid = (lo + hi) / 2;
      if (ae::cubic(0, x1, x2, 1, mid) > fraction) hi = mid;
      else lo = mid;
    }
    return ae::cubic(start, start + lead, end + trail, end, (hi + lo) / 2);
  }
};

Pose pose(double t, bool second, const Sampler& image) {
  struct Key { double frame, dx, dy, angle, scale; };
  constexpr Key left[] = {
      {0, 0, 0, 0, 100}, {4, -72, -60, -8, 100}, {7, 9, 10, 25, 111},
      {9, 9, 10, 25, 111}, {11, -15, -11, -7, 100}, {16, 12, 10, 3, 100}, {19, 0, 0, 0, 100}};
  constexpr Key right[] = {
      {0, 0, 0, 0, 100}, {4, 23, -46, 13, 100}, {7, 0, 6, -25, 111},
      {9, 0, 6, -25, 111}, {11, 9, -11, 7, 100}, {16, 0, 10, -3, 100}, {19, 0, 0, 0, 100}};
  constexpr Ease lead{.33333333, .66666667, 0, -.274047562};
  constexpr Ease kick{1, .66666667, .616607022, -.149096397};
  constexpr Ease stay{1, .66666667, .298192798, -.099397598};
  constexpr Ease motion[] = {lead, kick, {}, {1, .66666667, .298192798}, {}, {.33333333, 5./6}};
  constexpr Ease rotation[] = {lead, kick, stay, {1, 5./6, .298192798}, {1./6, 5./6}, {1./6, 5./6}};
  constexpr Ease zoom[] = {lead, kick, {1, .66666667, .298192798}, {1, .66666667}, {}, {}};
  const double f = t * 19;
  const auto* keys = second ? right : left;
  int i = 0;
  while (i < 5 && f >= keys[i + 1].frame) ++i;
  const auto& a = keys[i];
  const auto& b = keys[i + 1];
  const double u = (f - a.frame) / (b.frame - a.frame);
  // Straight spatial segments interpolate distance, including nonzero speed at the joins.
  const double length = std::hypot(a.dx - b.dx, a.dy - b.dy);
  const double d = length ? motion[i].sample(u, 0, length) / length : 0;
  const double base = second ? 486.3 : 169.3;
  const double x = base + .030352783 + std::lerp(a.dx, b.dx, d);
  const double y = 1089.975341797 + std::lerp(a.dy, b.dy, d);
  constexpr double radians = 3.141592653589793 / 180;
  const double angle = -rotation[i].sample(u, a.angle, b.angle) * radians;
  const double scale = 100 / zoom[i].sample(u, a.scale, b.scale);
  const double blurStart = second ? 2 : 0;
  const double arc = Ease{}.sample((f - blurStart) / (4 - blurStart), 0, 3)
                   + Ease{}.sample((f - 4) / 3, 0, 7)
                   - Ease{.33333333, 0}.sample((f - 11) / 5, 0, 10);
  Pose p{float(base / 720), float(1090. / 1280), float(x / 720), float(y / 1280),
          float(scale * std::cos(angle)), float(scale * std::sin(angle)),
          float((second ? 560. : 178.) / 720), float((second ? 1090. : 1088.) / 1280),
          float(arc * .5 * radians), 720.f / std::min(image.width, image.height),
          second ? 0.f : 1.f, float(Ease{}.sample((f - 7) / 4, 1, 0)), 0, 0, 0, 0};

  // Only blur texels in the rotated crop, including its bilinear footprint.
  const double w = image.width, h = image.height;
  double x0 = 2 * w, y0 = 2 * h, x1 = 0, y1 = 0;
  for (double x : {0., w}) {
    for (double y : {0., h}) {
      const double dx = x - p.tx * w, dy = y - p.ty * h;
      const double u = (p.ax + .5) * w + p.c * dx - p.s * dy;
      const double v = (p.ay + .5) * h + p.s * dx + p.c * dy;
      x0 = std::min(x0, u);
      x1 = std::max(x1, u);
      y0 = std::min(y0, v);
      y1 = std::max(y1, v);
    }
  }
  // Extremely wide or tall frames may wrap outside the doubled canvas.
  if (x0 < 0 || x1 > 2 * w) { x0 = 0; x1 = 2 * w; }
  if (y0 < 0 || y1 > 2 * h) { y0 = 0; y1 = 2 * h; }
  p.startX = unsigned(std::max(0., std::floor(x0) - 2));
  p.startY = unsigned(std::max(0., std::floor(y0) - 2));
  p.width = unsigned(std::min(2 * w, std::ceil(x1) + 2)) - p.startX;
  p.height = unsigned(std::min(2 * h, std::ceil(y1) + 2)) - p.startY;
  return p;
}

NSString* const source = @R"(
struct Pose {
  float ax, ay, tx, ty, c, s, cx, cy;
  float arc, unit, extra, opacity;
  unsigned startX, startY, width, height;
};

constexpr sampler mirror(coord::normalized, address::mirrored_repeat, filter::linear);

struct ExpandedVertex {
  float4 position [[position]];
  float2 uv;
};

vertex ExpandedVertex plane(uint index [[vertex_id]]) {
  const float2 corners[] = {{0, 0}, {1, 0}, {1, 1}, {0, 0}, {1, 1}, {0, 1}};
  float2 corner = corners[index];
  float2 uv = 2 * corner - .5f;
  return {float4(2 * corner.x - 1, 1 - 2 * corner.y, 0, 1), uv};
}

// Odd sizes can land exactly on the mirror seam. Preserve raster interpolation there.
fragment float4 expand(ExpandedVertex v [[stage_in]], texture2d<float> src [[texture(0)]]) {
  float2 r = v.uv - 2 * floor(v.uv * .5f);
  float2 folded = fract(min(r, 2 - r));
  return src.sample(linear, float2(folded.x, 1 - folded.y));
}

kernel void spin(texture2d<float> src [[texture(0)]],
                 texture2d<float, access::write> dst [[texture(1)]],
                 constant Pose& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  xy += uint2(p.startX, p.startY);
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 size(src.get_width(), src.get_height());
  float2 point = ((float2(xy) + .5f) / size) * (size * p.unit);
  float2 center = (size * p.unit) * (.25f + .5f * float2(p.cx, p.cy));
  float2 d = point - center;
  int taps = int(ceil(p.arc * length(d) / 5.f));
  float step = p.arc / (taps + .1f);
  // Variant I includes the final sample pair, variant II uses a strict upper bound.
  taps = min(1000, taps + int(p.extra));
  float4 sum = src.read(uint2(xy.x, src.get_height() - 1 - xy.y));
  for (int i = 1; i <= taps; ++i) {
    float c, s = sincos(i * step, c);
    float2 mid = center + c * d;
    float2 delta = s * float2(-d.y, d.x);
    float2 u = (mid + delta) / (size * p.unit);
    float2 v = (mid - delta) / (size * p.unit);
    sum += src.sample(linear, float2(u.x, 1 - u.y));
    sum += src.sample(linear, float2(v.x, 1 - v.y));
  }
  dst.write(sum / (1 + 2 * taps), xy);
}

kernel void pivot(texture2d<float> first [[texture(0)]], texture2d<float> second [[texture(1)]],
                  texture2d<float, access::write> dst [[texture(2)]],
                  constant Pose& p [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 size(dst.get_width(), dst.get_height());
  uint2 odd = uint2(dst.get_width(), dst.get_height()) & 1u;
  float2 start = float2(xy) + .5f - .5f * float2(odd) - size * float2(p.tx, p.ty);
  float4 top = 0, bottom = 0;
  for (uint i = 0; i <= odd.x; ++i) {
    for (uint j = 0; j <= odd.y; ++j) {
      float2 v = start + float2(i, j);
      float2 uv = (p.c * v + p.s * float2(-v.y, v.x)) / size + float2(p.ax, p.ay);
      uv = uv * .5f + .25f;
      top += quantize(first.sample(mirror, uv));
      bottom += quantize(second.sample(mirror, uv));
    }
  }
  float w = 1.f / ((1 + odd.x) * (1 + odd.y));
  top *= p.opacity * w;
  dst.write(top + (1 - top.a) * bottom * w, xy);
}
)";

struct PivotDevice : ae::Compute {
  id<MTLRenderPipelineState> expand;
  id<MTLComputePipelineState> spin, pivot;
  PivotDevice() : Compute(source), expand(raster(@"plane", @"expand")),
                  spin(compile(@"spin")), pivot(compile(@"pivot")) {}
};
}  // namespace

struct PivotShake::Frames {
  id<MTLTexture> a, b, expanded, first, second;

  Frames(id<MTLDevice> device, const Sampler& image) {
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                 width:image.width height:image.height mipmapped:NO];
    desc.storageMode = MTLStorageModeShared;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    a = [device newTextureWithDescriptor:desc];
    b = [device newTextureWithDescriptor:desc];
    desc.width *= 2;
    desc.height *= 2;
    desc.storageMode = MTLStorageModePrivate;
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageRenderTarget;
    expanded = [device newTextureWithDescriptor:desc];
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    first = [device newTextureWithDescriptor:desc];
    second = [device newTextureWithDescriptor:desc];
    if (!a || !b || !expanded || !first || !second) throw std::runtime_error("Cannot allocate pivot textures");
  }
};

PivotShake::PivotShake(std::size_t width, std::size_t height, std::string_view preset)
    : second_(preset == "pivot-shake-ii"), image_(width, height) {
  if (!second_ && preset != "pivot-shake") throw std::invalid_argument("Unknown pivot shake");
}
PivotShake::~PivotShake() = default;

void PivotShake::render(Pixels a, Pixels b, Output out, double progress) {
  if (ae::copyEndpoint(image_, a, b, out, progress)) return;
  const bool opaque = inputs_.prepare(a, b);
  @autoreleasepool {
    static const PivotDevice gpu;
    if (!gpu.expand || !gpu.spin || !gpu.pivot) throw std::runtime_error("Pivot shake needs Metal");
    if (!frames_) frames_ = std::make_unique<Frames>(gpu.device, image_);
    auto& f = *frames_;
    const auto width = image_.width, height = image_.height;
    const auto region = MTLRegionMake2D(0, 0, width, height);
    const double t = timeProgress(progress);
    Pose p = pose(t, second_, image_);
    auto cmd = [gpu.queue commandBuffer];
    auto expand = [&](id<MTLTexture> src) {
      auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
      pass.colorAttachments[0].texture = f.expanded;
      pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
      pass.colorAttachments[0].storeAction = MTLStoreActionStore;
      auto draw = [cmd renderCommandEncoderWithDescriptor:pass];
      if (!draw) throw std::runtime_error("Missing pivot expansion encoder");
      [draw setRenderPipelineState:gpu.expand];
      [draw setFragmentTexture:src atIndex:0];
      [draw drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:6];
      [draw endEncoding];
    };
    auto run = [&](id<MTLComputePipelineState> pipeline, id<MTLTexture> src, id<MTLTexture> dst,
                   id<MTLTexture> other = nil) {
      auto enc = [cmd computeCommandEncoder];
      if (!enc) throw std::runtime_error("Missing pivot encoder");
      [enc setComputePipelineState:pipeline];
      [enc setTexture:src atIndex:0];
      if (other) [enc setTexture:other atIndex:1];
      [enc setTexture:dst atIndex:other ? 2 : 1];
      [enc setBytes:&p length:sizeof(p) atIndex:0];
      if (pipeline == gpu.spin) ae::Compute::dispatch(enc, p.width, p.height);
      else ae::Compute::dispatch(enc, dst.width, dst.height);
    };

    const bool useA = p.opacity > 0;
    const bool useB = !opaque || p.opacity < 1;
    if (useA) {
      [f.a replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:width * 4];
      expand(f.a);
      run(gpu.spin, f.expanded, f.first);
    }
    if (useB) {
      [f.b replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:width * 4];
      // The first variant exposes the incoming spin earlier under translucent pixels.
      if (!second_ && t * 19 < 7) {
        p.arc = Ease{}.sample(t * 19 / 4, 0, 10) * 3.141592653589793 / 360;
      }
      expand(f.b);
      run(gpu.spin, f.expanded, f.second);
    }
    run(gpu.pivot, useA ? f.first : f.second, f.a, useB ? f.second : f.first);
    if (!ae::Compute::complete(cmd)) throw std::runtime_error("Pivot shake failed");
    [f.a getBytes:out.data() bytesPerRow:width * 4 fromRegion:region mipmapLevel:0];
  }
}
}  // namespace qcut::transitions
