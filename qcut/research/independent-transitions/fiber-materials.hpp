#pragma once

#include "ae-metal.hpp"

namespace qcut::transitions::projected {

inline NSString* const fiberMaterials = @R"(
float fiberValue(float2 cell) {
  float2 p = fract(cell * float2(123.34f, 456.21f));
  p += dot(p, p + 45.32f);
  return fract(p.x * p.y);
}

float fiberLayer(float2 p) {
  float2 key = floor(p), blend = smoothstep(float2(0), float2(1), fract(p));
  float low = mix(fiberValue(key), fiberValue(key + float2(1, 0)), blend.x);
  float high = mix(fiberValue(key + float2(0, 1)), fiberValue(key + 1), blend.x);
  return mix(low, high, blend.y);
}

float4 brushRipple(Field f) {
  if (f.t <= 0) return f.a;
  if (f.t >= 1) return f.b;
  float2 uv = f.uv * 3;
  float marks = .55f * fiberLayer(uv) + .30f * fiberLayer(uv * 2.17f + float2(4.7f, 1.3f));
  marks += .15f * fiberLayer(uv * 4.03f + float2(2.1f, 7.9f));
  float u = smoothstep(0.f, 1.f, f.t);
  float lane = dot(f.uv - .5f, normalize(float2(1, .35f) + 1e-5f)) + .5f;
  float d = 1.25f * u - .12f + .35f * (2 * marks - 1) * (.35f + .65f * u) - lane;
  float blend = smoothstep(-.08f, .08f, d);
  float light = 1 + (.4f - .22f * u) * (1 - smoothstep(0.f, .1601f, abs(d)));
  float flash = emitAt(u, 0, .24f).envelope(1.f / 6, .75f);
  float4 left = f.a, right = f.b;
  left.rgb = mix(left.rgb, float3(luminance(left.rgb)), blend) * (1 + .85f * flash);
  right.rgb = mix(float3(luminance(right.rgb)), right.rgb, smoothstep(.72f, 1.f, u));
  float4 pixel = mix(left, right, blend);
  pixel.rgb = saturate(pixel.rgb * light);
  return pixel;
}

float gridSlope(float2 grid, float2 delta) {
  float2 phases = float2(dot(grid, float2(127.1f, 311.7f)), dot(grid, float2(269.5f, 183.3f)));
  float2 normal = 2 * fract(sin(phases) * 43758.5453f) - 1;
  return dot(normal, delta);
}

float meshLayer(float2 p) {
  float2 key = floor(p), xy = fract(p), blend = smoothstep(float2(0), float2(1), xy);
  float2 dx = float2(1, 0), dy = float2(0, 1);
  float a = mix(gridSlope(key, xy), gridSlope(key + dx, xy - dx), blend.x);
  // The upper-left gradient uses the unshifted displacement on the bridge.
  float b = mix(gridSlope(key + dy, xy), gridSlope(key + 1, xy - 1), blend.x);
  return mix(a, b, blend.y);
}

float3 meshRGB(texture2d<float> input, float2 uv, float d) {
  return float3(lookup(input, uv + 1.25f * d).r, lookup(input, uv + d).g,
                lookup(input, uv + .75f * d).b);
}

float4 gridRipple(Field f, texture2d<float> a, texture2d<float> b) {
  float noise = meshLayer(3 * f.uv + 2 * f.t) + meshLayer(7 * f.uv - 3.5f * f.t);
  float d = .045f * noise * f.t;
  float4 left = float4(meshRGB(a, f.uv, d), f.a.a);
  float4 right = float4(meshRGB(b, f.uv, d * (1 - f.t) * .8f), f.b.a);
  return mix(left, right, f.t);
}

float pulp(float2 p) {
  float value = .5f * valueNoise(p, false);
  const float freq[] = {2.02f, 2.03f, 2.01f};
  for (uint k = 0; k < 3; ++k) {
    p *= freq[k];
    value += valueNoise(p, false) / float(4u << k);
  }
  return value;
}

float4 wheelPaper(Field f) {
  if (f.t <= 0) return f.a;
  if (f.t >= 1) return f.b;
  const float3 delay = float3(0, .18f, .34f);
  const float3 opacity = float3(.55f, .30f, .20f);
  const float2 shift[] = {{1.3f, 2.1f}, {4.7f, .8f}, {8.2f, 3.6f}};
  float angle = atan2(f.uv.y - .5f, f.uv.x - .5f), radius = length(f.uv - .5f);
  float coverage = 0, ember = 0;
  for (uint k = 0; k < 3; ++k) {
    float phase = emitAt(f.t, delay[k], 1 - delay[k]).phase;
    float wave = sin(angle * (5 + 2 * k) + radius * (18 + 2 * k) - phase * (8 + .5f * k));
    float rough = pulp(f.uv * float(10 + k) + shift[k]) - .5f;
    float d = radius - phase * 1.25f + wave * (.054f - .006f * k) + rough * (.121f - .011f * k);
    coverage += opacity[k] * smoothstep(-.035f, .035f, d);
    ember += exp(-abs(d) / .018f) * phase * (1 - phase);
  }
  coverage = saturate(coverage);
  float texture = pulp(f.uv * float2(4, 14) + float2(0, 1.7f)) - .35f * f.uv.y;
  float3 ink = float3(.2f, .2f, .18f);
  float3 sheet = mix(f.a.rgb, float3(luminance(f.a.rgb)), .55f) * .675f;
  sheet += .25f * float3(.95f, .93f, .88f) + .12f * ink * coverage * smoothstep(.52f, .78f, texture);
  float dust = step(.948f, grain(f.uv * float2(960, 540) + f.t * 37));
  sheet += (.35f * dust + .12f * ink) * ember * (1 - f.t);
  return saturate(mix(f.b, float4(sheet, f.a.a), coverage));
}

float3 gratingBlur(texture2d<float> tex, float2 uv, float2 stepUV, float weight) {
  float3 rgb = lookup(tex, uv).rgb * weight;
  rgb += .28f * lookup(tex, uv + stepUV).rgb;
  rgb += (.6f - weight) * lookup(tex, uv + 2 * stepUV).rgb;
  return rgb + .12f * lookup(tex, uv + 3 * stepUV).rgb;
}

float4 neonGrating(Field f, texture2d<float> a, texture2d<float> b) {
  if (f.t <= 0) return f.a;
  if (f.t >= 1) return f.b;
  float u = smoothstep(0.f, 1.f, f.t);
  float2 dir = (f.uv - .5f) / max(1e-5f, length(f.uv - .5f));
  float d = abs(fract(f.uv.x * 12) - .5f) - .5f * u;
  float3 scene = d > 0 ? gratingBlur(a, f.uv, dir * (-.01f * (1 - u) * (1 - u)), .4f)
                       : gratingBlur(b, f.uv, dir * (.0075f * (1 - u)), .42f);
  float glow = (1 - smoothstep(0.f, .03f, abs(d))) * (1 - smoothstep(.9f, 1.f, u));
  float2 edge = min(f.uv, 1 - f.uv);
  float rim = (1 - smoothstep(0.f, .16f, min(edge.x, edge.y))) * (1 - u);
  scene += float3(.72f, .55f, 1) * .8f * (.9f * glow + .35f * rim);
  scene += float3(1, .55f, 1.25f) * .03f * glow;
  return float4(saturate(scene), mix(f.a.a, f.b.a, u));
}

float3 shakeSample(texture2d<float> input, float2 uv, float t, float amount) {
  float dx = seed(float2(uv.y, t)) * .02f * amount;
  float3 rgb = gritSample(input, uv + float2(dx, 0), .05f * amount).rgb;
  float line = .08f * sin(100 * uv.y);
  float noise = .1f * seed(uv + float2(t * 100, 0));
  return rgb + (line + noise) * amount;
}

float4 pixelShake(Field f, texture2d<float> a, texture2d<float> b) {
  float fade = 1 - smoothstep(.5f, 1.f, f.t);
  float first = pow(smoothstep(0.f, .5f, f.t) * fade, 1.5f);
  float4 left = float4(shakeSample(a, f.uv, f.t, first), f.a.a);
  float4 right = float4(shakeSample(b, f.uv, 1 - f.t, pow(fade, 1.5f)), f.b.a);
  return saturate(mix(left, right, f.t));
}

float lightEase(float t) {
  float d = t < .5f ? t : t - 1;
  return (t < .5f ? 0 : 1) + 16 * d * d * d * d * d;
}

float4 rowLaser(Field f, texture2d<float> a, texture2d<float> b) {
  float u = lightEase(f.t);
  float arc = sin(u * M_PI_F);
  float stripe = seed(floor(float2(15 * f.uv.y, 10 * u))) - .5f;
  float jitter = seed(float2(u, f.uv.y)) - .5f;
  float2 at = f.uv + float2((.1f * stripe + .025f * jitter) * arc, 0);
  float4 scene = mix(lookup(a, at), lookup(b, at), u);
  float band = 1 - smoothstep(0.f, .4f, abs(f.uv.x + f.uv.y - 2 * u));
  float hue = .5f + .5f * sin(5 * u);
  float3 color = mix(float3(hue, 1 - hue, 1), float3(.9f, .9f, 1), band);
  scene.rgb = saturate(scene.rgb + .24f * arc * color);
  return scene;
}

float beamNoise(float2 p, float u) {
  float x = sin(dot(p, float2(12.9898f, 78.233f)) + u);
  float y = sin(dot(p, float2(26.6515f, 58.491f)) - u * 1.3f);
  return sin(3.14159f * x + 2.618f * y);
}

float4 lightPrism(Field f, texture2d<float> a, texture2d<float> b) {
  float u = lightEase(f.t);
  float2 r = f.uv - .5f;
  float amp = .35f * smoothstep(.08f, .35f, u) * (1 - smoothstep(.7f, .95f, u));
  float y = beamNoise(6.5f * r, u * 4), x = beamNoise(12 * r + y, u * 6);
  float angle = (.5f - length(r)) * y * amp * 2.5f;
  float2 uv = cos(angle) * r + sin(angle) * float2(r.y, -r.x) + .5f;
  float2 wave = .055f * amp * float2(x, y);
  float4 scene = mix(lookup(a, uv + wave), lookup(b, uv - .7f * wave), smoothstep(.28f, .75f, u));
  float2 axis = normalize(float2(cos(6.28318f * u), sin(4.71239f * u)));
  float along = dot(r, axis), across = dot(r, float2(-axis.y, axis.x));
  float d = across / mix(.38f, .08f, u);
  float glow = exp(-4 * d * d) * (1 - saturate(abs(along) / .9f));
  glow *= smoothstep(.05f, .25f, u) * (1 - smoothstep(.6f, .95f, u));
  glow *= .9f + .3f * sin(28 * along + 18 * across + 12 * u);
  float3 light = .65f * glow * float3(1, .45f, .9f);
  scene.rgb = mix(scene.rgb, saturate(scene.rgb + light), saturate(glow * 1.1f));
  return scene;
}

float heartCover(float2 v) {
  float2 p = (v + float2(0, .22f)) * 1.75f;
  float d = dot(p, p) - 1;
  return 1 - smoothstep(-.03f, .03f, d * d * d - p.x * p.x * p.y * p.y * p.y);
}

float4 heartSheet(Field f) {
  float height = 1.34f * (emitAt(f.t).envelope(.44f, .44f) - 1);
  float2 at = f.uv * 12;
  float shift = (int(at.y) & 1) ? .5f : 0;
  float tile = heartCover(2 * fract(at + float2(shift, 0)) - 1);
  float3 tint = float3(1, .45f, .7f) * (.82f + .18f * tile);
  float extent = abs(f.uv.y - height - .61f) - .61f;
  float2 fringe = float2((fract(at.x) - .5f) * 1.2f, extent * 12 - .18f);
  float cover = extent <= 0 ? 1 : heartCover(fringe);
  return mix(f.t < .56f ? f.a : f.b, float4(tint, 1), cover);
}
)";

}  // namespace qcut::transitions::projected
