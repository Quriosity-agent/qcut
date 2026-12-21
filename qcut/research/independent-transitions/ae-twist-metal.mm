#include "ae-twist.hpp"
#include "ae-metal.hpp"

namespace qcut::transitions::ae {
namespace {
NSString* const twistSource = @R"(
struct Twisted { float4 position [[position]]; float2 uv; };
struct Parameters { float angle, back, light, c, s; };

vertex Twisted turnVertex(uint index [[vertex_id]], constant Parameters& p [[buffer(0)]]) {
  const uint quad = index / 6;
  const uint offset[6] = {0, 1, 144, 1, 145, 144};
  const uint point = quad + quad / 143 + offset[index % 6];
  const float2 uv = precise::divide(float2(point % 144, point / 144), float2(143));
  const float2 xy = precise::divide(float2(point % 144, point / 144) * 2 - 143, float2(143));
  // Project to a 45 degree hinge; preserve the two affine passes before rasterization.
  const float d = p.c * p.c + p.s * p.s;
  const float2 hinge = (float2(p.c, p.s) * (1 / d)) * .67f;
  const float2 along = float2(hinge.y, hinge.x);
  const float2 across = float2(hinge.x, -hinge.y);
  const float depth = dot(along, xy) - (d * (1 / d));
  const float wave = cos(depth * p.angle);
  const float width = dot(across, xy) * (p.back ? abs(wave) : max(wave, 0.f));
  const float det = dot(hinge, hinge) * .67f;
  const float2 side = (across * .67f) * (1 / det);
  const float2 up = (along * .67f) * (1 / det);
  return {float4(side * width + up * depth + up, 0, 1), uv};
}

float4 lightLayer(float4 base, float opacity, bool white, bool overlay) {
  const float3 c = base.rgb / max(.001f, base.a);
  const float3 src = white ? saturate(opacity * 1000) : 0;
  const float3 coverage = select(2 * src * c, 1 - 2 * (1 - src) * (1 - c), c >= .5f);
  const float3 layer = overlay ? coverage : (white ? max(src, c) : min(src, c));
  return mix(float4(c * base.a, base.a), float4(mix(src, layer, base.a), 1), opacity);
}

fragment float4 lightTwist(Twisted v [[stage_in]], texture2d<float> src [[texture(0)]],
                           constant Parameters& p [[buffer(0)]]) {
  float4 pixel = src.sample(linear, float2(v.uv.x, 1 - v.uv.y));
  const float2 pos = clamp(v.uv, .5f, 1.f);
  const float2 weight = (1 - sqrt(sqrt(4 * pos * (1 - pos)))) * p.light;
  pixel = lightLayer(pixel, weight.y * .5f, false, false);
  pixel = lightLayer(pixel, weight.y, false, true);
  pixel = lightLayer(pixel, weight.y, false, true);
  pixel = lightLayer(pixel, weight.x * .5f, true, false);
  pixel = lightLayer(pixel, weight.x, true, true);
  return lightLayer(pixel, weight.x, true, true);
}

kernel void combineTwist(texture2d<float, access::read> front [[texture(0)]],
                         texture2d<float, access::read> back [[texture(1)]],
                         texture2d<float, access::write> dst [[texture(2)]],
                         uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float4 color = front.read(xy);
  dst.write(mix(back.read(xy), color, color.a), xy);
}

vertex Twisted frameVertex(uint n [[vertex_id]]) {
  float2 pos(n & 1, n / 2);
  return {float4(2 * pos - 1, 0, 1), float2(pos.x, 1 - pos.y)};
}

fragment float4 scaleTwist(Twisted v [[stage_in]], texture2d<float> src [[texture(0)]],
                           constant float& size [[buffer(0)]]) {
  const float2 uv = place(v.uv, .5f, size);
  return all(abs(uv - .5f) <= .5f) ? src.sample(linear, uv) : 0;
}
)";

struct TwistGPU : Compute {
  id<MTLRenderPipelineState> draw;
  id<MTLComputePipelineState> combine;
  id<MTLRenderPipelineState> scale;
  TwistGPU() : Compute(twistSource), draw(raster(@"turnVertex", @"lightTwist")),
               combine(compile(@"combineTwist")), scale(raster(@"frameVertex", @"scaleTwist")) {}
};
}  // namespace

bool Twist::metal(Pixels a, Pixels b, Output out, const Projection& p, float scale) const {
  @autoreleasepool {
    static const TwistGPU gpu;
    if (!gpu.draw || !gpu.combine || !gpu.scale) return false;
    const auto w = image_.width, h = image_.height;
    const auto region = MTLRegionMake2D(0, 0, w, h);
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                                                  width:w height:h mipmapped:NO];
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageShaderWrite;
    auto left = [gpu.device newTextureWithDescriptor:desc];
    desc.usage = MTLTextureUsageShaderRead | MTLTextureUsageRenderTarget;
    auto right = [gpu.device newTextureWithDescriptor:desc];
    auto front = [gpu.device newTextureWithDescriptor:desc];
    auto back = [gpu.device newTextureWithDescriptor:desc];
    if (!left || !right || !front || !back) return false;
    [left replaceRegion:region mipmapLevel:0 withBytes:a.data() bytesPerRow:w * 4];
    [right replaceRegion:region mipmapLevel:0 withBytes:b.data() bytesPerRow:w * 4];
    auto cmd = [gpu.queue commandBuffer];
    for (int rear = 0; rear < 2; ++rear) {
      auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
      pass.colorAttachments[0].texture = rear ? back : front;
      pass.colorAttachments[0].loadAction = MTLLoadActionClear;
      pass.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0);
      pass.colorAttachments[0].storeAction = MTLStoreActionStore;
      auto enc = [cmd renderCommandEncoderWithDescriptor:pass];
      if (!enc) return false;
      const float params[]{p.angle, float(rear), p.light, p.cosine, p.sine};
      [enc setRenderPipelineState:gpu.draw];
      [enc setVertexBytes:params length:sizeof(params) atIndex:0];
      [enc setFragmentBytes:params length:sizeof(params) atIndex:0];
      [enc setFragmentTexture:rear ? right : left atIndex:0];
      [enc drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:143 * 143 * 6];
      [enc endEncoding];
    }
    auto blend = [cmd computeCommandEncoder];
    if (!blend) return false;
    [blend setComputePipelineState:gpu.combine];
    [blend setTexture:front atIndex:0];
    [blend setTexture:back atIndex:1];
    [blend setTexture:left atIndex:2];
    Compute::dispatch(blend, w, h);
    auto fitPass = [MTLRenderPassDescriptor renderPassDescriptor];
    fitPass.colorAttachments[0].texture = right;
    fitPass.colorAttachments[0].storeAction = MTLStoreActionStore;
    auto fit = [cmd renderCommandEncoderWithDescriptor:fitPass];
    if (!fit) return false;
    [fit setRenderPipelineState:gpu.scale];
    [fit setFragmentTexture:left atIndex:0];
    [fit setFragmentBytes:&scale length:sizeof(scale) atIndex:0];
    [fit drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
    [fit endEncoding];
    if (!Compute::complete(cmd)) throw std::runtime_error("Cannot render AE twist");
    [right getBytes:out.data() bytesPerRow:w * 4 fromRegion:region mipmapLevel:0];
    return true;
  }
}
}  // namespace qcut::transitions::ae
