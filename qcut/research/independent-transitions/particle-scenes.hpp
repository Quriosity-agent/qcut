#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const particleScenes = @R"(
float4 sand(Field f, texture2d<float> a, texture2d<float> b, float scale, float gain) {
  float2 key = floor(f.uv * (120 + 180 * scale));
  float scatter = lattice(key, true), wind = lattice(key + 13.17f, true);
  float wave = .5f * (f.uv.x + 1 - f.uv.y);
  float offset = (scatter - .5f) * .12f * scale;
  Life particle = emitAt(f.t + offset, wave - .08f, .16f);
  float blend = smoothstep(0.f, 1.f, particle.phase) * smoothstep(.001f, .03f, f.t);
  blend = mix(blend, 1.f, smoothstep(.97f, .999f, f.t));

  float angle = scatter * 6.2831853f;
  float2 jitterDir = float2(cos(angle), -sin(angle));
  float2 axis = float2(.70710678f, -.70710678f);
  float flutter = .5f + .5f * sin(wind * 30 + f.t * 48);
  float gust = .05f * scale * (.35f + .65f * flutter);
  float2 outgoing = (.45f * jitterDir + (.7f + .9f * scatter) * axis) * gust;
  float2 incoming = (.35f * jitterDir + (.8f + .6f * wind) * axis) * gust;
  float2 left = f.uv + outgoing * (.35f + .65f * blend);
  float2 right = f.uv - incoming * (1 - f.t) * (1 - .55f * blend);
  float4 pixel = mix(lookup(a, left), lookup(b, right), blend);

  float trail = abs(wave - f.t + .6f * offset);
  float flash = .06f * (1 + sin((wave + scatter) * 95 + f.t * 62));
  float glow = emitAt(f.t, .3f, .7f).envelope(.6f, .4f);
  float light = (.42f + .9f * glow + flash) * (1 - smoothstep(0.f, .176f, trail));
  pixel.rgb = mix(pixel.rgb, float3(.85f, .64f, .25f), .62f * saturate(light)) * gain;
  return pixel;
}

float4 gritSample(texture2d<float> tex, float2 pos, float shift) {
  float4 color = lookup(tex, pos);
  if (shift != 0) {
    color.r = lookup(tex, pos + float2(shift, 0)).r;
    color.b = lookup(tex, pos - float2(shift, 0)).b;
  }
  return color;
}

float4 interference(Field f, texture2d<float> a, texture2d<float> b) {
  float t = f.t;
  float gain = emitAt(t, .1f, .7f).envelope(2.f / 7, 2.f / 7);
  float2 p = f.uv + float2(.025f * gain * sin(t * 15 + 30 * f.uv.y), 0);
  float spread = t > .2f && t < .8f ? .015f * seed(floor(float2(t * 120, p.y * 40))) : 0;
  float4 left = gritSample(a, p, spread);
  float4 right = gritSample(b, p, spread);
  if (t > .2f && t < .6f) left.a *= .85f + .15f * sin(t * 25);

  float blend = .35f * smoothstep(.2f, .6f, t);
  if (t >= .6f) {
    Life burst = emitAt(t, .6f, .2f);
    float2 cell = floor(p * float2(90, 70)) + float2(0, t * 120);
    blend = burst.alive ? step(seed(cell), smoothstep(0.f, 1.f, burst.phase))
                        : smoothstep(.8f, .9f, t);
  }
  float4 scene = mix(left, right, blend);
  if (t > .1f && t < .9f) {
    float scan = .9f + .12f * sin(350 * p.y + t * 60);
    scene.rgb *= abs(p.y - fract(3.5f * t)) < .012f ? 1.6f * scan : scan;
  }
  return scene;
}

float4 lightStreaks(Field f) {
  float trail = .4f * fract(sin(floor(f.uv.y * 5)) * 43758.5453f);
  Life streak = emitAt(f.t);
  float2 center = streak.move(float2(-trail, 0), float2(1.15f + trail, 0));
  float d = (center.x - f.uv.x) / .15f;
  float4 scene = mix(f.a, f.b, smoothstep(0.f, 1.f, d));
  float glow = exp(-.25f * d * d) * .7f * streak.envelope(0, .1f);
  scene.rgb = saturate(scene.rgb + glow * float3(1, .98f, .95f));
  return scene;
}

float4 twinDrops(Field f) {
  float2 center = float2(length(f.uv - float2(0, 1)), length(f.uv - float2(1, 0)));
  float2 age = float2(f.t, emitAt(f.t, .125f, .875f).phase);
  float2 d = center - age * (1.5f * sqrt(2.f));
  float cover = smoothstep(0.f, .01f, -min(d.x, d.y));
  float2 shadow = smoothstep(float2(0), float2(.05f), d) *
                  (1 - smoothstep(float2(.05f), float2(.1f), d));
  float4 scene = mix(f.a, f.b, cover);
  scene.rgb *= 1 - .25f * (1 - cover) * max(shadow.x, shadow.y);
  return scene;
}

float4 curtain(Field f, texture2d<float> a) {
  float strand = f.uv.x * 12;
  float wave = sin(f.uv.y * 5 + f.t * 6.28f + floor(strand)) * .08f * f.t;
  Life slat = emitAt(f.t, .15f * f.uv.x, .85f);
  float d = fract(strand) - (1 - slat.phase);
  return mix(lookup(a, f.uv + float2(wave, 0)), f.b, smoothstep(-.01f, .01f, d));
}

float4 gridDrift(Field f, texture2d<float> b) {
  float r = seed(floor(f.uv * 8) * 1.25f);
  Life tile = emitAt(f.t, 2 * r - 1, .5f);
  float pull = smoothstep(0.f, 1.f, tile.phase);
  float2 offset = float2((r - .5f) * .5f * pull * (1 - f.t), 0);
  return mix(f.a, mix(f.a, lookup(b, f.uv + offset), pull), f.t);
}

float4 alternating(Field f, texture2d<float> a, texture2d<float> b) {
  if (f.t <= 0) return f.a;
  if (f.t >= 1) return f.b;
  float row = floor(f.uv.y * 24);
  bool odd = (int(row) & 1) != 0;
  float u = emitAt(f.t, row * .02f, .54f).phase;
  float stepX = (odd ? .0075f : -.0075f) * (1 - abs(2 * u - 1));
  float4 left = f.a, right = f.b;
  for (int k = 1; k <= 4; ++k) {
    float2 at = f.uv + float2(stepX * k, 0);
    left += lookup(a, at);
    right += lookup(b, at);
  }
  float d = f.uv.x - (odd ? u : 1 - u);
  float4 pixel = (odd ? d > 0 : d < 0) ? right : left;
  pixel.a = max(right.a, left.a);
  pixel *= .2f;
  if (abs(d) <= .002f) {
    float2 at = f.uv + f.t;
    pixel.rgb += .3f * float3(seed(at), seed(at + .1f), seed(at + .2f));
  }
  return pixel;
}

float4 facetLayers(Field f, texture2d<float> a, texture2d<float> b) {
  float lane = f.uv.y * 8, row = floor(lane), weight = row / 7;
  float u = emitAt(f.t, .2f * weight, .8f).phase;
  float slide = ((int(row) & 1) ? 1 : -1) * (.35f + .25f * weight);
  float shear = (fract(lane) - .5f) * .25f;
  float arrival = smoothstep(.4f, 1.f, u);
  float dx = slide * smoothstep(0.f, .6f, u) + shear * u;
  float dy = slide * (arrival - 1) + shear * (1 - u);
  float4 left = lookup(a, f.uv + float2(dx, 0));
  float4 right = lookup(b, f.uv + float2(dy, 0));
  left.rgb *= 1 + .12f * (weight - 1) * u;
  right.rgb *= 1 - .12f * (weight - .5f) * (1 - u) + .06f * arrival;
  return saturate(mix(left, right, smoothstep(.2f, .9f, u)));
}
)";

}  // namespace qcut::transitions::projected
