#include "sequence-peel.hpp"
#include "ae-inputs.hpp"
#include "ae-metal.hpp"

namespace qcut::transitions {
namespace {

NSString* const peelShaders = @R"(
struct Fold {
  float4 position [[position]];
  float3 weights;
  uint face [[flat]];
};

vertex Fold projectFold(uint index [[vertex_id]], device const float* vertices [[buffer(0)]],
                        constant float3& projection [[buffer(1)]]) {
  const auto v = vertices + 14 * index;
  float w = projection.z - v[2];
  // Keep the camera's clip-space rounding before converting to Metal's [0, 1] range.
  float z = fma(-1.00006365776f, v[2], .56171476841f);
  float4 position(v[0] * projection.x, v[1] * projection.y, .5f * (z + w), w);
  uint corner = index % 3;
  return {position, float3(corner == 0, corner == 1, corner == 2), index / 3 + 1};
}

fragment float4 foldWeights(Fold fold [[stage_in]]) {
  return float4(fold.weights, float(fold.face));
}
)";

struct PeelGPU : ae::Compute {
  id<MTLRenderPipelineState> visibility;
  id<MTLDepthStencilState> depth;

  PeelGPU() : Compute(peelShaders) {
    visibility = raster(@"projectFold", @"foldWeights", nil, MTLPixelFormatDepth32Float, 1,
                        ae::MetalBlend::Replace, MTLPixelFormatRGBA32Float);
    auto test = [MTLDepthStencilDescriptor new];
    test.depthCompareFunction = MTLCompareFunctionLess;
    test.depthWriteEnabled = YES;
    depth = [device newDepthStencilStateWithDescriptor:test];
  }
};
}  // namespace

bool Peel::rasterMetal(const Sampler& image, Pixels src, double progress) {
  // A single visible triangle cannot represent the layers behind a translucent fold.
  if (!AEInputs::opaque(src)) return false;
  @autoreleasepool {
    static const PeelGPU gpu;
    if (!gpu.visibility || !gpu.depth || !ae::supportsSharedTextures(gpu.device)) return false;
    static_assert(sizeof(Vertex) == 14 * sizeof(float));
    auto vertices = [gpu.device newBufferWithBytes:vertices_.data()
                                           length:vertices_.size() * sizeof(Vertex)
                                          options:MTLResourceStorageModeShared];
    auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA32Float
                                                                  width:image.width
                                                                 height:image.height
                                                              mipmapped:NO];
    desc.usage = MTLTextureUsageRenderTarget;
    desc.storageMode = MTLStorageModeShared;
    auto weights = [gpu.device newTextureWithDescriptor:desc];
    desc.pixelFormat = MTLPixelFormatDepth32Float;
    desc.storageMode = MTLStorageModePrivate;
    auto depth = [gpu.device newTextureWithDescriptor:desc];
    if (!vertices || !depth || !weights) return false;

    auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
    pass.colorAttachments[0].texture = weights;
    pass.colorAttachments[0].loadAction = MTLLoadActionClear;
    pass.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0);
    pass.colorAttachments[0].storeAction = MTLStoreActionStore;
    pass.depthAttachment.texture = depth;
    pass.depthAttachment.loadAction = MTLLoadActionClear;
    pass.depthAttachment.clearDepth = 1;
    pass.depthAttachment.storeAction = MTLStoreActionDontCare;
    auto command = [gpu.queue commandBuffer];
    auto encoder = [command renderCommandEncoderWithDescriptor:pass];
    if (!encoder) return false;
    const float angle = 83.15f * ae::radians * .5f;
    const float focal = std::cos(angle) / std::sin(angle);
    const float extent = std::max(image.width, image.height);
    const float projection[4] = {focal * (extent / image.width), focal * (extent / image.height), camera};
    [encoder setRenderPipelineState:gpu.visibility];
    [encoder setDepthStencilState:gpu.depth];
    [encoder setVertexBuffer:vertices offset:0 atIndex:0];
    [encoder setVertexBytes:projection length:sizeof(projection) atIndex:1];
    [encoder drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:vertices_.size()];
    [encoder endEncoding];
    if (!ae::Compute::complete(command)) return false;

    // Read back small strips so a large frame never needs a second full float4 buffer.
    ae::parallelRows<16384, 4096>(image, [&](std::size_t begin, std::size_t end) {
      std::vector<std::array<float, 4>> strip((end - begin) * image.width);
      [weights getBytes:strip.data() bytesPerRow:image.width * sizeof(strip[0])
             fromRegion:MTLRegionMake2D(0, begin, image.width, end - begin) mipmapLevel:0];
      for (std::size_t i = 0; i < strip.size(); ++i) {
        const auto [a, b, c, face] = strip[i];
        if (face == 0) continue;
        const auto* v = vertices_.data() + (std::size_t(face) - 1) * 3;
        const auto color = material(image, src, v[0], v[1], v[2], progress, a, b, c, 1);
        storeColor(sheet_, (begin * image.width + i) * 4, color);
      }
    });
    return true;
  }
}

}  // namespace qcut::transitions
