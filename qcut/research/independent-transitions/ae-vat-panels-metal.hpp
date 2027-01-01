#pragma once

#include "ae-inputs.hpp"
#include "ae-vat-panels.hpp"
#include "metal-surfaces.hpp"

namespace qcut::transitions::ae {
namespace {
struct VatPipeline final : Compute {
  id<MTLRenderPipelineState> panel;

  VatPipeline() : Compute(@R"(
struct Panel {
  float left, bottom, z, right, top, aspect, strength;
};

struct Fragment {
  float4 position [[position]];
  float2 uv;
  float3 world;
};

vertex Fragment panelCorner(uint id [[vertex_id]], constant Panel& p [[buffer(0)]]) {
  constexpr float2 corners[] = {float2(0, 0), float2(1, 0), float2(1, 1), float2(0, 1)};
  constexpr uint indices[] = {0, 1, 2, 0, 2, 3};
  const float2 uv = corners[indices[id]];
  const float2 xy(uv.x ? p.right : p.left, uv.y ? p.top : p.bottom);
  // Retain clip W for perspective interpolation even on a front-facing quad.
  const float4 clip(xy * float2(2.0013144f, -2.0013144f), 0, 2 - p.z);
  return {clip, uv, float3(xy * float2(p.aspect, 1), p.z)};
}

fragment float4 shadePanel(Fragment point [[stage_in]], texture2d<float> image [[texture(0)]],
                           constant Panel& p [[buffer(0)]]) {
  // Re-centering the UV in square pixels affects texture ties and downstream FXAA.
  const float width = image.get_width(), height = image.get_height();
  const float x = precise::fma(1.f, point.uv.x - .5f, .5f);
  const float y = precise::fma((point.uv.y - .5f) * (height / width), width / height, .5f);
  const float4 base = image.sample(linear, fract(float2(x, 1 - y)));

  const float3 view = fast::normalize(float3(0, 0, 2) - point.world);
  const float3 halfVector = fast::normalize(view + float3(0, 0, 1));
  const float v = saturate(view.z);
  const float edge = pow(1 - v, 5.f);
  const float fresnel = pow(1 - saturate(halfVector.z), 5.f);
  const float diffuse = (1 + (.5f + halfVector.z * halfVector.z) * edge) / M_PI_F;
  const float3 lobe = halfVector * float3(.25f, .25f, .0625f);
  const float d = .0625f / dot(lobe, lobe);
  const float distribution = .0625f * d * d / M_PI_F;
  const float smith = .5f / (sqrt(.9375f * v * v + .0625f) + v);
  const float specular = distribution * smith / (4 * v + .001f);
  const float3 f0 = mix(float3(.16f * .02f * .02f), base.rgb, .25f);
  const float3 reflected = f0 + (1 - f0) * fresnel;
  const float3 average = f0 + (1 - f0) / 21;
  const float3 energy = 1 + f0 * ((1 - f0) * (1 - .75f * edge)) / (1 - (1 - f0) * (1 - average));
  const float3 lit = 3 * (base.rgb * .75f * diffuse + reflected * specular * mix(float3(1), energy, .5f));
  return float4(mix(base.rgb, lit, p.strength), base.a);
}
)") {
    panel = raster(@"panelCorner", @"shadePanel");
  }
};
}  // namespace

bool metalVatPanels(const Sampler& image, Pixels a, Pixels b, Output out,
                    std::span<const VatPanel> panels, float strength) {
  @autoreleasepool {
    std::array<const VatPanel*, 6> order{};
    if (panels.empty() || panels.size() > order.size()) return false;
    static const VatPipeline gpu;
    // With partial alpha, a panel behind one already drawn must fail the depth test.
    if (!gpu.panel || !supportsSharedTextures(gpu.device) ||
        !AEInputs::opaque(a) || !AEInputs::opaque(b)) return false;
    image.validate(a, b, out, 0);
    auto left = rgbaSurface(gpu.device, image, MTLTextureUsageShaderRead, a);
    auto right = rgbaSurface(gpu.device, image, MTLTextureUsageShaderRead, b);
    auto target = rgbaSurface(gpu.device, image, MTLTextureUsageRenderTarget);
    if (!left || !right || !target) return false;

    auto command = [gpu.queue commandBuffer];
    auto pass = [MTLRenderPassDescriptor renderPassDescriptor];
    pass.colorAttachments[0].texture = target;
    pass.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0);
    pass.colorAttachments[0].loadAction = MTLLoadActionClear;
    pass.colorAttachments[0].storeAction = MTLStoreActionStore;
    auto encoder = [command renderCommandEncoderWithDescriptor:pass];
    if (!encoder) return false;
    [encoder setRenderPipelineState:gpu.panel];

    // Paint far to near. On equal depth A wins, then the earliest submitted panel.
    for (std::size_t i = 0; i < panels.size(); ++i) order[i] = &panels[i];
    std::sort(order.begin(), order.begin() + panels.size(), [](const VatPanel* l, const VatPanel* r) {
      if (l->z != r->z) return l->z < r->z;
      if (l->second != r->second) return l->second;
      return l > r;
    });
    const float aspect = float(image.width) / image.height;
    for (std::size_t i = 0; i < panels.size(); ++i) {
      const auto& p = *order[i];
      const float args[] = {p.left, p.bottom, p.z, p.right, p.top, aspect, strength};
      [encoder setVertexBytes:args length:sizeof(args) atIndex:0];
      [encoder setFragmentBytes:args length:sizeof(args) atIndex:0];
      [encoder setFragmentTexture:(p.second ? right : left) atIndex:0];
      [encoder drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:6];
    }
    [encoder endEncoding];
    if (!Compute::complete(command)) return false;

    // Bottom-up rasterization preserves edge ownership. FXAA reads top-down rows.
    const auto region = MTLRegionMake2D(0, 0, image.width, image.height);
    const std::size_t row = image.width * 4;
    [target getBytes:out.data() bytesPerRow:row fromRegion:region mipmapLevel:0];
    for (unsigned y = 0; y < image.height / 2; ++y) {
      auto first = out.data() + row * y;
      std::swap_ranges(first, first + row, out.data() + row * (image.height - 1 - y));
    }
    return true;
  }
}
}  // namespace qcut::transitions::ae
