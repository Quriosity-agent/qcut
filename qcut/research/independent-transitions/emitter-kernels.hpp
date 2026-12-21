#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const emitter = @R"(
float4 stripes(Field f, texture2d<float> a, texture2d<float> b) {
  if (f.t < .01f) return f.a;
  if (f.t > .99f) return f.b;
  float2 row = float2(0, floor(20 * f.uv.y));
  float pull = 2 * sign(seed(row) - .5f) * smoothstep(0.f, .2f, f.t);
  float2 drift = float2(seed(row + float2(100, 0)), seed(row + float2(0, 100))) - .5f;
  float2 shift = float2(pull, 0) + drift * smoothstep(.2f, .6f, f.t);
  float2 at = f.uv + .05f * shift * (1 - smoothstep(.6f, 1.f, f.t));
  return mix(lookup(a, at), lookup(b, at), smoothstep(0.f, 1.f, f.t));
}

float4 prism(Field f, texture2d<float> a, texture2d<float> b) {
  float2 key = floor(f.uv * 10);
  float2 local = fract(f.uv * 10) - .5f;
  if (int(key.x + key.y) & 1) local.x *= -1;
  if (local.y > local.x) key.x += .5f;
  float2 random = float2(dot(key, float2(127.1f, 311.7f)), dot(key, float2(269.5f, 183.3f)));
  // Fast sine changes prism launch times after fragment specialization.
  random = fract(43758.5453f * precise::sin(random));
  float age = emitAt(f.t, random.x).phase;
  float angle = random.y * 6.2831852f;
  float2 travel = .2f * float2(cos(angle), sin(angle));
  float2 left = f.uv - travel * smoothstep(0.f, .5f, age);
  float2 right = f.uv + travel * (1 - smoothstep(.5f, 1.f, age));
  return mix(lookup(a, left), lookup(b, right), smoothstep(.4f, .6f, age));
}

float luminance(float3 rgb) {
  return dot(rgb, float3(.299f, .587f, .114f));
}

float contour(texture2d<float> input, float2 uv) {
  float2 gradient = 0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      float2 offset = float2(x, y);
      float2 weight = offset * (2 - abs(offset.yx));
      gradient += weight * luminance(lookup(input, uv + .003f * offset).rgb);
    }
  return smoothstep(.1f, .7f, length(gradient));
}

struct Spark {
  float2 key;
  float tint;
  float amount;
};

Spark release(Field f, texture2d<float> input) {
  float2 cell = floor(f.uv / .02f);
  float variance = seed(cell);
  float edge = contour(input, f.uv);
  Life spark = emitAt(f.t);
  float2 velocity = randomVelocity(cell, 1.5f) * edge;
  float2 center = spark.move(cell + .5f, velocity) * .02f;
  float radius = .02f * (1 + 10 * spark.age);
  float falloff = 1 - smoothstep(0.f, radius, distance(center, f.uv));
  return {cell, variance, variance <= .8f ? edge * falloff : 0.f};
}

float4 pulse(Field f, texture2d<float> a, texture2d<float> b) {
  Spark s = release(f, a);
  float3 dark = float3(.2f, .1f, .9f);
  if (f.t < .3f) {
    float age = emitAt(f.t, 0, .3f).phase;
    float3 pink = mix(dark, float3(1, .2f, .8f), s.tint);
    return mix(f.a, float4(pink, 1), s.amount * age * age);
  }
  if (f.t < .7f) {
    float burst = smoothstep(0.f, 1.f, emitAt(f.t, .3f, .4f).phase);
    float delta = seed(float2(floor(f.uv.y * 30), burst)) - .5f;
    float2 uv = f.uv + float2(delta * .4f * burst, 0);
    float4 scene = mix(lookup(a, uv), lookup(b, uv), burst);
    float3 violet = mix(dark, float3(.8f, .2f, 1), seed(s.key + burst));
    return mix(scene, float4(violet, 1), saturate(s.amount * (1 + 15 * burst)));
  }
  float age = emitAt(f.t, .7f, .3f).phase;
  float scan = age * 1.2f - .1f;
  float reveal = smoothstep(scan, scan + .1f, f.uv.y);
  float delta = seed(float2(floor(f.uv.y * 50), age)) - .5f;
  float2 uv = f.uv + float2(delta * .4f * (1 - age) * (1 - reveal), 0);
  float4 scene = mix(lookup(b, uv), f.b, reveal);
  float3 red = mix(dark, float3(1, .3f, .7f), seed(s.key + age));
  return mix(scene, float4(red, 1), s.amount * (1 - age));
}

float4 neon(Field f) {
  if (f.t <= 0) return f.a;
  if (f.t >= 1) return f.b;
  float age = smoothstep(0.f, 1.f, f.t);
  float2 p = f.uv * 52, cell = floor(p), d = fract(p) - .5f;
  float r = grain(cell), phase = r * 6.2831853f, tint = grain(cell + 7.13f);
  float3 bias = float3(tint, r, grain(cell + 7.13f + tint + 19.19f)) - .5f;
  float2 axis = float2(cos(phase), sin(phase));
  float metric = abs(dot(axis, d)) + .55f * abs(dot(float2(-axis.y, axis.x), d));
  float intensity = saturate(.35f + .55f * r + .75f * (1 - smoothstep(.02f, .065f, metric)));
  float2 at = (f.uv - .5f) * .70710678f;
  float diag = at.x - at.y, ortho = at.x + at.y;
  float outTime = age + .42f * bias.y + diag * .55f;
  float inTime = age - .35f * bias.y - diag * .5f;
  float weight = .5f * (smoothstep(0.f, .75f, outTime) + smoothstep(.25f, 1.f, inTime));
  weight = saturate(weight + .25f * (intensity - .5f));
  float falloff = .55f + .45f * intensity;
  float3 left = f.a.rgb * (1 - .33f * smoothstep(0.f, .38f, age) * (1 - age) * falloff);
  left += bias * (.165f * intensity * (1 - age));
  float3 right = f.b.rgb * (.86f + .14f * smoothstep(.55f, 1.f, age));
  right += bias.yzx * (.099f * intensity * age);
  float3 tintA = float3(.3f, .92f, 1), tintB = float3(1, .36f, .92f);
  float3 hue = mix(tintA, tintB, smoothstep(-.7f, .7f, diag + .15f * bias.y));
  float flare = (age - .5f) / .18f;
  float band = (1 - abs(2 * age - 1)) * (.45f + .55f * intensity);
  band *= .75f + .25f * smoothstep(-.8f, .8f, 2 * ortho);
  float3 glow = hue * falloff * (.22f * band + .612f * exp(-flare * flare));
  return float4(saturate(mix(left, right, weight) + glow), mix(f.a.a, f.b.a, weight));
}

float4 ice(Field f, texture2d<float> a, texture2d<float> b) {
  if (f.t <= .001f) return f.a;
  if (f.t >= .999f) return f.b;
  float2 at = f.uv * 2 - 1;
  float d = length(at) * .70710678f;
  float sector = (atan2(at.y, at.x) + M_PI_F) * (6 / M_PI_F);
  float key = fract(sin((floor(sector) + 1.13f) * 91.3458f) * 47453.5453f);
  float freeze = saturate((f.t / .45f - key * .28f) * (1.5f - .65f * key));
  float thaw = saturate(((f.t - .58f) / .42f - key * .196f) * (.9f + .5f * key));
  float frost = smoothstep(.97f, 1.03f, d + freeze);
  float shell = f.t < .45f ? frost : (f.t < .58f ? 1.f : smoothstep(-.03f, .03f, d - thaw));
  shell *= 1 - smoothstep(.97f, 1.f, f.t);
  float spike = smoothstep(.72f, .98f, freeze) * (1 - smoothstep(.98f, 1.f, freeze));
  spike += smoothstep(0.f, .12f, thaw) * (1 - smoothstep(.18f, .38f, thaw));
  spike *= .7f * pow(1 - abs(fract(sector) * 2 - 1), 10.f);
  float3 ice = float3(.62f, .82f, 1);
  float2 dir = normalize(at + 1e-5f);
  float2 left = f.uv + .02f * dir * (1 - d) * (.6f + .4f * shell);
  float3 cold = lookup(a, left).rgb;
  cold = mix(mix(cold, float3(luminance(cold)), .28f), ice, .42f);
  cold = saturate(cold + spike * float3(.65f, .85f, 1));
  float2 right = f.uv - .016f * dir * (1 - thaw);
  float3 warm = mix(lookup(b, right).rgb, f.b.rgb, smoothstep(.18f, 1.f, thaw));
  warm = mix(warm, ice, .014f * (1 - thaw));
  float3 base = mix(mix(f.a.rgb, cold, frost), warm, smoothstep(.56f, 1.f, f.t));
  float3 surface = mix(float3(.92f, .97f, 1), ice * .85f, .65f * d);
  surface = saturate(surface + spike * float3(.8f, .95f, 1));
  return float4(mix(base, surface, .88f * shell), mix(f.a.a, f.b.a, f.t));
}

float4 heart(Field f) {
  float2 q = (f.uv - float2(.5f, .45f)) / 1.2f;
  q.y -= .5f * sqrt(abs(q.x));
  float distance = saturate(.8f * length(q)) + .12f * (seed(f.uv * 150) - .5f);
  return mix(f.a, f.b, smoothstep(0.f, .15f, 1.2f * f.t - distance));
}

float4 paper(Field f, texture2d<float> input) {
  Life scrap = emitAt(1 - pow(1 - f.t, 3.f));
  float4 c = f.b;
  for (uint i = 0; i < 4; ++i) {
    float2 dir = float2((i & 1) ? 1 : -1,(i & 2) ? -1 : 1);
    float2 v = scrap.move(f.uv - .5f, float2(0), dir * (-.70710678f * 2.7f));
    float angle = dir.x * dir.y * (.55f * scrap.age);
    float2 p = cos(angle) * v + sin(angle) * float2(-v.y, v.x);
    if (any(p * dir < 0) || any(abs(p) > .5f)) continue;
    float noise = valueNoise(p * 18 + dir * 3.17f, false);
    float edge = min(abs(p.x), abs(p.y)) - (.06f + .048f * (noise - .5f)) * f.t;
    if (edge < 0) continue;
    c = lookup(input, p + .5f);
    float3 ember = .28f * c.rgb + float3(.42f, .30f, .12f) * .42f;
    c.rgb = mix(c.rgb, ember, .9f * (1 - smoothstep(0.f, .035f, edge)));
    break;
  }
  float roughness = grain(f.uv * float2(960, 540) + f.t * 19.7f) - .5f;
  float mark = valueNoise(float2(f.uv.y * 140, f.t * 6 + f.uv.x * .4f), false);
  float tint = .18f * roughness + .22f * smoothstep(.93f, 1.f, mark);
  tint *= .22f * smoothstep(.02f, .2f, f.t) * (1 - smoothstep(.75f, .98f, f.t));
  c.rgb = saturate(c.rgb + tint * float3(.1f, .07f, .03f));
  return c;
}
)";

}  // namespace qcut::transitions::projected
