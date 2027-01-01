#pragma once

namespace qcut::transitions::ae {

inline NSString* withProjectedShutter(NSString* source) {
  return [source stringByAppendingString:@R"(
struct CameraPlane { float4 right, up, center; };
struct Projection {
  CameraPlane frames[6];
  float4x4 inverse;
  float dither, border;
  uint taps;
  ushort composite, twoSided;
};

// Intersect the extended layer before mapping back to the central tile.
// Solving in tile space keeps interpolation stable across the card boundary.
float2 shutterUV(constant CameraPlane& plane, float3 ray) {
  const float4x4 matrix(plane.right, plane.up, float4(0), plane.center);
  const float3 origin = (matrix * float4(-10, -10, 0, 1)).xyz;
  const float3 a = (matrix * float4(10, -10, 0, 1)).xyz - origin;
  const float3 b = (matrix * float4(-10, 10, 0, 1)).xyz - origin;
  const float3 normal = cross(a, b);
  const float facing = dot(normal, ray);
  if (facing >= -1e-7f) return float2(-10000);
  const float distance = dot(origin, normal) / facing;
  if (distance <= 0) return float2(-10000);
  const float3 point = ray * distance - origin;
  const float aa = dot(a, a), bb = dot(b, b), ab = dot(a, b);
  const float area = aa * bb - ab * ab;
  if (abs(area) <= 1e-7f) return float2(-10000);
  const float pa = dot(a, point), pb = dot(b, point);
  const float2 hit = float2(bb * pa - ab * pb, aa * pb - ab * pa) * (1 / area);
  if (any(hit < -1e-5f) || any(hit > 1.00001f)) return float2(-10000);
  return mix(float2(-4.5f), float2(5.5f), saturate(hit));
}

// A turning card can expose its reverse between shutter samples. Keep the
// signed determinant so reversing the winding preserves the interpolated UV.
float2 cardHit(float3 origin, float3 a, float3 b, float3 ray) {
  const float3 first = a - origin, projected = cross(ray, b - origin);
  const float area = dot(first, projected);
  if (abs(area) <= 1e-7f) return -1;
  const float u = dot(projected, -origin) / area;
  const float v = dot(ray, cross(-origin, first)) / area;
  if (u < 0 || v < 0 || u + v > 1) return -1;
  return float2(u, v);
}

float2 cardUV(constant CameraPlane& plane, float3 ray) {
  const float4x4 model(plane.right, plane.up, float4(0), plane.center);
  const float3 ll = (model * float4(-10, -10, 0, 1)).xyz;
  const float3 lr = (model * float4(10, -10, 0, 1)).xyz;
  const float3 ul = (model * float4(-10, 10, 0, 1)).xyz;
  const float3 ur = (model * float4(10, 10, 0, 1)).xyz;
  // Each triangle expands toward the other in camera space.
  const float3 dx(1e-5f, 0, 0), dy(0, 1e-5f, 0);
  const float2 low = cardHit(ll, lr + dx, ul + dy, ray);
  if (low.x >= 0)
    return -4.5f * (1 - low.x - low.y) + float2(5.5f, -4.5f) * low.x +
           float2(-4.5f, 5.5f) * low.y;
  const float2 high = cardHit(ul - dx, lr - dy, ur, ray);
  if (high.x < 0) return -10000;
  return float2(-4.5f, 5.5f) * (1 - high.x - high.y) +
         float2(5.5f, -4.5f) * high.x + 5.5f * high.y;
}

float3 cameraRay(float2 uv, constant Projection& proj) {
  const float4 local = proj.inverse * float4(uv * 2 - 1, 0, 1);
  return fast::normalize(local.xyz / local.w);
}

fragment float projectedRed(Varying pixel [[stage_in]], texture2d<float> plate [[texture(0)]],
                            constant Projection& proj [[buffer(0)]]) {
  float2 uv = cardUV(proj.frames[0], cameraRay(pixel.uv, proj));
  if (any(uv < 0) || any(uv > 1)) return 0;
  return plate.sample(linear, float2(uv.x, 1 - uv.y)).r;
}

fragment float4 shutterFrame(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                             texture2d<float, access::read> base [[texture(1)]],
                             constant Projection& proj [[buffer(0)]]) {
  const float3 ray = cameraRay(pixel.uv, proj);
  float2 path[6];
  for (uint i = 0; i < 6; ++i)
    path[i] = proj.twoSided ? cardUV(proj.frames[i], ray) : shutterUV(proj.frames[i], ray);
  float4 sum = 0;
  for (uint k = 0; k < proj.taps; ++k) {
    const float2 seed((k + pixel.uv.x) * 13.517f, k * (pixel.uv.y * 13.517f));
    const float t = proj.taps == 1 ? 0 :
        (float(k) / (proj.taps - 1) + proj.dither * jitter(seed) / proj.taps) * 5;
    const int lo = clamp(int(t), 0, 4);
    float2 uv = mix(path[lo], path[lo + 1], t - lo);
    if (any(uv < -proj.border) || any(uv > 1 + proj.border)) continue;
    if (proj.border) uv = mirrorFold(uv);
    sum += image.sample(linear, float2(uv.x, 1 - uv.y));
  }
  const float4 front = sum / proj.taps;
  if (!proj.composite) return front;
  const uint2 xy = uint2(pixel.point.xy);
  return normal(base.read(uint2(xy.x, base.get_height() - 1 - xy.y)), front);
}
)"];
}

}  // namespace qcut::transitions::ae
