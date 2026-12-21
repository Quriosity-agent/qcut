#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const distortionMaterials = @R"(
float4 waveFront(Field f, texture2d<float> a) {
  float2 pos = f.uv * 2 - 1;
  float wave = .1f * sin(3 * M_PI_F * pos.x) * cos(3 * M_PI_F * pos.y);
  float mask = smoothstep(-.05f, .05f, pos.y - (2 * f.t - 1 + wave));
  float2 dx = float2(.02f, 0);
  float4 c = float4(lookup(a, f.uv + dx).r, lookup(a, f.uv - dx).g,
                    lookup(a, f.uv + dx.yx).b, f.a.a);
  return mix(f.b, mix(f.a, c, f.t), mask);
}

float rimNoise(float2 grid) {
  return fract(sin(dot(grid, float2(12.9898f, 4.1414f))) * 43758.5453f);
}

float4 expandingRim(Field f) {
  float2 uv = 8 * f.uv;
  float sum = 0;
  for (int k = 1; k <= 4; ++k) {
    float2 grid = floor(uv);
    float2 w = smoothstep(float2(0), float2(1), fract(uv));
    float a = mix(rimNoise(grid), rimNoise(grid + float2(1, 0)), w.x);
    float b = mix(rimNoise(grid + float2(0, 1)), rimNoise(grid + 1), w.x);
    float value = mix(a, b, w.y);
    sum += value * value / float(1 << k);
    uv *= 2;
  }
  float2 d = abs(2 * f.uv - 1);
  float edge = 1.4f * f.t - max(d.x, d.y) - .2f * sum;
  float4 c = mix(f.a, f.b, smoothstep(0.f, .1f, edge));
  c.rgb = mix(c.rgb, float3(1), smoothstep(0.f, .05f, edge) * (1 - smoothstep(.1f, .15f, edge)));
  return c;
}

float4 negativeLines(Field f, texture2d<float> a, texture2d<float> b) {
  float power = sin(f.t * M_PI_F);
  float shift = seed(float2(floor(f.uv.y * 12), f.t)) - .5f;
  float2 pos = f.uv + float2(shift * .1f * power, 0);
  float4 c = mix(lookup(a, pos), lookup(b, pos), f.t);
  c.rgb = mix(c.rgb, 1 - c.rgb, power);
  return c;
}

float4 tornRows(Field f, texture2d<float> a, texture2d<float> b) {
  float power = sin(f.t * 3.14159f);
  float offset = .3f * (seed(float2(floor(f.uv.y * 40))) - .5f) * power;
  float2 uv = f.uv + float2(offset, 0);
  float heat = seed(f.uv + float2(0, 6 * f.t));
  float noise = seed(f.uv - float2(0, 3 * f.t));
  float4 c = lookup(a, uv);
  c.rgb += .2f * heat * heat * heat * power;
  return mix(lookup(b, uv), c, smoothstep(f.t - .2f, f.t + .05f, noise));
}

float4 dropFront(Field f, texture2d<float> a) {
  float t = smoothstep(0.f, 1.f, f.t);
  float d = length(float2(1)) * t - length(f.uv);
  float w = mix(.35f, .12f, t);
  float bend = (1 - smoothstep(0.f, 3 * w, d)) * smoothstep(-2 * w, .5f * w, d);
  d += sin(12 * d) * .08f * bend;
  float cover = smoothstep(-w, 0.f, d), rim = 1 - smoothstep(0.f, w, abs(d));
  float4 c = mix(f.a, f.b, cover);
  float3 shadow = .75f * lookup(a, f.uv - .02f * normalize(float2(1, 2))).rgb;
  c.rgb = saturate(mix(c.rgb, shadow, rim * (1 - cover) * .45f) + rim * cover * .12f);
  return c;
}

float4 wetGlass(Field f, texture2d<float> b) {
  float size = .08f + .5f * f.t;
  float cover = 0;
  float2 ray = 0;
  for (int i = 0; i < 8; ++i) {
    float u = i * .125f;
    float speed = 1 + .5f * fract(sin(u * 98.76f) * 54.32f);
    float2 delta = f.uv - float2(fract(sin(u * 12.345f) * 67.89f), 1 - f.t * speed);
    float dist = length(delta);
    float metric = delta.y > 0 ? min(2 * abs(delta.x), dist) : dist;
    float weight = 1 - smoothstep(0.f, size, metric);
    if (weight > cover) {
      cover = weight;
      ray = delta / max(dist, 1e-7f);
    }
  }
  return mix(f.a, lookup(b, f.uv + ray * (.05f * (1 - f.t) * cover)), cover);
}

float4 grainCenter(Field f) {
  float r = length(f.uv - .5f) + (seed(f.uv) - .5f) * .2f;
  float edge = quadEase(f.t) * (length(float2(.5f)) * 1.5f + .2f);
  return mix(f.b, f.a, smoothstep(edge - .1f, edge, r));
}

float4 opticalSplit(texture2d<float> tex, float2 uv, float2 radius) {
  float4 c = lookup(tex, uv);
  c.r = lookup(tex, uv + radius).r;
  c.b = lookup(tex, uv - radius).b;
  return c;
}

float4 sphereLens(Field f, texture2d<float> a, texture2d<float> b) {
  float bell = sin(f.t * M_PI_F);
  float t = .5f - .5f * cos(f.t * M_PI_F);
  float2 pos = f.uv - .5f;
  pos.y *= 1 + .3f * bell * smoothstep(0.f, .5f, abs(pos.y));
  float2 ray = pos * (1 - .5f * bell * dot(pos, pos)) + .5f - float2(.2f * t, 0);
  float2 dx = float2(bell * .02f, 0);
  return mix(opticalSplit(a, ray, dx), opticalSplit(b, ray + float2(.2f, 0), dx), t);
}

float4 stretchRay(Field f, texture2d<float> a, texture2d<float> b) {
  float t = quadEase(f.t);
  float k = 4 * t * (1 - t);
  float2 dir = f.uv - .5f;
  if (length(dir) < 1e-4f) dir = float2(0, 1);
  float2 step = normalize(dir) * .018f * k;
  float4 c = 0;
  const float weights[] = {.36f, .17f, .1f, .05f};
  for (int i = -3; i <= 3; ++i) {
    float2 shift = dir * (.375f * k) + step * i;
    c += weights[abs(i)] * mix(lookup(a, f.uv - shift), lookup(b, f.uv + shift), t);
  }
  return c;
}

float3 separated(texture2d<float> tex, float2 uv, float smear, float shift) {
  return float3(lookup(tex, uv + float2(smear + shift, 0)).r,
                lookup(tex, uv + float2(smear * .5f, 0)).g,
                lookup(tex, uv - float2(shift, 0)).b);
}

float4 focalPlane(Field f, texture2d<float> a, texture2d<float> b) {
  float d = f.uv.x - (1.2f * f.t - .1f);
  float left = smoothstep(-.2f, 0.f, d);
  float smear = .05f * left * (1 - smoothstep(-.1f, 0.f, d));
  float3 outgoing = separated(a, f.uv, -smear, -.01f) * (.4f + .6f * left);
  float3 incoming = separated(b, f.uv, smear, .01f);
  float highlight = 1.5f - .5f * smoothstep(0.f, .1f, abs(d));
  return float4(saturate(mix(incoming, outgoing, left) * highlight), 1);
}
)";

}  // namespace qcut::transitions::projected
