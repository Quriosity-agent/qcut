#pragma once

#include "ae-animated-value.hpp"
#include "ae-turbulence.hpp"

namespace qcut::transitions::ae {

// A horizontal displacement uses one gradient-noise sample per row of the
// reduced-resolution field. Accumulate fractional octaves before quantization.
class RowTurbulence {
  AnimatedValue amount_, evolution_;
  float pitch_, quality_, octaves_;

  static float noise(float px, float py, float time) {
    const float left = std::floor(px), top = std::floor(py);
    const float u = px - left, v = py - top;
    const auto tap = [&](float i, float j) {
      const auto g = Turbulence::gradient(left+i, top+j, 3.11f, time);
      return g[0]*(u-i) + g[1]*(v-j);
    };
    const float blend = smoothStep(0, 1, u);
    return std::lerp(std::lerp(tap(0,0), tap(1,0), blend),
                     std::lerp(tap(0,1), tap(1,1), blend), smoothStep(0, 1, v));
  }

  std::array<float, 2> encode(float x, float y, float time) const {
    float sum = 0, total = 0, weight = 1;
    for (int octave = 0; octave < octaves_; ++octave) {
      const float gain = std::min(1.f, octaves_-octave) * weight;
      sum += noise(x, y, time) * gain;
      total += gain;
      weight *= .6f;
      x *= 100.f / 56;
      y *= 100.f / 56;
    }
    const float value = std::clamp(.5f + .5f*sum/total, 0.f, 1.f) * 255;
    return {std::floor(value), std::nearbyint(Turbulence::fraction(value) * 255)};
  }

 public:
  void read(MediaArchive& archive) {
    archive.record(pitch_, quality_, octaves_);
    checkMedia(pitch_ >= .01f && pitch_ <= 8 && quality_ >= .25f && quality_ <= 1 &&
               octaves_ >= 1 && octaves_ <= 10);
    amount_.read(archive, 0, 1);
    evolution_.read(archive, -36000, 36000);
  }

  void draw(const Sampler& image, Pixels src, Output out, double time) const {
    const int w = std::max(1, int(image.width * quality_));
    const int h = std::max(1, int(image.height * quality_));
    const float pitch = 7.2f / std::min(w,h), t = std::abs(evolution_.at(time)) / 90;
    std::vector<std::array<float, 2>> field(h);
    for (int j = 0; j < h; ++j) {
      const float y = ((1 - (j+.5f)/h) / pitch_ - 10) * h*pitch;
      field[j] = encode(.5f*w*pitch, y, t);
    }
    const float scale = amount_.at(time) * 3 * std::min(1.f,pitch_) * std::min(image.width, image.height);
    std::vector<float> shifts(image.height);
    for (std::size_t j = 0; j < image.height; ++j) {
      const float pos = std::clamp(std::nearbyint((j+.5f)*h/image.height*256)/256 - .5f, 0.f, h-1.f);
      const int lo = int(pos), hi = std::min(h-1, lo+1);
      const auto decode = [&](int c) {
        return std::floor(std::lerp(field[lo][c], field[hi][c], pos-lo)*16 + .5f)/16;
      };
      shifts[j] = ((decode(0)+decode(1)/255)/255 - .5f) * scale;
    }
    parallelPass(image, out, [&](float x, float y, std::size_t) {
      const float u = x / image.width;
      const float factor = smoothStep(0, .1f, std::min(u, 1-u));
      return texture(image, src, {(x + shifts[std::size_t(y)] * factor) / image.width, y / image.height});
    });
  }
};

}  // namespace qcut::transitions::ae
