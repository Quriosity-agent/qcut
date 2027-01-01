#pragma once

#include "ae-blur.hpp"
#include "ae-card-projection.hpp"
#include "ae-shutter-projection.hpp"
#include "ae-spatial-path.hpp"

namespace qcut::transitions::ae {

class ShutterCard {
  struct Plane {
    CardProjection projection;
    panel::Vector center;
    float cx, cy, sx, sy, scale;

    UV at(float x, float y) const {
      float a, b;
      if (!projection.intersect(x, y, x - cx, y - cy, a, b)) return {-10000, -10000};
      return {.5f + a * sx, .5f + b * sy};
    }
  };

  std::optional<Track<2>> path_;
  AnimatedValue scale_, pitch_, yaw_, roll_, intensity_, quality_, radius_;
  float dither_, fps_;
  double fov_;
  int samples_;

  static Pixels rounded(const Sampler& size, Pixels src, std::vector<std::uint8_t>& crop,
                        float radius) {
    if (radius <= 0) return src;
    crop.assign(src.begin(), src.end());
    const int w = size.width, h = size.height;
    const int rows = std::min((h + 1) / 2, int(std::ceil(radius)));
    const int cols = std::min((w + 1) / 2, int(std::ceil(radius)));
    for (int j = 0; j < rows; ++j) {
      for (int i = 0; i < cols; ++i) {
        const float dx = radius - (i + .5f), dy = radius - (j + .5f);
        if (dx * dx + dy * dy <= radius * radius) continue;
        for (int y : {j, h - 1 - j}) {
          for (int x : {i, w - 1 - i}) storeColor(crop, 4 * (y * size.width + x), {});
        }
      }
    }
    return crop;
  }

  // Six poses extrapolate the last frame's motion independently of playback direction.
  std::array<Plane, 6> poses(const Sampler& low, double time, double gain, float distance) const {
    const float w = low.width, h = low.height;
    const double previous = time - 1. / fps_;
    const auto p0 = path_->at(previous).value(), p1 = path_->at(time).value();
    const double aspect = double(low.width) / low.height;
    const auto pose = [&](int j) {
      const double offset = gain * (j / 5.);
      const auto blend = [=](float before, float now) {
        // Two independently scaled float vectors are added. FMA can move a
        // shutter tap across the outermost pixel of the card.
        const volatile float past = before * float(-offset);
        const volatile float present = now * float(1 + offset);
        return past + present;
      };
      const auto extrapolate = [&](const AnimatedValue& value) {
        return blend(value.at(previous), value.at(time));
      };
      const auto axes = panel::Rotation3D::euler(extrapolate(pitch_), -extrapolate(yaw_),
                                                  -extrapolate(roll_));
      const float scale = std::max(1e-5f, extrapolate(scale_));
      const panel::Vector position{float((blend(p0[0], p1[0]) - .5) * 2 * aspect),
                                   2 * blend(p0[1], p1[1]) - 1, -distance};
      // Even the fixed pivot passes through the float shutter weights.
      const float pivot = 1 - 2 * blend(.5f, .5f);
      const auto center = (axes.x * scale) * (pivot * float(aspect)) +
                          (axes.y * scale) * pivot + position;
      return Plane{CardProjection(axes, -.5f * h * center.z), center,
                   center.x * h * .5f, -center.y * h * .5f,
                   1 / (scale * w), 1 / (scale * h), scale};
    };
    return {pose(0), pose(1), pose(2), pose(3), pose(4), pose(5)};
  }

 public:
  void read(MediaArchive& archive) {
    archive.record(dither_, fps_, fov_, samples_);
    checkMedia(dither_ >= 0 && dither_ <= 1 && fps_ >= 1 && fps_ <= 240 &&
               fov_ >= 1 && fov_ <= 160 && samples_ >= 2 && samples_ <= 64);
    path_ = readSpatialPath(archive, 1);
    scale_.read(archive, .001, 32);
    for (auto* angle : {&pitch_, &yaw_, &roll_}) angle->read(archive, -36000, 36000, true);
    intensity_.read(archive, -8, 8);
    quality_.read(archive, .05, 1);
    radius_.read(archive, 0, 1);
  }

  void draw(const Sampler& image, Pixels src, Output dst, double time,
            std::vector<std::uint8_t>& crop, std::vector<std::uint8_t>& scratch) const {
    const float q = quality_.at(time);
    const double gain = intensity_.value(time);
    // Projection uses the aspect ratio after truncating both render target dimensions.
    const Sampler low(std::max(1, int(q * image.width)), std::max(1, int(q * image.height)));
    const double aspect = double(low.width) / low.height;
    const double distance = aspect / std::tan(fov_ * std::numbers::pi / 360);
    const auto planes = poses(low, time, gain, float(distance));
    const int count = std::abs(gain) < .001f ? 1 : samples_;
    src = rounded(image, src, crop, image.width * radius_.at(time));
    scratch.resize(low.width * low.height * 4);
    const auto expand = [&] {
      parallelPass(image, dst, [&](float x, float y, std::size_t) {
        return samplePlate(low, scratch, {x / image.width, y / image.height});
      });
    };
#ifdef QCUT_METAL_AE_MOTION
    ShutterProjection shutter;
    shutter.taps = count;
    shutter.dither = dither_;
    shutter.twoSided = 1;
    const float fovy = std::atan(1 / distance) * 360 / std::numbers::pi;
    const float angle = fovy / 360 * std::numbers::pi_v<float>;
    shutter.projection = inversePanelProjection(std::cos(angle) / std::sin(angle), float(aspect));
    for (std::size_t i = 0; i < planes.size(); ++i) {
      const auto& pose = planes[i];
      auto& frame = shutter.frames[i];
      pose.projection.cameraAxes(pose.scale, pose.scale, frame.right, frame.up);
      for (float& component : frame.right) component *= float(aspect);
      frame.center = {pose.center.x, pose.center.y, pose.center.z, 1};
    }
    if (shutter.metal(image, src, low, scratch)) return expand();
#endif
    parallelPass(low, scratch, [&](float x, float y, std::size_t) {
      const float u = x / low.width, v = y / low.height;
      const float dx = x - .5f * low.width, dy = y - .5f * low.height;
      if (count == 1) {
        const auto uv = planes[0].at(dx, dy);
        return uv.inside() ? texture(image, src, uv) : Color{};
      }
      std::array<UV, 6> point;
      for (int i = 0; i < 6; ++i) point[i] = planes[i].at(dx, dy);
      Color sum{};
      for (int i = 0; i < count; ++i) {
        const float noise = jitter(i + u, i * (1 - v));
        const float t = 5 * (float(i) / (count - 1) + noise * dither_ / count);
        const int k = std::clamp(int(t), 0, 4);
        const auto blend = [&](float l, float r) { return l + (r - l) * (t - k); };
        const UV uv{blend(point[k].u, point[k + 1].u), blend(point[k].v, point[k + 1].v)};
        if (uv.inside()) accumulate(sum, texture(image, src, uv));
      }
      for (auto& val : sum) val /= count;
      return sum;
    });
    expand();
  }
};

}  // namespace qcut::transitions::ae
