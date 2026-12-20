#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const focusMaterials = @R"(
float quadEase(float t) {
  float u = min(t, 1 - t);
  return t < .5f ? 2 * u * u : 1 - 2 * u * u;
}

float4 dolly(Field f, texture2d<float> a, texture2d<float> b) {
  float4 sum = 0;
  float2 ray = f.uv - .5f;
  for (int i = 0; i < 10; ++i) {
    float s = .3f * (float(i) / 9);
    sum += mix(lookup(a, .5f + ray * (1 - .5f * f.t) * (1 - f.t * s)),
               lookup(b, .5f + ray * (1.5f - .5f * f.t) * (1 - (1 - f.t) * s)), f.t);
  }
  return sum * .1f;
}

float4 squeeze(Field f, texture2d<float> clip) {
  float t = 1 - abs(2 * f.t - 1);
  float zoom = t * t * t;
  float2 uv = .5f + (f.uv - .5f) / (1 + .3f * zoom);
  float2 dy = float2(0, .015f * zoom);
  return .15f * (lookup(clip, uv + 2 * dy) + lookup(clip, uv - dy))
       + .30f * (lookup(clip, uv + dy) + lookup(clip, uv)) + .10f * lookup(clip, uv - 2 * dy);
}

float4 zoomRay(Field f, texture2d<float> clip) {
  float p = 1 - abs(f.t * 2 - 1);
  float2 ray = f.uv - .5f;
  float2 uv = .5f + ray / (1 + .2f * p);
  float2 delta = normalize(ray) * .02f * p;
  float4 c = 0;
  for (int i = 0; i < 8; ++i) c += lookup(clip, uv + delta * i);
  return c * .125f;
}

float4 elastic(Field f, texture2d<float> b) {
  float2 r = f.uv - .5f;
  float d = 1 - f.t;
  float2 sample = f.uv + normalize(r) * (.5f * d * d);
  return mix(f.a, lookup(b, sample), smoothstep(0.f, 1.f, f.t * 1.5f - length(r)));
}

float4 glass(Field f, texture2d<float> b) {
  float2 center = floor(f.uv / .1f) * .1f + .05f;
  return mix(f.a, lookup(b, mix(center, f.uv, f.t)), f.t);
}

float4 bowedGate(Field f) {
  float2 distance = abs(2 * f.uv - 1);
  float halfWidth = f.t * (1 - distance.y * pow(1 - f.t, 1.5f));
  float feather = .16f * (1.2f - .4f * f.t);
  float cover = smoothstep(-feather, feather, halfWidth - distance.x)
              * smoothstep(-.122f, .122f, f.t - distance.y)
              * smoothstep(0.f, .1f, f.t);
  return mix(f.a, f.b, cover);
}

float4 verticalSlats(Field f) {
  float offset = seed(float2(floor(8 * f.uv.x), 0)) * .3f;
  float y = f.uv.y + offset + .2f - 1.5f * f.t;
  float4 c = mix(f.b, f.a, smoothstep(0.f, .2f, y));
  if (y >= 0 && y < .2f) c.rgb += (1 - smoothstep(0.f, .14f, abs(y - .1f))) * (1 - f.t) * (1 - f.t);
  return c;
}

float4 streak(texture2d<float> clip, float2 uv, float stride, float alpha) {
  float3 sum = 0;
  float total = 0;
  for (int i = -4; i <= 4; ++i) {
    float w = exp(-.5f * abs(i));
    sum += lookup(clip, uv + float2(i * stride, 0)).rgb * w;
    total += w;
  }
  return float4(sum / total, alpha);
}

float4 afterimage(Field f, texture2d<float> a, texture2d<float> b) {
  float up = smoothstep(0.f, .5f, f.t), down = smoothstep(.5f, 1.f, f.t);
  float4 c = mix(streak(a, f.uv, .1f * up, f.a.a), streak(b, f.uv, .1f * (1 - down), f.b.a),
                 smoothstep(.4f, .6f, f.t));
  return mix(mix(f.a, c, up), f.b, down);
}

float4 stretchFocus(Field f, texture2d<float> a, texture2d<float> b) {
  float t = quadEase(f.t), strength = sin(M_PI_F * t);
  float2 pos = f.uv;
  pos.x += (.5f - pos.x) * strength * min(pos.y, 1 - pos.y);
  float4 c = 0;
  for (int y = -4; y <= 4; ++y) {
    for (int x = -4; x <= 4; ++x) {
      float2 tap = pos + float2(x, y) * (.05f * strength);
      c += mix(lookup(a, tap), lookup(b, tap), t);
    }
  }
  return c / 81;
}

float4 swell(Field f, texture2d<float> a, texture2d<float> b) {
  float t = quadEase(f.t);
  float zoom = .6f * pow(1 - abs(2 * t - 1), 1.5f);
  float4 sum = 0;
  for (int i = 0; i < 16; ++i) {
    float2 tap = (f.uv - .5f) / (1 + zoom * (i / 15.f)) + .5f;
    sum += mix(lookup(a, tap), lookup(b, tap), t);
  }
  return sum / 16;
}

float4 echoes(Field f, texture2d<float> a, texture2d<float> b) {
  float t = smoothstep(0.f, 1.f, f.t);
  float d = .4f * t * (1 - t);
  float4 c = mix(f.a, f.b, t);
  for (int j = 0; j < 4; ++j) {
    float2 tap = f.uv + float2((j & 1) ? d : -d, (j & 2) ? d : -d);
    c += mix(lookup(a, tap), lookup(b, tap), t);
  }
  return .2f * c;
}

float4 revolution(Field f, texture2d<float> a, texture2d<float> b) {
  if (f.t <= .01f) return f.a;
  if (f.t >= .99f) return f.b;
  float t = smoothstep(.01f, .99f, f.t);
  float angle = 2 * M_PI_F * t;
  float2 axis = float2(cos(angle), sin(angle));
  float2 pos = (f.uv - .5f) / (1 + 12 * t * (1 - t));
  float2 uv = .5f + float2(dot(pos, axis), dot(pos, float2(-axis.y, axis.x)));
  return mix(lookup(a, uv), lookup(b, uv), t);
}
)";

}  // namespace qcut::transitions::projected
