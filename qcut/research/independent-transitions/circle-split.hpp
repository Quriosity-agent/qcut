#pragma once

#include "ae-inputs.hpp"
#include "circle-matte.hpp"
#include "circle-split-animation.hpp"

namespace qcut::transitions {

struct CircleLayer {
  bool inputB;
  bool masked;
  float offset;
};

struct CircleStack {
  std::array<CircleLayer, 4> layers{};
  std::size_t count = 0;

  CircleStack(const CircleSplitParameters& p, bool opaque) {
    if (!p.incoming || !opaque) layers[count++] = {false, false, p.offset};
    if (p.incoming) layers[count++] = {true, false, p.offsetB};
    if (p.outgoing) layers[count++] = {false, true, 0};
    if (p.incoming && p.overlay) layers[count++] = {true, true, 0};
  }
};

#ifdef QCUT_METAL_CIRCLE
bool renderCircleMetal(const Sampler& image, Pixels a, Pixels b, Output out,
                       Pixels matte, const CircleSplitParameters& p, const CircleStack& stack);
#endif

class CircleSplit {
  Sampler image_;
  CircleSplitAnimation animation_;
  AEInputs inputs_;
  std::vector<std::uint8_t> matte_, scratch_;
  static constexpr float radians = 0.01745329252f;

  Color sample(Pixels image, float u, float v) const {
    const auto align = [](float coord, float extent) {
      return std::nearbyint(coord * extent * 256) / (extent * 256);
    };
    return image_.sample(image, align(u, image_.width), align(v, image_.height));
  }

  static Color quantize(Color color) {
    for (auto& v : color) v = std::nearbyint(std::clamp(v, 0.f, 255.f));
    return color;
  }

  static Color blend(Color back, Color front) {
    const float opacity = front[3] / 255;
    const float alpha = front[3] + (1 - opacity) * back[3];
    for (unsigned c = 0; c < 3; ++c) {
      const float a = back[c] / (back[3] + 0.0255f);
      const float b = front[c] / (front[3] + 0.0255f);
      back[c] = std::min(1.f, a + opacity * (b - a)) * alpha;
    }
    back[3] = alpha;
    return back;
  }

  void horizontal(Pixels source, int radius) {
    const int width = static_cast<int>(image_.width);
    const float spacing = std::min(image_.width, image_.height) / 1008.f;
    struct Tap {
      int left, fraction;
      float weight;
    };
    std::vector<Tap> taps;
    float total = 0;
    for (int i = -radius; i <= radius; ++i) {
      const float x = i * spacing;
      const int left = int(std::floor(x));
      const float t = i * 3.75f / std::max(radius, 1);
      const float weight = std::exp(-0.5f * t * t);
      taps.push_back({left, int(std::nearbyint((x - left) * 256)), weight});
      total += weight;
    }
    // Decode after bilinear sampling. The texture unit uses 8 fractional bits.
    static const auto gamma = [] {
      std::vector<float> lut(255 * 256 + 1);
      for (std::size_t i = 0; i < lut.size(); ++i) lut[i] = std::pow(i / 65280.f, 2.2f);
      return lut;
    }();
    for (std::size_t row = 0; row < source.size(); row += 4 * width) {
      for (int x = 0; x < width; ++x) {
        Color sum{};
        for (const auto tap : taps) {
          const auto left = row + 4 * std::clamp(x + tap.left, 0, width - 1);
          const auto right = row + 4 * std::clamp(x + tap.left + 1, 0, width - 1);
          for (unsigned c = 0; c < 4; ++c) {
            const int lo = source[left + c], hi = source[right + c];
            sum[c] += gamma[lo * 256 + (hi - lo) * tap.fraction] * tap.weight;
          }
        }
        for (auto& v : sum) v = 255 * std::pow(v / total, 1 / 2.2f);
        for (unsigned c = 0; c < 3; ++c) sum[c] = std::min(sum[c], sum[3]);
        storeColor(scratch_, row + 4 * x, sum);
      }
    }
  }

  void angular(Pixels source, float amount) {
    const float w = image_.width, h = image_.height;
    const float density = amount * 7.9f * 1.56f * w / 720;
    const float sweep = amount * 1.7775f * radians;
    for (std::size_t y = 0; y < image_.height; ++y) {
      for (std::size_t x = 0; x < image_.width; ++x) {
        const float dx = x + 0.5f - w / 2, dy = y + 0.5f - h / 2;
        const float radius = std::hypot(dx / w, dy / h);
        const int steps = 1 + int(std::ceil(density * radius));
        const int count = std::min(steps, 1000);
        Color sum{};
        for (int i = 0; i < count; ++i) {
          const float angle = sweep * (0.5f - float(i) / steps);
          const float c = std::cos(angle), s = std::sin(angle);
          const auto tap = sample(source, 0.5f + (c * dx - s * dy) / w,
                                   0.5f + (s * dx + c * dy) / h);
          for (unsigned k = 0; k < 4; ++k) sum[k] += tap[k];
        }
        for (float& v : sum) v /= count;
        storeColor(scratch_, 4 * (y * image_.width + x), sum);
      }
    }
  }

  void draw(Output out, CircleLayer layer, float degrees, bool first) const {
    const float w = image_.width, h = image_.height;
    const float s = std::sin(degrees * radians), c = std::cos(degrees * radians);
    for (std::size_t y = 0; y < image_.height; ++y) {
      for (std::size_t x = 0; x < image_.width; ++x) {
        const auto i = y * image_.width + x;
        const float px = x + 0.5f, py = y + 0.5f;
        Color color{};
        if (layer.masked) {
          if (!matte_[i]) continue;
          const float dx = px - w / 2, dy = py - h / 2;
          const float u = 0.5f + (dx * c + dy * s) / w;
          const float v = 0.5f + (dy * c - dx * s) / h;
          if (u < 0 || u > 1 || v < 0 || v > 1) continue;
          color = quantize(sample(scratch_, u, v));
          for (float& value : color) value *= matte_[i] / 255.f;
        } else {
          const float u = std::abs(px / w - layer.offset);
          color = sample(scratch_, std::min(u, 2 - u), py / h);
        }
        if (!first) color = blend(readColor(out, 4 * i), quantize(color));
        storeColor(out, 4 * i, color);
      }
    }
  }

 public:
  CircleSplit(std::size_t width, std::size_t height)
      : image_(width, height), matte_(CircleMatte::rasterize(image_)) {}

  void render(Pixels a, Pixels b, Output out, double progress) {
    image_.validate(a, b, out, progress);
    if (progress == 0 || progress == 1) {
      const auto source = progress == 0 ? a : b;
      std::copy(source.begin(), source.end(), out.begin());
      return;
    }
    const auto p = animation_.sample(progress);
    const bool opaque = inputs_.prepare(a, b);
    if (opaque && !p.overlay) {
      std::copy(b.begin(), b.end(), out.begin());
      return;
    }
    const CircleStack stack(p, opaque);
#ifdef QCUT_METAL_CIRCLE
    if (renderCircleMetal(image_, a, b, out, matte_, p, stack)) return;
#endif
    scratch_.resize(out.size());
    for (std::size_t i = 0; i < stack.count; ++i) {
      const auto layer = stack.layers[i];
      const auto source = layer.inputB ? b : a;
      if (layer.masked) angular(source, p.radial);
      else horizontal(source, int(p.gaussian));
      draw(out, layer, p.spin, i == 0);
    }
  }
};

}  // namespace qcut::transitions
