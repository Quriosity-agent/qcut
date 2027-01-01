#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"
#include "sampling-rgba8.hpp"

namespace qcut::transitions::ae {

struct Shimmer {
  static void bow(const Sampler& image, Pixels source, Output out, float amount, bool reversed) {
    const float bend = std::min(1.f, std::abs(amount));
    const float center = 1 / std::pow(std::max(1e-5f, bend), .57f) - 1;
    const float radius = std::sqrt(center * center + .25f);
    const float aspect = float(image.width) / image.height;
    // The bow's input quad is slightly inset before the nonlinear warp.
    constexpr float span = .99979f;
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      const float s = (x / image.width - .5f) * span;
      const float t = (y / image.height - .5f) * span;
      const float arc = std::sqrt(radius * radius - t * t) - center;
      const float width = std::max(1e-5f, 1 + std::copysign(aspect, amount) * arc);
      const float u = (.5f + (reversed ? -s : s)) / width;
      const float v = std::abs(2 * std::abs(t) - .5f);
      const float pull = bend * u * (.25f - 2 * v * v * v);
      return samplePlate(image, source, {reversed ? 1 - u : u, .5f + t * (1 - pull)});
    });
  }

  static float texel(float p, int extent) {
    return std::clamp(std::nearbyint(p * 256) / 256 - .5f, 0.f, float(extent - 1));
  }

  struct Field {
    int width, height;
    std::vector<float> values;
    Field(int w, int h) : width(w), height(h), values(w * h) {}

    float sample(float u, float v) const {
      const float x = texel(u * width, width), y = texel(v * height, height);
      const int left = int(x), right = std::min(left + 1, width - 1);
      const int top = int(y) * width, bottom = std::min(top + width, int(values.size()) - width);
      const float a = values[top + left], b = values[top + right];
      const float c = values[bottom + left], d = values[bottom + right];
      const auto mix = [=](float p, float q, float r, float s) {
        return std::lerp(std::lerp(p, q, x - left), std::lerp(r, s, x - left), y - int(y));
      };
      // The height map is packed into separate channels. Only the leading byte
      // has a material interpolation error after taking the displacement gradient.
      const float high = mix(std::floor(a), std::floor(b), std::floor(c), std::floor(d));
      return (mix(a, b, c, d) + (std::floor(high * 16 + .5f) / 16 - high)) / 255;
    }
  };

  using PackedResiduals = std::vector<std::array<float, 16>>;

  // Combine fractional Gaussian taps sharing an input texel.
  static std::vector<float> weights(float spacing, float phase, int radius = 50,
                                    float sigma = 25, float centerWeight = 1,
                                    PackedResiduals* residuals = nullptr) {
    const int span = int(std::ceil(spacing * radius + phase));
    std::vector<float> taps(2 * span + 1);
    if (residuals) residuals->assign(taps.size(), {});
    float sum = 0;
    for (int i = -radius; i <= radius; ++i) {
      const float weight = i == 0 ? centerWeight : std::exp(-.5f * i * i / (sigma * sigma));
      const float offset = std::nearbyint((phase + i * spacing) * 256) / 256;
      const int left = int(std::floor(offset));
      const float part = weight * (offset - left);
      taps[span + left] += weight - part;
      if (part) taps[span + left + 1] += part;
      // The leading byte rounds to 1/16 at each sample. With 1/256 offsets,
      // the lost fraction repeats every 16 levels of adjacent byte difference.
      if (residuals && part) {
        auto& correction = (*residuals)[span + left];
        for (int delta = 1; delta < 16; ++delta) {
          const float value = (offset - left) * delta;
          correction[delta] += weight * (rgba8::filteredByte(value) - value);
        }
      }
      sum += weight;
    }
    for (auto& value : taps) value /= sum;
    if (residuals) {
      for (auto& correction : *residuals)
        for (auto& value : correction) value /= sum;
    }
    return taps;
  }

 private:
  // Glint samples round to 1/16 byte before Gaussian accumulation. Merging taps
  // loses this phase and overstates the gradient on bright, fast-moving water.
  static Field glintHeight(const Sampler& size, Pixels height,
                           const Sampler& small, float blur) {
    constexpr int radius = 50;
    constexpr float sigma = 25;
    constexpr int count = radius * 2 + 1;
    std::array<float, count> taps;
    float norm = 0;
    for (int k = 0; k < count; ++k) {
      const int i = k - radius;
      taps[k] = std::exp(-.5f * i * i / (sigma * sigma));
      norm += taps[k];
    }
    const int w = int(small.width), h = int(small.height);
    Field horizontal(w, h), vertical(w, h);
    std::vector<std::array<float, count>> columns(w);
    // Both passes use the reduced viewport, including its integer aspect ratio.
    const float dy = blur * std::min(w, h) / 720;
    const float dx = dy * size.width / w;
    for (int i = 0; i < w; ++i) {
      const float x = (i + .5f) * size.width / w;
      for (int k = 0; k < count; ++k)
        columns[i][k] = texel(x + (k - radius) * dx, int(size.width));
    }
    parallelRows<8192>(small, [&](int start, int end) {
      std::vector<float> row(size.width + 1);
      for (int j = start; j < end; ++j) {
        const float y = texel((j + .5f) * size.height / h, int(size.height));
        const auto top = std::size_t(y) * size.width;
        const auto bottom = std::min(top + size.width, size.width * (size.height - 1));
        for (std::size_t i = 0; i < size.width; ++i) {
          const float a = height[(top + i) * 4], b = height[(bottom + i) * 4];
          row[i] = a + (b - a) * (y - int(y));
        }
        row.back() = row[size.width - 1];
        for (int i = 0; i < w; ++i) {
          float sum = 0;
          for (int k = 0; k < count; ++k) {
            const float x = columns[i][k];
            const int left = int(x);
            const float value = row[left] + (row[left + 1] - row[left]) * (x - left);
            sum += taps[k] * rgba8::filteredByte(value);
          }
          horizontal.values[j * w + i] = sum / norm;
        }
      }
    });
    parallelRows<8192>(small, [&](int start, int end) {
      for (int j = start; j < end; ++j) {
        auto* out = vertical.values.data() + j * w;
        for (int k = 0; k < count; ++k) {
          const float y = texel(j + .5f + (k - radius) * dy, h);
          const int top = int(y) * w, bottom = std::min(top + w, (h - 1) * w);
          const float t = y - int(y);
          for (int i = 0; i < w; ++i) {
            const float a = horizontal.values[top + i], b = horizontal.values[bottom + i];
            const float high = std::floor(a) + (std::floor(b) - std::floor(a)) * t;
            const float filtered = a + (b - a) * t + (rgba8::filteredByte(high) - high);
            out[i] += taps[k] * filtered;
          }
        }
        for (int i = 0; i < w; ++i) out[i] /= norm;
      }
    });
    return vertical;
  }

  static Field smooth(const Sampler& image, const Sampler& size, Pixels height,
                      float blur, bool sequence) {
    const int w = std::max(1, int(image.width / 4)), h = std::max(1, int(image.height / 4));
    const Sampler small(w, h);
    if (sequence) return glintHeight(size, height, small, blur);
    blur = blur * std::min(image.width, image.height) / 720;
    Field xPass(w, h), yPass(w, h);
    struct Kernel {
      int origin;
      std::vector<float> taps;
    };
    std::vector<Kernel> kernels;
    kernels.reserve(w);
    for (int i = 0; i < w; ++i) {
      const float x = (i + .5f) * size.width / w - .5f;
      auto taps = weights(blur * size.width / image.width, x - std::floor(x));
      kernels.push_back({int(std::floor(x)) - int(taps.size() / 2), std::move(taps)});
    }
    const auto vertical = weights(blur * h / image.height, 0);
    parallelRows<8192>(small, [&](int start, int end) {
      for (int j = start; j < end; ++j) {
        const float y = texel((j + .5f) * size.height / h, size.height);
        const auto top = int(y) * size.width;
        const auto bottom = std::min(int(y) + 1, int(size.height - 1)) * size.width;
        for (int i = 0; i < w; ++i) {
          float value = 0;
          const auto& kernel = kernels[i];
          for (int k = 0; k < int(kernel.taps.size()); ++k) {
            const int col = std::clamp(kernel.origin + k, 0, int(size.width - 1));
            const float a = height[(top + col) * 4], b = height[(bottom + col) * 4];
            value += kernel.taps[k] * (a + (b - a) * (y - int(y)));
          }
          xPass.values[j * w + i] = value;
        }
      }
    });
    parallelRows<8192>(small, [&](int start, int end) {
      for (int j = start; j < end; ++j) {
        for (int k = 0; k < int(vertical.size()); ++k) {
          const int row = std::clamp(j + k - int(vertical.size() / 2), 0, h - 1);
          for (int i = 0; i < w; ++i)
            yPass.values[j * w + i] += vertical[k] * xPass.values[row * w + i];
        }
      }
    });
    return yPass;
  }

 public:
  enum class Height { Direct, Sequence };

  template<Height input = Height::Direct>
  static void refract(const Sampler& image, Pixels source, Pixels height, Pixels light,
                      Output out, float intensity, const Sampler& fieldSize,
                      float blur = .7f, float gradient = 2) {
    const float span = std::max(image.width, image.height);
    const float reach = span * gradient / 720;
    const auto yPass = smooth(image, fieldSize, height, blur, input == Height::Sequence);
    parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float u = x / image.width, v = y / image.height;
      const float gain = 10 * intensity * yPass.sample(u, v);
      const float dx = yPass.sample(u - reach / image.width, v) - yPass.sample(u + reach / image.width, v);
      const float dy = yPass.sample(u, v - reach / image.height) - yPass.sample(u, v + reach / image.height);
      auto p = texture(image, source, {mirror(u + dx * gain), mirror(v + dy * gain)});
      if (light.empty()) return p;
      if constexpr (input == Height::Sequence) p = rgba8::texel(p);
      const float mask = light[i];
      for (int c = 0; c < 3; ++c)
        p[c] += .7f * mask / 255 * std::clamp(255 - 2 * mask, -p[c], 255 - p[c]);
      return p;
    });
  }
};

}  // namespace qcut::transitions::ae
