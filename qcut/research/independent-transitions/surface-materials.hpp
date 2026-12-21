#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const surfaceMaterials = @R"(
float reliefSeed(float2 p) {
  float u = dot(p, float2(127.1f, 311.7f));
  float v = dot(p, float2(269.5f, 183.3f));
  return fract(sin(u + v) * 43758.5453123f);
}

float reliefHeight(float2 uv) {
  float h = 0;
  constexpr float4 scale(2.02f, 2.03f, 2.01f, 1.f);
  float weight = .5f;
  for (int i = 0; i < 4; ++i) {
    float2 c = floor(uv), f = smoothstep(float2(0), float2(1), fract(uv));
    float lo = mix(reliefSeed(c), reliefSeed(c + float2(1, 0)), f.x);
    float hi = mix(reliefSeed(c + float2(0, 1)), reliefSeed(c + 1), f.x);
    h += weight * mix(lo, hi, f.y);
    weight *= .5f;
    uv *= scale[i];
  }
  return h;
}

float4 etchedFade(Field f) {
  if (f.t <= 0 || f.t >= 1) return f.t <= 0 ? f.a : f.b;
  float2 p = f.uv * 8;
  float base = reliefHeight(p);
  float3 normal = normalize(float3(base - reliefHeight(p + float2(.04f, 0)),
                                  base - reliefHeight(p + float2(0, .04f)), .04f));
  float light = saturate(dot(normal, normalize(float3(-.45f, -.35f, .82f))));
  float t = smoothstep(0.f, 1.f, f.t);
  float amount = .7f * smoothstep(.02f, .22f, t) * (1 - smoothstep(.78f, .98f, t));
  float mono = saturate(dot(f.a.rgb, float3(.299f, .587f, .114f)) * (.62f + .55f * light));
  float3 baked = mix(f.a.rgb, float3(mono), amount);
  float mask = smoothstep(1 - t - .08f, 1 - t + .08f, base);
  float tail = smoothstep(.97f, 1.f, t);
  return float4(mix(mix(baked, f.b.rgb, mask), f.b.rgb, tail), mix(f.a.a, f.b.a, max(mask, tail)));
}

float permuteGrid(float n) {
  float raw = (n * 34 + 1) * n;
  return raw - 289 * floor(raw / 289);
}

float gradientGrid(float value, float2 offset) {
  float x = 2 * fract(value / 41.f) - 1;
  float2 dir = float2(x - floor(x + .5f), abs(x) - .5f);
  return dot(dir, offset) * (1.792842914f - .853734721f * dot(dir, dir));
}

float4 mistGrid(Field f) {
  if (f.t <= .01f || f.t >= .99f) return f.t <= .01f ? f.a : f.b;
  float2 p = f.uv * 2 + 1.23f;
  float2 w = fract(p);
  w = w * w * w * (w * (6 * w - 15) + 10);
  float grid[4];
  for (int i = 0; i < 4; ++i) {
    float2 cell = floor(p) + float2(i % 2, i / 2);
    float n = permuteGrid(permuteGrid(cell.x + cell.y) + cell.y);
    grid[i] = gradientGrid(n, p - cell);
  }
  float h = mix(mix(grid[0], grid[1], w.x), mix(grid[2], grid[3], w.x), w.y);
  return mix(f.a, f.b, smoothstep(.4f, .6f, f.t + h));
}

float edgeSpeck(float2 pos) {
  float2 origin = floor(pos + dot(pos, float2(.3660254038f)));
  float2 inside = pos - origin + dot(origin, float2(.2113248654f));
  float field = 0;
  for (int i = 0; i < 3; ++i) {
    float2 step = i == 1 ? (inside.x > inside.y ? float2(1, 0) : float2(0, 1)) : float2(i / 2);
    float2 offset = inside + .2113248654f * i - step;
    float2 node = origin + step;
    float n = permuteGrid(permuteGrid(node.y) + node.x);
    float factor = max(.5f - dot(offset, offset), 0.f);
    factor *= factor;
    field += factor * factor * gradientGrid(n, offset);
  }
  return 130 * field;
}

float4 rainbowPrism(Field f, texture2d<float> a, texture2d<float> b) {
  float dt = min(f.t, 1 - f.t);
  float t = f.t < .5f ? 2 * dt * dt : 1 - 2 * dt * dt;
  if (t <= 0 || t >= 1) return t <= 0 ? f.a : f.b;
  float ramp = smoothstep(0.f, .45f, t) * (1 - smoothstep(.45f, 1.f, t));
  float arc = sqrt(1 - pow(2 * min(t, 1 - t), 2.f));
  float mixB = max(ramp, smoothstep(0.f, 1.f, .5f + (t < .5f ? -.5f : .5f) * arc));
  float4 left = splitSample(a, f.uv, .1f * ramp);
  float4 right = splitSample(b, f.uv, .05f * ramp);
  float2 d = f.uv - .5f;
  float3 phase = atan2(d.y, d.x) * 8 + t * 10 + float3(0, 2.094f, 4.188f);
  float halo = smoothstep(.8f, 1.f, edgeSpeck(f.uv * 10 + t * 5));
  float4 color = mix(left, right, mixB);
  color.rgb += ramp * (.5f + .5f * cos(phase) + halo * float3(.24f, .06f, .24f));
  return color;
}
)";

}  // namespace qcut::transitions::projected
