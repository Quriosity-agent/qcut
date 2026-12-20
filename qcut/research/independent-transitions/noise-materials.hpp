#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const noiseMaterials = @R"(
float4 rewindTv(Field f, texture2d<float> a, texture2d<float> b) {
  float t = f.t;
  float2 p = f.uv + t * 100;
  float grain = (2 * seed(p) - 1) * .1f;
  bool left = t < .5f;
  float4 c = left ? f.a : f.b;
  float flash = 1 - smoothstep(0.f, .01f, abs(t - .5f));
  if (t > 1.f/6 && t < 1.5f/1.8f) {
    float phase = left ? (t - 1.f/6) / (1.f/3) : (t - .5f) / (1.5f/1.8f - .5f);
    float mixT = phase * (2 - phase);
    float2 uv = f.uv + float2((seed(p.yx) * 2 - 1) * 15 * (1 - mixT) / 1000, 0);
    if (left) {
      c = lookup(a, uv);
    } else {
      float2 corner = float2(5 * (1 - mixT) / 1000);
      c = lookup(b, uv) + lookup(b, uv + corner) + lookup(b, uv - corner);
      corner.y *= -1;
      c = (c + lookup(b, uv + corner) + lookup(b, uv - corner)) / 5;
    }
    float mono = dot(c.rgb, float3(.299f, .587f, .114f));
    c.rgb = mix(float3(mono), c.rgb, left ? 1 - mixT : mixT);
    if (left) {
      c.rgb *= sin(mixT * 10 * 3.14159f) * .25f + .95f;
      float edge = 1 - mixT * .8f;
      if (f.uv.y >= edge && f.uv.y <= edge + .005f) grain += seed(p) * .8f;
    }
    c.rgb = saturate(c.rgb + grain + flash);
  } else c.rgb += grain;
  return c;
}
)";

}  // namespace qcut::transitions::projected
