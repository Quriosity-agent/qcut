#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const flashMaterials = @R"(
float scanFade(float line, float power) {
  float stripe = fract(line);
  return 1 - smoothstep(0.f, .1f, min(stripe, 1 - stripe)) * power * .3f;
}

float3 splitNoise(texture2d<float> src, float2 p, float3 offsets) {
  return float3(lookup(src, p + float2(offsets.r, 0)).r,
                lookup(src, p + float2(offsets.g, 0)).g,
                lookup(src, p + float2(offsets.b, 0)).b);
}

float4 damagedScan(Field f, texture2d<float> src, constant Stage& stage) {
  // A finished tween still owns the clock until 10 ms after the next start.
  float t = stage.clock >= .5f && stage.clock <= .5f + .005f / .7f ? 1.f : f.t * 2;
  // Keep the fused ramp and uniform gain. Constant folding changes scanline seeds.
  float rise = fma(t - .2f, -1.f / .7f, 1.f);
  float ramp = t < .2f ? t / .2f : t < .9f ? 1 - pow(rise, 3.f)
                                           : pow(saturate(fma(t - 1, -1.f / .6f, 1.f)), 3.f);
  float power = ramp * (1.5f * stage.gain);
  float2 p = f.uv + float2(seed(float2(t * 10, 0)), seed(float2(0, t * 10))) * power * .02f;
  float3 offsets = float3(seed(float2(t * 5, p.y)), seed(float2(t * 7, p.y)),
                          seed(float2(t * 9, p.y))) * power * float3(.03f, -.02f, .015f);
  float3 color = splitNoise(src, p, offsets) * scanFade(p.y * 100, power);
  float2 tile = floor(p / .05f) * .05f;
  float q = seed(tile + t * 3);
  if (q < power * .2f) color = seed(p + t * 15);
  else if (q < power * .3f) {
    float2 other = p + float2(seed(tile) * .1f * power, 0);
    color = mix(color, lookup(src, other).rgb, .7f);
  }
  float flash = seed(float2(t * 20));
  if (flash < power * .1f) color = saturate(color * 3);
  else if (flash > 1 - power * .1f) color *= .1f;
  color = saturate(color * (1 + sin(t * 10) * power * .5f));
  float wave = .02f * power * sin(p.y * 10 + t * 5);
  color = mix(color, lookup(src, p + float2(0, wave)).rgb, power * .3f);
  color = saturate(color + seed(p + t * 30) * power * .5f);

  float3 highlights = 0;
  if (t < 1 && seed(float2(t * 5)) < power * .2f) {
    float2 d = p - float2(seed(float2(t * 7)), seed(float2(t * 9)));
    float glow = (1 - smoothstep(0.f, .3f, length(d))) * power * power * power;
    highlights += glow * smoothstep(0.f, .1f, abs(d.y) * 10) * float3(1.2f, .8f, .5f);
  }
  if (abs(t - 1) < .2f) {
    float band = 1 - smoothstep(0.f, .05f, abs(p.x - (t - .8f) / .4f));
    highlights += float3(1.5f, 1.f, .8f) * band * power * power;
  }
  highlights += seed(float2(t * 2)) * power * .5f;
  highlights += max(color - .5f, 0.f) * float3(.3f, .2f, .4f) * power;
  color = saturate(color + highlights);
  if (power > .5f) color = saturate(color + sin(t * 5) * power * float3(.06f, 0, -.06f));
  return mix(t < 1 ? f.a : f.b, float4(color, lookup(src, p).a), power);
}
)";

}  // namespace qcut::transitions::projected
