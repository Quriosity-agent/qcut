#pragma once

#include "noise-sine.hpp"
#include "sampling.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <stdexcept>
#include <string_view>
#include <vector>

namespace qcut::transitions {

class Scan {
 public:
  Scan(std::size_t width, std::size_t height, std::string_view preset)
      : image_(width, height), glitch_(preset == "glitch"), vertical_(preset == "vertical-lines") {
    if (!supports(preset)) throw std::invalid_argument("Unknown scan preset");
    if (!glitch_) rates_ = lineRates();
  }

  static bool supports(std::string_view preset) {
    return preset == "glitch" || preset == "horizontal-lines" || preset == "vertical-lines";
  }

  void render(Pixels a, Pixels b, Output out, double progress) const {
    image_.validate(a, b, out, progress);
    if (progress == 0 || progress == 1) {
      const auto src = progress == 0 ? a : b;
      std::copy(src.begin(), src.end(), out.begin());
      return;
    }
    const float t = timeProgress(progress);
    std::vector<std::uint8_t> temp;
    Pixels input = t < 0.5f ? a : b;
    std::vector<float> offsets(vertical_ ? image_.width : image_.height);
    if (glitch_) {
      slices(t, offsets);
    } else {
      temp.resize(out.size());
      for (std::size_t i = 0; i < out.size(); i += 4) {
        storeColor(temp, i, mixColor(readColor(a, i), readColor(b, i), t));
      }
      input = temp;
      for (std::size_t i = 0; i < offsets.size(); ++i) {
        const float shift = rates_[i] * (t * 0.5f);
        offsets[i] = shift < 1 ? -shift : 0;
      }
    }
    for (std::size_t y = 0; y < image_.height; ++y) {
      const float v = (y + 0.5f) / image_.height;
      for (std::size_t x = 0; x < image_.width; ++x) {
        const float u = (x + 0.5f) / image_.width;
        auto pixel = vertical_
            ? image_.sample(input, u, wrap(v + offsets[x]))
            : image_.sample(input, wrap(u + offsets[y]), v);
        if (glitch_) pixel[3] = 255;
        storeColor(out, (y * image_.width + x) * 4, pixel);
      }
    }
  }

 private:
  static float wrap(float x) { return x - std::floor(x); }

  // The fractional part amplifies one-ULP sine differences into visible jumps.
  static void randomize(std::span<float> inputs) {
    noiseSine(inputs);
    for (float& x : inputs) x = wrap(x * 43758.546875f);
  }

  static void slices(float t, std::span<float> offsets) {
    const float phase = std::min(t, 1 - t);
    const float tick = std::floor(t * (0.2f * phase) * 144);
    const float seed = std::fma(phase, 0.8f, tick);
    std::array<float, 15> seeds{};
    const auto count = std::size_t(8 * phase) + 1;
    for (std::size_t i = 0; i < count; ++i) {
      constexpr std::array<float, 3> keys{2345, 9035, 9625};
      for (int k = 0; k < 3; ++k) {
        seeds[i * 3 + k] = std::fma(keys[k] + i, 4.1414f, seed * 12.9898f);
      }
    }
    randomize(std::span(seeds).first(count * 3));
    for (std::size_t i = 0; i < count; ++i) {
      const float start = seeds[3 * i];
      const float end = wrap(start + 0.25f * seeds[3 * i + 1]);
      const float delta = 0.8f * phase * (seeds[3 * i + 2] - 0.5f);
      for (std::size_t row = 0; row < offsets.size(); ++row) {
        const float v = 1 - (row + 0.5f) / offsets.size();
        if (v >= start && v < end) offsets[row] = delta;
      }
    }
  }

  std::vector<float> lineRates() const {
    const auto count = vertical_ ? image_.width : image_.height;
    std::vector<float> grid(count * 4);
    std::vector<float> rates(count);
    const auto point = [&](std::size_t i) {
      const float coord = (i + 0.5f) / count;
      return std::array{(vertical_ ? coord : 0.005f) * 2222,
                        (vertical_ ? 0.005f : 1 - coord) * 2222};
    };
    for (std::size_t i = 0; i < count; ++i) {
      const auto [x, y] = point(i);
      for (int k = 0; k < 4; ++k) {
        const float a = std::floor(x) + k % 2;
        const float b = std::floor(y) + k / 2;
        grid[4 * i + k] = std::fma(b, 78.233f, a * 12.9898f);
      }
    }
    randomize(grid);
    for (std::size_t i = 0; i < count; ++i) {
      const auto [x, y] = point(i);
      const float u = smoothStep(0, 1, wrap(x));
      const float v = smoothStep(0, 1, wrap(y));
      const auto* c = grid.data() + 4 * i;
      const float top = c[0] + (c[1] - c[0]) * u;
      const float bottom = c[2] + (c[3] - c[2]) * u;
      rates[i] = 2.6f + (top + (bottom - top) * v);
    }
    return rates;
  }

  Sampler image_;
  bool glitch_;
  bool vertical_;
  std::vector<float> rates_;
};

}  // namespace qcut::transitions
