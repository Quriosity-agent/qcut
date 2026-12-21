#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const tweenMaterials = @R"(
float4 staggerPan(Field f, texture2d<float> a, texture2d<float> b) {
  float t = f.t * 2;
  float phase = t <= .31f ? 2.08f / 1200 : saturate((t - .3f) / 1.2f);
  float reach = phase <= .5f ? 1 - exp2(-20 * phase) : exp2(10 - 20 * phase);
  if (t <= .31f) reach = 1 - exp2(-10 * 2.12f / 600);
  if (t >= .9f && t <= .91f) reach = 1;
  if (phase == 1) reach = 0;
  float flicker = t <= .31f ? 1 - exp2(-10 * 2.16f / 600) : reach;
  float2 pos = f.uv + float2(.15f * reach * sin(t * 20), 0);
  float4 c = mix(lookup(a, pos), lookup(b, pos), .5f - .5f * cos(M_PI_F * phase));
  c.rgb *= 1 + flicker * .3f * sin(t * 30);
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

float4 ringPulse(Field f, texture2d<float> a, texture2d<float> b) {
  float t = f.t;
  float2 p = f.uv - .5f;
  float ratio = float(a.get_width()) / a.get_height();
  p *= float2(min(ratio, 1.f), min(1 / ratio, 1.f));
  float dist = length(p);
  float limit = t < .5f ? 3 * t * t : 1.5f - 3 * (1 - t) * (1 - t);
  float x = dist - limit;
  float y = t <= .03f ? 2.08f / 800 : saturate((t - .025f) / .4f);
  float v = t <= .43f ? 0 : saturate((t - .425f) / .6f);
  float strength = .08f * (sin(M_PI_2_F * y) - (v > 0 ? exp2(10 * v - 10) : 0));
  float wave = sin(dist * 40 - t * 30) * smoothstep(-.4f, -.2f, x) * (1 - smoothstep(0.f, .1f, x));
  float2 loc = f.uv + p * (wave * strength / max(dist, .00001f));
  float4 c = mix(lookup(b, loc), lookup(a, loc), smoothstep(-.1f, .1f, x));
  float k = 1 - t / .3f;
  float glow = t < .3f ? sqrt(1 - k * k) : cos(M_PI_2_F * (t - .3f) / .7f);
  c.rgb *= 1 + wave * .5f * glow;
  return c;
}
)";

}  // namespace qcut::transitions::projected
