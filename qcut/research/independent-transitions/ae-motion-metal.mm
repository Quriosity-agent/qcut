#include "ae-graph-motion.hpp"
#include "ae-metal-blur.hpp"

namespace qcut::transitions::ae {
namespace {
NSString* const motionSource = @R"(
struct Varying { float4 point [[position]]; float2 uv; };
struct Settings { float offsets[6]; uint taps; float zoomAmount; };

vertex Varying fullFrame(uint id [[vertex_id]]) {
  uint n = id ^ 1;
  float2 uv(float(n & 1), float(n / 2));
  return {float4(uv * 2 - 1, 0, 1), uv};
}

fragment float4 blurFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                          constant Settings& p [[buffer(0)]]) {
  if (p.zoomAmount == 0) return motionBlur(image, pixel.uv, p.offsets, p.taps);
  return zoomBlur(image, float2(pixel.uv.x, 1 - pixel.uv.y), p.zoomAmount, .5f);
}
)";

struct MotionGPU : Compute {
  id<MTLRenderPipelineState> pipeline;
  MotionGPU() : Compute(withBlur(motionSource)), pipeline(raster(@"fullFrame", @"blurFrame")) {}
};
}  // namespace

bool MotionBlur::metal(const Sampler& image, Pixels src, Output out) const {
  static_assert(sizeof(MotionBlur) == 32);
  @autoreleasepool {
    static const MotionGPU gpu;
    if (!gpu.pipeline) return false;
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                                                  width:image.width height:image.height mipmapped:NO];
    desc.usage = MTLTextureUsageShaderRead;
    auto input = [gpu.device newTextureWithDescriptor:desc];
    desc.usage = MTLTextureUsageRenderTarget;
    auto result = [gpu.device newTextureWithDescriptor:desc];
    if (!input || !result) return false;
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    [input replaceRegion:region mipmapLevel:0 withBytes:src.data() bytesPerRow:image.width * 4];
    auto command = [gpu.queue commandBuffer];
    auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
    pass.colorAttachments[0].texture = result;
    pass.colorAttachments[0].storeAction = MTLStoreActionStore;
    auto enc = [command renderCommandEncoderWithDescriptor:pass];
    if (!enc) return false;
    [enc setRenderPipelineState:gpu.pipeline];
    [enc setFragmentTexture:input atIndex:0];
    [enc setFragmentBytes:this length:sizeof(*this) atIndex:0];
    [enc drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4];
    [enc endEncoding];
    if (!Compute::complete(command)) throw std::runtime_error("Cannot render AE motion blur");
    [result getBytes:out.data() bytesPerRow:image.width * 4 fromRegion:region mipmapLevel:0];
    return true;
  }
}
}  // namespace qcut::transitions::ae
