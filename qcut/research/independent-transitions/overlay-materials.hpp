#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const overlayMaterials = @R"(
float4 blueprint(Field f, texture2d<float> a, texture2d<float> b) {
  const float4 paper(.02f, .05f, .15f, 1), ink(.3f, .7f, 1, 1);
  auto src = f.t < .35f ? a : b;
  float luma = luma601((f.t < .35f ? f.a : f.b).rgb);
  float dx = luma601(lookup(src, f.uv + float2(.003f, 0)).rgb) - luma;
  float dy = luma601(lookup(src, f.uv + float2(0, .003f)).rgb) - luma;
  float4 lines = mix(paper, ink, smoothstep(.02f, .15f, abs(dx) + abs(dy)));
  if (f.t < .35f) {
    float delta = f.uv.y + 1.2f * (f.t / .35f) - 1;
    return mix(mix(f.a, lines, smoothstep(0.f, .175f, f.t)), paper, smoothstep(-.05f, .05f, delta));
  }
  if (f.t >= .75f) return mix(lines, f.b, smoothstep(.75f, 1.f, f.t));
  float d = f.uv.y - 2.75f * (f.t - .35f);
  float4 base = mix(lines, paper, smoothstep(0.f, .02f, d));
  return mix(base, ink * 1.5f, .8f * (1 - smoothstep(0.f, .015f, abs(d))));
}

float3 softPlate(texture2d<float> clip, float2 uv, float3 c, float radius) {
  float2 dx = float2(radius, 0);
  return .4f * c + .15f * (lookup(clip, uv + dx).rgb + lookup(clip, uv - dx).rgb
                         + lookup(clip, uv + dx.yx).rgb + lookup(clip, uv - dx.yx).rgb);
}

float4 agedFilm(Field f, texture2d<float> a, texture2d<float> b) {
  float t = smoothstep(0.f, 1.f, f.t);
  float up = smoothstep(0.f, .55f, t), down = smoothstep(.35f, 1.f, t);
  float3 left = mix(f.a.rgb, softPlate(a, f.uv, f.a.rgb, .003f * (.6f + .8f * up)), .35f * up);
  left = mix(left, float3(luma601(left)), .55f * up) * (1 + .28f * up);
  float3 right = softPlate(b, f.uv, f.b.rgb, .003f * (1.2f - .8f * down)) * .72f + .14f;
  right = mix(mix(right, float3(luma601(right)), .35f * (1 - down)), f.b.rgb, down);
  float2 p = (f.uv - .5f) / 1.15f;
  float m = smoothstep(.10f, .55f, length((p + float2(.30f, -.15f)) * float2(1.2f, .9f)));
  m = min(m, smoothstep(.08f, .48f, length((p - float2(.12f, -.05f)) * float2(.8f, 1.2f))));
  m = min(m, smoothstep(.06f, .42f, length((p - float2(.34f, .22f)) * float2(1.4f, .8f))));
  float3 light = float3(1, .72f, .35f) * (3.4f * t * (1 - t) * pow(1 - m, 1.35f));
  float3 burn = saturate(mix(left, right, smoothstep(.4f, .95f, t)) + light);
  float3 color = mix(mix(left, burn, smoothstep(.05f, .55f, t)), right, smoothstep(.6f, 1.f, t));
  return float4(saturate(color), mix(f.a.a, f.b.a, t));
}

float4 crossingRays(Field f, texture2d<float> clip) {
  float t = 1 - abs(2 * f.t - 1);
  float3 c = opticalSplit(clip, f.uv, float2(.02f, .01f) * t).rgb * (1 + 2 * t);
  const float2 corners[] = {{0, 0}, {1, 0}, {1, 1}, {0, 1}};
  const float3 lights[] = {{1, .2f, .2f}, {.2f, .5f, 1}, {.8f, .2f, 1}, {.2f, 1, .9f}};
  for (int i = 0; i < 4; ++i) {
    float2 axis = .5f - corners[i];
    float2 offset = f.uv - (corners[i] + t * axis);
    float angle = atan2(axis.y, axis.x) + 1.5708f;
    for (int side = -1; side <= 1; side += 2) {
      float theta = angle + .175f * side;
      float width = abs(dot(offset, float2(cos(theta), sin(theta))));
      c += lights[i] * (1 - smoothstep(0.f, .15f, width)) * (1.25f * t);
    }
  }
  return float4(saturate(c), 1);
}

float4 flashEcho(Field f, texture2d<float> a, texture2d<float> b) {
  float t = f.t;
  if (t <= 0 || t >= 1) return t <= 0 ? f.a : f.b;
  float2 dir = .5f - f.uv;
  float r = length(dir);
  dir /= max(r, 1e-5f);
  float peak = smoothstep(0.f, .05f, t) * (1 - smoothstep(.1f, .2f, t)) * (1 - smoothstep(.18f, .3f, t));
  float blur = smoothstep(.03f, .45f, t) * (1 - smoothstep(.45f, .88f, t));
  float2 d = .055f * dir * blur * (.35f + .65f * r);
  float4 left = .30f * f.a + .24f * lookup(a, f.uv + d) + .20f * lookup(a, f.uv + 2 * d)
                + .16f * lookup(a, f.uv + 3 * d) + .1f * lookup(a, f.uv + 4 * d);
  left.rgb = saturate(left.rgb + 1.25f * peak * (1 - .35f * r));
  d = .06f * dir * (1 - smoothstep(.58f, .95f, t)) * blur;
  float4 right = .6f * f.b + .25f * lookup(b, f.uv - d) + .15f * lookup(b, f.uv - 2 * d);
  float cover = .42f * smoothstep(.34f, .58f, t) * (1 - smoothstep(.7f, .9f, t));
  return saturate(mix(mix(left, right, cover), f.b, smoothstep(.62f, 1.f, t)));
}
)";

}  // namespace qcut::transitions::projected
