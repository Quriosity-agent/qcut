#include "ae-metal.hpp"
#include "geometry.hpp"

namespace qcut::transitions {
namespace {

struct RadialGPU final : ae::Compute {
  id<MTLRenderPipelineState> zoom, iris;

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

fragment float4 closeIris(Vertex v [[stage_in]], texture2d<float> a [[texture(0)]],
                          texture2d<float> b [[texture(1)]], constant float& t [[buffer(0)]]) {
  float2 size = float2(a.get_width(), a.get_height());
  float2 delta = fma(v.uv, size, -.5f * size);
  float radius = (1 - t) * length(size) * .5f;
  uint2 pixel = uint2(v.position.xy);
  return length(delta) < radius ? a.read(pixel) : b.read(pixel);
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
        zoom(raster(@"corner", @"radial")), iris(raster(@"irisCorner", @"closeIris")) {}
};

bool renderPass(const Sampler& grid, Pixels a, Pixels b, Output out, float t, bool iris) {
  @autoreleasepool {
    static const RadialGPU gpu;
    const auto pipeline = iris ? gpu.iris : gpu.zoom;
    if (!pipeline || !ae::supportsSharedTextures(gpu.device)) return false;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                                                 width:grid.width
                                                                height:grid.height
                                                             mipmapped:NO];
    desc.storageMode = MTLStorageModeShared;
    desc.usage = MTLTextureUsageShaderRead;
    auto left = [gpu.device newTextureWithDescriptor:desc];
    auto right = [gpu.device newTextureWithDescriptor:desc];
    desc.usage = MTLTextureUsageRenderTarget;
    auto target = [gpu.device newTextureWithDescriptor:desc];
    if (!left || !right || !target) return false;
    const auto region = MTLRegionMake2D(0, 0, grid.width, grid.height);
    const auto pitch = grid.width * 4;
    [left replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:pitch];
    [right replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:pitch];

    auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
    pass.colorAttachments[0].texture = target;
    pass.colorAttachments[0].loadAction = MTLLoadActionDontCare;
    pass.colorAttachments[0].storeAction = MTLStoreActionStore;
    auto command = [gpu.queue commandBuffer];
    auto encoder = [command renderCommandEncoderWithDescriptor:pass];
    if (!encoder) return false;
    [encoder setRenderPipelineState:pipeline];
    [encoder setFragmentBytes:&t length:sizeof(t) atIndex:0];
    [encoder setFragmentTexture:left atIndex:0];
    [encoder setFragmentTexture:right atIndex:1];
    [encoder drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
    [encoder endEncoding];
    if (!ae::Compute::complete(command)) return false;
    [target getBytes:out.data() bytesPerRow:pitch fromRegion:region mipmapLevel:0];
    return true;
  }
}

}  // namespace

bool renderRadialMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t) {
  return renderPass(grid, a, b, out, t, false);
}

bool renderIrisMetal(const Sampler& grid, Pixels a, Pixels b, Output out, float t) {
  return renderPass(grid, a, b, out, t, true);
}

}  // namespace qcut::transitions
