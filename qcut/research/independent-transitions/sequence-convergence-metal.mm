#include "sequence-convergence-blur.hpp"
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
  float luma = brightness(image.sample(linear, p.uv));
  float keyed = brightness(key.sample(linear, p.uv));
  float4 mask = step(cut / 255.f, float4(luma, keyed, luma, luma));
  return float4(1 - mask.rg, mask.ba);
}

fragment float4 applyKey(Frame p [[stage_in]], texture2d<float> image [[texture(0)]],
                         texture2d<float> mask [[texture(1)]]) {
  return image.sample(linear, p.uv) * mask.sample(linear, p.uv).b;
}

fragment float4 blur(Frame p [[stage_in]], texture2d<float> image [[texture(0)]],
                     constant float4& settings [[buffer(0)]]) {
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
)";

using Surface = id<MTLTexture>;
using Params = std::array<float, 4>;
constexpr auto intermediate = MTLTextureUsageShaderRead | MTLTextureUsageRenderTarget;

struct LightGPU : ae::Compute {
  id<MTLRenderPipelineState> masks, key, blur, combine;

  LightGPU() : Compute(source), masks(raster(@"corners", @"splitBands")),
               key(raster(@"corners", @"applyKey")), blur(raster(@"corners", @"blur")),
               combine(raster(@"corners", @"combine")) {}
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

bool filter(id<MTLCommandBuffer> command, const Sampler& image, Surface src, Surface temp,
            Surface dest, float radius, float dx, float dy, bool mask) {
  const float step = std::min(image.width, image.height) / 720.f;
  const float mode = mask ? 1.f : 0.f;
  auto blur = accelerator().blur;
  return draw(command, blur, temp, {dx * step / image.width, 0, radius, mode}, std::array{src}) &&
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
             filter(command, image, split, scratch, target, radius, 1, 1, true);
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
                            glowX * spacing, glowY * spacing, false)) return false;
      layers[i + 1] = dest;
    }
    if (!draw(command, gpu.combine, result, {0, 0, 0, intensity}, layers) ||
        !ae::Compute::complete(command)) return false;
    readPixels(result, field);
    return true;
  }
}

}  // namespace qcut::transitions
