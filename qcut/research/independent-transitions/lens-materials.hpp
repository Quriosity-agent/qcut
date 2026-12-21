#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const lensMaterials = @R"(
float4 radialGather(texture2d<float> src, float2 offset, float zoom, float power) {
  float2 d = offset / zoom;
  float2 uv = d + .5f;
  float4 color = lookup(src, uv);
  if (power <= .0001f) return color;
  float reach = power * (.65f + length(d) * .8f);
  float weights = 1;
  for (int i = 1; i <= 17; ++i) {
    float t = float(i) / 17;
    float2 shift = d * t * reach;
    float weight = mix(1.f, .08f, t);
    color += weight * lookup(src, uv - shift);
    color += (weight * .42f) * lookup(src, uv + .55f * shift);
    weights += weight + weight * .42f;
  }
  return color / weights;
}

float4 weaveFocus(Field f, texture2d<float> a, texture2d<float> b) {
  float t = pow(smoothstep(0.f, 1.f, f.t), 1.35f);
  float first = 2.8f * pow(1 - t, 1.4f);
  float tail = .504f * (1 - smoothstep(.65f, 1.f, f.t));
  float2 d = f.uv - .5f;
  float4 left = radialGather(a, d, mix(1.45f, 1.f, t), first);
  float4 right = radialGather(b, d, mix(1.45f, 1.f, smoothstep(.35f, 1.f, f.t)), tail);
  return mix(left, right, smoothstep(.22f, .92f, f.t));
}

float dragPhase(float t, float delay) {
  float u = saturate((t - delay) / (1 - delay));
  return .24f * (1 - u) * (1 - u) * u + 2.76f * (1 - u) * u * u + u * u * u;
}

float3 dragSample(texture2d<float> src, float2 pos, float dy, float blend) {
  float3 center = lookup(src, pos).rgb;
  return mix(center, lookup(src, pos + float2(0, dy)).rgb, blend);
}

float4 dragTrails(Field f, texture2d<float> a, texture2d<float> b) {
  float3 rgb = 0;
  constexpr float3 weights(.42f, .35f, .23f), radii(0, .00864f, .01296f);
  constexpr float3 blur(0, .2f, .32f);
  for (uint i = 0; i < 3; ++i) {
    float u = dragPhase(f.t / .8f, .08f * i);
    float v = dragPhase((f.t - .2f) / .8f, .08f * (2 - i));
    float span = .78f - .16f * i;
    float3 left = dragSample(a, f.uv - float2(span * u, 0), radii[i], blur[i]);
    float3 right = dragSample(b, f.uv + float2(span * (1 - v), 0), -radii[i], blur[i]);
    rgb += weights[i] * mix(left * (1 - (.9f - .05f * i) * u), right, v);
  }
  return float4(rgb, 1);
}

float4 lensGather(texture2d<float> src, float2 d, float radius, float amount) {
  float2 p = saturate(.5f + d * (1 + dot(d,d) * radius));
  float2 stepY = float2(0, .024f * amount);
  float4 c = .250738f * lookup(src, p);
  c += .221461f * (lookup(src, p - stepY) + lookup(src, p + stepY));
  return c + .153170f * (lookup(src, p - 2 * stepY) + lookup(src, p + 2 * stepY));
}

float4 verticalLens(Field f, texture2d<float> a, texture2d<float> b) {
  float halfRise = f.t == 0 || f.t == 1 ? 0.f : .5f * exp2(-20 * abs(f.t - .5f));
  float t = f.t < .5f ? halfRise : 1 - halfRise;
  float amount = sin(M_PI_F * t);
  float2 d = f.uv - .5f;
  float2 p = d / (1 + .18f * t) - float2(0, .12f * t);
  float2 q = d * float2(1, max(.001f, sin(M_PI_2_F * t))) / mix(.8f, 1.f, t);
  float4 first = lensGather(a, p, .12f * amount, amount);
  float4 second = lensGather(b, q + float2(0, .1f * (1 - t)), -.096f * amount, amount);
  float light = clamp(1 - amount * .28f * pow(length(d), 1.2f), .8f, 1.f);
  first.rgb = saturate(first.rgb * light);
  second.rgb = saturate(second.rgb * light * (1 + amount * .064f));
  return saturate(mix(first, second, t));
}

float4 splitSample(texture2d<float> src, float2 p, float dx) {
  float2 d = float2(dx, 0);
  float4 c = lookup(src, p);
  c.r = lookup(src, p + d).r;
  c.b = lookup(src, p - d).b;
  return c;
}

float4 bandFlash(Field f, texture2d<float> src) {
  float power = f.t == 0 || f.t == 1 ? 0.f : exp2(-20 * abs(f.t - .5f));
  float2 uv = (f.uv - .5f) / (1 + power * .3f) + .5f;
  float shift = (seed(float2(floor(uv.y * 50), f.t)) - .5f) * power * .05f;
  float4 c = splitSample(src, uv + float2(shift, 0), .025f * power);
  c.a = lookup(src, uv).a;
  c.rgb = mix(c.rgb * (1 + power * 4), float3(1), power * .3f);
  return c;
}

float smoothLake(float2 p) {
  float2 q = floor(p);
  float2 r = fract(p);
  float2 w = r*r*(3 - 2*r);
  float left = lattice(q, true), right = lattice(q + float2(1,0), true);
  float top = lattice(q + float2(0,1), true), far = lattice(q + 1, true);
  return mix(left, right, w.x) + (top-left)*w.y*(1-w.x) + (far-right)*w.x*w.y;
}

float4 turbulentRipple(Field f, texture2d<float> a, texture2d<float> b) {
  float2 uv = f.uv;
  float2 p = 20 * uv + float2(0, f.t * 10);
  float wave = .5f * smoothLake(p) + .25f * smoothLake(p * 2) +
               .125f * smoothLake(p * 4);
  float amount = pow(sin(f.t * 3.1415926f), 3.f);
  float offset = (lattice(float2(uv.y * 100, f.t), true) - .5f) * .1f;
  float2 shift = float2(wave - .5f) * .3f * amount;
  shift.x += offset * amount;
  uv += shift;
  return mix(splitSample(a, uv, .05f * amount), splitSample(b, uv, .05f * amount),
             smoothstep(0.f, 1.f, f.t));
}
)";

}  // namespace qcut::transitions::projected
