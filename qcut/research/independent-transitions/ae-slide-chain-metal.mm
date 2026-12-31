#include "ae-slide-chain.hpp"
#include "ae-metal-blur.hpp"
#include "metal-surfaces.hpp"

namespace qcut::transitions::ae {
namespace {

NSString* const source = @R"(
struct Vertex { float4 position [[position]]; float2 uv; };

vertex Vertex screen(uint id [[vertex_id]]) {
  constexpr uint index[6] = {0, 1, 3, 3, 2, 0};
  float2 uv = float2(index[id] & 1, index[id] >> 1);
  return {float4(uv.x * 2 - 1, 1 - uv.y * 2, 0, 1), uv};
}

struct Pose { float scale, pan, center, step; };

fragment float4 cropFrame(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                          constant Pose& pose [[buffer(0)]]) {
  float2 uv = .5f + (v.uv - .5f) / pose.scale + float2(0, pose.pan);
  if (any(uv < 0) || any(uv > 1)) return 0;
  return src.sample(linear, float2(uv.x, 1 - uv.y));
}

fragment float4 shutterFrame(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                             constant Pose& pose [[buffer(0)]], constant float& count [[buffer(1)]]) {
  const float2 p = v.uv - .5f;
  float4 sum = 0;
  for (uint k = 0; k < uint(ceil(count)); ++k) {
    float t = (1 - k / (count - 1)) * pose.step;
    float2 uv = .5f + (p - float2(0, t * pose.center)) / (1 + t * (pose.scale - 1));
    if (any(uv < -1) || any(uv > 2)) uv = mirrorFold(uv);
    else if (any(uv < 0) || any(uv > 1)) uv = abs(1 - abs(1 - uv));
    sum += src.sample(linear, uv);
  }
  return sum / count;
}

fragment float4 overPlate(Vertex v [[stage_in]], texture2d<float> a [[texture(0)]],
                          texture2d<float> b [[texture(1)]], texture2d<float> plate [[texture(2)]]) {
  uint2 pixel = uint2(v.position.xy);
  float4 top = a.read(pixel);
  float3 base = top.rgb + b.read(pixel).rgb * (1 - top.a);
  // The two planes and the additive plate share a single RGBA8 write.
  float4 light = plate.sample(linear, float2(v.uv.x, 1 - v.uv.y));
  return float4(light.a == 0 ? base : base + light.rgb, 1);
}

fragment float4 soften(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                       constant float4& p [[buffer(0)]]) {
  return slideBlur(src, v.uv, p.xy / float2(src.get_width(), src.get_height()), p.z);
}

fragment float4 bend(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                     constant float& height [[buffer(0)]]) {
  float2 p = v.uv - .5f;
  return src.sample(linear, v.uv - p * (height * (2 - length(p))));
}

fragment float4 expose(Vertex v [[stage_in]], texture2d<float> src [[texture(0)]],
                       constant float& gain [[buffer(0)]]) {
  uint2 xy = uint2(v.position.xy);
  xy.y = src.get_height() - 1 - xy.y;
  return float4(src.read(xy).rgb * gain, 1);
}
)";

struct Pipelines : Compute {
  id<MTLRenderPipelineState> crop, shutter, layers, blur, bend, expose;

  Pipelines() : Compute(withBlur(source)), crop(raster(@"screen", @"cropFrame")),
                shutter(raster(@"screen", @"shutterFrame")), layers(raster(@"screen", @"overPlate")),
                blur(raster(@"screen", @"soften")), bend(raster(@"screen", @"bend")),
                expose(raster(@"screen", @"expose")) {}
};

using Texture = id<MTLTexture>;

struct Pass {
  id<MTLCommandBuffer> cmd;

  template<class Settings>
  bool draw(id<MTLRenderPipelineState> pipeline, Texture from, Texture to,
            const Settings& settings, Texture second = nil, Texture plate = nil,
            const float* count = nullptr) const {
    if (!pipeline) return false;
    auto encoder = targetEncoder(cmd, to);
    if (!encoder) return false;
    [encoder setRenderPipelineState:pipeline];
    [encoder setFragmentTexture:from atIndex:0];
    if (second) [encoder setFragmentTexture:second atIndex:1];
    if (plate) [encoder setFragmentTexture:plate atIndex:2];
    [encoder setFragmentBytes:&settings length:sizeof(settings) atIndex:0];
    if (count) [encoder setFragmentBytes:count length:sizeof(float) atIndex:1];
    [encoder drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:6];
    [encoder endEncoding];
    return true;
  }
};

}  // namespace

bool SlideChain::render(const Sampler& image, Pixels first, Pixels second, Plate plate, Output out) const {
  @autoreleasepool {
    static const Pipelines gpu;
    if (!supportsSharedTextures(gpu.device)) return false;
    constexpr auto usage = MTLTextureUsageShaderRead | MTLTextureUsageRenderTarget;
    auto left = rgbaSurface(gpu.device, image, usage, first);
    auto right = rgbaSurface(gpu.device, image, usage, second);
    auto scratch = rgbaSurface(gpu.device, image, usage);
    auto layer = rgbaSurface(gpu.device, plate.size, MTLTextureUsageShaderRead, plate.pixels);
    if (!left || !right || !scratch || !layer) return false;

    static_assert(sizeof(Pose) == 4 * sizeof(float));
    const Pass pass{[gpu.queue commandBuffer]};
    const float step = std::min(image.width, image.height) / 720.f;
    const auto shutter = [&](Texture target, Pose pose) {
      return pass.draw(gpu.shutter, scratch, target, pose, nil, nil, &SplitSlide::count);
    };
    if (!pass.draw(gpu.crop, left, scratch, a) || !shutter(left, a) ||
        !pass.draw(gpu.crop, right, scratch, b) || !shutter(right, b) ||
        !pass.draw(gpu.layers, left, scratch, 0.f, right, layer) ||
        !pass.draw(gpu.blur, scratch, left, std::array{step, 0.f, radius, 0.f}) ||
        !pass.draw(gpu.blur, left, scratch, std::array{0.f, step, radius, 0.f}) ||
        !pass.draw(gpu.bend, scratch, left, bulge) || !pass.draw(gpu.expose, left, scratch, gain) ||
        !Compute::complete(pass.cmd)) return false;
    [scratch getBytes:out.data() bytesPerRow:image.width * 4
           fromRegion:MTLRegionMake2D(0, 0, image.width, image.height) mipmapLevel:0];
    return true;
  }
}

}  // namespace qcut::transitions::ae
