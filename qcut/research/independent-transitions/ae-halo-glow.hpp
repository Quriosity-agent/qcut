#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

class HaloGlow {
  using Plane = std::vector<Color>;
  Plane bright_, spread_, halo_;
  std::vector<std::uint8_t> half_, quarter_;

  static void reduce(const Sampler& from, Pixels input, const Sampler& to,
                     std::vector<std::uint8_t>& reduced) {
    reduced.resize(4 * to.width * to.height);
    parallelPass(to, reduced, [&](float x, float y, std::size_t) {
      return texture(from, input, {x / to.width, y / to.height});
    });
  }

  void amplify(const Sampler& image, Output output, float exposure) {
    const Sampler half(std::max<std::size_t>(1, image.width / 2),
                       std::max<std::size_t>(1, image.height / 2));
    const Sampler quarter(std::max<std::size_t>(1, half.width / 2),
                          std::max<std::size_t>(1, half.height / 2));
    reduce(image, output, half, half_);
    reduce(half, half_, quarter, quarter_);
    constexpr float gamma = .17f;
    // Unit-radius blur leaves three half-resolution and five quarter-resolution levels.
    // Interpolation precedes gamma conversion, so only equal resolutions can be combined.
    static const auto power = [] {
      std::array<float, 255 * 64 + 1> result{};
      for (std::size_t i = 1; i < result.size(); ++i)
        result[i] = std::pow(i / (255.f * 64), gamma);
      return result;
    }();
    parallelPass(image, output, [&](float x, float y, std::size_t i) {
      const UV uv{x / image.width, y / image.height};
      auto c = readColor(output, i);
      const auto narrow = texture(half, half_, uv), broad = texture(quarter, quarter_, uv);
      for (int ch = 0; ch < 4; ++ch) {
        if (c[ch] == 255) continue;
        const float a = power[int(narrow[ch] * 64 + .5f)];
        const float b = power[int(broad[ch] * 64 + .5f)];
        c[ch] += 255 * std::pow((3 * a + 5 * b) * exposure, 1.f / gamma);
      }
      return c;
    });
  }

  static Color sample(const Plane& data, const Sampler& image, float x, float y) {
    const int x0 = int(std::floor(x)), y0 = int(std::floor(y));
    auto get = [&](int x, int y) {
      int u = std::clamp(x, 0, int(image.width) - 1);
      int v = std::clamp(y, 0, int(image.height) - 1);
      return data[v * image.width + u];
    };
    const auto a = get(x0, y0), b = get(x0 + 1, y0);
    const auto c = get(x0, y0 + 1), d = get(x0 + 1, y0 + 1);
    Color result;
    for (int k = 0; k < 4; ++k)
      result[k] = std::lerp(std::lerp(a[k], b[k], x - x0), std::lerp(c[k], d[k], x - x0), y - y0);
    return result;
  }

  static void spread(const Sampler& plane, const Plane& input, Plane& output, bool across,
                     float radius, bool reflect) {
    const int span = int(across ? plane.width : plane.height);
    const auto stride = across ? 1 : plane.width;
    output.resize(input.size());
    const float maxTaps = reflect ? 30.f : 25.f;
    const float pitch = std::max(1.f, radius * 1.4f / maxTaps);
    // The native blue streak is emissive and extends beyond the coverage kernel.
    const Color width{radius, 1.2f * radius, 1.4f * radius, radius};
    std::vector<Color> taps(1, Color{1, 1, 1, 1});
    auto total = taps.front();
    for (float x = 1; x <= width[2]; x += pitch) {
      const auto j = std::size_t(x);
      taps.resize(j + 2);
      for (int c = 0; c < 4; ++c) {
        if (x > width[c]) continue;
        const float u = 2.4f * x / width[c];
        const float weight = std::exp(-.5f * u * u);
        taps[j][c] += (1 - (x - j)) * weight;
        taps[j + 1][c] += (x - j) * weight;
        total[c] += 2 * weight;
      }
    }
    const int reach = int(taps.size()) - 1;
    // Reflect about the outer texel edge, including repeated folds on narrow planes.
    std::vector<int> texels(span + 2 * reach);
    for (int pos = -reach; pos < span + reach; ++pos) {
      const int folded = (pos < 0 ? -pos - 1 : pos) % (2 * span);
      texels[pos + reach] = std::min(folded, 2 * span - folded - 1);
    }
    parallelRows<8192>(plane, [&](std::size_t begin, std::size_t end) {
      for (auto y = begin; y < end; ++y)
        for (std::size_t x = 0; x < plane.width; ++x) {
          const int at = int(across ? x : y);
          const auto i = y * plane.width + x;
          Color sum{};
          const int start = reflect ? at - reach : std::max(0, at - reach);
          const int endTap = reflect ? at + reach : std::min(span - 1, at + reach);
          for (int pos = start; pos <= endTap; ++pos) {
            const auto& pixel = input[i - at * stride + texels[pos + reach] * stride];
            const auto& w = taps[std::abs(pos - at)];
            for (int c = 0; c < 4; ++c) sum[c] += w[c] * pixel[c];
          }
          for (int c = 0; c < 4; ++c) output[i][c] = sum[c] / total[c];
        }
    });
  }

 public:
  void draw(const Sampler& image, Pixels input, Output output, float amount, float threshold,
            float width, float exposure, bool reflect = false) {
    if (amount <= 0 && exposure <= 0) {
      std::copy(input.begin(), input.end(), output.begin());
      return;
    }
    const auto w = std::min<std::size_t>(image.width, 240);
    const Sampler plane(w, std::max<std::size_t>(1, w * image.height / image.width));
    if (amount > 0) {
      bright_.resize(w * plane.height);
      parallelRows<8192>(plane, [&](std::size_t begin, std::size_t end) {
        for (auto y = begin; y < end; ++y)
          for (std::size_t x = 0; x < w; ++x) {
            auto c = texture(image, input, {(x + .5f) / w, (y + .5f) / plane.height});
            float excess = 0;
            for (int k = 0; k < 3; ++k) excess += std::max(0.f, c[k] - threshold * 255);
            const float weight = excess / ((1 - threshold) * std::max(.001f, c[0] + c[1] + c[2]));
            for (auto& v : c) v = std::nearbyint(v * weight);
            bright_[y * w + x] = c;
          }
      });
      spread(plane, bright_, spread_, true, w * width, reflect);
      spread(plane, spread_, halo_, false, w * width, reflect);
      parallelPass(image, output, [&](float x, float y, std::size_t i) {
        auto color = readColor(input, i);
        const auto light = sample(halo_, plane, x * w / image.width - .5f,
                                  y * plane.height / image.height - .5f);
        for (int c = 0; c < 4; ++c)
          color[c] += amount * light[c] * (1 - color[c] / 255);
        return color;
      });
    } else {
      std::copy(input.begin(), input.end(), output.begin());
    }
    if (exposure > 0) amplify(image, output, exposure);
  }
};

}  // namespace qcut::transitions::ae
