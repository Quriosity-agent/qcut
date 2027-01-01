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

bool cardHit(float3 ray, float3 origin, float3 a, float3 b,
             float2 uv0, float2 uvA, float2 uvB, thread float2& uv) {
  const float3 first = a - origin, projected = cross(ray, b - origin);
  const float area = dot(first, projected);
  if (area <= 1e-7f) return false;
  const float u = dot(projected, -origin) / area;
  if (u < 0 || u > 1) return false;
  const float v = dot(ray, cross(-origin, first)) / area;
  if (v < 0 || u + v > 1) return false;
  uv = uv0 * (1 - u - v) + uvA * u + uvB * v;
  return true;
}

float2 cardUV(constant CameraPlane& plane, float3 ray) {
  const float4x4 model(plane.right, plane.up, float4(0), plane.center);
  const float3 ll = (model * float4(-10, -10, 0, 1)).xyz;
  const float3 lr = (model * float4(10, -10, 0, 1)).xyz;
  const float3 ul = (model * float4(-10, 10, 0, 1)).xyz;
  const float3 ur = (model * float4(10, 10, 0, 1)).xyz;
  // Each triangle expands toward the other in camera space.
  const float3 dx(1e-5f, 0, 0), dy(0, 1e-5f, 0);
  const float2 bl(-4.5f), br(5.5f, -4.5f), tl(-4.5f, 5.5f), tr(5.5f);
  float2 uv;
  if (cardHit(ray, ll, lr + dx, ul + dy, bl, br, tl, uv)) return uv;
  if (cardHit(ray, ul - dx, lr - dy, ur, tl, br, tr, uv)) return uv;
  // Reverse the winding on the back. Negating the determinant instead
  // changes rounding enough to lose a whole shutter tap at the edge.
  if (cardHit(ray, ll, ul + dy, lr + dx, bl, tl, br, uv)) return uv;
  if (cardHit(ray, ul - dx, ur, lr - dy, tl, tr, br, uv)) return uv;
  return -10000;
}

float3 cameraRay(float2 uv, constant Projection& proj) {
  const float4 local = proj.inverse * float4(uv * 2 - 1, 0, 1);
  return fast::normalize(local.xyz / local.w);
}

fragment float projectedRed(Varying pixel [[stage_in]], texture2d<float> plate [[texture(0)]],
                            constant Projection& proj [[buffer(0)]]) {
  float2 uv = cardUV(proj.frames[0], cameraRay(pixel.uv, proj));
  if (any(uv < 0) || any(uv > 1)) return 0;
  // The plate is addressed bottom-up. Round the subtexel before flipping
  // texture rows so ties stay on the original side of the boundary.
  const float grid = plate.get_height() * 256.f;
  const float v = 1 - floor(uv.y * grid + .5f) / grid;
  return plate.sample(linear, float2(uv.x, v)).r;
}

fragment float4 projectedOverlay(Varying pixel [[stage_in]], texture2d<float> image [[texture(0)]],
                                 texture2d<float, access::read> base [[texture(1)]],
                                 constant Projection& proj [[buffer(0)]]) {
  const float4 back = base.read(uint2(pixel.point.xy));
  const float2 uv = cardUV(proj.frames[0], cameraRay(pixel.uv, proj));
  if (any(uv < 0) || any(uv > 1)) return back;
  const float4 front = image.sample(linear, uv);
  // A straight-color blend followed by one fused overlap term preserves
  // half-byte ties that a subsequent print or threshold pass can amplify.
  const float3 fg = front.rgb / max(1e-5f, front.a);
  const float3 bg = back.rgb / max(1e-5f, back.a);
  const float3 outside = fma(bg * back.a, float3(1 - front.a), fg * front.a * (1 - back.a));
  return float4(fma(fg, float3(front.a * back.a), outside), front.a + back.a * (1 - front.a));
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
