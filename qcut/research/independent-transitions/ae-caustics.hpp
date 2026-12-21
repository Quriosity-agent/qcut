#pragma once

#include "ae-animated-value.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

class Caustics {
  float quality_, refract_, caustic_, lampX_, lampY_;
  bool distant_;
  AnimatedValue height_, smooth_, light_;

  static float align(float p) { return std::nearbyint(p * 256) / 256; }

  struct Field {
    int w, h;
    std::vector<float> values;
    Field(int width, int height) : w(width), h(height), values(std::size_t(w) * h) {}

    float get(int x, int y) const {
      return values[std::size_t(std::clamp(y, 0, h - 1)) * w + std::clamp(x, 0, w - 1)];
    }

    float sample(float u, float v) const {
      const float x = std::clamp(align(u * w) - .5f, 0.f, float(w - 1));
      const float y = std::clamp(align(v * h) - .5f, 0.f, float(h - 1));
      const int l = int(x), t = int(y);
      const auto row = [&](int j) {
        const float a = get(l, j);
        return a + (x - l) * (get(l + 1, j) - a);
      };
      const float a = row(t);
      return a + (y - t) * (row(t + 1) - a);
    }
  };

  template<class Function>
  static void rows(const Field& dst, Function row) {
#if defined(__APPLE__)
    if (dst.values.size() >= 16384) {
      dispatch_apply_f(dst.h, DISPATCH_APPLY_AUTO, &row, [](void* fn, std::size_t y) {
        (*static_cast<Function*>(fn))(int(y));
      });
      return;
    }
#endif
    for (int y = 0; y < dst.h; ++y) row(y);
  }

  // Merge the Gaussian's overlapping bilinear samples before filtering each row.
  struct Kernel {
    std::vector<float> weights;
    int center;
    Kernel(float delta, int steps, float phase = 0) {
      const int n = std::min(128, steps);
      center = int(std::ceil(delta * n)) + 2;
      weights.resize(2 * center + 1);
      float total = 0;
      for (int i = 0; i < n; ++i) {
        const float sigma = i / (.3f * steps);
        const float weight = std::exp(-.5f * sigma * sigma);
        total += 2 * weight;
        for (int sign : {-1, 1}) {
          const float p = center + phase + align(sign * delta * i);
          const int k = int(p);
          weights[k] += weight * (1 - (p - k));
          weights[k + 1] += weight * (p - k);
        }
      }
      for (float& v : weights) v /= total;
    }

    void apply(const Field& src, Field& dst, bool vertical) const {
      rows(dst, [&](int y) {
        float* target = dst.values.data() + y * dst.w;
        std::fill_n(target, dst.w, 0.f);
        for (int i = -center; i <= center; ++i) {
          const float weight = weights[center + i];
          if (!weight) continue;
          if (vertical) {
            const auto* row = src.values.data() + std::clamp(y + i, 0, src.h - 1) * src.w;
            for (int x = 0; x < dst.w; ++x) target[x] += weight * row[x];
          } else {
            for (int x = 0; x < dst.w; ++x) target[x] += weight * src.get(x + i, y);
          }
        }
      });
    }
  };

  static Field surface(const Sampler& image, Pixels plate, int w, int h, int steps) {
    Field a(w, h), b(w, h);
    const float delta = .3f * std::min(w, h) / 720;
    const float scaleX = float(image.width) / w, scaleY = float(image.height) / h;
    // The first horizontal pass also changes resolution. Integer reductions share one phase.
    std::vector<Kernel> filters;
    const int phases = image.width % w ? w : 1;
    for (int x = 0; x < phases; ++x) {
      const float center = (x + .5f) * scaleX - .5f;
      filters.emplace_back(delta * scaleX, steps, center - int(center));
    }
    rows(a, [&](int y) {
      const float v = (y + .5f) * scaleY - .5f;
      const int top = int(v), bottom = std::min(top + 1, int(image.height) - 1);
      const auto lightness = [&](int x, int row) {
        const auto* p = plate.data() + 4 * (row * image.width + x);
        return (std::max({p[0], p[1], p[2]}) + std::min({p[0], p[1], p[2]})) / 510.f;
      };
      std::vector<float> scan(image.width);
      for (int x = 0; x < int(image.width); ++x) {
        const float p = lightness(x, top);
        scan[x] = p + (v - top) * (lightness(x, bottom) - p);
      }
      for (int x = 0; x < w; ++x) {
        const int center = int((x + .5f) * scaleX - .5f);
        const auto& k = filters[phases == 1 ? 0 : x];
        float sum = 0;
        for (int i = -k.center; i <= k.center; ++i)
          sum += k.weights[k.center + i] * scan[std::clamp(center + i, 0, int(image.width) - 1)];
        a.values[y * w + x] = sum;
      }
    });
    Kernel blur(delta, steps);
    blur.apply(a, b, true);
    blur.apply(b, a, false);
    blur.apply(a, b, true);
    return b;
  }

  static Field focus(const Field& src, float height) {
    Field result(src.w, src.h);
    for (int y = 0; y < src.h; ++y) {
      for (int x = 0; x < src.w; ++x) {
        const float taps[]{src.get(x, y), src.get(x + 20, y), src.get(x - 20, y),
                           src.get(x, y + 20), src.get(x, y - 20)};
        float sum = 0, lo = taps[0], hi = taps[0];
        for (float p : taps) {
          lo = std::min(lo, p);
          hi = std::max(hi, p);
          sum += p;
        }
        result.values[y * src.w + x] =
          (hi - lo) * height >= .2f ? (sum * .2f - lo) / (hi - lo) : .5f;
      }
    }
    return result;
  }

 public:
  void read(MediaArchive& archive) {
    archive.record(quality_, refract_, caustic_, distant_, lampX_, lampY_);
    checkMedia(quality_ >= .01f && quality_ <= 1 && refract_ >= 1 && refract_ <= 2 &&
               caustic_ >= 0 && caustic_ <= 1 && lampX_ >= -1 && lampX_ <= 2 &&
               lampY_ >= -1 && lampY_ <= 2);
    height_.read(archive, 0, 2);
    smooth_.read(archive, 0, 100);
    light_.read(archive, 0, 2);
  }

  void apply(const Sampler& image, Pixels back, Pixels plate, Output out, double time) const {
    const float w = image.width, h = image.height, edge = std::min(w, h);
    const float smooth = smooth_.at(time), scale = quality_;
    const float base = edge / 20, height = height_.at(time), wave = base * height;
    const float specular = .7f * light_.at(time);
    const auto map = surface(image, plate, std::max(1, int(w * scale)),
                             std::max(1, int(h * scale)), std::max(1, int(smooth * 5)));
    const auto intensity = caustic_ > 0 ? focus(map, wave) : Field(1, 1);
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      const float u = x / w, v = y / h;
      const float z = base + wave * map.sample(u, v);
      const float dx = wave * (map.sample(u - 5 / w, v) - map.sample(u + 5 / w, v));
      const float dy = wave * (map.sample(u, v - 5 / h) - map.sample(u, v + 5 / h));
      const float nz = 1 / std::sqrt(1 + dx * dx + dy * dy);
      const float factor = z * nz * (refract_ - 1) * 5;
      const float su = u + dx * factor / w, sv = v + dy * factor / h;
      Color c = texture(image, back, {mirror(su), mirror(sv)});
      const float lx = (lampX_ - (distant_ ? .5f : u)) * w;
      const float ly = ((distant_ ? .5f : 1 - v) - lampY_) * h;
      const float lz = .8f * edge - (distant_ ? 0 : z);
      const float dot = (2 * nz * nz * (dx * lx + dy * ly + lz) - lz) /
                        std::sqrt(lx * lx + ly * ly + lz * lz);
      const float glint = specular * std::pow(std::max(0.f, dot), 12.f);
      const float gain = caustic_ > 0 ? caustic_ * height * (2 * intensity.sample(su, sv) - 1) : 0;
      for (int i = 0; i < 3; ++i)
        c[i] = std::min(c[3], std::max(0.f, c[i] + gain * c[3]) + glint * c[3]);
      return c;
    });
  }
};

}  // namespace qcut::transitions::ae
