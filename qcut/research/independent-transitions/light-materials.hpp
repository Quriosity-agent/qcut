#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const lightMaterials = @R"(
float3 hueBand(float h, float saturation) {
  float3 ramps = fract(h + float3(0, 2.f/3, 1.f/3));
  return mix(float3(1), saturate(abs(6 * ramps - 3) - 1), saturation);
}

float4 spectrum(Field f) {
  float dx = f.uv.x - (f.t - .1f) / .8f;
  float4 c = mix(f.b, f.a, smoothstep(-.105f, .105f, dx));
  float strength = .5f * (1 - smoothstep(.075f, .105f, abs(dx)));
  c.rgb += strength * hueBand(saturate(.5f + dx / .15f), .8f);
  return c;
}

float4 sunburst(Field f) {
  float t = smoothstep(0.f, 1.f, f.t);
  float peak = smoothstep(0.f, 1.f, 1 - abs(t * 2 - 1));
  float2 cell = f.uv * 3.7f + float2(2.3f, 1.1f) * t;
  float noise = fract(sin(dot(cell, float2(127.1f, 311.7f))) * 43758.5453123f);
  float rim = smoothstep(.52f, 1.05f, length(f.uv - .5f) * 1.4142f);
  float mask = .55f + .45f * smoothstep(.62f, 1.f, rim + .3f * noise);
  float3 lamp = mix(float3(1, .62f, .28f), float3(1, .86f, .45f), .1f + .85f * f.uv.y);
  float3 bright = f.a.rgb * (1 + 1.08f * smoothstep(0.f, .5f, t));
  float3 base = mix(bright, f.b.rgb, smoothstep(.52f, 1.f, t));
  float plateau = smoothstep(.08f, .45f, t) * (1 - smoothstep(.58f, 1.f, t));
  float3 c = mix(base, lamp, mask * saturate(.9f * (1.15f * peak + plateau)));
  float4 result = float4(saturate(c + .78f * peak * lamp), mix(f.a.a, f.b.a, t));
  return mix(mix(f.a, result, smoothstep(0.f, .03f, t)), f.b, smoothstep(.97f, 1.f, t));
}

float4 crossing(Field f) {
  const float2 normals[] = {{1, .8f}, {-1, 1}, {1, -.5f}, {-.7f, -1}};
  float mask = 0, intensity = 0;
  for (int i = 0; i < 4; ++i) {
    float d = dot(f.uv, normalize(normals[i])) - (2.5f * f.t - 1.25f + i * .1f);
    mask += smoothstep(-.08f, .08f, -d);
    intensity += exp(-abs(d) / .08f);
  }
  float4 color = mix(f.a, f.b, saturate(mask));
  color.rgb += f.b.rgb * (.4f * intensity);
  return color;
}

float4 lightning(Field f) {
  float slope = 3 * f.t - (f.uv.x + f.uv.y);
  float flicker = sin(10 * f.uv.x + 12 * f.t) * cos(6 * f.uv.y + 18 * f.t);
  float d = slope + .15f * smoothstep(-.8f, .8f, flicker);
  float4 c = mix(f.a, f.b, smoothstep(-.05f, .05f, slope));
  c.rgb = saturate(c.rgb + float3(2, .4f, .4f) * (1 - smoothstep(0.f, .1f, abs(d))));
  return c;
}

float oscillator(float p) {
  if (p <= 0 || p >= 1) return saturate(p);
  float u = 2 * p - 1;
  float amplitude = .5f * exp2(-10 * abs(u)) * cos(u * 2 * M_PI_F / .45f);
  return u < 0 ? amplitude : 1 - amplitude;
}

float4 aurora(Field f, texture2d<float> a, texture2d<float> b) {
  float power = oscillator(2 * f.t) * (1 - oscillator(2 * f.t - 1));
  float2 r = f.uv - .5f;
  float phase = 10 * length(r) - 5 * oscillator(f.t);
  float2 movement = .025f * r * power * sin(phase);
  float4 c = mix(lookup(a, f.uv + movement), lookup(b, f.uv - movement), oscillator(2 * f.t - .5f));
  float4 glow = float4(1, .4f, .7f, 1) * (power / (.1f + dot(r, r)));
  glow.rgb = saturate(glow.rgb);
  float4 lit = c + glow * .5f;
  lit.rgb = saturate(lit.rgb);
  return mix(f.a, mix(mix(lit, c, .2f), f.b, smoothstep(.9f, 1.f, f.t)), f.t);
}

float luma601(float3 color) {
  return dot(color, float3(.299f, .587f, .114f));
}

float4 silhouette(Field f) {
  float m = smoothstep(.4f, .6f, 1 - luma601(f.b.rgb));
  float3 phase = saturate(f.t / .3077f - float3(0, 1, 2));
  phase = phase * phase * phase;
  float4 exposed = mix(float4(1, 1, 1, f.b.a), f.b, phase.y);
  return mix(mix(f.a, exposed, m * phase.x), f.b, phase.z);
}

float4 blueArc(Field f) {
  float y = 1.3f - 1.6f * f.t + (4 - 2.5f * f.t) * pow(abs(f.uv.x - .5f), 1.5f);
  float d = f.uv.y - y;
  float4 c = mix(f.a, f.b, smoothstep(-.01f, .01f, d));
  c.gb += exp(-d * d / .0121f);
  return c;
}

float4 spectrumFlow(Field f, texture2d<float> a, texture2d<float> b) {
  float p = f.t * f.t * 5, strength = sin(f.t * 3.14159f);
  float w = sin(3 * f.uv.x + p) + .5f * sin(1.5f * f.uv.y + .7f * p)
            + .3f * sin((f.uv.x + f.uv.y) * .6f + 1.2f * p);
  float2 pos = f.uv + .02f * w * strength;
  float3 sum = 0;
  for (int x = -1; x <= 1; ++x) {
    for (int y = -1; y <= 1; ++y) {
      float2 uv = pos + float2(x, y) * .01f * strength;
      sum += mix(lookup(a, uv).rgb, lookup(b, uv).rgb, f.t);
    }
  }
  float3 tint = hueBand(fract(.2f * w + .5f * f.t), .6f);
  float gain = .8f * smoothstep(-.6f, .6f, w) + .3f * smoothstep(0.f, .7f, length(f.uv - .5f));
  return float4(sum / 9 + tint * gain * strength * strength, mix(f.a.a, f.b.a, f.t));
}

float4 amber(Field f) {
  float t = smoothstep(0.f, 1.f, f.t);
  float4 base = mix(f.a, f.b, t);
  float2 uv = f.uv - .5f;
  float d = dot(uv, float2(cos(.35f), sin(.35f))) + .9f - 1.8f * t;
  float power = max(0.f, sin(t * M_PI_F));
  float coverage = saturate(1.25f * pow(power, .6f));
  coverage *= 1 - .45f * smoothstep(0.f, .35f, abs(d));
  coverage *= .85f + .15f * sin(M_PI_F * dot(uv, float2(17, 23)));
  float3 tint = saturate(float3(1, .62f, .2f) * (1 + .6f * coverage));
  float3 c = mix(float3(luma601(base.rgb)), base.rgb, 1 + .35f * power);
  return float4(saturate(c + (1 - c) * tint * coverage * coverage), base.a);
}

float4 flashBlur(Field f, texture2d<float> a, texture2d<float> b, bool horizontal) {
  float pulse = 1 - abs(2 * f.t - 1);
  float strength = pow(pulse, 5.f);
  int taps = horizontal ? 20 : 12;
  float4 color = 0;
  float total = 0;
  for (int i = 0; i < taps; ++i) {
    float t = float(i) / taps;
    float2 offset = horizontal ? float2((t - .475f) * .5f, 0) : (.5f - f.uv) * .12f * t;
    float weight = horizontal ? 1.f : 1 - t;
    float2 uv = f.uv + strength * offset;
    color += mix(lookup(a, uv), lookup(b, uv), f.t) * weight;
    total += weight;
  }
  color /= total;
  if (horizontal) color.rgb += .8f * strength;
  else color.rgb = saturate(color.rgb + float3(1, .98f, .95f) * pow(pulse, 12.f));
  return color;
}
)";

}  // namespace qcut::transitions::projected
