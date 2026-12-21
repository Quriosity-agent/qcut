#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const blur = @R"(
float cosineRamp(float t) {
  return .5f - .5f * cos(M_PI_F * saturate(t));
}

float4 stripeBlur(texture2d<float> src, float2 uv, float step, int radius) {
  float4 accum = 0;
  float total = 0;
  for (int tap = 1 - radius; tap < radius; ++tap) {
    float weight = 1 - float(abs(tap)) / radius;
    accum += lookup(src, uv + float2(tap * step, 0)) * weight;
    total += weight;
  }
  return accum / total;
}

float4 memoryTrail(Field f, texture2d<float> a, texture2d<float> b) {
  // The original tween scheduler offsets simultaneous starts by microseconds.
  float ms = f.t * 2000;
  float attack = ms < 800 ? 1 - cos(M_PI_2_F * (ms <= 60 ? 2.118f : ms - 50.002f) / 750) : 1;
  float release = ms <= 1210 ? 0 : sin(M_PI_2_F * saturate((ms - 1200.003f) / 750));
  float step = (attack - release) * (.08f / 12);
  float t = ms <= 410 ? 2.036f / 1200 : (ms - 400.004f) / 1200;
  float k = .5f * exp2(-20 * abs(t - .5f));
  float fade = ms >= 1600 ? 1 : t < .5f ? k : 1 - k;
  return mix(stripeBlur(a, f.uv, step, 6), stripeBlur(b, f.uv, step, 6), fade);
}

float4 swipeTrail(Field f, texture2d<float> a, texture2d<float> b) {
  float ms = f.t * 2000;
  float attack = ms <= 310 ? 0 : saturate((ms - 300) / 560);
  float release = ms <= 1090 ? 0 : saturate((ms - 1080) / 470);
  float weight = f.t <= .155f || f.t >= .775f ? 0 : exp2(10 * (attack - release - 1));
  float step = .045f * weight;
  float fade = ms <= 1010 ? 0 : cosineRamp((ms - 1000) / 80);
  float4 color = mix(stripeBlur(a, f.uv, step, 7), stripeBlur(b, f.uv, step, 7), fade);
  color.rgb *= 1 - .18f * cosineRamp(attack - release);
  return color;
}

float4 flashBleach(Field f) {
  float ms = 2000 * f.t;
  float ramp = ms <= 60 ? 0 : ms <= 1210 ? ms - 50 : 1950 - ms;
  float gain = (1 + 1.2f * saturate(ramp / 750) - 1) / 1.2f;
  float3 base = mix(f.a.rgb, f.b.rgb, ms <= 760 ? 0 : saturate((ms - 750) / 500));
  return float4(mix(base, float3(1), gain), 1);
}

float4 tent9(texture2d<float> src, float2 uv, float2 radius) {
  float4 sum = 0;
  for (int y = -1; y <= 1; ++y) {
    for (int x = -1; x <= 1; ++x) {
      float weight = float((2 - abs(x)) * (2 - abs(y))) / 16;
      sum += lookup(src, uv + radius * float2(x, y)) * weight;
    }
  }
  return sum;
}

float4 bounceZoom(Field f, texture2d<float> a, texture2d<float> b) {
  float ms = f.t * 1500;
  float attack = ms <= 60 ? 0 : cosineRamp((ms - 50) / 700);
  float release = ms <= 760 ? 0 : cosineRamp((ms - 750) / 700);
  float reach = attack - release;
  float zoom = 1 + reach * .2f;
  float2 center = .5f + (f.uv - .5f) / (zoom * zoom);
  float2 radius = .005f * reach * float2(1, float(a.get_height()) / a.get_width());
  return mix(tent9(a, center, radius), tent9(b, center, radius), .5f * (attack + release));
}

float4 dimFade(Field f, texture2d<float> a, texture2d<float> b) {
  float ms = f.t * 2000;
  float t = cosineRamp((ms <= 160 ? 2 : ms - 150.001f) / 1700);
  float4 left = tent9(a, f.uv, float2(.12f * t));
  float4 right = tent9(b, f.uv, float2(.08f * (1 - t)));
  return mix(left * (1 - t), right * float4(float3(.35f + .65f * t), t), t);
}

float4 crystalField(Field f) {
  constexpr float2 anchors[] = {{.2f,.3f},{.7f,.5f},{.1f,.7f},{.9f,.2f},
                                {.4f,.1f},{.6f,.8f},{.3f,.9f},{.8f,.6f}};
  constexpr float4 waves[] = {{4,3,2,3},{5,2,-1.5f,-2.5f},{3,4,1.8f,2.2f},{2.5f,5,-2.1f,-1.7f},
                              {4.5f,2.8f,1.6f,2.4f},{3.5f,3.2f,-1.9f,-2.3f},{2.7f,4.2f,2.6f,1.4f},{4.7f,2.3f,-1.3f,-2.7f}};
  constexpr float radius[] = {.1f,.08f,.12f,.09f,.11f,.07f,.13f,.1f};
  float t = f.t;
  float nearest = 1;
  for (int i = 0; i < 8; ++i) {
    float2 coord = i % 2 ? f.uv.yx : f.uv;
    float2 phase = waves[i].xy * coord + waves[i].zw * t;
    float2 drift = float2(cos(phase.x), sin(phase.y)) * radius[i];
    nearest = min(nearest, distance(f.uv, anchors[i] + drift));
  }
  float front = nearest * (.8f + .2f * seed(f.uv + t * .1f));
  return mix(f.b, f.a, smoothstep(t - .05f, t + .02f, front));
}
)";
}  // namespace qcut::transitions::projected
