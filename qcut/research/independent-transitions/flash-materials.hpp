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

float4 waveStreaks(Field f, texture2d<float> a, texture2d<float> b, constant Stage& stage) {
  float t = f.t;
  if (t <= 0 || t >= 1) return t <= 0 ? f.a : f.b;
  float w = saturate((t - .5f) / .3f);
  float power = t < .1f ? t / .1f : t < .45f ? mix(.7f, 1.f, sin(t * 30) * .3f + .7f)
                  : t < .5f ? 1 + 4 * (t - .45f) : fma(-1.2f, w * w, 1.2f);
  float reach = power * .05f;
  float2 shake = float2(sin(t * 100), cos(t * 150));
  // Keep the uniform gain. Folding .05f into .2f changes the last bit of the product.
  float push = power * (.05f * stage.gain);
  // The shake has one value per frame and is rounded before it moves the UV. Fusing it with the
  // addition can shift a whole octave of rows or columns by one float step and change random seeds.
  float2 p = f.uv + fma(shake, push * .2f, float2(0));
  float drift = sin(p.x * 10 + t * 50);
  p.y = fma(drift * push, .5f, p.y);
  float3 offsets = reach * float3(seed(float2(t * 10, p.y)), seed(float2(t * 20, p.y)),
                                  seed(float2(t * 30, p.y)));
  float4 c = mix(float4(splitNoise(a, p, offsets), f.a.a), float4(splitNoise(b, p, offsets), f.b.a), t);
  float2 grid(50, 30);
  float2 cell = floor(p * grid);
  // Fuse each tile offset independently. Reusing the rounded UV changes the random seeds.
  float2 tile = fma(cell, 1.f / grid, float2(0));
  if (seed(fma(cell, 1.f / grid, float2(t * 5))) < power * .2f) {
    float2 xy = fma(cell, 1.f / grid, float2(seed(tile), seed(fma(cell, 1.f / grid, float2(.5f)))) * reach);
    c = mix(c, mix(lookup(a, xy), lookup(b, xy), t), .8f);
  }
  c.rgb *= scanFade(p.y * 200, power);
  float flash = seed(float2(t * 100, p.x));
  if (flash < power * .05f) c.rgb = mix(c.rgb, float3(1), .9f);
  else if (flash > 1 - power * .03f) c.rgb *= .2f;
  c.rgb += seed(p + t * 20) * .3f * power;
  float3 illumination = 0;
  if (t < .5f && seed(float2(t * 10, p.y)) < power * .05f) {
    float2 d = p - float2(seed(float2(t * 5)), seed(float2(t * 7)));
    illumination += (1 - smoothstep(0.f, .3f, length(d))) * power * .8f *
                    (1 - smoothstep(0.f, .5f, abs(d.x) * 2)) * float3(1, .5f, .2f);
  }
  float3 edges = abs(p.y + float3(reach, 0, -reach) - .5f + sin(t * 20) * .2f);
  illumination += smoothstep(float3(.45f), float3(.55f), edges) * power * .8f;
  illumination += pow(seed(float2(t * 2)) * power * .6f, 3.f);
  if (dot(c.rgb, float3(.299f, .587f, .114f)) > .7f) {
    float4 bright = mix(splitSample(a, p, reach * .1f), splitSample(b, p, reach * .1f), t);
    illumination.rb += bright.rb * power * .3f;
  }
  if (power > .5f) c.rg += power * float2(.2f, .1f);
  c.rgb = saturate(c.rgb + illumination);
  return c;
}
)";

}  // namespace qcut::transitions::projected
