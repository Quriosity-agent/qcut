#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const fragmentScenes = @R"(
float quadCurve(float u) {
  float d = min(u, 1 - u);
  return u < .5f ? 2 * d * d : 1 - 2 * d * d;
}

float4 stepSlide(Field f, texture2d<float> a, texture2d<float> b) {
  float row = floor(10 * f.uv.y);
  float start = .05f * row;
  Life stripe = emitAt(f.t / .8125f, start, 1 - start);
  if (stripe.phase == 0) return f.a;
  if (!stripe.alive) return f.b;
  float2 at = f.uv + float2(stripe.phase, 0);
  float4 scene = at.x < 1 ? lookup(a, at) : lookup(b, at - float2(1, 0));
  float line = smoothstep(0.f, .002f, .002f - abs(.1f * (row + 1) - f.uv.y));
  float light = emitAt(stripe.phase, 0, .2f).envelope(.5f, .5f);
  return mix(scene, float4(1), line * light * (1 - smoothstep(.8125f, 1.f, f.t)));
}

float4 bars(Field f) {
  uint lane = min(uint(f.uv.x * 7), 6u);
  float3 color = float3((lane & 2) == 0, (lane & 4) == 0, (lane & 1) == 0);
  if (f.t < .25f) {
    float weight = quadCurve(emitAt(f.t, lane * .025f, .25f).phase);
    float scan = .2f * weight * seed(float2(f.uv.y * 100, f.t * 1000));
    return float4(saturate(mix(f.a.rgb, color, weight) + scan), f.a.a);
  }
  float noise = .1f * seed(f.uv * 1000 + f.t * 50);
  if (f.t < .5f) {
    float line = sin(f.uv.y * 500 + f.t * 10 * 6.28319f);
    return float4(saturate(color + noise - .5f * step(.98f, line)), f.a.a);
  }
  float3 base = f.b.rgb;
  float finish;
  if (f.t < .7917f) {
    finish = quadCurve(emitAt(f.t - .5f, (6 - lane) * .025f, .2917f).phase);
    base = mix(color, base, finish);
  } else {
    finish = quadCurve(emitAt(f.t, .7917f, .2083f).phase);
  }
  return float4(saturate(base + noise * (1 - finish)), f.b.a);
}

float4 quake(Field f, texture2d<float> a, texture2d<float> b) {
  float t = f.t;
  float zoom = quadCurve(emitAt(t, 0, .3f).phase) - quadCurve(emitAt(t, .3f, .5f).phase);
  float2 shift = float2(seed(float2(t * 200)), seed(float2(t * 300))) - .5f;
  shift *= .02f * (1 - smoothstep(.1f, .6f, t));
  float2 pos = saturate((f.uv - .5f) * (1 - .15f * zoom) + .5f + shift);
  float2 cell = floor(pos * 10);
  float born = .7f * seed(cell) + .1f;
  Life chip = emitAt(t, born, 1 - born);
  float2 dir = randomVelocity(cell, 1);
  if (any(dir != 0)) dir = normalize(dir);
  float2 uv = chip.move(pos, dir * (.5f / (1 - born)));
  float4 outgoing = lookup(a, uv), incoming = lookup(b, pos);
  float dissolve = smoothstep(0.f, 1.f, chip.phase);
  outgoing.a *= 1 - dissolve;
  float4 scene = mix(outgoing, incoming, dissolve);
  float flash = emitAt(t, .2f, .2f).envelope(.5f, .5f);
  scene = mix(scene, float4(flash), .5f * flash);
  return mix(scene, incoming, smoothstep(.8f, 1.f, t));
}

float4 stripTint(texture2d<float> input, float2 at, float t, float strength) {
  float d = .5f * sin(t * 5 + .3f * floor(at.y * 12)) * sin(3.14159f * t) * strength;
  return gritSample(input, at, d);
}

float4 rasterSplit(Field f, texture2d<float> a, texture2d<float> b) {
  float t = f.t, row = floor(12 * f.uv.y);
  float gain = row == 9 || row == 11 ? 1.8f : 1.f;
  float dx = (.2f + .8f * seed(float2(row, 0))) * gain * sin(10 * t + .5f * row);
  float2 shift = .002f * float2(sin(100 * t), cos(80 * t));
  float arc = sin(3.14159f * t), decay = sqrt(1 - t);
  float4 left = stripTint(a, f.uv + shift + float2(dx * arc, 0), t, 1);
  float4 right = stripTint(b, f.uv + shift * decay - float2(dx * decay * .5f, 0), t, decay);
  float flicker = .1f * step(.95f, seed(f.uv * 10 + float2(t * 100, 0)));
  float gap = step(fract(f.uv.y * 12), .020001f) * arc;
  left.rgb = (left.rgb + flicker) * (1 - gap);
  right.rgb = (right.rgb + flicker * decay) * (1 - gap * decay);
  return mix(left, right, saturate(t / .67f));
}

float3 tapeSample(texture2d<float> input, float2 pos, float dy) {
  return float3(lookup(input, pos + float2(0, dy)).r,
                lookup(input, pos + float2(0, dy * .6f)).g,
                lookup(input, pos + float2(0, dy * .2f)).b);
}

float4 tape(Field f, texture2d<float> a, texture2d<float> b) {
  float2 id = float2(floor(20 * f.uv.y), f.t * 10);
  float dy = seed(id) * .08f * sign(seed(id + 10) - .5f) * emitAt(f.t).envelope(0, .4f);
  float3 rgb = mix(tapeSample(a, f.uv, dy), tapeSample(b, f.uv, dy), f.t);
  return mix(float4(rgb, 1), f.b, smoothstep(.75f, 1.f, f.t));
}

float4 oldFilm(Field f, texture2d<float> a, texture2d<float> b) {
  float intensity = 1 - abs(2 * f.t - 1);
  float2 jitter = float2(seed(float2(f.t * 100)), seed(float2(f.t * 200))) * 2 - 1;
  // Keep the rounded displacement separate from the UV addition. One ULP
  // changes the grain and bright speck locations downstream.
  float2 offset = precise::fma(jitter, float2(.005f * intensity), float2(0));
  float2 pt = saturate(f.uv + offset);
  float4 base = mix(lookup(a, pt), lookup(b, pt), f.t);
  float noise = .3f * seed(pt * 100);
  float scratch = .5f * step(.995f, seed(float2(floor(pt.x * 200), f.t)));
  float speck = .8f * step(.999f, seed(pt * 20));
  float3 mono = mix(base.rgb, float3(luminance(base.rgb)), intensity);
  float exposure = (1 - .3f * length(f.uv - .5f)) * (.97f + .06f * sin(f.t * 100));
  base.rgb = saturate(mono * exposure + intensity * (noise + scratch + speck));
  return base;
}

float4 tileFlash(Field f, texture2d<float> b) {
  if (f.t <= 0) return f.a;
  if (f.t >= 1) return f.b;
  const uint order[] = {6,5,4,7,8,3,0,1,2};
  float2 grid = f.uv * 3;
  uint index = order[uint(grid.x) + 3 * uint(grid.y)];
  Life tile = emitAt(f.t, float(index) / 9, 1.f / 9);
  float reveal = smoothstep(0.f, 1.f / 9, f.t);
  float2 edge = min(fract(grid), 1 - fract(grid));
  if (min(edge.x, edge.y) <= .01f * reveal && f.t <= 8.f / 9) return float4(0, 0, 0, 1);
  float3 dark = mix(f.a.rgb, float3(luminance(f.a.rgb)), reveal);
  float blur = .005f * (1 - smoothstep(0.f, .7f, tile.phase));
  float3 bright = f.b.rgb;
  for (int sign = -1; sign <= 1; sign += 2) {
    bright += lookup(b, f.uv + float2(sign * blur, 0)).rgb;
    bright += lookup(b, f.uv + float2(0, sign * blur)).rgb;
  }
  float3 rgb = mix(dark, bright * .2f, tile.phase);
  rgb += .6f * float3(1, .4f, .1f) * tile.envelope(.3f, .7f);
  rgb += (seed(f.uv + f.t) - .5f) * .15f * (1 - tile.phase) * reveal;
  return float4(saturate(rgb), 1);
}

float frostSeed(float2 coord) {
  float2 p = fract(coord * float2(123.34f, 456.21f));
  p += dot(p, p + 78.233f);
  return fract(p.x * p.y);
}

float3 frostFace(texture2d<float> input, float2 pos, float2 axis, float rim, float tilt) {
  float2 dx = axis * (.65f * rim * .018f);
  float3 rgb = float3(lookup(input, pos + dx).r, lookup(input, pos).g, lookup(input, pos - dx).b);
  return mix(rgb, lookup(input, pos - axis * .01f * tilt).rgb, .25f * rim);
}

float4 frostPrisms(Field f, texture2d<float> a, texture2d<float> b) {
  float2 count = float2(9, 3), id = floor(f.uv * count), point = fract(f.uv * count) - .5f;
  Life panel = emitAt(f.t, .2f * frostSeed(id + .13f), .8f);
  float arc = panel.phase * M_PI_F, cosine = cos(arc), tilt = sin(arc);
  float rim = 1 - abs(cosine);
  float angle = frostSeed(id + 5.17f) * 6.2831853f;
  float2 axis = float2(cos(angle), sin(angle));
  float2 local = point;
  int k = frostSeed(id + 2.71f) >= .5f ? 0 : 1;
  local[k] /= abs(cosine) + .06f;
  float2 uv = (id + local + .5f) / count + axis * (.003f * tilt);
  float3 face = cosine > 0 ? frostFace(a, uv, axis, rim, tilt) : frostFace(b, uv, -axis, rim, tilt);
  float border = .5f - max(abs(point.x), abs(point.y));
  float3 glow = .55f * float3(.82f, .9f, 1) * (1 - smoothstep(0.f, .04f, border)) * (.35f + .65f * rim);
  // Fusing the time term instead shifts the grain as other materials change.
  float speck = frostSeed(fma(f.uv, float2(420, 260), f.t * float2(37, 19)));
  float3 grain = float3(.16f, .08f, .22f) * speck * smoothstep(.45f, .85f, rim);
  float veil = smoothstep(.8f, .98f, rim + .18f * smoothstep(.35f, .7f, f.t));
  float3 scene = mix(face + glow, .35f * face + 1.6f * glow + grain, veil);
  scene = saturate(scene * (1 + .25f * rim) + .35f * grain);
  float4 clean = cosine > 0 ? f.a : f.b;
  clean.rgb = mix(clean.rgb, scene, emitAt(f.t).envelope(.03f, .03f));
  return clean;
}
)";

}  // namespace qcut::transitions::projected
