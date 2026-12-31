#pragma once
#include <numbers>
#include "ae-archive.hpp"
#include "sequence-pipeline.hpp"
#include "ae-blend.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include "sequence-curve.hpp"
#ifdef QCUT_METAL_AE_WINDOW
#include "ae-window-projection.hpp"
#endif

namespace qcut::transitions {
class FreezePanels {
  using Archive = ae::MediaArchive;
  using Texture = Archive::Texture;
  using Buffer = std::vector<std::uint8_t>;
  static constexpr int start[]{15, 20, 23}, end[]{29, 33, 35};
  struct Pose {
    float x, y, z, c, s;
  };
  struct Plane {
    float w, h;
    Sampler raw, border;
    static std::size_t side(float n) { return std::max<std::size_t>(1, n); }
    Plane(float w, float h, float scale)
        : w(w),
          h(h),
          raw(side(w * scale), side(h * scale)),
          border(side(w * scale * 1.25f), side(h * scale * 1.25f)) {}
  };
  struct Layout {
    bool wide;
    float res, fit, stretch;
    Layout(const Sampler& image)
        : wide(image.width > image.height), res(std::min(image.width, image.height) / 720.f) {
      float ratio = (std::max(image.width, image.height) / res - 720) / 560;
      fit = std::clamp(ratio, 0.f, 1.f);
      stretch = std::max(1.f, ratio);
    }
    Plane panel(int i) const {
      constexpr float width[]{421, 466, 702}, height[]{1280, 871, 663};
      float w = width[i], h = height[i] * stretch;
      return wide ? Plane(h, w, res) : Plane(w, h, res);
    }
  };
  // For a quarter turn, a pixel center exactly on the first row can
  // project onto either side of the film. The rasterizer restarts its
  // interpolants at each 32-pixel tile.
  struct LeadingEdge {
    float left, stepX, stepY;
    int row;

    explicit LeadingEdge(const Plane& plane) {
      const float cosine = std::cos(-std::numbers::pi_v<float> * .5f);
      const auto corner = [&](float u, float v) {
        return std::fma(std::fma(u * plane.w, cosine, v * plane.h), 1 / plane.h, .5f);
      };
      const auto& size = plane.border;
      const float width = size.width, height = size.height;
      const auto weight = [&](float value) {
        int exponent;
        // Match the 25-bit area products used to set up the slope.
        const double m = std::frexp(double(value) * height, &exponent);
        return std::ldexp(std::nearbyint(std::ldexp(m, 25)), exponent - 25);
      };
      left = corner(-.625f, .625f);
      stepX = (weight(corner(.625f, .625f)) - weight(left)) / (width * height);
      stepY = (corner(-.625f, -.625f) - left) / height;
      row = int(size.height) - 1 - int(size.height / 10);
    }

    bool covers(float x) const {
      const int tileX = int(x) / 32 * 32, tileY = row / 32 * 32;
      const float base = left + float(double(tileX) * stepX + double(tileY) * stepY);
      return base + double(x - tileX) * stepX + (row - tileY + .5) * stepY >= 0;
    }
  };

  struct Film {
    Buffer photo, lit, leading;
    bool active = false;
    Pose pose{};
  };
  std::array<Film, 3> film;
  std::vector<Texture> layers;
  Buffer scratch;
  static float interp(float t, ae::Easing e) { return scriptedSequenceCurve(t, e, 17); }
  static float dark(float frame) {
    if (frame < 25 || frame >= 32) return 0;
    if (frame < 27) return interp((frame - 25) / 2, {.92222349, .0055036331, .83333333, 1});
    if (frame <= 28) return 1;
    constexpr float middle = .55765956f;
    if (frame < 30)
      return std::lerp(1.f, middle, interp((frame - 28) / 2, {.22586432, .15614286, .48732949, .78605567}));
    return middle * (1 - interp((frame - 30) / 5, {.21469404, .1776683, .52379098, .93117786}));
  }
  static float brightness(float frame) {
    if (frame < 19 || frame >= 22) return 0;
    if (frame < 19.75f) return std::lerp(.03f, .26f, smoothStep(19, 19.75f, frame));
    if (frame < 20.5f) return std::lerp(.26f, 1.15f, smoothStep(19.75f, 20.5f, frame));
    if (frame < 21) return std::lerp(1.15f, .26f, smoothStep(20.5f, 21, frame));
    return .26f * (1 - smoothStep(21, 22, frame));
  }
  static Pose pose(const Layout& canvas, int id, float t) {
    float x, y, zoom;
    // The spatial path search stops at the penultimate knot. The exact
    // last pose is reached only at the next key, even on a partial-frame seek.
    if (id == 0) {
      float slide = t >= 2 ? 0 : std::max(.064f, 1 - interp(t / 2, {.089336352, 0, .17867271, .99896378}));
      x = 130 + 24 * canvas.fit + 14 * slide;
      y = -26 + 30 * canvas.fit - 6 * slide;
      zoom = 1.07f - .05f * interp(t / 2, {.17777772, 0, .066665454, .99759021});
    } else if (id == 1) {
      float slide =
          t >= 2 ? 0 : canvas.fit * std::max(.028678f, 1 - interp(t / 2, {.054480152, 0, 0, 1.0000023}));
      x = -166 - 14 * canvas.fit - 25.501447f * slide;
      y = -162 - 138 * canvas.fit - 26.75f * slide;
      zoom = 1 + .04f * canvas.fit * (1 - interp(t / 2, {.066666322, .00028361603, .28889005, .99820497}));
    } else {
      const float advance = t < 1   ? std::min(.972f, smoothStep(0, 1, t))
                            : t < 2 ? std::max(.028f, 1 - smoothStep(1, 2, t))
                                    : 0;
      float slide = canvas.fit * advance;
      x = -197 - 81 * canvas.fit + slide;
      y = 298 + 142 * canvas.fit + slide;
      zoom = 1 + .07f * canvas.fit * (1 - interp(t, {.022222118, .000063006582, .088890238, .99882103}));
    }
    constexpr float angles[]{2, -4, 3};
    const float a = angles[id] * ae::radians;
    return {canvas.wide ? -y : x, canvas.wide ? x : y, zoom, std::cos(a), std::sin(a)};
  }
  // No face or body detection metadata is available in the two-texture host.
  static void photo(const Sampler& image, const Layout& lay, const Plane& plane, Film& f, Pixels a,
                    int id) {
    f.photo.resize(plane.raw.width * plane.raw.height * 4);
    const float sx = lay.wide ? lay.stretch : 1, sy = lay.wide ? 1 : lay.stretch;
    const float w = id == 0   ? (lay.wide ? plane.w / 3 : plane.w)
                    : id == 1 ? plane.w
                              : (lay.wide ? 563 * sx : 552 * sx);
    const float h = id == 0   ? (lay.wide ? plane.h : plane.h / 3)
                    : id == 1 ? plane.h
                              : (lay.wide ? 502 * sy : 563 * sy);
    const float zoom = std::max(w / image.width, h / image.height) * (id == 0 ? 1.5f : id == 1 ? 1.25f : 1);
    const float offX = id == 2 ? (lay.wide ? 100 : 150) * sx : 0, offY = id == 2 && lay.wide ? 200 * sy : 0;

    const float span = plane.h * plane.raw.width / plane.raw.height;
    ae::parallelPass(plane.raw, f.photo, [&](float x, float y, std::size_t) {
      x = (x / plane.raw.width - .5f) * span + .5f * plane.w - offX;
      y = y * plane.h / plane.raw.height - offY;
      float ax = .5f, ay = .5f;
      if (id == 0) {
        if (lay.wide) {
          int ix = std::clamp(int(x / w), 0, 2);
          x -= w * ix;
          ax = ix * .5f;
        } else {
          int iy = int(y / h);
          y -= h * iy;
          ay = iy * .5f;
        }
      }
      if (id == 2) {
        if (lay.wide)
          ax = 1;
        else
          ay = 0;
      }
      if (x < 0 || y < 0 || x > w || y > h) return Color{};
      const float u = ax + (x - ax * w) / (zoom * image.width);
      const float v = ay + (y - ay * h) / (zoom * image.height);
      return sequence::sample(image, a, u, v);
    });
  }
  static bool inside(float u, float v) { return u >= 0 && u <= 1 && v >= 0 && v <= 1; }
  static Color sample(const Sampler& size, Pixels pixels, float u, float v) {
    return inside(u, v) ? sequence::sample(size, pixels, u, v) : Color{};
  }
  static Color overlay(Color base, Color layer, int id, int index) {
    if (index == 0 || index == 3 || (id == 2 && index == 2)) return ae::normal(base, layer);
    if (layer[3] == 0) return base;
    for (int k = 0; k < 3; ++k) {
      const float a = base[k] / (base[3] + .0255f), b = layer[k] / (layer[3] + .0255f);
      float c = index == 1 ? std::min(1.f, a + b)
                : id == 1  ? 1 - (1 - a) * (1 - b)
                           : (a < .5f ? 2 * a * b : 1 - 2 * (1 - a) * (1 - b));
      base[k] = std::lerp(a, c, layer[3] / 255) * base[3];
    }
    return base;
  }
  void develop(Archive& arch, const Layout& lay, const Plane& plane, Film& f, int id, int age) {
    const int offset = id == 0 ? 3 : id == 1 ? 8 : 12, count = age >= 4 ? 1 : 5 - id;
    for (int j = 0; j < count; ++j) {
      auto& plate = layers[offset + j];
      arch.fetch(plate, std::min(age, int(plate.frames.size() - 1)));
    }

    const auto& size = plane.border;

    if (lay.wide && size.height % 10 == 5 && f.leading.empty()) {
      f.leading.resize(size.width);
#ifdef QCUT_METAL_AE_WINDOW
      if (!ae::projectedFilmEdge(size, plane.w, plane.h, f.leading))
#endif
      {
        const LeadingEdge edge(plane);
        for (std::size_t x = 0; x < size.width; ++x) f.leading[x] = edge.covers(x + .5f);
      }
    }
    f.lit.resize(size.width * size.height * 4);
    ae::parallelPass(size, f.lit, [&](float x, float y, std::size_t) {
      float u = (x / size.width - .5f) * 1.25f + .5f;
      float v = (10 * y - size.height) / (8 * size.height);
      if (!inside(u, v)) return Color{};
      auto color = f.photo.empty() ? Color{} : sequence::sample(plane.raw, f.photo, u, v);
      if (v == 0 && !f.leading.empty() && !f.leading[std::size_t(x)]) return color;
      if (lay.wide) std::swap(u, v);

      if (lay.wide != (id == 2)) v = 1 - v;
      for (int j = 0; j < count; ++j) {
        auto& tex = layers[offset + j];
        color = overlay(color, sequence::sample(tex.size, tex.pixels, u, v), id, j);
      }
      return color;
    });
  }
  static void blur(const Layout& canvas, const Plane& plane, Pixels src, Output dst, float radius) {
    const auto& size = plane.border;
    float angle = (canvas.wide ? 73 : 163) * ae::radians;
    float dx = .25f * radius * std::cos(angle) / (plane.w * 1.25f),
          dy = -.25f * radius * std::sin(angle) / (plane.h * 1.25f);
    constexpr float weight[]{.153170f, .144892f, .122649f, .092902f, .062970f};
    ae::parallelPass(size, dst, [&](float x, float y, std::size_t i) {
      auto c = readColor(src, i);
      for (float& v : c) v *= weight[0];
      for (int k = 1; k <= 4; ++k) {
        auto a = sample(size, src, x / size.width + dx * k, y / size.height + dy * k);
        auto b = sample(size, src, x / size.width - dx * k, y / size.height - dy * k);
        for (int j = 0; j < 4; ++j) c[j] += weight[k] * (a[j] + b[j]);
      }
      return c;
    });
  }
  void shade(const Layout& lay, const Plane& plane, Film& f, int id) {
    const auto& size = plane.border;
    const auto& tex = layers[id];
    const float sx = (id == 0 ? -2.828427f : 5.656854f) / (plane.w * 1.25f),
                sy = (id == 0 ? 2.828427f : 5.656854f) / (plane.h * 1.25f);

    ae::parallelPass(size, f.lit, [&](float x, float y, std::size_t k) {
      auto c = readColor(f.lit, k);
      if (c[3] == 255) return c;
      float u = x / size.width - sx, v = y / size.height - sy;
      if (lay.wide) {
        std::swap(u, v);
        u = 1 - u;
      }

      // The shadow is an uploaded image, so invert its Y after the panel rotation.
      auto shadow = sample(tex.size, tex.pixels, u, 1 - v);
      shadow[3] *= .7f;
      return ae::normal(shadow, c);
    });
  }
  void update(const Sampler& image, Archive& arch, const Layout& layout, Pixels a, int id, float frame) {
    auto& f = film[id];
    f.active = frame >= start[id] && frame < end[id];
    auto plane = layout.panel(id);
    // A panel freezes the preceding draw. If playback starts after the
    // cue there is no stored photograph: the transparent plate still casts a shadow.
    if (frame < start[id]) {
      photo(image, layout, plane, f, a, id);
    }
    if (!f.active) return;
    const float age = frame - start[id];
    f.pose = pose(layout, id, age);
    develop(arch, layout, plane, f, id, int(age));
    if (id == 2 && age < 1) {
      float radius = 11.8f * (1 - smoothStep(0, 1, age));
      scratch.resize(f.lit.size());
      blur(layout, plane, f.lit, scratch, radius);
      // The shadow samples the first motion pass directly.
      f.lit.swap(scratch);
    }

    arch.fetch(layers[id], 0);
    shade(layout, plane, f, id);
  }

 public:
  FreezePanels(Archive& arch) {
    for (int n : {1, 1, 1, 3, 3, 3, 3, 3, 1, 2, 2, 1, 4, 3, 4}) {
      layers.push_back(arch.readTexture());
      ae::checkMedia(layers.back().frames.size() == std::size_t(n));
    }
  }
  void render(const Sampler& image, Archive& arch, Texture& vignette, Pixels a, Pixels b, Output out,
              double p) {
    Layout layout(image);
    const float frame = 14.f + 21 * p + .003f;
    for (int i = 0; i < 3; ++i) update(image, arch, layout, a, i, frame);
    const float cover = dark(frame);
    const float light = 1 + .3f * brightness(frame);
    const float contrast = frame >= 19 && frame < 22 ? 1 + .75f * (1 - smoothStep(20, 21.25f, frame)) : 1;
    std::array<Plane, 3> planes{{layout.panel(0), layout.panel(1), layout.panel(2)}};
    arch.fetch(vignette, 0);

    ae::parallelPass(image, out, [&](float x, float y, std::size_t k) {
      auto c = readColor(frame < 22 ? a : b, k);
      if (cover > 0)
        c = ae::normal(c, sequence::sample(vignette.size, vignette.pixels, x / image.width,
                                           y / image.height), cover);
      x = (x - image.width * .5f) / layout.res;
      y = (y - image.height * .5f) / layout.res;
      for (int i = 0; i < 3; ++i) {
        auto& layer = film[i];
        if (!layer.active) continue;
        auto& plane = planes[i];
        auto t = layer.pose;
        float dx = (x - t.x) / t.z, dy = (y - t.y) / t.z;
        float u = (t.c * dx - t.s * dy) / plane.w, v = (t.s * dx + t.c * dy) / plane.h;
        if (i == 0 && inside(u + (layout.wide ? .5f : -.49f), v + (layout.wide ? -.49f : .5f)))
          c = {0, 0, 0, 255};
        c = ae::normal(c, sample(plane.border, layer.lit, .5f + .8f * u, .5f + .8f * v));
      }
      for (int ch = 0; ch < 3; ++ch)
        c[ch] = std::clamp((std::min(255.f, c[ch] * light) - 127.5f) * contrast + 127.5f, 0.f, c[3]);
      return c;
    });
  }
};
}  // namespace qcut::transitions
