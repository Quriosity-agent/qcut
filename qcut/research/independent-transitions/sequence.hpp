#pragma once

#include "ae-archive.hpp"
#include <optional>

namespace qcut::transitions {

class Sequence {
  Sampler image_;
  ae::MediaArchive archive_;
  AEInputs inputs_;
  std::string mode_;
  int count_, offset_, split_, previous_ = 0;
  double cut_;
  ae::MediaArchive::Texture plate_;
  std::optional<ae::MediaArchive::Texture> matte_;

  ae::MediaArchive::Texture readPlate() {
    archive_.record(mode_, count_, offset_, split_, cut_);
    ae::checkMedia(count_ > 0 && count_ <= 300 && offset_ >= 0 && offset_ <= 1 &&
                   split_ >= 0 && split_ < count_ && cut_ >= 0 && cut_ <= 1 &&
                   (mode_ == "overlay" || mode_ == "straight" || mode_ == "alpha" ||
                    mode_ == "matte" || mode_ == "flipped"));
    return archive_.readTexture();
  }

  int frame(double p) {
    // Split sequences branch on the last selected frame, including on a seek.
    double at = p * count_;
    if (split_ > 0) {
      at = previous_ == 0 ? p * 2 * split_
                          : split_ + std::floor((p - .5) * 2 * (count_ - split_));
    }
    previous_ = std::clamp(int(at) + offset_, 0, count_ - 1);
    return previous_;
  }

 public:
  Sequence(std::size_t width, std::size_t height, std::string_view id)
      : image_(width, height), archive_(id), plate_(readPlate()) {
    ae::checkMedia(int(plate_.frames.size()) == count_);
    if (mode_ == "matte") {
      matte_.emplace(archive_.readTexture());
      ae::checkMedia(int(matte_->frames.size()) == count_ &&
                     matte_->size.width == plate_.size.width && matte_->size.height == plate_.size.height);
    }
    archive_.finishIndex();
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double p = std::round(progress * 1e6) / 1e6;
    const int index = frame(p);
    const Pixels color = archive_.fetch(plate_, index);
    const Pixels mask = matte_ ? archive_.fetch(*matte_, index) : Pixels{};
    const auto& size = plate_.size;
    const float scale = std::min(float(size.width) / image_.width, float(size.height) / image_.height);
    const bool flipBacking = mode_ == "flipped";
    const bool straight = mode_ == "straight";
    const bool alpha = mode_ == "alpha";
    const auto background = p > cut_ ? b : a;
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t i) {
      const auto snap = [scale](float pixel, float extent, float length) {
        return std::nearbyint(((pixel - extent / 2) * scale + length / 2) * 256) / 256;
      };
      const float tx = snap(x, image_.width, size.width);
      const float ty = snap(y, image_.height, size.height);
      auto fg = size.sampleXY(color, tx, ty);
      auto rgb = readColor(background, i);
      // The backing texture flips only under coverage. Its first nonzero Q4 step starts at 1/32.
      if (flipBacking && fg[3] >= 1.f / 32) {
        const auto row = image_.height - 1 - std::size_t(y);
        rgb = readColor(background, (row * image_.width + std::size_t(x)) * 4);
      }
      if (alpha) {
        rgb = mixColor(readColor(a, i), readColor(b, i), fg[3] / 255);
      } else {
        if (!mask.empty()) {
          const float weight = size.sampleXY(mask, tx, ty)[0] / 255;
          rgb = mixColor(readColor(b, i), readColor(a, i), weight);
        }
        const float opacity = fg[3] / 255;
        for (unsigned k = 0; k < 3; ++k) {
          float value = fg[k];
          if (straight) value *= opacity;
          else if (mask.empty()) value = std::min(value, fg[3]);
          rgb[k] = rgb[k] * (1 - opacity) + value;
        }
      }
      rgb[3] = 255;
      return rgb;
    });
  }
};

}  // namespace qcut::transitions
