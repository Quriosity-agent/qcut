#pragma once

#include "ae-layers.hpp"
#include "ae-spatial-path.hpp"
#include "ae-transform.hpp"

namespace qcut::transitions::ae {

class ArcShutter {
  std::optional<Track<2>> path_;
  AnimatedValue degrees_;
  double lag_;
  float aperture_, center_;
  unsigned samples_;

 public:
  void read(MediaArchive& archive) {
    archive.record(samples_, aperture_, center_, lag_);
    checkMedia(samples_ >= 2 && samples_ <= 64 && aperture_ >= 0 && aperture_ <= 2 &&
               std::abs(center_) <= 1 && lag_ >= 0 && lag_ <= 1);
    path_ = readSpatialPath(archive, 1);
    degrees_.read(archive, -36000, 36000, true);
  }

  void draw(const Sampler& image, Pixels input, Output result, double time) const {
    const auto from = path_->at(time - lag_).value(), to = path_->at(time).value();
    const float a = degrees_.at(time - lag_), b = degrees_.at(time);
    const float w = image.width, h = image.height;
    // Interpolate projected UVs between six shutter poses. Direct angle
    // interpolation per tap would trace a different arc at high rotation.
    struct Transform { float xx, xy, yx, yy, dx, dy; };
    std::array<Transform, 6> pose;
    for (unsigned i = 0; i < pose.size(); ++i) {
      const float t = 1 + center_ + aperture_ * i / 5;
      const float angle = radians * std::lerp(a, b, t);
      const float c = std::cos(angle), s = std::sin(angle);
      const float x = std::lerp(from[0], to[0], t) * w;
      const float y = std::lerp(from[1], to[1], t) * h;
      pose[i] = {c / w, s / w, -s / h, c / h, .5f - (c*x+s*y)/w, .5f - (c*y-s*x)/h};
    }
    std::array<Transform, 64> taps;
    for (unsigned k = 0; k < samples_; ++k) {
      const float phase = 5.f * k / (samples_ - 1);
      const int j = std::min(4, int(phase));
      auto mix = [&, j, phase](float Transform::*p) {
        return std::lerp(pose[j].*p, pose[j+1].*p, phase - j);
      };
      taps[k] = {mix(&Transform::xx), mix(&Transform::xy), mix(&Transform::yx),
                 mix(&Transform::yy), mix(&Transform::dx), mix(&Transform::dy)};
    }
    parallelPass(image, result, [&](float x, float y, std::size_t) {
      Color sum{};
      for (unsigned k = 0; k < samples_; ++k) {
        const auto& m = taps[k];
        const UV uv{mirror(m.xx*x + m.xy*y + m.dx), mirror(m.yx*x + m.yy*y + m.dy)};
        const auto pixel = texture(image, input, uv);
        for (int c = 0; c < 4; ++c) sum[c] += pixel[c];
      }
      for (auto& c : sum) c /= samples_;
      return sum;
    });
  }
};

}  // namespace qcut::transitions::ae
