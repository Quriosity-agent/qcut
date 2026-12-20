#pragma once

#include "ae-archive.hpp"
#include "ae-keyframes.hpp"
#include <numbers>

namespace qcut::transitions::ae {

struct LayerFilter {
  enum class Kind { None, Prism, Sharpen, Wipe, Circle, Exposure, Rotate, Gaussian };
  Kind kind = Kind::None;
  struct Key {
    double at, value;
  };
  std::array<Key, 16> keys{};
  std::size_t count = 0;
  float radius = 0, strength = 0, quality = .2f;
  float spin = 0, dx = 0, dy = 0, feather = 0;
  bool smooth = false;

  void parse(MediaArchive& archive, std::string& source) {
    std::string op;
    float angle = 0;
    archive.record(source, op, angle, feather, radius, strength, smooth, count);
    if (op == "sharpen-quality") {
      archive.record(quality);
      checkMedia(quality >= .1f && quality <= 1);
      op = "sharpen";
    }
    if (op != "sharpen") checkMedia(radius == 0 && strength == 0);
    if (op != "wipe" && op != "circle") checkMedia(angle == 0 && feather == 0);
    double low = 0, high = 1;
    if (op == "sharpen") {
      checkMedia(radius > 0 && radius <= 1 && strength >= 0 && strength <= 1);
      kind = Kind::Sharpen;
      if (!count) return;
    } else if (op == "wipe") {
      checkMedia(std::abs(angle) <= 360 && feather > 0 && feather <= 1);
      const float theta = angle * std::numbers::pi_v<float> / 180;
      dx = std::sin(theta);
      dy = -std::cos(theta);
      kind = Kind::Wipe;
    } else if (op == "circle") {
      checkMedia(std::abs(angle) <= 1440 && feather >= 0 && feather <= 1);
      spin = angle;
      kind = Kind::Circle;
    } else if (op == "exposure") {
      kind = Kind::Exposure;
      low = -16;
      high = 16;
    } else if (op == "gaussian") {
      kind = Kind::Gaussian;
      high = 200;
    } else if (op == "rotate-hold") {
      checkMedia(!smooth);
      kind = Kind::Rotate;
      low = -360;
      high = 360;
    } else {
      checkMedia(op == "prism");
      kind = Kind::Prism;
    }
    checkMedia(count >= 2 && count <= (kind == Kind::Rotate ? keys.size() : 8));
    for (std::size_t i = 0; i < count; ++i) {
      auto& key = keys[i];
      archive.record(key.at, key.value);
      checkMedia(key.at >= 0 && key.at <= 60 && (!i || key.at > keys[i - 1].at) &&
                 key.value >= low && key.value <= high);
    }
  }

  float sample(double time) const {
    if (count == 0) return 0;
    if (time < keys[0].at) return keys[0].value;
    for (std::size_t i = 1; i < count; ++i) {
      auto left = keys[i - 1], right = keys[i];
      if (time >= right.at) continue;
      if (kind == Kind::Rotate) return left.value;
      const double t = (time - left.at) / (right.at - left.at);
      // Rounded control points can select the other side of a bisection boundary.
      const Easing smoothCurve = kind == Kind::Circle || kind == Kind::Gaussian
          ? Easing{.33333333, 0, .66666667, 1} : Easing{1./3, 0, 2./3, 1};
      const Easing ease = smooth ? smoothCurve : Easing{.166666667, .166666667, .833333333, .833333333};
      return std::lerp(left.value, right.value, ease.sample(t));
    }
    return keys[count - 1].value;
  }

  bool compositeOnly() const {
    return kind == Kind::Prism || kind == Kind::Rotate || kind == Kind::Gaussian;
  }

  float coverage(float u, float v, float amount) const {
    const float d = (u - .5f) * dx + (v - .5f) * dy + 1 - 2 * amount;
    return smoothStep(-feather, feather, d);
  }
};

}  // namespace qcut::transitions::ae
