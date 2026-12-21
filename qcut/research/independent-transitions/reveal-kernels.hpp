#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const reveal = @R"(
float4 spring(Field f, texture2d<float> b) {
  float drift = .2f * sin(f.t * 10 * 3.1415926f) * exp(-4 * f.t);
  float4 c = mix(f.a, lookup(b, f.uv + float2(0, drift)), f.t);
  return mix(c, f.b, smoothstep(.8f, 1.f, f.t));
}

float4 ripple(Field f) {
  float wave = sin((f.uv.y - .5f) * 6 * 3.14159f);
  float edge = (1 - f.t) * (1 + .2f * wave);
  return mix(f.a, f.b, smoothstep(edge - .03f, edge, f.uv.x));
}

float4 mist(Field f) {
  float t = smoothstep(0.f, 1.f, f.t);
  float2 xy = (f.uv - .5f) * 3.2f;
  float cloud = mix(valueNoise(xy, true), valueNoise(xy * 2.07f + float2(19.1f, 7.3f), true), .35f);
  float pulse = .5f + .5f * sin(2 * M_PI_F * (.75f * cloud + .6f * t));
  float light = mix(cloud, pulse, .135f);
  light = mix(saturate((light - .5f) * 1.8f + .5f), .5f, t);
  float4 c = mix(f.a, f.b, t * smoothstep(.88f, 1.12f, t + light));
  float illumination = .35f * (1 - t) * (.35f + .65f * light) * (.08f + .17f * light);
  c.rgb = mix(c.rgb, float3(1), illumination);
  return c;
}

float4 halo(Field f) {
  float2 v = f.uv - .5f;
  float t = smoothstep(0.f, 1.f, f.t), d = length(v);
  float band = (d - 1.5f * t) / .06f;
  float gain = exp(-8 * band * band) * smoothstep(0.f, .02f, t);
  float4 c = mix(f.b, f.a, smoothstep(-1.f, 0.f, band));
  float hue = 8 * atan2(v.y, v.x) + t * 2 * M_PI_F;
  float3 laser = .5f + .5f * sin(hue + float3(0, 2, 4) * (M_PI_F / 3));
  gain *= .6f * (1 + sin(8 * M_PI_F * t + 16 * d));
  c.rgb = saturate(c.rgb + gain * laser);
  return c;
}

float4 warmEdge(Field f) {
  float d = f.uv.y - (1.2f * f.t - .1f);
  float glow = smoothstep(0.f, .1f, min(f.t, 1 - f.t)) * exp(-300 * d * d);
  float3 lit = mix(f.b.rgb, f.a.rgb, smoothstep(-.03f, .03f, d)) + glow * float3(1.2f, 1, .6f);
  return float4(saturate(lit), max(f.a.a, f.b.a));
}

float4 rings(Field f) {
  float halfTime = min(f.t, 1 - f.t) * 2;
  float t = .5f + .5f * copysign(sqrt(max(0.f, 1 - halfTime * halfTime)), f.t - .5f);
  float r = (t * (.70710678f + .32f) - length(f.uv - .5f)) / .08f;
  if (r <= 0) return f.a;
  if (r >= 4) return f.b;
  const float2 rose[] = {{.973f, .925f}, {.949f, .875f}, {.914f, .784f}, {.859f, .659f}};
  float4 color = float4(rose[uint(r)].xyy, 1);
  float4 outer = mix(f.a, color, smoothstep(0.f, .25f, r));
  return mix(outer, f.b, smoothstep(3.75f, 4.f, r));
}

float4 spiral(Field f, constant Stage& stage) {
  float2 p = f.uv - .5f;
  // A one-ULP phase shift can switch clips at the wrap. Keep the turn density uniform.
  float angle = precise::atan2(p.y, p.x);
  constexpr float turn = 2 * M_PI_F;
  float travel = (angle + turn) + turn * length(p) * (stage.gain * 5) - f.t * turn * 2;
  float phase = (travel - turn * floor(travel / turn)) / turn;
  return mix(f.b, f.a, smoothstep(-.01f, .01f, phase - f.t));
}
)";

}  // namespace qcut::transitions::projected
