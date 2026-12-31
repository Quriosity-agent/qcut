#include <cstring>
#include "ae-inputs.hpp"
#include "metal-surfaces.hpp"
#include "axis-motion.hpp"
#include "geometry.hpp"
#include "move-left.hpp"

namespace qcut::transitions {
namespace {

struct RadialGPU final : ae::Compute {
  id<MTLRenderPipelineState> zoom, iris, doors, slide, scan;

  RadialGPU()
      : Compute(@R"(
struct Vertex {
  float4 position [[position]];
  float2 uv;
};

vertex Vertex corner(uint i [[vertex_id]]) {
  float2 uv = float2(i & 1, i >> 1);
  return {float4(2 * uv.x - 1, 1 - 2 * uv.y, .5f, 1), uv};
}

vertex Vertex irisCorner(uint i [[vertex_id]]) {
  float2 uv = float2(i & 1, i >> 1);
  // Flipping after interpolation can move the hard boundary by one texel.
  return {float4(2 * uv.x - 1, 1 - 2 * uv.y, .5f, 1), float2(uv.x, 1 - uv.y)};
}

vertex Vertex slideCorner(uint i [[vertex_id]]) {
  // Start at the lower left so both triangles agree on the half-pixel seam.
  float2 uv = float2(i & 1, 1 - (i >> 1));
  return {float4(2 * uv.x - 1, 1 - 2 * uv.y, .5f, 1), uv};
}

fragment float4 slideHorizontal(Vertex v [[stage_in]], texture2d<float> a [[texture(0)]],
                                texture2d<float> b [[texture(1)]], constant float& progress [[buffer(0)]]) {
  float t = abs(progress);
  // Moving the quintic to the CPU changes the sampler's subpixel rounding.
  float s = min(t, 1 - t);
  float square = s * s;
  float quartic = 16 * square * square;
  float edge = t < .5f ? quartic * s : fma(-quartic, s, 1.f);
  bool left = progress < 0;
  float u = v.uv.x + (left ? edge : -edge);
  // The outgoing image still covers an exact seam, with the UV wrapped to zero.
  bool incoming = left ? u > 1 : u < 0;
  float2 uv = float2(fract(u), v.uv.y);
  return float4((incoming ? b.sample(linear, uv) : a.sample(linear, uv)).rgb, 1);
}

fragment uint scanMask(Vertex v [[stage_in]], constant float2& size [[buffer(0)]],
                       constant float& t [[buffer(1)]]) {
  const float2 radius = fma(v.uv, size, -.5f * size);
  const float2 axis(0, -.5f * size.y);
  const float cosine = dot(axis, radius) / (length(axis) * length(radius));
  const float arc = acos(cosine) * 57.2957795131f;
  const float degrees = v.uv.x > .5f ? 360 - arc : arc;
  return degrees < t * 360;
}

fragment float4 closeIris(Vertex v [[stage_in]], texture2d<float> a [[texture(0)]],
                          texture2d<float> b [[texture(1)]], constant float& t [[buffer(0)]]) {
  float2 size = float2(a.get_width(), a.get_height());
  float2 delta = fma(v.uv, size, -.5f * size);
  float radius = (1 - t) * length(size) * .5f;
  uint2 pixel = uint2(v.position.xy);
  return length(delta) < radius ? a.read(pixel) : b.read(pixel);
}

bool insideStage(float2 uv) { return all(uv > 0) && all(uv < 1); }

fragment float4 openStage(Vertex v [[stage_in]], texture2d<float> a [[texture(0)]],
                          texture2d<float> b [[texture(1)]], constant float& t [[buffer(0)]]) {
  float2 uv = float2(v.uv.x, 1 - v.uv.y);
  float edge = 2 * abs(uv.x - .5f);
  if (edge > t) {
    float scale = 1 / (1 + .4f * t * ((1 + t) - edge));
    float x = uv.x + (uv.x < .5f ? t : -t) * .5f;
    float y = fma(uv.y - .5f * scale, scale, .5f * scale);
    return a.sample(linear, float2(x, 1 - y));
  }
  float2 screen = (uv - .5f) * (1 + 2 * (1 - t)) + .5f;
  if (insideStage(screen)) return b.sample(linear, float2(screen.x, 1 - screen.y));

  // The reflection mask and the flipped texture coordinate round independently.
  float reflected = fma(-1.2f, screen.y, -.02f);
  if (!insideStage(float2(screen.x, reflected))) return float4(0, 0, 0, 1);
  float sampleY = fma(1.2f, screen.y, 1.02f);
  return float4(b.sample(linear, float2(screen.x, sampleY)).rgb * (.4f * (1 - reflected)), 1);
}

fragment float4 radial(Vertex v [[stage_in]], texture2d<float> a [[texture(0)]],
                       texture2d<float> b [[texture(1)]], constant float& t [[buffer(0)]]) {
  // Multiplying interpolated UVs by the image size perturbs the phase at large resolutions.
  float phase = dot(v.position.xyz, float3(12.9898f, 78.233f, 151.7182f));
  float offset = fract(sin(phase) * 43758.5453f);
  float2 ray = float2(.25f + t * .5f, .5f) - v.uv;
  float spread = .2f * (1 - cos(2 * M_PI_F * t));
  float edge = .5f * exp2(-20 * abs(t - .5f));
  float amount = t < .5f ? edge : 1 - edge;
  float3 sum = 0;
  float total = 0;
  for (uint tap = 0; tap <= 40; ++tap) {
    float s = (tap + offset) * .025f;
    float weight = s * (1 - s);
    float2 point = v.uv + ray * s * spread;
    float3 color = mix(a.sample(linear, point).rgb, b.sample(linear, point).rgb, amount);
    sum += color * weight;
    total += weight;
  }
  return float4(sum / total, 1);
}
)"),
        zoom(raster(@"corner", @"radial")), iris(raster(@"irisCorner", @"closeIris")),
        doors(raster(@"corner", @"openStage")),
        slide(raster(@"slideCorner", @"slideHorizontal")),
        scan(raster(@"corner", @"scanMask", nil, MTLPixelFormatInvalid, 1,
                    ae::MetalBlend::Replace, MTLPixelFormatR8Uint)) {}
};

const RadialGPU& radialGPU() {
  static const RadialGPU gpu;
  return gpu;
}

bool renderPass(const Sampler& grid, Pixels a, Pixels b, Output out, float t,
                id<MTLRenderPipelineState> RadialGPU::*shader) {
  @autoreleasepool {
    const auto& gpu = radialGPU();
    const auto pipeline = gpu.*shader;
    AEInputs inputs;
    if (pipeline == gpu.slide) inputs.prepare(a, b);
    return ae::drawPair(gpu, pipeline, grid, a, b, out, t);
  }
}

}  // namespace

bool renderRadialMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t) {
  return renderPass(grid, a, b, out, t, &RadialGPU::zoom);
}

bool renderStageMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t) {
  return renderPass(grid, a, b, out, t, &RadialGPU::doors);
}

bool renderScanMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t) {
  @autoreleasepool {
    const auto& gpu = radialGPU();
    if (!gpu.scan || !ae::supportsSharedTextures(gpu.device)) return false;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatR8Uint
                                                                   width:grid.width
                                                                  height:grid.height
                                                               mipmapped:NO];
    desc.usage = MTLTextureUsageRenderTarget;
    desc.storageMode = MTLStorageModeShared;
    auto target = [gpu.device newTextureWithDescriptor:desc];
    auto command = [gpu.queue commandBuffer];
    if (!target || !command) return false;
    auto encoder = ae::targetEncoder(command, target);
    if (!encoder) return false;
    const float size[]{float(grid.width), float(grid.height)};
    [encoder setRenderPipelineState:gpu.scan];
    [encoder setFragmentBytes:size length:sizeof(size) atIndex:0];
    [encoder setFragmentBytes:&t length:sizeof(t) atIndex:1];
    [encoder drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
    [encoder endEncoding];
    if (!ae::Compute::complete(command)) return false;

    // Only coverage needs the rasterizer. Each contiguous run reads one
    // original image, including alpha, without uploading either input.
    std::vector<std::uint8_t> mask(grid.width * grid.height);
    [target getBytes:mask.data() bytesPerRow:grid.width
          fromRegion:MTLRegionMake2D(0, 0, grid.width, grid.height) mipmapLevel:0];
    size_t start = 0;
    while (start < mask.size()) {
      const auto source = mask[start] ? b : a;
      const auto change = static_cast<const std::uint8_t*>(
          std::memchr(mask.data() + start, !mask[start], mask.size() - start));
      const size_t end = change ? change - mask.data() : mask.size();
      if (source.data() != out.data())
        std::copy_n(source.data() + 4 * start, 4 * (end - start), out.data() + 4 * start);
      start = end;
    }
    return true;
  }
}

bool renderIrisMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t) {
  return renderPass(grid, a, b, out, t, &RadialGPU::iris);
}

bool renderMoveRightMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t) {
  return renderPass(grid, a, b, out, t, &RadialGPU::slide);
}

bool renderMoveLeftMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t) {
  return renderPass(grid, a, b, out, -t, &RadialGPU::slide);
}

}  // namespace qcut::transitions
