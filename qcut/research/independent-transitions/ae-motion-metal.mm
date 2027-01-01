#include "ae-centered-zoom.hpp"
#include "ae-graph-motion.hpp"
#include "ae-tilt-shutter.hpp"
#include "ae-pan-shutter.hpp"
#include "ae-print-grain.hpp"
#include "ae-split-slide.hpp"
#include "ae-fading-zoom.hpp"
#include "ae-stretch-shutter.hpp"
#include "ae-gaussian.hpp"
#include "ae-ring-optics.hpp"
#include "ae-metal-blur.hpp"
#include "ae-metal-shutter.hpp"
#include "ae-metal-turbulence.hpp"
#include "ae-shutter-projection.hpp"
#include <type_traits>

namespace qcut::transitions::ae {
namespace {
NSString* const motionSource = @R"(
struct Varying { float4 point [[position]]; float2 uv; };
struct Settings { float offsets[6]; uint taps; float zoomAmount; };

Varying planeVertex(uint id, float vertical) {
  uint n = id ^ 1;
  float2 uv(float(n & 1), float(n / 2));
  return {float4((uv * 2 - 1) * float2(1, vertical), 0, 1), uv};
}

vertex Varying fullFrame(uint id [[vertex_id]]) { return planeVertex(id, 1); }
vertex Varying grainFrame(uint id [[vertex_id]]) { return planeVertex(id, -1); }

float2 grainGradient(float2 cell, float seed) {
  float3 p = fract(cell.xyx * float3(.1031f, .103f, .0973f));
  p += dot(p, p.yzx + (33.33f + seed));
  return 2 * fract((p.x + p.yz) * p.zy) - 1;
}

float paperNoise(float2 uv, float spacing, float seed) {
  float2 tile = floor(uv);
  float2 t = fract(uv);
  float2 curve = t * t * (10 + t * (6*t - 15));
  float a = dot(grainGradient(tile * spacing, seed), t);
  float b = dot(grainGradient((tile + float2(1,0)) * spacing, seed), t - float2(1,0));
  float c = dot(grainGradient((tile + float2(0,1)) * spacing, seed), t - float2(0,1));
  float d = dot(grainGradient((tile + 1) * spacing, seed), t - 1);
  return mix(mix(a,b,curve.x),mix(c,d,curve.x),curve.y);
}

float paperOctave(float2 uv, float count, float seed) {
  float a = paperNoise(uv * count, 500.f / count, seed);
  float b = paperNoise(uv * count, 300.f / count, seed);
  return mix(a,b,.4f);
}

// The primary channel folds each lattice scale into the aspect ratio. Secondary
// channels map onto the plate first, rounding the plate coordinate before division.
float2 grainTexel(float2 uv, float aspect, float scale) {
  return fma(uv, float2(aspect * scale, scale), float2(0.f)) * (1.f / scale);
}

float plateOctave(float2 a, float2 b, float count, float seed, bool particle = false) {
  float first = paperNoise(a * count, 500.f / count, seed);
  float second = paperNoise(b * count, 300.f / count, seed);
  if (particle) return (.5f + .5f * first) * .6f + (.5f + .5f * second) * .4f;
  return fma(.6f, fma(.5f, first, .5f), .4f * fma(.5f, second, .5f));
}

fragment float2 convergenceNoise(Varying pixel [[stage_in]], constant float4* p [[buffer(0)]]) {
  // Keep normalized octaves and the shader reciprocal. Folding this into a
  // signed, byte-scaled field moves some displacement samples across a half byte.
  float power = 2.f / p[1].x;
  float count = exp2(floor(power));
  float2 dye;
  for (int k = 0; k < 2; ++k) {
    float seed = p[0].z + float(k * 2);
    float2 a = k ? grainTexel(pixel.uv, p[0].w, 500.f) : pixel.uv * float2(p[0].x, 1.f);
    float2 b = k ? grainTexel(pixel.uv, p[0].w, 300.f) : pixel.uv * float2(p[0].y, 1.f);
    const float low = plateOctave(a, b, count, seed);
    const float high = plateOctave(a, b, count * 2, seed);
    const float tone = mix(low, high, fract(power));
    dye[k] = fma(tone - .5f, fma(p[1].z, 10.f, 1.f), .5f);
  }
  return ((dye - .5f) * 2.f) * p[1].y;
}

fragment float4 scatterWarp(Varying pixel [[stage_in]], texture2d<float> layer [[texture(0)]],
                            texture2d<float> noise [[texture(1)]], constant float4* p [[buffer(0)]]) {
  uint2 pixelIndex = uint2(pixel.point.xy);
  pixelIndex.y = noise.get_height() - 1 - pixelIndex.y;
  const float2 dir = 1.f - 2.f * noise.read(pixelIndex).rg;
  const float2 offset = p[0].xy * dir;
  const float2 pos = .5f + ((pixel.uv - offset - p[0].zw) - .5f) / p[1].x;
  if (any(pos < 0) || any(pos > 1)) return 0;
  // Footage is top-down. The intermediate band was quantized from the bottom.
  if (p[1].z > 0) return layer.sample(linear, float2(pos.x, 1.f - pos.y));
  const float height = p[1].y * 256.f;
  const float v = 1 - floor(pos.y * height + .5f) / height;
  return layer.sample(linear, float2(pos.x, v));
}

fragment float4 turbulenceWarp(Varying pixel [[stage_in]], texture2d<float> field [[texture(0)]],
                               texture2d<float> layer [[texture(1)]], constant float4& p [[buffer(0)]]) {
  const float2 uv = pixel.uv;
  const float4 noise = field.sample(linear, float2(uv.x, 1 - uv.y));
  const float2 delta = (noise.rb + noise.ga / 255 - .5f) * (p.z / p.xy);
  const float2 mirrored = abs(fract((uv + delta) * .5f + .5f) * 2 - 1);
  const float height = p.y * 256;
  const float v = 1 - floor(mirrored.y * height + .5f) / height;
  return layer.sample(linear, float2(mirrored.x, v));
}

fragment float4 flowWarp(Varying pixel [[stage_in]], texture2d<float> flow [[texture(0)]],
                         texture2d<float> layer [[texture(1)]], constant float4& p [[buffer(0)]]) {
  const float2 size = p.xy;
  const float extent = max(size.x, size.y);
  const float2 uv = pixel.uv;
  const float2 field = .5f + fma(uv, size, -.5f * size) / extent;
  const float2 delta = flow.sample(linear, float2(field.x, 1 - field.y)).rg - .5f;
  const float2 contrast = fma(delta * p.z, 10.f, .5f) - .5f;
  const float2 offset = fma(contrast, p.w, uv) - 1;
  const float2 mirrored = abs((offset - 2 * floor(offset / 2)) - 1);
  // Quantize from the bottom edge before converting to top-down texture rows.
  const float height = size.y * 256.f;
  const float v = 1 - floor(mirrored.y * height + .5f) / height;
  return layer.sample(linear, float2(mirrored.x, v));
}

fragment float particleNoise(Varying pixel [[stage_in]], constant float4* data [[buffer(0)]]) {
  // Preserve UNORM octave rounding and compute the reciprocal here. A CPU
  // round trip through power can move a displacement across half a byte.
  const float4 params = data[0];
  const float3 weights = data[1].xyz;
  const float contrast = data[1].w;
  const float saturation = data[2].x;
  float power = 2.f / max(.1f, params.y);
  float count = exp2(floor(power));
  float2 a = grainTexel(pixel.uv, params.x, 500.f);
  float2 b = grainTexel(pixel.uv, params.x, 300.f);
  float3 dye;
  for (int k = 0; k < 3; ++k) {
    float seed = float(k * 2);
    float2 srcA = k ? a : pixel.uv * float2(params.z, 1.f);
    float2 srcB = k ? b : pixel.uv * float2(params.w, 1.f);
    float low = plateOctave(srcA, srcB, count, seed, true);
    float high = plateOctave(srcA, srcB, 2 * count, seed, true);
    const float tone = mix(low, high, fract(power));
    dye[k] = fma(tone - .5f, 1.f + (contrast > 0 ? 10.f * contrast : contrast), .5f);
  }
  const float2 chroma = (weights.xy / (dot(weights, float3(1.f)) * 50.f)) * (50.f - saturation * 100.f);
  return 2 * dot(dye, float3(1 - chroma.x - chroma.y, chroma)) - 1;
}

fragment float4 paperFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                            constant float4& params [[buffer(0)]]) {
  float4 color = image.read(uint2(pixel.point.xy));
  float2 uv = pixel.uv * float2(float(image.get_width()) / image.get_height(), 1);
  float3 dye;
  for (int k=0;k<3;k++) {
    float seed = float(k*2);
    float g1 = paperOctave(uv, params.y, seed);
    float g2 = paperOctave(uv, 2*params.y, seed);
    dye[k] = .5f + 5.5f * mix(g1,g2,params.z);
  }
  float average = dot(dye,float3(.42f,1.414f,.18f)/2.014f);
  dye = mix(float3(average),dye,params.w*2);
  float lift = .5f*(1-smoothstep(130.f / 255,150.f / 255,dot(color.rgb,float3(.299f,.587f,.114f))));
  float3 grain = color.rgb + min(color.rgb,1-color.rgb)*(2*dye-1);
  grain += lift*(1-grain)*max(2*dye-1,0.f);
  return float4(mix(color.rgb,grain,params.x),color.a);
}

float4 linearColor(float4 color) {
  return float4(pow(color.rgb, 2.2f), color.a);
}

fragment float4 movingZoomFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                                constant float4& p [[buffer(0)]]) {
  float2 uv = pixel.point.xy / float2(image.get_width(), image.get_height());
  float2 delta = (p.xy - uv) * p.z;
  float taps = min(128.f, 5 + 800 * .401626f * (.1f + .9f * length(delta)));
  float4 color = image.read(uint2(pixel.point.xy));
  for (uint i = 1; i <= uint(taps); ++i) color += image.sample(linear, uv + delta * (i / taps));
  return color / (1 + floor(taps));
}

fragment float4 ringPrismFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                               constant float2& p [[buffer(0)]]) {
  float2 delta = pixel.point.xy / float2(image.get_width(), image.get_height()) - .5f;
  float taps = floor(mix(2.f, max(6.f, p.x * sqrt(length(delta))), .36f));
  float4 sum = 0, weights = 0;
  for (uint i = 0; i <= uint(taps); ++i) {
    float t = i / taps;
    float4 tint = float4(t < 1.f / 3.f ? 1.f : 0.f, saturate(t * 9),
                         saturate((t - 2.f / 3.f) * 9), 1.f);
    sum += tint * image.sample(linear, .5f + delta * mix(p.y, 1.f, t));
    weights += tint;
  }
  return sum / weights;
}

fragment float4 gammaFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                           constant float4& p [[buffer(0)]]) {
  const float2 extent(image.get_width(), image.get_height());
  return slideBlur(image, pixel.point.xy / extent, p.xy / extent, p.z);
}

fragment float4 gaussianFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                              constant float4& p [[buffer(0)]]) {
  float2 extent(image.get_width(), image.get_height());
  float2 uv = pixel.point.xy / extent;
  float4 sum = linearColor(image.sample(linear, uv));
  float total = 1;
  for (uint k = 1; k <= uint(p.y); ++k) {
    float t = k / p.y;
    float2 delta = p.zw * (rint(p.x * t * 256) / 256) / extent;
    float weight = exp(-3.125f * t * t);
    if (all(uv >= delta)) {
      sum += weight * linearColor(image.sample(linear, uv - delta));
      total += weight;
    }
    if (all(uv + delta <= 1)) {
      sum += weight * linearColor(image.sample(linear, uv + delta));
      total += weight;
    }
  }
  return float4(pow(sum.rgb / total, 1.f / 2.2f), sum.a / total);
}

fragment float4 blurFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                          constant Settings& p [[buffer(0)]]) {
  if (p.zoomAmount == 0) return motionBlur(image, pixel.uv, p.offsets, p.taps);
  return zoomBlur(image, float2(pixel.uv.x, 1 - pixel.uv.y), p.zoomAmount, .5f);
}

fragment float4 centeredZoomFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                                  constant float2& params [[buffer(0)]]) {
  float2 uv(pixel.uv.x, 1 - pixel.uv.y);
  float2 delta = (uv - float2(.5f, 1 - params.y)) * (.5f * params.x);
  float samples = 50 + 270 * length(delta);
  float2 stepUV = delta / samples;
  float4 sum = image.sample(linear, uv);
  int count = 1;
  for (int i = 1; i <= int(samples); ++i) {
    float2 offset = i * stepUV;
    float2 a = uv - offset;
    float2 b = uv + offset;
    if (all(a >= 0) && all(a <= 1)) {
      sum += image.sample(linear, a);
      ++count;
    }
    if (all(b >= 0) && all(b <= 1)) {
      sum += image.sample(linear, b);
      ++count;
    }
  }
  return sum / count;
}

struct Plane {
  float invScale, cosine, depth, cx, cy, pivotX, pivotY, distance;
};
struct Tilt { Plane frames[6]; uint taps; };

float2 intersectPlane(Plane p, float2 uv) {
  const float y = .5f - uv.y;
  const float denominator = p.cosine + y * p.depth;
  if (denominator <= 0 || p.cosine <= 0) return float2(-10000.f);
  const float k = p.invScale / denominator;
  const float projected = p.distance * p.cosine + (.5f - p.cy) * p.depth;
  const float2 point(p.pivotX + (uv.x - .5f) * k * projected + (.5f - p.cx) * p.invScale,
                     p.pivotY - (p.cy - uv.y + y * (p.distance - 1)) * k);
  return any(abs(point - .5f) > 5.f) ? float2(-10000.f) : point;
}

float exposurePhase(float2 uv, uint k, uint taps) {
  const float2 seed((k + uv.x) * 13.517f, k * (uv.y * 13.517f));
  return float(k) / (taps - 1) + jitter(seed) / taps;
}

fragment float4 tiltFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                          constant Tilt& tilt [[buffer(0)]]) {
  float2 point = pixel.point.xy / float2(image.get_width(), image.get_height());
  float2 trajectory[6];
  for (uint i = 0; i < 6; ++i) trajectory[i] = intersectPlane(tilt.frames[i], point);
  float4 sum = 0;
  for (uint k = 0; k < tilt.taps; ++k) {
    const float t = exposurePhase(pixel.uv, k, tilt.taps) * 5;
    const int lo = clamp(int(t), 0, 4);
    float2 uv = mix(trajectory[lo], trajectory[lo + 1], t - lo);
    if (all(uv >= 0.f) && all(uv <= 1.f)) sum += image.sample(linear, uv);
  }
  return sum / tilt.taps;
}

struct Stretch { float4 frames[6]; uint minimum, maximum; };

fragment float4 stretchFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                             constant Stretch& p [[buffer(0)]]) {
  const float2 point = pixel.point.xy / float2(image.get_width(), image.get_height());
  float2 path[6];
  for (uint i = 0; i < 6; ++i)
    path[i] = (point - p.frames[i].xy) * p.frames[i].zw + .5f;
  const float travel = distance(path[0], path[5]);
  const uint taps = p.minimum + uint((p.maximum - p.minimum) * smoothstep(0.f, .2f, travel));
  float4 sum = 0;
  for (uint k = 0; k < taps; ++k) {
    const float phase = exposurePhase(pixel.uv, k, taps) * 5;
    const int lo = clamp(int(phase), 0, 4);
    const float2 uv = mix(path[lo], path[lo + 1], phase - lo);
    sum += image.sample(linear, mirrorFold(uv));
  }
  return sum / taps;
}

fragment float4 fadingFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                            constant float2& p [[buffer(0)]]) {
  const float2 uv = pixel.point.xy / float2(image.get_width(), image.get_height());
  const float2 travel = (.5f - uv) * p.x;
  const float count = 50.f + 270.f * length(travel);
  const float2 step = travel / count;
  const float ratio = exp(p.y / count);
  float4 sum = image.read(uint2(pixel.point.xy));
  float total = 1, weight = 1;
  for (int i = 1; i <= int(count); ++i) {
    weight *= ratio;
    total += weight;
    sum += weight * image.sample(linear, uv + step * i);
  }
  return sum / total;
}

struct Pose { float cx, cy, inverseScale; };
struct Pan { Pose frames[11]; uint maximum; float minimum; uint dither; };

struct SplitSettings { float2 taps[53]; float scale, pan, count; uint crop; };

fragment float4 splitSlideFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                                constant SplitSettings& cfg [[buffer(0)]]) {
  const float2 size(image.get_width(), image.get_height());
  const float2 point = pixel.point.xy / size - .5f;
  if (cfg.crop) {
    const float2 uv = .5f + point / cfg.scale - float2(0, cfg.pan);
    return any(uv < 0) || any(uv > 1) ? float4(0) : image.sample(linear, uv);
  }

  float4 sum = 0;
  for (uint k = 0; k < 53; ++k) {
    const float2 tap = cfg.taps[k];
    const float2 uv = .5f + (point + float2(0, tap.y)) * tap.x;
    sum += image.sample(linear, mirrorFold(uv));
  }
  return sum / cfg.count;
}

fragment float4 panFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                         constant Pan& pan [[buffer(0)]]) {
  const float2 point = pixel.point.xy / float2(image.get_width(), image.get_height());
  float2 trajectory[11];
  for (uint i = 0; i < 11; ++i) {
    const Pose pose = pan.frames[i];
    trajectory[i] = (point - float2(pose.cx, pose.cy)) * pose.inverseScale + .5f;
  }
  float4 sum = 0;
  const float travel = length(trajectory[10] - trajectory[0]);
  const uint taps = uint(mix(pan.minimum, float(pan.maximum), smoothstep(0.f, .2f, travel)));
  for (uint k = 0; k < taps; ++k) {
    const float phase = pan.dither ? exposurePhase(pixel.uv, k, taps) : float(k) / (taps - 1);
    const float t = phase * 10;
    const int lo = clamp(int(t), 0, 9);
    const float2 uv = mix(trajectory[lo], trajectory[lo + 1], t - lo);
    sum += image.sample(linear, mirrorFold(uv));
  }
  return sum / taps;
}
)";

struct MotionGPU : Compute {
  id<MTLRenderPipelineState> pipeline, radial;
  id<MTLRenderPipelineState> tilt, projected, overlay;
  id<MTLRenderPipelineState> pan;
  id<MTLRenderPipelineState> slide;
  id<MTLRenderPipelineState> zoom;
  id<MTLRenderPipelineState> stretch;
  id<MTLRenderPipelineState> fading;
  id<MTLRenderPipelineState> movingZoom;
  id<MTLRenderPipelineState> ringPrism;
  id<MTLRenderPipelineState> gamma;
  id<MTLRenderPipelineState> gaussian;
  id<MTLRenderPipelineState> grain;
  id<MTLRenderPipelineState> particleGrain, convergenceGrain, red, warp, scatter;
  id<MTLRenderPipelineState> turbulenceBottom, turbulenceTop;
  MotionGPU() : Compute(withBlur(withProjectedShutter(motionSource))), pipeline(raster(@"fullFrame", @"blurFrame")),
                radial(raster(@"grainFrame", @"blurFrame")),
                tilt(raster(@"fullFrame", @"tiltFrame")),
                projected(raster(@"grainFrame", @"shutterFrame")),
                overlay(raster(@"fullFrame", @"projectedOverlay")),
                pan(raster(@"fullFrame", @"panFrame")),
                slide(raster(@"fullFrame", @"splitSlideFrame")),
                zoom(raster(@"fullFrame", @"centeredZoomFrame")),
                stretch(raster(@"fullFrame", @"stretchFrame")),
                fading(raster(@"fullFrame", @"fadingFrame")),
                movingZoom(raster(@"fullFrame", @"movingZoomFrame")),
                ringPrism(raster(@"fullFrame", @"ringPrismFrame")),
                gamma(raster(@"fullFrame", @"gammaFrame")),
                gaussian(raster(@"fullFrame", @"gaussianFrame")),
                grain(raster(@"fullFrame", @"paperFrame")),
                particleGrain(raster(@"grainFrame", @"particleNoise", nil, MTLPixelFormatInvalid,
                                     1, MetalBlend::Replace, MTLPixelFormatR32Float)),
                convergenceGrain(raster(@"grainFrame", @"convergenceNoise", nil, MTLPixelFormatInvalid,
                                        1, MetalBlend::Replace, MTLPixelFormatRG32Float)),
                red(raster(@"grainFrame", @"projectedRed", nil, MTLPixelFormatInvalid,
                           1, MetalBlend::Replace, MTLPixelFormatR32Float)),
                warp(raster(@"grainFrame", @"flowWarp")),
                scatter(raster(@"grainFrame", @"scatterWarp")),
                turbulenceBottom(raster(@"grainFrame", @"turbulenceWarp")),
                turbulenceTop(raster(@"fullFrame", @"turbulenceWarp")) {}
};

const MotionGPU& motionGPU() {
  static const MotionGPU gpu;
  return gpu;
}

// The lattice and projected shutter interpolate UV from the bottom edge.
// Flipping the varying before jitter changes the sample phase.
template<class T>
void invertRows(std::span<T> out, std::size_t stride, std::size_t height) {
  const auto row = [&](std::size_t y) { return out.begin() + y * stride; };
  for (std::size_t y = 0; y < height / 2; ++y)
    std::swap_ranges(row(y), row(y + 1), row(height - y - 1));
}

template<class Parameters, class T>
bool motionPass(const Sampler& image, Pixels src, std::span<T> out, const Parameters& params,
                id<MTLRenderPipelineState> MotionGPU::*passType, const Parameters* second = nullptr,
                const Sampler* inputSize = nullptr, Pixels background = {}) {
  @autoreleasepool {
    const auto& gpu = motionGPU();
    auto pipeline = gpu.*passType;
    if (!pipeline) return false;
    constexpr bool color = std::is_same_v<T, std::uint8_t>;
    constexpr bool pair = std::is_same_v<T, std::array<float, 2>>;
    static_assert(color || pair || std::is_same_v<T, float>);
    constexpr bool plate = std::is_same_v<Parameters, ShutterProjection> && !color;
    if constexpr (!color) {
      if (second || out.size() != image.width * image.height || (!plate && !src.empty())) return false;
    }
    constexpr auto field = pair ? MTLPixelFormatRG32Float : MTLPixelFormatR32Float;
    constexpr auto format = color ? MTLPixelFormatRGBA8Unorm : field;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:format
                                                                  width:image.width height:image.height mipmapped:NO];
    id<MTLTexture> input = nil, base = nil;
    if constexpr (color || plate) {
      desc.pixelFormat = MTLPixelFormatRGBA8Unorm;
      desc.usage = MTLTextureUsageShaderRead;
      if (!background.empty()) {
        base = [gpu.device newTextureWithDescriptor:desc];
        if (!base) return false;
        [base replaceRegion:region mipmapLevel:0 withBytes:background.data() bytesPerRow:image.width * 4];
      }
      const auto& source = inputSize ? *inputSize : image;
      desc.width = source.width;
      desc.height = source.height;
      if (second) desc.usage |= MTLTextureUsageRenderTarget;
      input = [gpu.device newTextureWithDescriptor:desc];
      if (!input) return false;
      [input replaceRegion:MTLRegionMake2D(0, 0, source.width, source.height)
               mipmapLevel:0 withBytes:src.data() bytesPerRow:source.width * 4];
      desc.width = image.width;
      desc.height = image.height;
      desc.pixelFormat = format;
    }
    if (!second) desc.usage = MTLTextureUsageRenderTarget;
    auto result = [gpu.device newTextureWithDescriptor:desc];
    if (!result) return false;
    auto command = [gpu.queue commandBuffer];
    const auto encode = [&](id<MTLTexture> from, id<MTLTexture> to, const Parameters& settings) {
      auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
      pass.colorAttachments[0].texture = to;
      pass.colorAttachments[0].storeAction = MTLStoreActionStore;
      auto enc = [command renderCommandEncoderWithDescriptor:pass];
      if (!enc) return false;
      [enc setRenderPipelineState:pipeline];
      if (from) [enc setFragmentTexture:from atIndex:0];
      if (base) [enc setFragmentTexture:base atIndex:1];
      else if constexpr (std::is_same_v<Parameters, ShutterProjection>)
        [enc setFragmentTexture:from atIndex:1];
      [enc setFragmentBytes:&settings length:sizeof(settings) atIndex:0];
      [enc drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
      [enc endEncoding];
      return true;
    };
    if (!encode(input, result, params)) return false;
    if (second && !encode(result, input, *second)) return false;
    if (!Compute::complete(command)) return false;
    auto finalTexture = second ? input : result;
    const auto stride = image.width * (color ? 4 : sizeof(T));
    [finalTexture getBytes:out.data() bytesPerRow:stride fromRegion:region mipmapLevel:0];
    // Keep displacement in the authored raster orientation through UV interpolation.
    // Reversing vertices instead changes subtexel ties before mirror addressing.
    if constexpr (!color) {
      invertRows(out, image.width, image.height);
    } else if (pipeline == gpu.warp || pipeline == gpu.scatter || pipeline == gpu.turbulenceBottom) {
      invertRows(out, image.width * 4, image.height);
    }
    return true;
  }
}
}  // namespace

bool Turbulence::metalWarp(const Sampler& image, Pixels src, Output out, const Sampler& plane,
                           Pixels field, float scale) const {
  if (!reflect || pinEdges || origin == WarpOrigin::Texel || !std::isfinite(scale) ||
      src.size() != image.width * image.height * 4 || out.size() != src.size() ||
      field.size() != plane.width * plane.height * 4 || !supportsSharedTextures(motionGPU().device)) return false;
  const auto pass = origin == WarpOrigin::Bottom ? &MotionGPU::turbulenceBottom : &MotionGPU::turbulenceTop;
  const std::array params{float(image.width), float(image.height), scale, 0.f};
  return motionPass<std::array<float, 4>>(image, field, out, params, pass, nullptr, &plane, src);
}

bool Turbulence::metalDisplacement(const Sampler& plane, Output out, const RasterGrid& grid) const {
  @autoreleasepool {
    static const TurbulenceGPU gpu;
    return gpu.draw(*this, plane, out, grid);
  }
}

bool metalParticleGrain(const Sampler& image, std::span<float> noise, float power) {
  // The shader clamps scale at 0.1. Higher explicit powers need the CPU path.
  if (!(power > 0 && power <= 20)) return false;
  return metalParticleGrain(image, noise, ParticleGrain{2 / power});
}

bool metalParticleGrain(const Sampler& image, std::span<float> noise, ParticleGrain style) {
  const auto [x, y] = PrintGrain::displacementScale(image);
  const std::array params{float(image.width) / image.height, style.scale, x, y,
                          1.414f, .18f, .42f, style.contrast, style.saturation, 0.f, 0.f, 0.f};
  return motionPass(image, {}, noise, params, &MotionGPU::particleGrain);
}

bool metalConvergenceScatter(const Sampler& image, Pixels noise, const Sampler& layer, Pixels base,
                             Output dst, std::array<float, 4> shift, float scale,
                             ScatterInput input) {
  if (noise.size() != image.width * image.height * 4 || dst.size() != noise.size() ||
      base.size() < layer.width * layer.height * 4 || scale <= 0 || !std::isfinite(scale) ||
      !std::all_of(shift.begin(), shift.end(), [](float v) { return std::isfinite(v); })) return false;
  const float topDown = input == ScatterInput::Footage ? 1.f : 0.f;
  const std::array params{shift[0], shift[1], shift[2], shift[3], scale, float(layer.height),
                          topDown, 0.f};
  return motionPass<std::array<float, 8>>(image, base, dst, params, &MotionGPU::scatter, nullptr, &layer, noise);
}

bool metalConvergenceFlow(const Sampler& image, Pixels layer, const Sampler& flow, Pixels map,
                          Output dst, float warp) {
  if (layer.size() != image.width * image.height * 4 || dst.size() != layer.size() ||
      map.size() != flow.width * flow.height * 4 || !std::isfinite(warp)) return false;
  const std::array params{float(image.width), float(image.height), warp, .3f};
  return motionPass<std::array<float, 4>>(image, map, dst, params, &MotionGPU::warp, nullptr, &flow, layer);
}

bool metalConvergenceOffsets(const Sampler& image, std::span<std::array<float, 2>> noise, float seed) {
  const auto [x, y] = PrintGrain::displacementScale(image);
  const std::array params{x, y, seed, float(image.width) / image.height, .22f, .08f, 1.f, 0.f};
  return motionPass(image, {}, noise, params, &MotionGPU::convergenceGrain);
}

bool metalPaperGrain(const Sampler& image, Pixels src, Output dst, const std::array<float, 4>& params) {
  return motionPass(image, src, dst, params, &MotionGPU::grain);
}

bool metalCenteredZoom(const Sampler& image, Pixels src, Output dst, float amount, float centerY) {
  return motionPass(image, src, dst, std::array{amount, centerY}, &MotionGPU::zoom);
}

bool metalMovingZoom(const Sampler& image, Pixels src, Output out, UV center, float amount) {
  return motionPass(image, src, out, std::array{center.u, center.v, amount, 0.f}, &MotionGPU::movingZoom);
}

bool metalRingPrism(const Sampler& image, Pixels src, Output out, float scale, float amount) {
  const std::array params{320 * (scale - 1), 1 / (1 + (scale - 1) * amount)};
  return motionPass(image, src, out, params, &MotionGPU::ringPrism);
}

bool metalGammaBlur(const Sampler& image, Pixels src, Output dst, int radius) {
  const float spacing = std::min(image.width, image.height) / 720.f;
  const std::array horizontal{spacing, 0.f, float(radius), 0.f};
  const std::array vertical{0.f, spacing, float(radius), 0.f};
  return motionPass(image, src, dst, horizontal, &MotionGPU::gamma, &vertical);
}

bool metalFullGaussian(const Sampler& image, Pixels src, Output dst, float radius, float amount) {
  const std::array horizontal{radius, amount, 1.f, 0.f}, vertical{radius, amount, 0.f, 1.f};
  return motionPass(image, src, dst, horizontal, &MotionGPU::gaussian, &vertical);
}

bool metalFadingZoom(const Sampler& image, Pixels input, Output output, float amount, float falloff) {
  return motionPass(image, input, output, std::array{amount, falloff}, &MotionGPU::fading);
}

bool StretchShutter::metal(const Sampler& image, Pixels source, Output output,
                           const std::array<Pose, 6>& poses, unsigned minimum, unsigned maximum) {
  struct alignas(16) Stretch {
    std::array<Pose, 6> poses;
    unsigned minimum, maximum;
  };
  static_assert(sizeof(Pose) == 16 && sizeof(Stretch) == 112);
  return motionPass(image, source, output, Stretch{poses, minimum, maximum}, &MotionGPU::stretch);
}

bool MotionBlur::metal(const Sampler& image, Pixels src, Output out, RadialTarget target) const {
  static_assert(sizeof(MotionBlur) == 32);
  // Tap jitter hashes the interpolated UV before the texture pass flips its rows.
  if (!zoomAmount || target == RadialTarget::Canvas)
    return motionPass(image, src, out, *this, &MotionGPU::pipeline);
  if (!motionPass(image, src, out, *this, &MotionGPU::radial)) return false;
  invertRows(out, image.width * 4, image.height);
  return true;
}

bool ShutterProjection::metalRed(const Sampler& plate, Pixels src, const Sampler& image,
                                 std::span<float> out) const {
  if (src.size() != plate.width * plate.height * 4) return false;
  return motionPass<ShutterProjection>(image, src, out, *this, &MotionGPU::red, nullptr, &plate);
}

static bool projectFrame(const ShutterProjection& camera, const Sampler& image, Pixels src,
                         const Sampler& reduced, Output out, Pixels background, bool bottomUp) {
  static_assert(sizeof(ShutterProjection) == 368);
  if (src.size() != image.width * image.height * 4 || out.size() != reduced.width * reduced.height * 4 ||
      (!background.empty() && background.size() != out.size()) || camera.taps < 1 || camera.taps > 64)
    return false;
  if (!bottomUp && camera.taps == 1 && camera.twoSided && !camera.border && !background.empty()) {
    // Match the uploaded plate's orientation before interpolation. Reflecting v
    // in the shader changes the filtering weights on narrow paper edges.
    std::vector<std::uint8_t> plate(src.size());
    const auto stride = image.width * 4;
    for (std::size_t y = 0; y < image.height; ++y)
      std::copy_n(src.data() + y * stride, stride, plate.data() + (image.height - 1 - y) * stride);
    return motionPass<ShutterProjection>(reduced, plate, out, camera, &MotionGPU::overlay, nullptr,
                                         &image, background);
  }
  auto params = camera;
  params.composite = !background.empty();
  if (!motionPass<ShutterProjection>(reduced, src, out, params, &MotionGPU::projected, nullptr,
                                     &image, background)) return false;
  if (!bottomUp) invertRows(out, reduced.width * 4, reduced.height);
  return true;
}

bool ShutterProjection::metal(const Sampler& image, Pixels src, const Sampler& reduced, Output out,
                              Pixels background) const {
  return projectFrame(*this, image, src, reduced, out, background, false);
}

bool ShutterProjection::metalBottomUp(const Sampler& image, Pixels src, const Sampler& reduced,
                                      Output out, Pixels background) const {
  return projectFrame(*this, image, src, reduced, out, background, true);
}

bool TiltShutter::metal(const Sampler& image, Pixels src, Output out,
                        const std::array<Plane, 6>& planes, unsigned taps) {
  struct Tilt {
    std::array<Plane, 6> planes;
    unsigned taps;
  };
  static_assert(sizeof(Tilt) == 196);
  return motionPass(image, src, out, Tilt{planes, taps}, &MotionGPU::tilt);
}

bool SplitSlide::metal(const Sampler& image, Pixels source, Output out, float scale,
                       float pan, const Trajectory& trajectory) {
  struct alignas(8) Settings {
    Trajectory taps;
    float scale, pan, count;
    unsigned crop;
  };
  static_assert(sizeof(Settings) == 440);
  // Keep the cropped intermediate in RGBA8 so both backends quantize before resampling.
  const Settings crop{trajectory, scale, pan, count, 1}, blur{trajectory, scale, pan, count, 0};
  return motionPass(image, source, out, crop, &MotionGPU::slide, &blur);
}

bool PanShutter::metal(const Sampler& image, Pixels src, Output out,
                       const Trajectory& poses, unsigned maximum, float minimum, bool dither) {
  struct Pan {
    Trajectory poses;
    unsigned maximum;
    float minimum;
    unsigned dither;
  };
  static_assert(sizeof(Pan) == 144);
  return motionPass(image, src, out, Pan{poses, maximum, minimum, dither}, &MotionGPU::pan);
}

}  // namespace qcut::transitions::ae
