#pragma once
#include "ae-metal-blur.hpp"
#include "legacy-shutter.hpp"
#include "optics-frame-metal.hpp"

namespace qcut::transitions::legacy {
namespace {

struct ShutterGPU final : ae::Compute {
  id<MTLComputePipelineState> motion, zoom, filter;
  ShutterGPU()
      : Compute(ae::withBlur(@R"(
kernel void shutterMotion(texture2d<float, access::write> dst [[texture(0)]],
                          texture2d<float> src [[texture(1)]], constant float* p [[buffer(0)]],
                          uint2 id [[thread_position_in_grid]]) {
  uint2 size(dst.get_width(), dst.get_height());
  if (any(id >= size)) return;
  float2 uv = (float2(id) + .5f) / float2(size);
  float2 pivot(p[0], p[1]);
  float4 accum = 0;
  for (int j = 0; j < int(p[3]); ++j) {
    constant float* pose = p + 4 + 6 * j;
    float2 rel = uv - float2(pose[0], pose[1]);
    float2 sample = pivot + rel.x * float2(pose[2], pose[4]) + rel.y * float2(pose[3], pose[5]);
    if (p[2] > 0) sample = 1 - abs(1 - 2 * fract(sample * .5f));
    accum += src.sample(linear, sample);
  }
  dst.write(accum / p[3], id);
}

kernel void shutterZoom(texture2d<float, access::write> dst [[texture(0)]],
                        texture2d<float> src [[texture(1)]], constant float4& p [[buffer(0)]],
                        uint2 id [[thread_position_in_grid]]) {
  uint2 size(dst.get_width(), dst.get_height());
  if (any(id >= size)) return;
  float2 uv = (float2(id) + .5f) / float2(size);
  float2 delta = uv - p.xy;
  float taps = 1 + p.w * length(delta);
  float step = p.z / (size.x * floor(taps));
  float4 accum = src.sample(linear, uv);
  for (int j = 1; j < taps; ++j) accum += src.sample(linear, uv - step * j * delta);
  dst.write(accum / ceil(taps), id);
}

kernel void shutterBlur(texture2d<float, access::write> dst [[texture(0)]],
                        texture2d<float> src [[texture(1)]], constant float* p [[buffer(0)]],
                        uint2 id [[thread_position_in_grid]]) {
  uint2 size(dst.get_width(), dst.get_height());
  if (any(id >= size)) return;
  float2 uv = (float2(id) + .5f) / float2(size);
  dst.write(slideBlur(src, uv, float2(p[0], p[1]), p[2]), id);
}
)")),
        motion(compile(@"shutterMotion")),
        zoom(compile(@"shutterZoom")),
        filter(compile(@"shutterBlur")) {}
};

bool applyShutter(const Sampler& image, Pixels src, Output dst,
                  id<MTLComputePipelineState> ShutterGPU::* kernel, std::span<const float> params) {
  @autoreleasepool {
    static const ShutterGPU gpu;
    if (!(gpu.*kernel)) return false;
    try {
      ae::OpticsFrame frame(gpu, image);
      auto out = frame.surface();
      frame.runPacked(gpu.*kernel, out, {frame.upload(src)}, params);
      frame.finish(out, dst);
    } catch (const std::runtime_error&) {
      return false;
    }
    return true;
  }
}

}  // namespace

bool metalExpose(const Sampler& image, Pixels src, Output dst, std::span<const Pose> path,
                 float pivotX, float pivotY, bool repeat) {
  constexpr size_t maxTaps = 53;
  if (path.empty() || path.size() > maxTaps) return false;
  std::array<float, 4 + 6 * maxTaps> params{pivotX, pivotY, float(repeat), float(path.size())};
  auto it = params.begin() + 4;
  for (const auto& p : path) {
    for (float v : {p.cx, p.cy, p.xx, p.xy, p.yx, p.yy}) *it++ = v;
  }
  return applyShutter(image, src, dst, &ShutterGPU::motion, {params.begin(), it});
}
bool metalStraightZoom(const Sampler& image, Pixels src, Output dst, float x, float y, float power,
                       float quality) {
  const float zoom = power * image.width / 225.f;
  const float params[] = {x, y, zoom, std::abs(zoom) * std::clamp(quality / 100, .1f, 1.f) * 1.8f};
  return applyShutter(image, src, dst, &ShutterGPU::zoom, params);
}
bool metalBlur(const Sampler& image, Pixels src, Output dst, int radius, float step, float angle) {
  const float pitch = step * std::min(image.width, image.height) / 720.f;
  const float params[] = {std::cos(angle * ae::radians) * pitch / image.width,
                          -std::sin(angle * ae::radians) * pitch / image.height, float(radius)};
  return applyShutter(image, src, dst, &ShutterGPU::filter, params);
}
}  // namespace qcut::transitions::legacy
