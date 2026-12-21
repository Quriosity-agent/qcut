#pragma once

#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

struct Shimmer {
  static void bow(const Sampler& image, Pixels source, Output out, float amount, bool reversed) {
    const float bend = std::min(1.f, std::abs(amount));
    const float center = 1 / std::pow(std::max(1e-5f, bend), .57f) - 1;
    const float radius = std::sqrt(center * center + .25f);
    const float aspect = float(image.width) / image.height;
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      const float t = y / image.height - .5f;
      const float arc = std::sqrt(radius * radius - t * t) - center;
      const float width = std::max(1e-5f, 1 + std::copysign(aspect, amount) * arc);
      const float u = (reversed ? 1 - x / image.width : x / image.width) / width;
      const float v = std::abs(2 * std::abs(t) - .5f);
      const float pull = bend * u * (.25f - 2 * v * v * v);
      return texture(image, source, {reversed ? 1 - u : u, .5f + t * (1 - pull)});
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

  // Combine fractional Gaussian taps sharing an input texel.
  static std::vector<float> weights(float spacing, float phase, int radius = 50,
                                    float sigma = 25, float centerWeight = 1) {
    const int span = int(std::ceil(spacing * radius + phase));
    std::vector<float> taps(2 * span + 1);
    float sum = 0;
    for (int i = -radius; i <= radius; ++i) {
      const float weight = i == 0 ? centerWeight : std::exp(-.5f * i * i / (sigma * sigma));
      const float offset = std::nearbyint((phase + i * spacing) * 256) / 256;
      const int left = int(std::floor(offset));
      const float part = weight * (offset - left);
      taps[span + left] += weight - part;
      if (part) taps[span + left + 1] += part;
      sum += weight;
    }
    for (auto& value : taps) value /= sum;
    return taps;
  }

 private:
  static Field smooth(const Sampler& image, const Sampler& size, Pixels height, float blur) {
    const int w = std::max(1, int(image.width / 4)), h = std::max(1, int(image.height / 4));
    const Sampler small(w, h);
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
  static void refract(const Sampler& image, Pixels source, Pixels height, Pixels light,
                      Output out, float intensity, const Sampler& fieldSize,
                      float blur = .7f, float gradient = 2) {
    const float span = std::max(image.width, image.height);
    const float shortSide = std::min(image.width, image.height);
    const float reach = span * gradient / 720;
    const auto yPass = smooth(image, fieldSize, height, blur * shortSide / 720);
    parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float u = x / image.width, v = y / image.height;
      const float gain = 10 * intensity * yPass.sample(u, v);
      const float dx = yPass.sample(u - reach / image.width, v) - yPass.sample(u + reach / image.width, v);
      const float dy = yPass.sample(u, v - reach / image.height) - yPass.sample(u, v + reach / image.height);
      auto p = texture(image, source, {mirror(u + dx * gain), mirror(v + dy * gain)});
      if (light.empty()) return p;
      const float mask = light[i];
      for (int c = 0; c < 3; ++c)
        p[c] += .7f * mask / 255 * std::clamp(255 - 2 * mask, -p[c], 255 - p[c]);
      return p;
    });
  }
};

}  // namespace qcut::transitions::ae
