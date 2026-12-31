#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const tweenMaterials = @R"(
float4 staggerPan(Field f, texture2d<float> a, texture2d<float> b, Stage stage) {
  float2 pos = f.uv + float2(stage.scale * sin(stage.clock * 20), 0);
  float4 c = mix(lookup(a, pos), lookup(b, pos), stage.phase);
  c.rgb *= 1 + stage.gain * .3f * sin(stage.clock * 30);
  return c;
}

float4 warmBloom(Field f) {
  float t = 2 * f.t;
  float enter = t <= .21f ? 0 : .5f - .5f * cos(M_PI_F * saturate((t - .2f) / .7f));
  float x = t <= .91f ? 0 : saturate((t - .9f) / .4f);
  float cross = x <= 0 || x >= 1 ? x : x < .5f ? .5f * exp2(20*x - 10) : 1 - .5f * exp2(10 - 20*x);
  float exit = t <= 1.31f ? 0 : sin(M_PI_2_F * saturate((t - 1.3f) / .55f));
  float amount = enter - .45f * cross - .55f * exit;
  float3 rgb = mix(f.a.rgb, f.b.rgb, .18f * enter + .54f * cross + .28f * exit);
  float rim = 1 - .4f * smoothstep(0.f, .85f, length(f.uv - .5f) * 1.25f);
  float luma = dot(rgb, float3(.299f, .587f, .114f));
  float3 tint = float3(242, 179, 109) / 255;
  rgb += (.65f * (1 - rgb) + .25f * (1 + luma) * tint) * rim * amount * amount;
  return float4(rgb, 1);
}

float4 ringPulse(Field f, texture2d<float> a, texture2d<float> b, Stage stage) {
  float2 p = f.uv - .5f;
  float ratio = stage.useAspect ? float(a.get_width()) / a.get_height() : 1.f;
  p *= float2(min(ratio, 1.f), min(1 / ratio, 1.f));
  float dist = length(p);
  float radius = stage.phase * 1.5f;
  float wave = sin(dist * 40 - stage.clock * .015f);
  float mask = (1 - smoothstep(radius, radius + .1f, dist)) *
               smoothstep(radius - .4f, radius - .2f, dist);
  float2 direction = dist == 0 ? float2(0) : normalize(p);
  float2 loc = saturate(f.uv + direction * wave * stage.scale * mask);
  float4 c = mix(lookup(b, loc), lookup(a, loc), smoothstep(radius - .1f, radius + .1f, dist));
  c.rgb *= 1 + wave * (stage.gain - 1) * mask;
  return c;
}
)";

}  // namespace qcut::transitions::projected
