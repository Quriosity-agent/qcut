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
}  // namespace qcut::transitions::ae
