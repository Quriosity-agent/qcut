#include "sequence-convergence-blur.hpp"
#include "sequence-convergence-resolve.hpp"
#include "metal-surfaces.hpp"

namespace qcut::transitions {
namespace {

NSString* const source = @R"(
struct Frame { float4 clip [[position]]; float2 uv; };

vertex Frame corners(uint id [[vertex_id]]) {
  uint corner = id ^ 1;
  float2 uv(corner % 2, corner / 2);
  return {float4((uv * 2 - 1) * float2(1, -1), 0, 1), uv};
}

float brightness(float4 color) {
  return dot(color.rgb, float3(.3f, 150.f / 255.f, 28.5f / 255.f));
}

fragment float4 splitBands(Frame p [[stage_in]], texture2d<float> image [[texture(0)]],
                           texture2d<float> key [[texture(1)]], constant float4& cut [[buffer(0)]]) {
  // Preserve bottom-origin raster interpolation up to the luminance threshold.
  // Flipping the vertices instead moves some samples across a subtexel tie.
  float2 uv(p.uv.x, 1.f - p.uv.y);
  float luma = brightness(image.sample(linear, uv));
  float keyed = brightness(key.sample(linear, uv));
  float4 mask = step(cut / 255.f, float4(luma, keyed, luma, luma));
  return float4(1 - mask.rg, mask.ba);
}

fragment float4 applyKey(Frame p [[stage_in]], texture2d<float> image [[texture(0)]],
                         texture2d<float> mask [[texture(1)]]) {
  return image.sample(linear, p.uv) * mask.sample(linear, p.uv).b;
}

fragment float4 blur(Frame p [[stage_in]], texture2d<float> image [[texture(0)]],
                     constant float4& settings [[buffer(0)]]) {
  if (settings.w > 1) p.uv.y = 1.f - p.uv.y;
  float gamma = settings.w > 0 ? 2.2f : 2.4f;
  float spread = settings.w > 0 ? 3.75f : 4.f;
  constexpr float weight = .099735f;
  float norm = weight;
  float4 sum = 0;
  for (int i = 1; i <= int(settings.z); ++i) {
    float2 offset = float(i) * settings.xy;
    float pos = float(i) * spread / settings.z;
    float falloff = weight * exp(-.5f * pos * pos);
    float4 low = pow(image.sample(linear, p.uv - offset), gamma);
    float4 high = pow(image.sample(linear, p.uv + offset), gamma);
    sum += (low + high) * falloff;
    norm += 2.f * falloff;
  }
  // Even the zero-radius downsample makes the transfer-function round trip.
  // Omitting it changes half-byte ties before the remaining seven passes.
  float4 center = pow(image.sample(linear, p.uv), gamma);
  return pow((sum + weight * center) / norm, 1.f / gamma);
}

fragment float4 combine(Frame p [[stage_in]], texture2d<float> image [[texture(0)]],
                        array<texture2d<float>, 8> levels [[texture(1)]],
                        constant float4& settings [[buffer(0)]]) {
  float4 ink = image.sample(linear, p.uv);
  float gain = settings.w;
  float4 transmission = 1;
  for (uint i = 0; i < 8; ++i) {
    float4 aura = levels[i].sample(linear, p.uv);
    transmission *= 1 - saturate(aura * gain * (.25f * float(i + 1)));
  }
  float4 shade = transmission * mix(1.f, transmission, gain);
  ink += (1 - ink) * saturate((1 - shade) * gain / .65f);
  float hi = max(ink.r, max(ink.g, ink.b));
  ink.rgb = clamp(ink.rgb + (ink.rgb - hi) * (.2f * gain), 0.f, ink.a);
  return ink * ink.a;
}

float3 cubeSlice(texture2d<float> cube, float2 position, float layer) {
  float2 tile = float2(fmod(layer, 8.f), floor(layer / 8));
  return cube.sample(linear, (tile * 64 + position + .5f) / 512).rgb;
}

fragment float4 gradePlate(Frame p [[stage_in]], texture2d<float> frame [[texture(0)]],
                           texture2d<float> cube [[texture(1)]], texture2d<float> sparks [[texture(2)]],
                           constant float4& settings [[buffer(0)]]) {
  float4 color = frame.sample(linear, p.uv);
  float3 lookup = color.rgb * 63;
  float3 a = cubeSlice(cube, lookup.xy, floor(lookup.z));
  float3 b = cubeSlice(cube, lookup.xy, ceil(lookup.z));
  color.rgb = mix(color.rgb, mix(a, b, fract(lookup.z)), settings.z);
  float2 crop = settings.xy / max(settings.x, settings.y);
  float2 pos = .5f + (p.uv - .5f) * crop;
  float4 dust = sparks.sample(linear, pos);
  return 1 - (1 - color) * (1 - dust);
}

fragment float4 resolvePlate(Frame p [[stage_in]], texture2d<float> first [[texture(0)]],
                             texture2d<float> second [[texture(1)]], texture2d<float> base [[texture(2)]],
                             texture2d<float> vignette [[texture(3)]], constant float4& settings [[buffer(0)]]) {
  float2 foregroundUV(p.uv.x, 1 - p.uv.y);
  float4 left = first.sample(linear, foregroundUV);
  float4 right = second.sample(linear, foregroundUV);
  float x = (p.uv.x - .5f) * settings.x / settings.y / settings.x;
  // Round the scaled Y offset before recentering. A fused add can cross a subtexel.
  float y = precise::divide(p.uv.y - .5f, settings.y);
  float2 pos = .5f + float2(x, y);
  // The backdrop filter rounds half-subtexels before reversing Y.
  float height = 256 * settings.w;
  pos.y = 1 - floor(pos.y * height + .5f) / height;
  float4 back = base.sample(linear, pos);
  float3 masked = (back.rgb * settings.z) * vignette.sample(linear, p.uv).r;
  float3 combined = mix(masked, right.rgb / max(.001f, right.a), right.a);
  return float4(fma(left.rgb - 1, 1 - combined, 1.f), 1);
}

fragment float4 maskBand(Frame p [[stage_in]], texture2d<float> source [[texture(0)]],
                         texture2d<float> gate [[texture(1)]], constant float4& controls [[buffer(0)]]) {
  uint index = uint(controls.x);
  float2 uv = index ? p.uv : .5f + 1.2f * (p.uv - .5f);
  if (any(uv < 0) || any(uv > 1)) return 0;
  return source.sample(linear, uv) * gate.sample(linear, uv)[index];
}
)";

using Surface = id<MTLTexture>;
using Params = std::array<float, 4>;
constexpr auto intermediate = MTLTextureUsageShaderRead | MTLTextureUsageRenderTarget;

struct LightGPU : ae::Compute {
  id<MTLRenderPipelineState> masks, key, blur, combine, grading, finish, gate;

  LightGPU() : Compute(source), masks(raster(@"corners", @"splitBands")),
               key(raster(@"corners", @"applyKey")), blur(raster(@"corners", @"blur")),
               combine(raster(@"corners", @"combine")),
               grading(raster(@"corners", @"gradePlate")), finish(raster(@"corners", @"resolvePlate")),
               gate(raster(@"corners", @"maskBand")) {}
};

const LightGPU& accelerator() {
  static const LightGPU gpu;
  return gpu;
}

bool draw(id<MTLCommandBuffer> command, id<MTLRenderPipelineState> pipeline, Surface target,
          Params params, std::span<const Surface> textures) {
  auto encoder = ae::targetEncoder(command, target);
  if (!encoder) return false;
  [encoder setRenderPipelineState:pipeline];
  for (std::size_t i = 0; i < textures.size(); ++i)
    [encoder setFragmentTexture:textures[i] atIndex:i];
  [encoder setFragmentBytes:params.data() length:sizeof(params) atIndex:0];
  [encoder drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
  [encoder endEncoding];
  return true;
}

enum class FilterInput { Halo, Band, Threshold };

bool filter(id<MTLCommandBuffer> command, const Sampler& image, Surface src, Surface temp,
            Surface dest, float radius, float dx, float dy, FilterInput input) {
  const float step = std::min(image.width, image.height) / 720.f;
  const float mode = input == FilterInput::Halo ? 0.f : 1.f;
  // Only the first pass reads the bottom-up threshold surface.
  const float firstMode = input == FilterInput::Threshold ? 2.f : mode;
  auto blur = accelerator().blur;
  return draw(command, blur, temp, {dx * step / image.width, 0, radius, firstMode}, std::array{src}) &&
         draw(command, blur, dest, {0, dy * step / image.height, radius, mode}, std::array{temp});
}

void readPixels(Surface surface, Output out) {
  [surface getBytes:out.data() bytesPerRow:surface.width * 4
         fromRegion:MTLRegionMake2D(0, 0, surface.width, surface.height) mipmapLevel:0];
}

}  // namespace

bool ConvergenceBlur::metalMasks(const Sampler& image, const Sampler& small, Pixels source,
                                 Params cutoffs, Output key, Output bands, Output shadow) {
  if (source.size() != image.width * image.height * 4 || key.size() != source.size() ||
      bands.size() != small.width * small.height * 4 || shadow.size() != bands.size()) return false;
  @autoreleasepool {
    const auto& gpu = accelerator();
    if (!gpu.masks || !gpu.key || !gpu.blur || !ae::supportsSharedTextures(gpu.device)) return false;
    auto input = ae::rgbaSurface(gpu.device, image, MTLTextureUsageShaderRead, source);
    auto base = ae::rgbaSurface(gpu.device, image, intermediate);
    auto split = ae::rgbaSurface(gpu.device, small, intermediate);
    auto scratch = ae::rgbaSurface(gpu.device, small, intermediate);
    auto low = ae::rgbaSurface(gpu.device, small, intermediate);
    auto mid = ae::rgbaSurface(gpu.device, small, intermediate);
    if (!input || !base || !split || !scratch || !low || !mid) return false;
    auto command = [gpu.queue commandBuffer];
    // The middle band thresholds the quantized full-size key. The other
    // thresholds operate on the original image sampled at mask resolution.
    const auto gate = [&](Surface keyed, Surface target, Params values, float radius) {
      return draw(command, gpu.masks, split, values, std::array{input, keyed}) &&
             filter(command, image, split, scratch, target, radius, 1, 1, FilterInput::Threshold);
    };
    if (!gate(input, low, {0, 0, cutoffs[0], 0}, 33) ||
        !draw(command, gpu.key, base, {}, std::array{input, low}) ||
        !gate(base, mid, cutoffs, 33) || !gate(input, low, {90, 0, 0, 0}, 16) ||
        !ae::Compute::complete(command)) return false;
    readPixels(base, key);
    readPixels(mid, bands);
    readPixels(low, shadow);
    return true;
  }
}

bool ConvergenceBlur::metalHalo(const Sampler& image, const Sampler& small, Output field,
                                bool initialHighlight, float intensity) {
  if (field.size() != image.width * image.height * 4 || !std::isfinite(intensity) ||
      intensity <= 0) return false;
  @autoreleasepool {
    const auto& gpu = accelerator();
    if (!gpu.blur || !gpu.combine || !ae::supportsSharedTextures(gpu.device)) return false;
    auto temp = ae::rgbaSurface(gpu.device, small, intermediate);
    auto result = ae::rgbaSurface(gpu.device, image, MTLTextureUsageRenderTarget);
    std::array<Surface, levels + 1> layers{};
    layers[0] = ae::rgbaSurface(gpu.device, image, MTLTextureUsageShaderRead, field);
    if (!layers[0] || !temp || !result) return false;
    auto command = [gpu.queue commandBuffer];
    for (unsigned i = 0; i < levels; ++i) {
      const auto [taps, spacing] = haloKernel(i, initialHighlight);
      if (!taps && i) {
        layers[i + 1] = layers[i];
        continue;
      }
      auto dest = ae::rgbaSurface(gpu.device, small, intermediate);
      if (!dest || !filter(command, image, layers[i], temp, dest, taps,
                            glowX * spacing, glowY * spacing, FilterInput::Halo)) return false;
      layers[i + 1] = dest;
    }
    if (!draw(command, gpu.combine, result, {0, 0, 0, intensity}, layers) ||
        !ae::Compute::complete(command)) return false;
    readPixels(result, field);
    return true;
  }
}

bool ConvergenceBlur::metalBand(const Sampler& image, const Sampler& small, Pixels src,
                                Pixels mask, const Sampler& target, Output dest, int layer, int taps) {
  if (layer < 0 || layer > 3 || taps < 0 || taps > maxTaps ||
      src.size() != image.width * image.height * 4 || mask.size() != small.width * small.height * 4 ||
      dest.size() < target.width * target.height * 4 ||
      (layer && (image.width != target.width || image.height != target.height))) return false;
  @autoreleasepool {
    const auto& gpu = accelerator();
    if (!gpu.gate || !gpu.blur || !ae::supportsSharedTextures(gpu.device)) return false;
    auto frame = ae::rgbaSurface(gpu.device, image, MTLTextureUsageShaderRead, src);
    auto alpha = ae::rgbaSurface(gpu.device, small, MTLTextureUsageShaderRead, mask);
    auto band = ae::rgbaSurface(gpu.device, image, intermediate);
    if (!frame || !alpha || !band) return false;
    auto command = [gpu.queue commandBuffer];
    if (!draw(command, gpu.gate, band, {float(layer), 0, 0, 0}, std::array{frame, alpha})) return false;
    if (!layer) {
      auto scratch = ae::rgbaSurface(gpu.device, target, intermediate);
      auto dark = ae::rgbaSurface(gpu.device, target, intermediate);
      if (!scratch || !dark ||
          !filter(command, image, band, scratch, dark, taps, 1, 1, FilterInput::Band))
        return false;
      band = dark;
    }
    if (!ae::Compute::complete(command)) return false;
    readPixels(band, dest);
    return true;
  }
}

bool ConvergenceResolve::metal(const Sampler& image, Output out) const {
  if (out.size() != image.width * image.height * 4 || outgoing.size() != out.size() ||
      incoming.size() != out.size() || background.size() != out.size() ||
      grade.size() != 512 * 512 * 4 || sparks.size() != 720 * 720 * 4 ||
      matte.size() != 500 * 500 * 4 || !(scale > 0) || !std::isfinite(scale) ||
      !std::isfinite(leftGrade) || !std::isfinite(rightGrade) || !std::isfinite(fill)) return false;
  @autoreleasepool {
    const auto& gpu = accelerator();
    if (!gpu.grading || !gpu.finish || !ae::supportsSharedTextures(gpu.device)) return false;
    const auto plate = [&](const Sampler& size, Pixels src) {
      return ae::rgbaSurface(gpu.device, size, MTLTextureUsageShaderRead, src);
    };
    auto cube = plate(Sampler(512, 512), grade);
    auto flecks = plate(Sampler(720, 720), sparks);
    auto mask = plate(Sampler(500, 500), matte);
    auto base = plate(image, background);
    auto left = ae::rgbaSurface(gpu.device, image, intermediate);
    auto right = ae::rgbaSurface(gpu.device, image, intermediate);
    auto result = ae::rgbaSurface(gpu.device, image, MTLTextureUsageRenderTarget);
    if (!cube || !flecks || !mask || !base || !left || !right || !result) return false;
    auto command = [gpu.queue commandBuffer];
    const auto gradeLayer = [&](Pixels src, Surface dest, float intensity) {
      auto input = plate(image, src);
      const Params params{float(image.width), float(image.height), intensity, 0};
      return input && draw(command, gpu.grading, dest, params, std::array{input, cube, flecks});
    };
    const float ratio = double(image.width) / (image.height + .001);
    if (!gradeLayer(outgoing, left, leftGrade) || !gradeLayer(incoming, right, rightGrade) ||
        !draw(command, gpu.finish, result, {ratio, scale, fill, float(image.height)},
              std::array{left, right, base, mask}) || !ae::Compute::complete(command)) return false;
    readPixels(result, out);
    // Resolve in bottom-up raster order so interpolation happens before the Y flip.
    const auto stride = 4 * image.width;
    for (std::size_t y = 0; y < image.height / 2; ++y) {
      auto row = out.begin() + y * stride;
      std::swap_ranges(row, row + stride, out.begin() + (image.height - 1 - y) * stride);
    }
    return true;
  }
}

}  // namespace qcut::transitions
