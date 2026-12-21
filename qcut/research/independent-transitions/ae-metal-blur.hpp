#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::ae {

inline NSString* withBlur(NSString* kernels) {
  return [@R"(
float2 mirrorFold(float2 uv) {
  return 1 - abs(1 - 2 * fract(.5f * uv));
}

float4 slideBlur(texture2d<float> src, float2 uv, float2 spacing, float radius) {
  float4 sum = pow(src.sample(linear, uv), 2.2f);
  float total = 1;
  for (uint i = 1; i <= uint(radius); ++i) {
    float z = 3.75f * i / radius;
    float weight = exp(-0.5f * z * z);
    float2 shift = spacing * i;
    sum += (pow(src.sample(linear, uv + shift), 2.2f)
          + pow(src.sample(linear, uv - shift), 2.2f)) * weight;
    total += 2 * weight;
  }
  float4 value = pow(sum / total, 1.f / 2.2f);
  return min(value, value.aaaa);
}

float4 slideBlur(texture2d<float> src, float2 uv, float spacing, float radius) {
  return slideBlur(src, uv, float2(spacing, 0), radius);
}

float4 arcBlur(texture2d<float> src, float2 uv, float2 size, float amount) {
  float2 point = (uv - 0.5f) * size;
  float taps = ceil(amount * 7.9f * length(uv - 0.5f) * 1.56f * size.x / 720.f) + 1;
  uint count = min(1000u, uint(taps));
  float span = amount * 1.7775f;
  float4 sum = 0;
  for (uint i = 0; i < count; ++i) {
    float angle = (span * 0.5f - i * (span / taps)) * 0.01745329252f;
    float c;
    float s = sincos(angle, c);
    float2 pos = point * c + float2(-point.y, point.x) * s;
    sum += src.sample(linear, 0.5f + pos / size);
  }
  return sum / count;
}

float4 zoomBlur(texture2d<float> a, float2 uv, float intensity, float centerY = 0) {
  const float2 bottom(uv.x, 1 - uv.y);
  const float2 delta = (bottom - float2(0.5f, centerY)) * intensity;
  const float count = min(128.f, 5.f + 160.f * (0.9f * length(delta) + 0.1f));
  const float2 step = delta / count;
  const float2 start = bottom + step * jitter(bottom * 13.517f);
  float4 sum = a.sample(linear, uv);
  for (uint i = 1; i <= uint(count); ++i) {
    const float2 tap = start - float(i) * step;
    const float2 src(tap.x, 1 - tap.y);
    sum += a.sample(linear, intensity < 0 ? mirrorFold(src) : src);
  }
  return sum / (floor(count) + 1);
}

float4 motionBlur(texture2d<float> src, float2 uv, constant float* offsets, uint taps) {
  float4 sum = 0;
  for (uint k = 0; k < taps; ++k) {
    float2 seed = float2((k + uv.x) * 13.517f, k * (uv.y * 13.517f));
    float t = (float(k) / (taps - 1) + jitter(seed) / taps) * 5;
    int lo = clamp(int(t), 0, 4);
    float u = uv.x + mix(offsets[lo], offsets[lo + 1], t - lo);
    if (u >= 0 && u <= 1) sum += src.sample(linear, float2(u, 1 - uv.y));
  }
  return sum / taps;
}

)" stringByAppendingString:kernels];
}

}  // namespace qcut::transitions::ae
