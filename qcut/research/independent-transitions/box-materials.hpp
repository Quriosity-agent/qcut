#pragma once

#import <Foundation/Foundation.h>

namespace qcut::transitions::depth {

inline NSString* const boxMaterials = @R"(
struct DrawStyle {
  float x, y, z;
  uint vertexUV, gridUV, flash, folded;
  uint columns, blocks, rolling, glint;
};
struct Box {
  float4x4 clip;
  float4 uv;
  float4 material;
};
struct Surface {
  float4 position [[position]];
  float2 uv;
  uint instance [[flat]];
  uint face [[flat]];
};

struct CubePoint {
  float3 p;
  float2 uv;
};

CubePoint cubePoint(uint face, float x, float y) {
  float3 p;
  float2 tex;
  switch (face) {
    case 0: p = float3(.5f, y, -x); tex = float2(x, y); break;
    case 1: p = float3(-.5f, -y, -x); tex = float2(-x, -y); break;
    case 2: p = float3(y, -.5f, -x); tex = float2(y, -x); break;
    case 3: p = float3(-y, .5f, -x); tex = float2(-y, x); break;
    case 4: p = float3(y, -x, .5f); tex = float2(y, -x); break;
    default: p = float3(y, x, -.5f); tex = float2(-y, x);
  }
  return {p, tex};
}

vertex Surface boxVertex(uint index [[vertex_id]], uint instance [[instance_id]],
                         constant Box* boxes [[buffer(0)]], constant uint& invertViewport [[buffer(1)]],
                         constant DrawStyle& style [[buffer(2)]]) {
  // Keep the face diagonals stable. Depth ties on a shared edge go to the first triangle.
  constexpr uint corner[] = {0, 2, 1, 2, 3, 1};
  uint face = index / 6;
  // On the alternate box mesh the second floor triangle begins at the shared corner.
  // A cyclic permutation changes clipped depth ties even though winding stays the same.
  constexpr uint floorCorner[] = {0, 2, 1, 1, 2, 3};
  uint c = face == 2 && boxes[instance].material.w > 0 ? floorCorner[index % 6] : corner[index % 6];
  constexpr uint foldedCorner[] = {0, 1, 3, 0, 3, 2};
  if (style.folded) c = foldedCorner[index % 6];
  float x = (c & 2) ? .5f : -.5f, y = (c & 1) ? .5f : -.5f;
  const auto point = cubePoint(face, x, y);
  float3 p = point.p;
  // Folding this scale into the matrix changes front/back depth ties.
  float3 scale(style.x, style.y, style.z);
  if (style.flash && instance == 1) scale = float3(10, 10, .001f);
  if (style.blocks) scale = boxes[instance].material.x == 0 ? float3(20, 20, 0) : float3(5);
  p *= scale;
  float4 clip = boxes[instance].clip * float4(p, 1);
  if (!invertViewport) clip.y = -clip.y;
  clip.z = (clip.z + clip.w) * .5f;
  float2 uv = point.uv + .5f;
  // Plane meshes carry the crop on the vertices, before perspective interpolation.
  if (style.vertexUV) uv = fma(uv, boxes[instance].uv.zw, boxes[instance].uv.xy);
  return {clip, uv, instance, face};
}

float4 rollingLight(float2 uv, float2 phase, float3 left, float3 right) {
  const float2 pos = uv - .5f;
  const float radius = length(pos);
  const float threshold = 1.5f * phase.x;
  const float time = phase.y;
  const float mask = smoothstep(threshold - .1f, threshold, radius);
  const float2 xy = float2(10 * radius - 5 * time, 5 * atan2(pos.y, pos.x));
  const float4 cell = floor(xy).xyxy + float4(0, 0, 1, 1);
  const float4 seed = cell.xzxz * 12.9898f + cell.yyww * 78.233f;
  const float4 corners = fract(sin(seed) * 43758.5453f);
  const float2 u = smoothstep(0.f, 1.f, fract(xy));
  const float noise = mix(mix(corners.x, corners.y, u.x), mix(corners.z, corners.w, u.x), u.y);
  const float edge = 1 - smoothstep(0.f, .05f, abs(radius - threshold + noise * .1f));
  const float3 glow = float3(.6f, .8f, 1.f) * edge * sin(time * 20) * (1 - mask);
  return float4(mix(right, left, mask) + glow, 1);
}

struct SawSurface {
  float4 position [[position]];
  float2 uv;
  float noise;
};

vertex SawSurface sawVertex(uint index [[vertex_id]], constant Box& box [[buffer(0)]]) {
  constexpr uint corner[] = {0, 2, 1, 2, 3, 1};
  const uint c = corner[index % 6];
  const auto point = cubePoint(index / 6, (c & 2) ? .5f : -.5f, (c & 1) ? .5f : -.5f);
  const auto uv = point.uv + .5f;
  const float noise = box.uv[uint(uv.x + 2 * uv.y)];
  const float warp = (2 * noise - 1) * box.material.y * .6f;
  float4 clip = box.clip * float4(point.p * (1 + warp), 1);
  clip.z = (clip.z + clip.w) * .5f;
  return {clip, uv, noise};
}

fragment float4 sawColor(SawSurface in [[stage_in]], texture2d<float> a [[texture(0)]],
                        texture2d<float> b [[texture(1)]], constant Box& box [[buffer(0)]]) {
  const float scan = box.material.z;
  const float stripe = sin((in.uv.y + 1.8f * box.material.w) * 180);
  const float displacement = (2 * in.noise - 1) * box.material.y;
  float2 uv = in.uv + displacement * float2(.05f, .03f);
  uv.x += (.12f / .35f) * scan * scan * (.5f + .5f * stripe);
  uv.y = 1 - uv.y;
  const float gain = 1 + scan * (.4f * stripe - .4f);
  const float alpha = 1 - .15f * smoothstep(-1.f, 1.f, stripe) * scan;
  const float3 rgb = mix(a.sample(linear, uv).rgb, b.sample(linear, uv).rgb, box.material.x);
  return float4(rgb * gain, alpha);
}

kernel void coverSaw(texture2d<float, access::read> src [[texture(0)]],
                     texture2d<float, access::write> dst [[texture(1)]],
                     uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  const float4 color = src.read(xy);
  dst.write(color * color.a, xy);
}

fragment float4 mosaicColor(Surface in [[stage_in]], texture2d<float> a [[texture(0)]],
                           texture2d<float> b [[texture(1)]], constant Box* boxes [[buffer(0)]]) {
  const auto material = boxes[in.instance].material;
  const float2 uv = float2(in.uv.x, 1 - in.uv.y);
  return (material.x > 0 ? b.sample(linear, uv) : a.sample(linear, uv)) * material.y;
}

fragment float4 boxColor(Surface in [[stage_in]], texture2d<float> a [[texture(0)]],
                         texture2d<float> b [[texture(1)]], constant Box* boxes [[buffer(0)]],
                         constant uint& pages [[buffer(1)]], constant DrawStyle& style [[buffer(2)]]) {
  Box box = boxes[in.instance];
  float2 uv;
  if (style.vertexUV) {
    uv = float2(in.uv.x, 1 - in.uv.y);
  } else if (style.gridUV) {
    float2 logical = fma(in.uv, box.uv.zw, box.uv.xy);
    uv = float2(logical.x, 1 - logical.y);
  } else {
    uv = fma(in.uv * float2(1, -1), box.uv.zw, float2(box.uv.x, 1 - box.uv.y));
  }
  float4 left = a.sample(linear, uv);
  float4 right = b.sample(linear, uv);
  if (style.blocks) return box.material.x == 0 ? left : float4(right.rgb * box.material.y, right.a);
  if (style.columns) return uv.y <= box.material.x ? right : left;
  if (style.rolling) return rollingLight(in.uv, box.material.xy, left.rgb, right.rgb);
  if (style.glint && box.material.x > 0) {
    float d = 1 - smoothstep(0.f, .1f, abs(box.material.y - uv.x));
    return right + d * d;
  }
  if (!pages) return mix(left, right, box.material.x);
  if (in.face == 4) return float4(left.rgb * box.material.x, left.a);
  if (in.face == in.instance) return right;
  return float4(0, 0, 0, 1);
}

float flashNoise(float2 point) {
  return fract(sin(dot(point, float2(12.9898f, 78.233f))) * 43758.5453f);
}

fragment float4 flashColor(Surface in [[stage_in]], texture2d<float> a [[texture(0)]],
                           texture2d<float> b [[texture(1)]], constant Box* boxes [[buffer(0)]]) {
  float2 uv = float2(in.uv.x, 1 - in.uv.y);
  if (in.instance == 0) return b.sample(linear, uv);
  float4 settings = boxes[in.instance].uv;
  float4 src = a.sample(linear, uv);
  float noise = flashNoise(in.uv * settings.y) * settings.z;
  float scratch = step(.998f, flashNoise(float2(in.uv.x * 20, settings.y * .1f)));
  float3 lit = src.rgb * settings.x + noise * .15f;
  return float4(mix(lit, lit + .3f, scratch * settings.w), src.a);
}

fragment float4 gridColor(Surface in [[stage_in]], texture2d<float> a [[texture(0)]],
                          texture2d<float> b [[texture(1)]], constant Box* boxes [[buffer(0)]],
                          constant uint& wipe [[buffer(1)]]) {
  Box box = boxes[in.instance];
  float3 p = box.uv.xyz;
  float2 tile;
  float d = box.uv.w;
  float last = wipe ? 1 : 2;
  switch (in.face) {
    case 0: tile = float2(last - p.z, p.y); break;
    case 1: tile = p.zy; break;
    case 2: tile = float2(p.x, last - p.z); break;
    case 3: tile = p.xz; break;
    case 4: tile = p.xy; break;
    default: tile = float2(last - p.x, p.y);
  }
  float2 logical = fma(in.uv, float2(d), tile * d);
  float2 uv = float2(logical.x, 1 - logical.y);
  float amount = box.material.x;
  if (wipe) {
    float edge = dot(in.uv, float2(.707f)) - 1.914f * amount;
    amount = smoothstep(-.5f, 0.f, edge);
  }
  float4 c = mix(a.sample(linear, uv), b.sample(linear, uv), amount);
  return float4(c.rgb * box.material.y, c.a);
}

struct CardSurface {
  float4 position [[position]];
  float2 uv;
};

vertex CardSurface glassVertex(uint index [[vertex_id]], constant Box& card [[buffer(0)]]) {
  constexpr uint corners[] = {0, 1, 3, 0, 3, 2};
  const uint c = corners[index];
  float2 uv = float2(c & 1, 1 - (c >> 1));
  float2 pt = (uv - .5f) * 10;
  float4 clip = fma(card.clip[0], pt.x, card.clip[3]) + card.clip[1] * pt.y;
  clip.z = (clip.z + clip.w) * .5f;
  return {clip, uv};
}

fragment float4 glassColor(CardSurface in [[stage_in]], texture2d<float> a [[texture(0)]],
                           texture2d<float> b [[texture(1)]], constant Box& card [[buffer(0)]]) {
  float amount = card.material.x;
  float2 uv = float2(in.uv.x, 1 - in.uv.y);
  float2 grid = in.uv * 100 + amount * 10;
  float noise = fract(sin(dot(grid, float2(12.9898f, 78.233f))) * 43758.5453f);
  float3 rgb;
  for (uint i = 0; i < 3; ++i) {
    float shift = card.material.y * .02f * (1.f - i);
    float2 q = uv + (uv - .5f) * shift;
    rgb[i] = mix(a.sample(linear, q)[i], b.sample(linear, q)[i], amount);
  }
  return float4(fma(float3(card.material.z * .3f), float3(noise), rgb), 1);
}

kernel void exposeGlass(texture2d<float, access::read> src [[texture(0)]],
                        texture2d<float, access::write> dst [[texture(1)]],
                        constant float4& lens [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float4 c = src.read(xy);
  dst.write(float4(c.rgb * lens.w, c.a), xy);
}

kernel void separateColors(texture2d<float> src [[texture(0)]],
                           texture2d<float, access::write> dst [[texture(1)]],
                           constant float4& lens [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy) + .5f) / float(dst.get_width());
  float2 d = lens.xy * length(uv - .5f);
  float4 c = src.sample(linear, uv);
  if (c.a > 0) {
    c.r = src.sample(linear, uv + d).r;
    c.b = src.sample(linear, uv - d).b;
  }
  dst.write(c, xy);
}

struct BlurSettings {
  float redX, redY, radius, strength, highlight;
  uint taps;
  float prism;
};

kernel void softenHighlights(texture2d<float> src [[texture(0)]],
                             texture2d<float, access::write> dst [[texture(1)]],
                             constant BlurSettings& lens [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy) + .5f) / float(dst.get_width());
  float4 sum = 0, peak = 0;
  float total = 0;
  for (uint i = 0; i < lens.taps; ++i) {
    float t = float(i) / lens.taps;
    float angle = float(i) * 6.28318f / lens.taps;
    float2 delta = float2(cos(angle), sin(angle)) * sqrt(t) * (lens.radius / 512);
    float4 color = src.sample(linear, uv + delta);
    float luma = dot(color.rgb, float3(.299f, .587f, .114f));
    float weight = fma(pow(luma, 9.f), 539.45f, .4f);
    peak = max(peak, color);
    sum += color * weight;
    total += weight;
  }
  float4 mean = saturate(sum / total);
  dst.write(mix(src.sample(linear, uv), mix(mean, peak, mean * lens.highlight), lens.strength), xy);
}

kernel void dispersePanels(texture2d<float> src [[texture(0)]],
                           texture2d<float, access::write> dst [[texture(1)]],
                           constant BlurSettings& lens [[buffer(0)]], uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy) + .5f) / float2(dst.get_width(), dst.get_height());
  uv.y = 1 - uv.y;
  float m = lens.prism;
  float zoom = 2 * m * m;
  float start = max(.01f, 1.2f * m), end = max(.01f, .8f * m);
  float2 a = (uv - .5f) / mix(1.f, start, zoom) + .5f;
  float2 b = (uv - .5f) / mix(1.f, end, zoom) + .5f;
  float smooth = .4f * m;
  float hue = sqrt(.7f * m);
  int taps = int(mix(2.f, max(2.f, 80 * (start - end) * zoom), smooth * smooth));
  float4 neutral = 0, tint = 0, weights = 0;
  float total = 0;
  for (int i = 0; i <= taps; ++i) {
    float t = float(i) / taps;
    float2 pos = mix(a, b, t);
    float2 coord = abs(fract((pos + 1) * .5f) * 2 - 1);
    float4 c = src.sample(linear, coord);
    float weight = pow(max(.001f, 1 - t), 1 + 2 * (start - end));
    float3 band = saturate(1 - abs((1 - t) * 2 - float3(0, 1, 2)));
    float4 channels = float4(mix(float3(.01f), band, hue) * weight, 1);
    neutral += c * weight;
    total += weight;
    tint += c * channels;
    weights += channels;
  }
  dst.write(mix(neutral / total, tint / weights, hue), xy);
}

kernel void resolveBoxes(texture2d<float> src [[texture(0)]],
                         texture2d<float, access::write> dst [[texture(1)]],
                         uint2 xy [[thread_position_in_grid]]) {
  if (xy.x >= dst.get_width() || xy.y >= dst.get_height()) return;
  float2 uv = (float2(xy) + .5f) / float2(dst.get_width(), dst.get_height());
  // Round UVs before the flip. Fusing it into the scale shifts half-texel ties.
  dst.write(src.sample(linear, float2(uv.x, 1 - saturate(uv.y))), xy);
}
)";

}  // namespace qcut::transitions::depth
