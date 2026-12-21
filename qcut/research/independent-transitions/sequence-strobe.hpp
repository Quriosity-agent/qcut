#pragma once

#include "ae-archive.hpp"
#include "sequence-curve.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions {

class SequenceStrobe {
  std::vector<std::uint8_t> light_, buffer_;
  int held_ = -1;

  static void blur(const Sampler& image, Pixels input, Output output, bool vertical, int radius, int step = 1) {
    struct Tap {
      int pixel, fraction;
      float weight;
    };
    static const auto linear = [] {
      std::array<float, 255 * 256 + 1> values{};
      for (std::size_t i = 0; i < values.size(); ++i)
        values[i] = std::pow(i / 65280.f, 2.2f);
      return values;
    }();
    const int stride = vertical ? image.width * 4 : 4;
    const int size = vertical ? image.height : image.width;
    const float spacing = std::min(image.width, image.height) * step / 720.f;
    std::vector<Tap> taps;
    float total = 0;
    for (int i = -radius; i <= radius; ++i) {
      const float z = 3.75f * i / std::max(1, radius);
      const float weight = std::exp(-.5f * z * z);
      const int base = std::floor(i * spacing);
      taps.push_back({base, int(std::nearbyint((i * spacing - base) * 256)), weight});
      total += weight;
    }
    ae::parallelPass(image, output, [&](float x, float y, std::size_t index) {
      Color sum{};
      const int pos = vertical ? y : x;
      const auto origin = index - pos * stride;
      for (const auto tap : taps) {
        const auto a = origin + std::clamp(pos + tap.pixel, 0, size - 1) * stride;
        const auto b = origin + std::clamp(pos + tap.pixel + 1, 0, size - 1) * stride;
        for (int c = 0; c < 4; ++c) {
          const int color = input[a + c] * (256 - tap.fraction) + input[b + c] * tap.fraction;
          sum[c] += linear[color] * tap.weight;
        }
      }
      for (auto& v : sum) v = 255 * std::pow(v / total, 1 / 2.2f);
      return sum;
    });
  }

 public:
  void render(const Sampler& image, ae::MediaArchive& archive, ae::MediaArchive::Texture& plate,
              Pixels a, Pixels b, Output out, double p) {
    const float w = image.width, h = image.height;
    const int index = std::clamp(int((1 - p) * 8), 0, 7);
    const double t = 6 * p - 3;
    const double amount = t < 0 ? sequenceCurve(1 + t / 4, {1, .002892908, .913032932, .99818927})
                               : 1 - sequenceCurve(t / 5, {.06, .00055064, .13302772, .999999908});
    const double shade = t < 0 ? sequenceCurve(1 + t / 2, {.15, .36914162, .366994186, .999029852})
                              : 1 - sequenceCurve(t / 2, {.551311092, .007789395, .9, .708542847});
    const float vignette = shade * .08125 > .0001
        ? 2 * sequenceCurve(.5 + shade * .040625, {.2, .45, .63, .81}) - 1 : 0;
    const int radius = std::floor(50 * amount);
    // The light is blurred before compositing, independently of the footage.
    if (index != held_) {
      buffer_.resize(out.size());
      light_.resize(out.size());
      const auto pixels = archive.fetch(plate, index);
      ae::parallelPass(image, light_, [&](float x, float y, std::size_t) {
        return ae::texture(plate.size, pixels, {x / w, 1 - y / h});
      });
      blur(image, light_, buffer_, false, 10);
      blur(image, buffer_, light_, true, 10);
      held_ = index;
    }

    blur(image, t < 0 ? a : b, out, true, radius, 3);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      auto color = readColor(out, i);
      const float dx = 2 * x / w - 1, dy = 2 * y / h - 1;
      const float shade = smoothStep(1.415f * (1 - .9f * vignette),
                                     1.415f * (1.4f - .55f * vignette), std::sqrt(dx * dx + dy * dy));
      for (int c = 0; c < 3; ++c)
        color[c] = (light_[i + c] + color[c] * (1 - light_[i + 3] / 255.f)) * (1 - vignette * shade);
      color[3] = 255;
      return color;
    });
  }
};

}  // namespace qcut::transitions
