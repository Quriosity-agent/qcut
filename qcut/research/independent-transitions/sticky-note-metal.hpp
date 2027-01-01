#pragma once
#include "ae-keyframes.hpp"
#include "ae-metal-blur.hpp"
#include "optics-frame-metal.hpp"
#include "sticky-note.hpp"

namespace qcut::transitions {
namespace {
struct NoteGPU final : ae::Compute {
  id<MTLComputePipelineState> sheet, blur, layer, filter;
  NoteGPU()
      : Compute(ae::withBlur(@R"(
bool onPage(float2 uv) { return all(uv >= 0) && all(uv <= 1); }

float4 foldPaper(texture2d<float> src, float2 uv, float2 handle, bool incoming) {
  if (!onPage(uv)) return 0;
  float r = incoming ? .55f : .45f;
  float2 corner = incoming ? .999f : .001f;
  float2 delta = handle - corner;
  float span = max(1e-8f, length(delta));
  float2 axis = delta / span;
  float arc = M_PI_2_F * r;
  float hinge = min(span, .5f * span + arc);
  float dist = dot(uv - corner, axis) - hinge;
  float d = abs(dist) * span / (span + .0001f);
  if (d > r + .001f) return dist > 0 ? src.sample(linear, uv) : float4(0);
  // Both page faces share an unrolled distance along the curl normal.
  float2 point = uv;
  if (dist < 0) point -= axis * (r * asin(d / (r + .001f)) - d);
  float2 flip = point + 2 * axis * (hinge - arc - dot(point - corner, axis));
  float4 lower = onPage(point) ? src.sample(linear, point) : float4(0);
  if (dist < 0) lower *= lower.a;
  if (d <= r && onPage(flip)) {
    float4 upper = src.sample(linear, flip) * float4(.7f, .7f, .7f, 1);
    return mix(lower, upper, upper.a);
  }
  return lower;
}

kernel void noteSheet(texture2d<float, access::write> dst [[texture(0)]],
                      texture2d<float> src [[texture(1)]], constant float* p [[buffer(0)]],
                      uint2 pix [[thread_position_in_grid]]) {
  uint2 size(dst.get_width(), dst.get_height());
  if (any(pix >= size)) return;
  float ratio = min(float(size.x) / size.y, 1.f);
  bool second = p[0] > 0;
  float2 center = second ? float2(.236f, .5f - .175f * ratio) : float2(.78f, .5f + .22f * ratio);
  float2 uv = place((float2(pix) + .5f) / float2(size), center, .82f);
  dst.write(foldPaper(src, uv, float2(p[1], min(p[2], 1.f)), second), pix);
}

kernel void noteSoft(texture2d<float, access::write> dst [[texture(0)]],
                     texture2d<float> src [[texture(1)]], constant float* p [[buffer(0)]],
                     uint2 pix [[thread_position_in_grid]]) {
  uint2 size(dst.get_width(), dst.get_height());
  if (any(pix >= size)) return;
  float2 uv = (float2(pix) + .5f) / float2(size);
  float2 step = float2(p[1], p[2]) * (float(min(size.x, size.y)) / 720.f) / float2(size);
  dst.write(slideBlur(src, uv, step, p[0]), pix);
}

kernel void noteLayer(texture2d<float, access::write> dst [[texture(0)]],
                      texture2d<float> bg [[texture(1)]], texture2d<float> a [[texture(2)]],
                      texture2d<float> b [[texture(3)]], texture2d<float> sa [[texture(4)]],
                      texture2d<float> sb [[texture(5)]], constant float* p [[buffer(0)]],
                      uint2 pix [[thread_position_in_grid]]) {
  uint2 size(dst.get_width(), dst.get_height());
  if (any(pix >= size)) return;
  float2 uv = place((float2(pix) + .5f) / float2(size), .5f, p[0]);
  uv = mirrorFold(uv);
  float4 c = bg.sample(linear, uv);
  if (p[1] > 0) {
    c.rgb *= (1 - .2f * sa.sample(linear, uv).a) * (1 - .2f * sb.sample(linear, uv).a);
    c = normal(normal(c, a.sample(linear, uv)), b.sample(linear, uv));
  }
  dst.write(c, pix);
}

float2 noteWarp(float2 pt, float strength) {
  float k = 1;
  for (int i = 0; i < 6; ++i) {
    float2 theta = M_PI_F * k * pt;
    float2 s = sin(theta), c = cos(theta);
    float scale = 1 - strength * c.x * c.y;
    k -= (k * scale - 1) / (scale + strength * dot(theta, s * c.yx));
  }
  return k * pt;
}

kernel void noteOptics(texture2d<float, access::write> dst [[texture(0)]],
                       texture2d<float> src [[texture(1)]], constant float* p [[buffer(0)]],
                       uint2 pix [[thread_position_in_grid]]) {
  uint2 size(dst.get_width(), dst.get_height());
  if (any(pix >= size)) return;
  float2 wh = float2(size);
  float2 uv = (float2(pix) + .5f) / wh;
  float2 pos = uv - .5f;
  float4 c = 0;
  if (p[0] == 0) {
    float2 shape = 2 * wh / max(wh.x, wh.y);
    for (int i = 0; i < 15; i++) {
      float2 q = pos * shape;
      pos *= pow(1 + dot(q, q), -p[1]);
    }
    c = src.sample(linear, .5f + pos);
  } else if (p[0] == 1) {
    float distance = length(pos);
    float taps = p[1] * wh.x / 300;
    float spread = max(.001f, (.2f * taps + 1) * distance);
    float2 step = pos * (10 / (3 * wh.x * max(distance, 1e-6f)));
    c = src.sample(linear, uv);
    float norm = 1;
    for (int i = 1; i < (.5f * taps + 1) * distance; i++) {
      float w = exp(-.5f * i * i / (spread * spread));
      c += w * src.sample(linear, uv - step * float(i));
      norm += w;
    }
    c /= norm;
  } else if (p[0] == 2) {
    c = src.sample(linear, .5f + noteWarp(pos, p[1]));
  } else {
    float d = dot(pos, pos);
    // Procedural fit to the low-opacity radial falloff of a pure black layer.
    float mask = p[1] * max(1.f, round(.39f + d * (81.45f + d * (77.45f - 222.07f * d)))) / 255;
    c = src.sample(linear, uv);
    c.rgb = c.rgb * (1 - mask) + p[2] * float3(1, 0, 0) + p[3];
    c.a += p[2] + p[3];
  }
  dst.write(c, pix);
}
)")),
        sheet(compile(@"noteSheet")),
        blur(compile(@"noteSoft")),
        layer(compile(@"noteLayer")),
        filter(compile(@"noteOptics")) {}
};
}  // namespace
void StickyNote::render(Pixels a, Pixels b, Output out, double progress) {
  if (ae::copyEndpoint(image_, a, b, out, progress)) return;
  inputs_.prepare(a, b);
  @autoreleasepool {
    static const NoteGPU gpu;
    ae::OpticsFrame frame(gpu, image_);
    const double p = std::round(progress * 1e6) / 1e6, f = p * 37;
    auto key = [&](double start, double end, double x1, double x2, double y1 = 0) {
      return f < start  ? 0.
             : f >= end ? 1.
                        : ae::Easing{x1, y1, x2, 1}.sample((f - start) / (end - start));
    };
    auto base = frame.surface(), tmp = frame.surface();
    auto primary = frame.upload(f < 26 ? a : b);
    if (f < 26) {
      auto second = frame.upload(b);
      static const ae::MotionPath<2> front({2249.7561, 2022.666}, {1977.17874, 1778.20355},
                                           {145.93832, 135.84583}, {52.26758, 51.83673});
      static const ae::MotionPath<2> back({-557.80565, -753.361404}, {-252.17137, -414.63451},
                                          {970.36572, 940.27310}, {1276, 1279});
      const auto point1 = front.sample(key(3, 18, .000132, .583956)),
                 point2 = back.sample(key(10, 22, .001, .635343));
      const float detailScale =
          std::clamp(4096.f / std::max(image_.width, image_.height), 1.f, 2.f);
      auto a1 = frame.surface(detailScale), b1 = frame.surface(detailScale),
           a2 = frame.surface(.2f), b2 = frame.surface(.2f);
      auto paper = [&](bool incoming, ae::Point<2> point, id<MTLTexture> color,
                       id<MTLTexture> shadow) {
        frame.run(gpu.sheet, color, {incoming ? second : primary},
                  {float(incoming), float(point[0] / 1280), float(point[1] / 1280)});
        auto soften = [&](id<MTLTexture> target, float radius) {
          frame.run(gpu.blur, tmp, {color}, {radius, 1, 0});
          frame.run(gpu.blur, target, {tmp}, {radius, 0, 1});
        };
        const double q = key(incoming ? 10 : 3, incoming ? 16 : 11, .912106112, .492537136);
        soften(color, std::max(1, int(45 * (1 - q))));
        // The low-resolution shadow inherits the defocused paper silhouette.
        soften(shadow, 40);
      };
      paper(false, point1, a1, a2);
      paper(true, point2, b1, b2);
      const float scale = 1 - .03 * key(0, 7, .820895517, .66666667) +
                          .16 * key(7, 22, .618086088, .222015035) -
                          .13 * key(22, 37, .0001, .231498555);
      frame.run(gpu.layer, base, {primary, a1, b1, a2, b2}, {scale, 1});
    } else {
      const float scale = 1 + .24809932 * (1 - key(26, 37, .048524622, .150782808, .157503163));
      frame.run(gpu.layer, base, {primary, primary, primary, primary, primary}, {scale, 0});
    }
    auto effect = [&](int op, float power) {
      if (power <= 0) return;
      frame.run(gpu.filter, tmp, {base}, {float(op), power});
      std::swap(base, tmp);
    };
    const float zoom = 1 - key(26, 31, .001, 0);
    const float ratio =
        float(std::max(image_.width, image_.height)) / std::min(image_.width, image_.height);
    effect(1, 75.f * zoom * key(22, 26, 1, .833333333));
    if (f >= 26) effect(0, std::pow(98.1 * zoom * .0059375 * ratio * 9 / 16, 3));
    if (f < 26) effect(2, .75 * key(9, 26, .925373014, .970149421));
    const float shade = key(14, 26, .946695012, .66666667) - key(26, 36, .015440153, .209469846);
    const float warmth =
        .035 * (key(14, 21, .83084577, .66666667) - key(21, 31, .131694489, .24670773));
    const double blink = std::fmod(58 * p, 3.);
    // Each cycle dips from 1.4% to zero and back, then holds a brighter flash until it restarts.
    const float white = (blink <= 2 ? .014 * smoothStep(0, 1, std::abs(blink - 1)) : .0166) *
                        (key(14, 31, .681592064, .66666667) - key(31, 36, .041173328, .345039591));
    frame.run(gpu.filter, tmp, {base}, {3, shade, warmth, white});
    frame.finish(tmp, out);
  }
}
}  // namespace qcut::transitions
