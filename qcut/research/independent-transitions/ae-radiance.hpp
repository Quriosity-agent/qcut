#pragma once

#include "ae-animated-value.hpp"
#include "ae-layers.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

struct Radiance {
  AnimatedValue radius, exposure;
  float low, high, erode;

  void read(MediaArchive& archive) {
    archive.record(low, high, erode);
    checkMedia(low >= 0 && high <= 1 && low < high && erode >= 0 && erode <= 5);
    radius.read(archive, 0, 1000);
    exposure.read(archive, 0, 20);
  }

  static void contract(const Sampler& image, Pixels src, Output dst, float dx, float dy) {
    parallelPass(image, dst, [&](float x, float y, std::size_t offset) {
      auto color = readColor(src, offset);
      const float u = x / image.width, v = y / image.height;
      const UV neighbors[] = {{u - dx, v}, {u + dx, v}, {u, v - dy}, {u, v + dy}};
      for (const auto uv : neighbors) {
        const auto adjacent = uv.inside() ? texture(image, src, uv) : Color{0, 0, 0, 255};
        for (int c = 0; c < 4; ++c) color[c] = std::min(color[c], adjacent[c]);
      }
      return color;
    });
  }

  static void streak(const Sampler& image, Pixels src, Output dst, float samples,
                     float amount, float scale, float gain) {
    // Accumulate bilinear weights per source row before sweeping the columns.
    struct Row { int offset; float weight; };
    std::vector<Row> taps;
    float norm = 1;
    auto append = [&](int offset, float weight) {
      if (!taps.empty() && taps.back().offset == offset) taps.back().weight += weight;
      else if (taps.size() > 1 && taps[taps.size() - 2].offset == offset)
        taps[taps.size() - 2].weight += weight;
      else taps.push_back({offset, weight});
    };
    for (int i = 1; i <= samples; ++i) {
      const float distance = i * scale / samples;
      const float weight = std::exp(-4.5f * distance * distance);
      const float dy = std::nearbyint(distance * amount * image.height * .256f) / 256;
      const int offset = int(dy);
      const float part = dy - offset;
      append(offset, (1 - part) * weight);
      append(offset + 1, part * weight);
      norm += 2 * weight;
    }
    parallelPass(image, dst, [&](float, float y, std::size_t index) {
      auto color = readColor(src, index);
      const int row = int(y);
      for (auto tap : taps) {
        const auto delta = tap.offset * image.width * 4;
        if (row >= tap.offset) {
          auto a = readColor(src, index - delta);
          for (int c = 0; c < 4; ++c) color[c] += a[c] * tap.weight;
        }
        if (row + tap.offset < int(image.height)) {
          auto b = readColor(src, index + delta);
          for (int c = 0; c < 4; ++c) color[c] += b[c] * tap.weight;
        }
      }
      for (int c = 0; c < 3; ++c) color[c] *= gain / norm;
      color[3] /= norm;
      return color;
    });
  }

  void draw(const Sampler& image, Pixels src, Output dst, double time,
            std::vector<std::uint8_t>& first, std::vector<std::uint8_t>& second) const {
    const float gain = exposure.at(time);
    if (gain <= .00001f) {
      std::copy(src.begin(), src.end(), dst.begin());
      return;
    }
    const float amount = radius.at(time);
    const double ratio = amount <= 10 ? .8 : amount <= 50 ? .7 : amount <= 200 ? .5 : .25;
    float samples = amount <= 10 ? .8f * amount : amount <= 50 ? (.7f * amount + 2) * .78f :
                    amount <= 200 ? (.5f * amount + 10) * .66f : (.25f * amount + 60) * .7f;
    if (samples < 2) samples = std::round(samples);
    const float unit = std::max(float(std::min(image.width, image.height)), .5f * std::max(image.width, image.height));
    auto reduced = [&](std::size_t n) { return std::max(std::size_t{1}, std::size_t(n * ratio)); };
    const Sampler small{reduced(image.width), reduced(image.height)};
    parallelPass(image, dst, [&](float, float, std::size_t offset) {
      auto color = readColor(src, offset);
      const float sum = color[0] + color[1] + color[2];
      float selected = 0;
      for (int c = 0; c < 3; ++c) {
        const float v = color[c] / 255;
        if (v > low && v <= high) selected += 255 * (v - low) / (1 - low);
      }
      const float weight = selected / std::max(sum, .00255f);
      for (int c = 0; c < 3; ++c) color[c] *= weight;
      return color;
    });
    first.resize(small.width * small.height * 4);
    second.resize(first.size());
    parallelPass(small, first, [&](float x, float y, std::size_t) {
      return texture(image, dst, {x / small.width, y / small.height});
    });
    if (erode > 0) {
      const float dx = unit / image.width * erode / 1000;
      const float dy = unit / image.height * erode / 1000;
      contract(small, first, second, dx, dy);
      contract(small, second, first, dx, dy);
    }
    streak(small, first, second, samples, amount, unit / image.height, samples > 0 ? gain : 1.f);
    parallelPass(image, dst, [&](float x, float y, std::size_t offset) {
      auto color = readColor(src, offset);
      const auto bloom = texture(small, second, {x / image.width, y / image.height});
      for (int c = 0; c < 4; ++c) color[c] += bloom[c] * (1 - color[c] / 255);
      return color;
    });
  }
};

}  // namespace qcut::transitions::ae
