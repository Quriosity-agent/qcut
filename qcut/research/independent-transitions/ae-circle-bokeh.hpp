#pragma once

#include "ae-aperture-shadows.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include <vector>

namespace qcut::transitions::ae {

class CircleBokeh {
  const ApertureShadows* shadows_;
  struct Tap { float x, y, region; };
  std::vector<Tap> taps_;
  float radius_, exposure_;
  bool reduced_ = false;
  static constexpr float aperture = .7f;

  void addDisk(float strength, float quality, float region) {
    const float spacing = (2 - 1.5f * strength) * (2 - quality);
    const float count = std::max(5.f, 12 * (.6f + .4f * quality) / spacing);
    if (strength >= .3f) {
      for (int i = 0; i <= count; ++i) {
        const float x = 2 * i / count - 1;
        for (int j = 0; j <= count; ++j) {
          const float y = 2 * j / count - 1;
          if (x * x + y * y <= 1) taps_.push_back({-x, y, region});
        }
      }
    }
    const float steps = std::max(15.f, 17 * (1 + std::min(1.f, 1.5f * quality)) / spacing);
    for (int i = 0; i <= steps; ++i) {
      const float angle = 6.28f * (i + 1) / steps;
      taps_.push_back({-std::cos(angle), std::sin(angle), 1});
    }
  }

  void addAperture(float radius, float amount, float region) {
    const float step = 2.5f - 1.5f * amount / 80;
    const int core = std::ceil(3.14159265f * radius * radius * .8f / step);
    const int edge = std::ceil(6.28318531f * radius / step);
    // The spiral includes the center and one sample on the outer radius.
    for (int j = 0; j <= core; ++j) {
      const float angle = 2.39996323f * j;
      const float t = j == 0 ? 0 : radius * std::sqrt(float(j) / core);
      taps_.push_back({t * std::cos(angle), t * std::sin(angle), region});
    }
    for (int j = 0; j < edge; ++j) {
      const float angle = 6.28318531f * j / edge;
      taps_.push_back({radius * std::cos(angle), radius * std::sin(angle), 1});
    }
  }

  // Piecewise quartic fit to the separable shadow response. Use the mean grain level.
  static float shadowDelta(float v) {
    const float x = v < .5f ? v : 1 - v;
    if (v < .5f) return x * (((-13.10f * x + 11.12f) * x - .597f) * x - .914f);
    return x * (((-5.59f * x + 4.16f) * x - .764f) * x - .0104f);
  }

  void prefilter(const Sampler& image, Pixels src, Output dst, bool vertical, float dark) const {
    const float step = reduced_ ? 1.f : std::min(image.width, image.height) / 720.f;
    std::array<float, 40> weights{};
    float total = 1;
    for (int i = 1; i <= radius_; ++i) {
      const float d = 3.75f * i / radius_;
      weights[i] = std::exp(-.5f * d * d);
      total += 2 * weights[i];
    }
    parallelPass(image, dst, [&](float x, float y, std::size_t index) {
      auto color = readColor(src, index);
      for (int i = 1; i <= radius_; ++i) {
        const float shift = std::nearbyint(i * step * 256) / 256;
        const float dx = vertical ? 0 : shift, dy = vertical ? shift : 0;
        const auto left = image.sampleXY(src, x - dx, y - dy);
        const auto right = image.sampleXY(src, x + dx, y + dy);
        for (unsigned c = 0; c < 4; ++c) color[c] += (left[c] + right[c]) * weights[i];
      }
      for (float& c : color) c /= total;
      if (!vertical && dark > 0) {
        const float luma = .299f * color[0] + .587f * color[1] + .114f * color[2];
        const float weight = dark * exposure_;
        if (shadows_) return shadows_->shade(image, x, y, color, luma, weight);
        for (int c = 0; c < 3; ++c) {
          color[c] += 127.5f * weight * shadowDelta(color[c] / 255);
          color[c] *= 1 - .08966f * weight * luma / 255;
        }
      }
      return color;
    });
  }

  Color highlight(const Sampler& image, Pixels src, float x, float y, float light,
                  float initialWeight = .0001f) const {
    Color peaks{}, numerator{}, total;
    total.fill(initialWeight);
    for (auto t : taps_) {
      const auto sample = image.sampleXY(src, x + t.x, y + t.y);
      for (unsigned c = 0; c < 4; ++c) {
        const float v = sample[c] / 255, cube = v * v * v;
        peaks[c] = std::max(peaks[c], v * (.7f + .3f * t.region));
        const float weight = (.4f + 539.45f * cube * cube * cube) * t.region;
        total[c] += weight;
        numerator[c] += v * weight;
      }
    }
    for (unsigned c = 0; c < 4; ++c) {
      const float v = numerator[c] / total[c];
      peaks[c] = 255 * std::lerp(v, peaks[c], std::min(1.f, v * light));
    }
    return peaks;
  }

#ifdef QCUT_METAL_AE_APERTURE
  bool metal(const Sampler& size, Pixels src, Output dst, float light) const;
  bool metalDisk(const Sampler& size, const Sampler& target, Pixels src, Output dst, float light,
                 float centerWeight) const;
#endif

 public:
  explicit CircleBokeh(const ApertureShadows* shadows = nullptr) : shadows_(shadows) {}

  void adaptive(const Sampler& image, Pixels src, Output dst, float amount, float quality,
                float region, float light, float dark, std::vector<std::uint8_t>& scratch,
                std::vector<std::uint8_t>& reduced) {
    taps_.clear();
    if (amount <= 0) {
      std::copy(src.begin(), src.end(), dst.begin());
      return;
    }
    reduced_ = true;
    exposure_ = amount / 80;
    const double scale = std::min(image.width, image.height) / 720.;
    const double ratio = std::min(1., (6 + 10. * quality) / std::max(1., amount * scale));
    const Sampler small{std::size_t(std::ceil(image.width * ratio)), std::size_t(std::ceil(image.height * ratio))};
    radius_ = std::min(39.f, float(std::ceil(15.4 * scale * ratio * std::pow(exposure_, .35))));
    scratch.resize(small.width * small.height * 4);
    reduced.resize(scratch.size());
    resampleViewport(image, src, small, scratch);
    prefilter(small, scratch, reduced, true, dark);
    prefilter(small, reduced, scratch, false, dark);
    // Tiny discs bypass only the highlight pass. The prefilter still runs.
    const float radius = amount * scale * ratio;
    if (radius < .1f) {
      resampleViewport(small, scratch, image, dst);
      return;
    }
    addAperture(radius, amount, region);
#ifdef QCUT_METAL_AE_APERTURE
    if (metal(small, scratch, reduced, light)) {
      resampleViewport(small, reduced, image, dst);
      return;
    }
#endif
    parallelPass(small, reduced, [&](float x, float y, std::size_t) {
      return highlight(small, scratch, x, y, light);
    });
    resampleViewport(small, reduced, image, dst);
  }

  void draw(const Sampler& image, Pixels src, Output dst, float amount, float quality,
            float region, float light, float dark, std::vector<std::uint8_t>& scratch,
            std::vector<std::uint8_t>& reduced) {
    drawDisk(image, src, dst, amount, quality, region, light, dark, scratch, reduced, nullptr);
  }

  void drawDisk(const Sampler& image, Pixels src, Output dst, float amount, float quality,
                float region, float light, float dark, std::vector<std::uint8_t>& scratch,
                std::vector<std::uint8_t>& reduced, const Sampler* viewport) {
    taps_.clear();
    reduced_ = false;
    exposure_ = amount / 79;
    const float strength = std::pow(exposure_, .35f);
    if (strength < .01f) {
      if (viewport && (viewport->width != image.width || viewport->height != image.height)) {
        reduced.resize(viewport->width * viewport->height * 4);
        resampleViewport(image, src, *viewport, reduced);
        resampleViewport(*viewport, reduced, image, dst);
        return;
      }
      std::copy(src.begin(), src.end(), dst.begin());
      return;
    }
    radius_ = 22 * aperture * strength;
    const float ratio = 1 - (.7f - .1f * quality) * strength;
    auto reduce = [&](std::size_t n) { return std::max(std::size_t{1}, std::size_t(n * ratio)); };
    // A fixed composition viewport has a black center tap, even for translucent plates.
    const Sampler target = viewport ? *viewport : Sampler{reduce(image.width), reduce(image.height)};
    const float centerWeight = viewport ? .4f : .0001f;
    scratch.resize(dst.size());
    prefilter(image, src, dst, true, dark);
    prefilter(image, dst, scratch, false, dark);
    reduced.resize(target.width * target.height * 4);
    addDisk(strength, quality, region);
    const float radius = 82.5f * aperture * exposure_ * std::min(image.width, image.height) / 720;
    for (auto& t : taps_) {
      t.x *= radius;
      t.y *= radius;
    }
#ifdef QCUT_METAL_AE_APERTURE
    if (viewport && metalDisk(image, target, scratch, reduced, light, centerWeight)) {
      resampleViewport(target, reduced, image, dst);
      return;
    }
#endif
    parallelPass(target, reduced, [&](float x, float y, std::size_t) {
      return highlight(image, scratch, x * image.width / target.width, y * image.height / target.height,
                       light, centerWeight);
    });
    resampleViewport(target, reduced, image, dst);
  }
};

}  // namespace qcut::transitions::ae
