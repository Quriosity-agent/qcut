#pragma once
namespace camera {
static constexpr char turnMetalSource[] = R"METAL(
#include <metal_stdlib>
using namespace metal;
struct Axis {
    float4 pose[6];
    float noise[24];
};

// Keep the low part of each sum until the final 1/256-texel rounding.
inline float4 compensatedSum(float2 a, float2 b) {
    float2 s = a+b;
    float2 z = s-a;
    return float4(s, (a-(s-z))+(b-z));
}

inline float4 subpixel(float4 a, float4 b, float2 t) {
    float4 step = compensatedSum(b.xy, -a.xy);
    float2 projected = step.xy*t.x;
    float2 residual = fma(step.xy, float2(t.x), -projected);
    float4 joined = compensatedSum(a.xy, projected);
    float2 tail = joined.zw+a.zw+residual+step.xy*t.y+(step.zw+b.zw-a.zw)*t.x;
    float2 whole = floor(joined.xy);
    return float4(whole, (joined.xy-whole)+tail);
}

inline uint4 texel(device const uchar4 *src, uint2 wh, uint2 pos) {
    uint2 i = pos>>8;
    uint2 d = pos&255u;
    uint a = i.y*wh.x+i.x;
    uint b = a+uint(i.x+1<wh.x);
    uint stride = i.y+1<wh.y ? wh.x : 0;
    uint4 top = uint4(src[a])*(256-d.x)+uint4(src[b])*d.x;
    uint4 bottom = uint4(src[a+stride])*(256-d.x)+uint4(src[b+stride])*d.x;
    return top*(256-d.y)+bottom*d.y;
}

// One tap is enough to change the final byte at a clip or filter boundary.
// Mark ambiguous pixels for the same double-precision evaluator as the CPU path.
inline bool boundary(float4 v, float2 last) {
    constexpr float margin = 0.00005f;
    return any(abs(v.zw-.5f)<margin) ||
           any(abs((v.xy+128.f)+v.zw)<margin) ||
           any(abs((v.xy-last)+v.zw)<margin);
}

kernel void integrate(device const uchar4 *layer [[buffer(0)]],
                      device uchar4 *out [[buffer(1)]],
                      device const Axis *axis [[buffer(2)]],
                      device const uchar *counts [[buffer(3)]],
                      constant float4 *weights [[buffer(4)]],
                      constant uint2 &wh [[buffer(5)]],
                      uint2 i [[thread_position_in_grid]]) {
    if (any(i>=wh)) return;
    uint p = i.y*wh.x+i.x;
    device const Axis &x = axis[i.x], &y = axis[wh.x+i.y];
    float4 points[6];
    for (int j=0; j<6; ++j) {
        float4 col = x.pose[j], row = y.pose[j];
        float4 s = compensatedSum(col.xy,row.xy);
        points[j] = float4(s.xy,s.zw+col.zw+row.zw);
    }
    uint n = counts[p], valid = 0;
    bool nearEdge = false;
    uint4 rgb = 0;
    float2 last = float2(wh*256)-128.f;
    for (uint k=0; k<n; ++k) {
        float a = x.noise[k], b = y.noise[k];
        float c = fma(b,a+22.541f,a*(b+22.541f));
        float z = ((a+c)+(b+c))*(b+c);
        float random = (z-floor(z))-.5f;
        float4 ab = weights[(n-12)*24+k];
        float delta = random*ab.y;
        float tail = fma(random,ab.y,-delta)+ab.z+random*ab.w;
        int m = clamp(int(ab.x+delta),0,4);
        float t = ab.x-float(m);
        float q = t+delta;
        tail += (t-q)+delta;
        float4 v = subpixel(points[m],points[m+1],float2(q,tail));
        nearEdge |= boundary(v,last);
        if (any(v.xy < -128.f-floor(v.zw)) || any(v.xy > last-ceil(v.zw))) continue;
        float2 pixel = v.xy+floor(v.zw+.5f);
        uint2 coord = uint2(clamp(pixel,float2(0.f),float2((wh-1)*256)));
        rgb += texel(layer,wh,coord);
        ++valid;
    }
    // Use integer accumulation and ties-to-even at the intermediate render target.
    uint4 unit = uint4(n*65536);
    uint4 bytes = rgb/unit;
    uint4 twice = (rgb-bytes*unit)*2;
    bytes += select(uint4(0),uint4(1),(twice>unit)|((twice==unit)&((bytes&1u)!=0u)));
    out[p] = uchar4(uchar3(bytes.rgb), uchar(nearEdge ? 255u : valid));
}
)METAL";
}
