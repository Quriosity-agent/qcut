#pragma once

#include "ae-animated-value.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

inline void uniformBulge(const Sampler& image, Pixels source, Output out, float amount) {
  parallelPass(image, out, [&](float x, float y, std::size_t) {
    const float u = x / image.width - .5f, v = y / image.height - .5f;
    const float distance = std::sqrt(u * u + v * v);
    const float scale = 1 - amount * (2 - distance);
    return texture(image, source, {.5f + scale * u, .5f + scale * v});
  });
}

struct SplitSlide {
  struct Plane {
    AnimatedValue travel, scale;

    void read(MediaArchive& archive) {
      travel.read(archive, 0, 1);
      scale.read(archive, 1, 2);
    }

    void draw(const Sampler& image, Pixels source, Output out, Output crop,
              double time, bool incoming) const {
      const float shift = travel.at(time);
      const float size = scale.at(time);
      const float step = std::clamp(shift - travel.at(time - 1. / 32), -.5f, .5f);
      const float pan = incoming ? shift - 1 : shift;
      if (incoming && shift * size <= (size - 1) * .5f) {
        parallelPass(image, out, [&](float, float, std::size_t i) {
          auto pixel = readColor(out, i);
          pixel[3] = 255;
          return pixel;
        });
        return;
      }
      if (!incoming && shift * size >= (size + 1) * .5f) {
        std::fill(out.begin(), out.end(), 0);
        return;
      }
      parallelPass(image, crop, [&](float x, float y, std::size_t) {
        UV uv{.5f + (x / image.width - .5f) / size,
              .5f + (y / image.height - .5f) / size - pan};
        return uv.inside() ? texture(image, source, uv) : Color{};
      });

      // The shutter length is fractional. Retain the last sample and normalize by
      // the requested length, including the resulting small gain on still images.
      constexpr float count = 52.289f;
      std::array<UV, 53> trajectory;
      for (unsigned i = 0; i < trajectory.size(); ++i) {
        const float t = (1 - i / (count - 1)) * (incoming ? step : -step);
        trajectory[i] = {1 / (1 + t * (size - 1)), t * (.5f + shift)};
      }
      parallelPass(image, out, [&](float x, float y, std::size_t index) {
        if (incoming && out[index + 3] == 255) return readColor(out, index);
        const float u = x / image.width - .5f, v = y / image.height - .5f;
        Color sum{};
        for (const auto& tap : trajectory) {
          UV uv{.5f + u * tap.u, .5f + (v + tap.v) * tap.u};
          if (!uv.inside()) uv = {mirror(uv.u), mirror(uv.v)};
          const auto sample = texture(image, crop, uv);
          for (int c = 0; c < 4; ++c) sum[c] += sample[c];
        }
        for (auto& c : sum) c = std::min(255.f, std::nearbyint(c / count));
        if (incoming) {
          const auto top = readColor(out, index);
          for (int c = 0; c < 3; ++c) sum[c] = top[c] + sum[c] * (1 - top[3] / 255);
          sum[3] = 255;
        }
        return sum;
      });
    }
  } a, b;

  void read(MediaArchive& archive) {
    a.read(archive);
    b.read(archive);
  }

  void draw(const Sampler& image, Pixels first, Pixels second, Output out,
            double time, std::vector<std::uint8_t>& scratch) const {
    scratch.resize(out.size());
    a.draw(image, first, out, scratch, time, false);
    b.draw(image, second, out, scratch, time, true);
  }
};

}  // namespace qcut::transitions::ae
