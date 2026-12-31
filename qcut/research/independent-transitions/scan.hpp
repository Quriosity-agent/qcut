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
    if (glitch_) {
      // The slices are drawn into an upside-down target, where v rises with the rows.
      rows_.resize(height);
      textureRows(rows_, width);
      std::reverse(rows_.begin(), rows_.end());
    } else if (vertical_) {
      // One rate per column and triangle of the quad; the second starts at the right edge.
      rates_ = lineRates(varying(width, height, 1));
      const auto second = lineRates(varying(width, height, 1, 1, width));
      rates_.insert(rates_.end(), second.begin(), second.end());
    } else {
      rates_ = lineRates(varying(height, width, -1, 1));
    }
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
    std::vector<float> offsets(glitch_ ? image_.height : rates_.size());
    if (glitch_) {
      slices(t, offsets);
    } else {
      // The mix is stored in eight bits before the lines sample it.
      temp.resize(out.size());
      for (std::size_t i = 0; i < out.size(); ++i) {
        const float from = a[i] / 255.f, to = b[i] / 255.f;
        temp[i] = toByte(std::fma(t, to, std::fma(-t, from, from)));
      }
      input = temp;
      for (std::size_t i = 0; i < offsets.size(); ++i) {
        const float shift = rates_[i] * (t * 0.5f);
        offsets[i] = shift < 1 ? -shift : 0;
      }
    }
    const std::size_t w = image_.width, h = image_.height;
    const std::size_t length = vertical_ ? h : w, stride = vertical_ ? w : 1;
    const auto along = varying(length, vertical_ ? w : h, 1);
    for (std::size_t y = 0; y < h; ++y) {
      for (std::size_t x = 0; x < w; ++x) {
        // The quad is split from its top right to its bottom left corner.
        const bool second = vertical_ && (2 * x + 1) * h + (2 * y + 1) * w >= 2 * w * h;
        const float offset = offsets[vertical_ ? x + second * w : y];
        const auto [from, to, weight] = taps(wrap(along[vertical_ ? y : x] + offset), length);
        const std::size_t first = vertical_ ? x : y * w;
        const auto* p = &input[(first + from * stride) * 4];
        const auto* q = &input[(first + to * stride) * 4];
        auto* pixel = &out[(y * w + x) * 4];
        for (int k = 0; k < 4; ++k) pixel[k] = filtered(p[k], q[k], weight);
        if (glitch_) pixel[3] = 255;
      }
    }
  }

 private:
  static float wrap(float x) { return x - std::floor(x); }

  static std::uint8_t toByte(float unit) {
    return static_cast<std::uint8_t>(std::nearbyint(255.0 * unit));
  }

  struct Taps {
    std::size_t from, to;
    int weight;
  };

  // The texture unit rounds positions to 1/256 texel, halves upwards.
  static Taps taps(float coord, std::size_t length) {
    const float texels = coord * length;
    const int position = int(std::floor(texels * 256 + .5f)) - 128;
    const int last = int(length) - 1, texel = position >> 8;
    return {std::size_t(std::clamp(texel, 0, last)), std::size_t(std::clamp(texel + 1, 0, last)),
            position & 255};
  }

  // It returns sixteenths of a byte, again with halves rounded upwards.
  static std::uint8_t filtered(int from, int to, int weight) {
    const int sixteenths = (from * 256 + (to - from) * weight + 8) >> 4;
    return toByte(float(sixteenths) / 16 / 255);
  }

  // Round x to its leading bits.
  static double leading(double x, int bits, double (*round)(double)) {
    int exponent;
    const double fraction = std::frexp(x, &exponent);
    return std::ldexp(round(std::ldexp(fraction, bits)), exponent - bits);
  }

  // Interpolated coordinate at the pixel centers of one axis, with a known value at its origin.
  // The rasterizer starts anew every 32 pixels and truncates in between, so a falling coordinate
  // is neither 1 - rising nor its reverse. Precisions are measured on UV ramps of many sizes.
  static std::vector<float> varying(std::size_t length, std::size_t across, int sign,
                                    int value = 0, double origin = 0) {
    const double slope = across * leading(1.0 / (double(length) * across), 25, std::nearbyint);
    const float step = leading(slope, 27, std::trunc);
    std::vector<float> values(length);
    for (std::size_t i = 0; i < length; ++i) {
      const double tile = slope * (i - i % 32 - origin);
      const float base = value + sign * leading(tile, 27, std::nearbyint);
      values[i] = leading(base + sign * step * (i % 32 + .5), 24, std::trunc);
    }
    return values;
  }

  static void randomize(std::span<float> inputs) {
    noiseSine(inputs);
    for (float& x : inputs) x *= 43758.546875f;
  }

  void slices(float t, std::span<float> offsets) const {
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
    for (float& x : seeds) x = wrap(x);
    for (std::size_t i = 0; i < count; ++i) {
      const float start = seeds[3 * i];
      const float end = wrap(start + 0.25f * seeds[3 * i + 1]);
      const float delta = 0.8f * phase * (seeds[3 * i + 2] - 0.5f);
      for (std::size_t row = 0; row < offsets.size(); ++row) {
        if (rows_[row] >= start && rows_[row] < end) offsets[row] = delta;
      }
    }
  }

  std::vector<float> lineRates(const std::vector<float>& coords) const {
    std::vector<float> grid(coords.size() * 4);
    std::vector<float> rates(coords.size());
    const auto point = [&](std::size_t i) {
      return std::array{(vertical_ ? coords[i] : 0.005f) * 2222,
                        (vertical_ ? 0.005f : coords[i]) * 2222};
    };
    for (std::size_t i = 0; i < coords.size(); ++i) {
      const auto [x, y] = point(i);
      for (int k = 0; k < 4; ++k) {
        const float a = std::floor(x) + k % 2;
        const float b = std::floor(y) + k / 2;
        grid[4 * i + k] = std::fma(b, 78.233f, a * 12.9898f);
      }
    }
    randomize(grid);
    // Hashes near 40000 only keep 1/256, so it matters that the shader takes the near corner off
    // before it drops the whole part.
    const auto minus = [](float hash, float near) { return hash - (std::floor(hash) + near); };
    for (std::size_t i = 0; i < coords.size(); ++i) {
      const auto [x, y] = point(i);
      const float u = smoothStep(0, 1, wrap(x));
      const float v = smoothStep(0, 1, wrap(y));
      const auto* h = grid.data() + 4 * i;
      const float a = wrap(h[0]), b = wrap(h[1]);
      rates[i] = 2.6f + std::fma(v, std::fma(1 - u, minus(h[2], a), u * minus(h[3], b)),
                                 std::fma(u, b - a, a));
    }
    return rates;
  }

  Sampler image_;
  bool glitch_;
  bool vertical_;
  std::vector<float> rates_, rows_;
};

}  // namespace qcut::transitions
