#pragma once

#include "ae-metal.hpp"
#include "ae-turbulence.hpp"

namespace qcut::transitions::ae {

// Keep this pipeline lazy. Other motion passes never need the ten-octave field.
class TurbulenceGPU : public Compute {
  static constexpr auto source = R"(
struct NoiseGrid {
  uint width, height;
  float time, persistence, levels;
};

float2 latticeHash(float2 cell, float rate, float salt) {
  float2 p = fract(cell * rate);
  return p + fma(p.y, p.x + salt, p.x * (p.y + salt));
}

float gradientPhase(float2 cell, float tick, float variant, float seed, uint axis) {
  float2 q = latticeHash(cell, 34.532f + variant * .8031f + tick * 2, 15.434f);
  return fract(fma(q.x + (q.y + .523f), q[axis], seed));
}

float2 latticeGradient(float2 cell, float variant, float time) {
  float2 q = latticeHash(cell, 1324.518f, 22.541f);
  float seed = fract((q.x + q.y) * q.y);
  float spin = time * .25f + seed, length = time * 2 + seed;
  float a = gradientPhase(cell, floor(spin), variant, seed, 0);
  float b = gradientPhase(cell, floor(spin) + 1, variant, seed, 0);
  float angle = mix(a, b + 1, fract(spin)) * 6.28318f;
  float r = gradientPhase(cell, floor(length), variant, seed, 1);
  float s = gradientPhase(cell, floor(length) + 1, variant, seed, 1);
  return mix(.75f, 1.f, mix(r, s, fract(length))) * float2(cos(angle), sin(angle));
}

float octave(float2 uv, float variant, float time) {
  float2 cell = floor(uv), d = fract(uv), t = smoothstep(0.f, 1.f, d);
  float ll = dot(latticeGradient(cell, variant, time), d);
  float lr = dot(latticeGradient(cell + float2(1, 0), variant, time), d - float2(1, 0));
  float ul = dot(latticeGradient(cell + float2(0, 1), variant, time), d - float2(0, 1));
  float ur = dot(latticeGradient(cell + 1, variant, time), d - 1);
  return .5f + .5f * mix(mix(ll, lr, t.x), mix(ul, ur, t.x), t.y);
}

kernel void turbulenceField(device const float* axes [[buffer(0)]], constant NoiseGrid& p [[buffer(1)]],
                            texture2d<float, access::write> result [[texture(0)]],
                            uint2 id [[thread_position_in_grid]]) {
  if (id.x >= p.width || id.y >= p.height) return;
  float2 sum = 0;
  float weight = 1, norm = 0;
  for (uint k = 0; k < p.levels; ++k) {
    uint base = k * (p.width + p.height);
    float2 uv(axes[base + id.x], axes[base + p.width + id.y]);
    float2 value(octave(uv, 3.11f, p.time), octave(uv, 10.71f, p.time));
    float gain = weight * min(1.f, p.levels - k);
    sum = fma(value, gain, sum);
    norm += gain;
    weight *= p.persistence;
  }
  // Normalize before scaling. Reassociating 255 / norm shifts byte carries.
  float2 code = saturate(fma(sum, 1.f / norm, 0.f)) * 255.f;
  result.write(float4(floor(code.x) / 255, fract(code.x), floor(code.y) / 255, fract(code.y)), id);
}
)";

  id<MTLComputePipelineState> pipeline_;

  static void uploadAxis(float* dst, const Turbulence::Axis& axis, bool reverse) {
    const auto count = axis.cells.size();
    for (std::size_t i = 0; i < count; ++i) {
      const auto& cell = axis.cells[reverse ? count - i - 1 : i];
      dst[i] = axis.coordinates[cell.index] + cell.fraction;
    }
  }

 public:
  TurbulenceGPU() : Compute([NSString stringWithUTF8String:source]), pipeline_(compile(@"turbulenceField")) {}

  bool draw(const Turbulence& field, const Sampler& plane, Output out, const RasterGrid& grid) const {
    const auto w = plane.width, h = plane.height;
    if (!pipeline_ || !supportsSharedTextures(device) || field.accumulation != Turbulence::Accumulation::Unit ||
        out.size() != w * h * 4 || !std::isfinite(field.complexity) ||
        !std::isfinite(field.pitch) || field.pitch < .01f || !std::isfinite(field.evolution) ||
        !std::isfinite(field.offsetY) || grid.columns.size() != w || grid.rows.size() != h) return false;
    const float levels = std::clamp(field.complexity, 1.f, 10.f);
    const auto bytes = std::size_t(std::ceil(levels)) * (w + h) * sizeof(float);
    auto axes = [device newBufferWithLength:bytes options:MTLResourceStorageModeShared];
    if (!axes) return false;
    auto* pos = static_cast<float*>(axes.contents);
    const auto small = std::min(w, h);
    for (int k = 0; k < levels; ++k) {
      uploadAxis(pos, {int(w), 720.f * w / small, field.pitch, k, false, 1, 0, &grid}, false);
      uploadAxis(pos + w, {int(h), 720.f * h / small, field.pitch, k, true, float(h) / w,
                           field.offsetY, &grid}, true);
      pos += w + h;
    }
    const auto desc = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:MTLPixelFormatRGBA8Unorm
                                                                         width:w height:h mipmapped:NO];
    desc.usage = MTLTextureUsageShaderWrite;
    desc.storageMode = MTLStorageModeShared;
    auto output = [device newTextureWithDescriptor:desc];
    auto command = [queue commandBuffer];
    auto enc = [command computeCommandEncoder];
    if (!output || !enc) return false;
    const struct { unsigned width, height; float time, persistence, levels; } params{
        unsigned(w), unsigned(h), field.evolution, .6f, levels};
    [enc setComputePipelineState:pipeline_];
    [enc setBuffer:axes offset:0 atIndex:0];
    [enc setBytes:&params length:sizeof(params) atIndex:1];
    [enc setTexture:output atIndex:0];
    dispatch(enc, w, h);
    if (!complete(command)) return false;
    [output getBytes:out.data() bytesPerRow:w * 4 fromRegion:MTLRegionMake2D(0, 0, w, h) mipmapLevel:0];
    return true;
  }
};
}  // namespace qcut::transitions::ae
