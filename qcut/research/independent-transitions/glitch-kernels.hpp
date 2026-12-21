#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const glitch = @R"(
float envelope(float t) {
  return smoothstep(0.f, .2f, min(t, 1 - t));
}

float4 bands(Field f, texture2d<float> a, texture2d<float> b) {
  float amount = envelope(f.t);
  float n = seed(f.uv);
  float2 shift = float2(.03f * sin(15 * f.uv.y + f.t * 80), .015f * n);
  float2 p = f.uv + amount * shift;
  float4 c = mix(lookup(a, p), lookup(b, p), f.t);
  float line = (uint(60 * f.uv.y) & 1) ? .12f : 0;
  c.rgb = (c.rgb + n * .2f * amount) * (1 - line * amount);
  return c;
}

float4 tileSwitch(Field f, texture2d<float> a, texture2d<float> b) {
  float2 grid = float2(8, 6);
  float2 cell = floor(f.uv * grid);
  float2 xy = (cell + .5f) / grid - .5f;
  float d = length(xy) * 1.41421356f;
  float delay = saturate(d + .15f * sin(5 * atan2(xy.y, xy.x) + 8 * d));
  float t = smoothstep(delay - .12f, delay + .12f, f.t);
  float angle = M_PI_F * t;
  float scale = cos(angle);
  float2 offset = fract(f.uv * grid) - .5f;
  float2 uv = (cell + .5f + offset * float2(1, scale)) / grid;
  float4 left = lookup(a, uv) * (1 - .35f * abs(sin(angle)));
  uv.y = (cell.y + .5f - offset.y * scale) / 6;
  float4 right = lookup(b, uv);
  float4 tile = scale > 0 ? left : right * (.7f + .3f * t);
  tile *= saturate(abs(scale) * 10000);
  float fade = smoothstep(delay - .06f, delay + .06f, f.t);
  return mix(tile, right, fade * fade);
}

float4 fringe(texture2d<float> input, float4 color, float2 uv, float phase, float amount) {
  float red = lookup(input, uv + float2(.02f * sin(phase), 0)).r;
  float2 cyan = lookup(input, uv - float2(.02f * cos(phase), 0)).gb;
  return mix(color, float4(red, cyan, color.a), amount);
}

float4 offsetRows(Field f, texture2d<float> a, texture2d<float> b) {
  float row = floor(20 * f.uv.y);
  float start = .2f * fract(sin(row * 123.45f) * 43758.5453f);
  float phase = row * 3.14159f + 10 * f.t;
  float amp = envelope(f.t);
  float4 left = fringe(a, f.a, f.uv, phase, amp);
  float4 right = fringe(b, f.b, f.uv, phase + 3.14159f, amp);
  return mix(left, right, smoothstep(0.f, .8f, f.t - start));
}
)";

}  // namespace qcut::transitions::projected
