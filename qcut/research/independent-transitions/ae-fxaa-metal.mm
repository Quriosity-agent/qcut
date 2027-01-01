#include <array>
#include "metal-surfaces.hpp"
#ifdef QCUT_METAL_FXAA
#include "ae-vat-panels-metal.hpp"
#endif

namespace qcut::transitions::ae {
namespace {

NSString* const source = @R"(
constant bool fixedGrid [[function_constant(0)]];

struct Screen {
  float4 clip [[position]];
  float2 uv;
};

vertex Screen corner(uint i [[vertex_id]]) {
  float2 uv = float2(i & 1, i >> 1);
  return {float4(2*uv.x - 1, 1 - 2*uv.y, 0, 1), uv};
}

float luminance(texture2d<float> frame, float2 uv) {
  return sqrt(dot(frame.sample(linear, uv).rgb, float3(.299f, .587f, .114f)));
}

struct End {
  float distance, delta;
};

End traceEdge(texture2d<float> frame, float2 start, float2 stride, float middle, float threshold) {
  constexpr float steps[] = {1, 1, 2, 2, 2, 4, 8};
  float2 pos = start;
  float change = 0;
  for (uint i = 0; i < 7; ++i) {
    pos += steps[i] * stride;
    change = luminance(frame, pos) - middle;
    if (abs(change) >= threshold) break;
  }
  float2 delta = abs(pos - start);
  return {delta.x + delta.y, change};
}

// The fixed portrait material fuses each second derivative. A one-ULP
// difference at a diagonal changes the direction of the entire edge trace.
float curvature(float a, float mid, float b, float left, float center, float right) {
  if (fixedGrid) {
    float first = abs(fma(-2.f, left, a));
    float main = abs(fma(-2.f, center, mid));
    return fma(main, 2.f, first) + abs(fma(-2.f, right, b));
  }
  return abs(a - 2*left) + 2*abs(mid - 2*center) + abs(b - 2*right);
}

float2 edgeOffset(texture2d<float> frame, float2 uv, float2 pixel, float c) {
  float2 across = float2(pixel.x, 0), up = float2(0, -pixel.y);
  float s = luminance(frame, uv - up);
  float n = luminance(frame, uv + up);
  float w = luminance(frame, uv - across);
  float e = luminance(frame, uv + across);
  float high = max(c, max(max(n, s), max(w, e)));
  float low = min(c, min(min(n, s), min(w, e)));
  float range = high - low;
  if (range < max(.0312f, high * .125f)) return 0;

  // Read opposite corners together. Reassociation can flip gradient ties.
  float sw = luminance(frame, uv - across - up);
  float ne = luminance(frame, uv + across + up);
  float nw = luminance(frame, uv - across + up);
  float se = luminance(frame, uv + across - up);
  float sx = w + e, sy = s + n, west = sw + nw, east = se + ne;
  float hor = curvature(west, sy, east, w, c, e);
  float ver = curvature(ne + nw, sx, sw + se, n, c, s);
  bool alongX = hor >= ver;
  float first = alongX ? s : w;
  float second = alongX ? n : e;
  bool useFirst = abs(first - c) >= abs(second - c);
  float other = useFirst ? first : second;
  float2 normal = (alongX ? -up : -across) * (useFirst ? 1.f : -1.f);
  float2 tangent = alongX ? across : up;
  float2 start = uv + normal * .5f;
  float gradient = abs(c - other) * .25f;
  float avg = (c + other) * .5f;
  End left = traceEdge(frame, start, -tangent, avg, gradient);
  End right = traceEdge(frame, start, tangent, avg, gradient);
  End near = left.distance < right.distance ? left : right;
  float amount = 0;
  if ((near.delta < 0) != (c < avg))
    amount = .5f - near.distance / (left.distance + right.distance);
  float local = (2 * (sy + sx) + west + east) * (1.f / 12);
  float sub = smoothstep(0.f, range, abs(local - c));
  return normal * max(amount, .75f * sub * sub);
}

fragment float4 filterEdges(Screen point [[stage_in]], texture2d<float> frame [[texture(0)]],
                            constant float2& pixel [[buffer(0)]]) {
  float2 uv = point.uv;
  float2 offset = edgeOffset(frame, uv, pixel, luminance(frame, uv));
  return frame.sample(linear, uv + offset);
}
)";

class EdgeFilter : public Compute {
 public:
  id<MTLRenderPipelineState> pipeline;

  explicit EdgeFilter(bool fixed) : Compute(source) {
    auto values = [MTLFunctionConstantValues new];
    [values setConstantValue:&fixed type:MTLDataTypeBool atIndex:0];
    pipeline = raster(@"corner", @"filterEdges", values);
  }
};

template<bool Fixed>
const EdgeFilter& filter() {
  static const EdgeFilter gpu(Fixed);
  return gpu;
}
}  // namespace

bool metalFxaa(const Sampler& image, Pixels input, Output out, unsigned width, unsigned height) {
  @autoreleasepool {
    const auto& gpu = width ? filter<true>() : filter<false>();
    const std::array<float, 2> pixel = {
        1.f / (width ? width : image.width), 1.f / (height ? height : image.height)};
    return drawSurface(gpu, gpu.pipeline, image, input, out, pixel);
  }
}

namespace {
NSString* const lensKernels = @R"(
struct Quad {
  float4 position [[position]];
  float2 uv;
};

vertex Quad lensVertex(uint id [[vertex_id]]) {
  uint i = id ^ 1;
  float2 uv(i & 1, i >> 1);
  return {float4(2 * uv - 1, 0, 1), uv};
}

vertex Quad edgeVertex(uint id [[vertex_id]]) {
  uint i = id ^ 1;
  float2 uv(i & 1, i >> 1);
  return {float4(2 * uv.x - 1, 1 - 2 * uv.y, 0, 1), uv};
}

float4 tap(texture2d<float> image, float2 uv) {
  // Transform the completed tap. Reassociating the flip with a fractional
  // FXAA offset can change which side of the luminance bound it lands on.
  return image.sample(linear, fma(uv, float2(1, -1), float2(0, 1)));
}

fragment float4 distort(Quad input [[stage_in]], texture2d<float> image [[texture(0)]],
                        constant float4& p [[buffer(0)]]) {
  float2 offset = input.uv - .5f;
  float2 axis = offset * float2(1, p.y / p.x);
  float r2 = dot(axis, axis);
  float scale = 1 / (1 + p.z * sqrt(r2) + p.w * r2);
  // Resolve half-subtexel ties in the authored bottom-origin coordinates.
  float2 lattice = p.xy * 256;
  float2 uv = floor((.5f + offset * scale) * lattice + .5f) / lattice;
  return tap(image, uv);
}

float luma(float4 color) { return dot(color.rgb, float3(.299f, .587f, .114f)); }

fragment float4 smoothLens(Quad input [[stage_in]], texture2d<float> image [[texture(0)]],
                           constant float4& p [[buffer(0)]]) {
  float2 uv = input.uv, pixel = 1 / p.xy;
  float a = luma(tap(image, uv - pixel));
  float b = luma(tap(image, uv + float2(pixel.x, -pixel.y)));
  float c = luma(tap(image, uv + float2(-pixel.x, pixel.y)));
  float d = luma(tap(image, uv + pixel));
  float2 gradient((c + d) - (a + b), (a + c) - (b + d));
  float limit = min(abs(gradient.x), abs(gradient.y)) + max((a + b + c + d) / 32.f, 1.f / 128);
  float2 step = clamp(gradient * (1 / limit), -8.f, 8.f) * pixel;
  float4 inner = (tap(image, uv - step / 6) + tap(image, uv + step / 6)) * .5f;
  float mid = luma(inner);
  // The range check includes a sample near the texture origin, even on the opposite edge.
  float bound = luma(tap(image, uv * pixel));
  if (mid < min(bound, min(min(a, b), min(c, d))) ||
      mid > max(bound, max(max(a, b), max(c, d)))) return inner;
  return .5f * inner + .25f * (tap(image, uv - .5f * step) + tap(image, uv + .5f * step));
}
)";

struct LensGPU : Compute {
  id<MTLRenderPipelineState> distort, smooth;
  LensGPU() : Compute(lensKernels), distort(raster(@"lensVertex", @"distort")),
              smooth(raster(@"edgeVertex", @"smoothLens")) {}
};
}  // namespace

bool metalPincushion(const Sampler& size, Pixels input, Output out, float radial, float curve) {
  if (input.size() != size.width * size.height * 4 || out.size() != input.size() ||
      !std::isfinite(radial) || !std::isfinite(curve)) return false;
  @autoreleasepool {
    static const LensGPU gpu;
    if (!gpu.distort || !gpu.smooth || !supportsSharedTextures(gpu.device)) return false;
    auto frame = rgbaSurface(gpu.device, size, MTLTextureUsageShaderRead, input);
    auto warped = rgbaSurface(gpu.device, size, MTLTextureUsageShaderRead | MTLTextureUsageRenderTarget);
    auto result = rgbaSurface(gpu.device, size, MTLTextureUsageRenderTarget);
    if (!frame || !warped || !result) return false;
    const float params[] = {float(size.width), float(size.height), radial, curve};
    auto command = [gpu.queue commandBuffer];
    const auto draw = [&](id<MTLRenderPipelineState> pipeline, id<MTLTexture> src, id<MTLTexture> dst) {
      auto encoder = targetEncoder(command, dst);
      if (!encoder) return false;
      [encoder setRenderPipelineState:pipeline];
      [encoder setFragmentTexture:src atIndex:0];
      [encoder setFragmentBytes:params length:sizeof(params) atIndex:0];
      [encoder drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
      [encoder endEncoding];
      return true;
    };
    if (!draw(gpu.distort, frame, warped) || !draw(gpu.smooth, warped, result) ||
        !Compute::complete(command)) return false;
    const auto stride = 4 * size.width;
    [result getBytes:out.data() bytesPerRow:stride fromRegion:MTLRegionMake2D(0, 0, size.width, size.height)
           mipmapLevel:0];
    for (std::size_t y = 0; y < size.height / 2; ++y) {
      auto row = out.begin() + y * stride;
      std::swap_ranges(row, row + stride, out.begin() + (size.height - 1 - y) * stride);
    }
    return true;
  }
}
}  // namespace qcut::transitions::ae
