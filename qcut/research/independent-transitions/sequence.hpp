#pragma once

#include "ae-archive.hpp"
#include "sequence-sprites.hpp"
#include "sequence-broadcast.hpp"
#include "sequence-films.hpp"
#include "sequence-paper-drop.hpp"
#include "sequence-viewfinder.hpp"
#include "sequence-glitch-blur.hpp"
#include "sequence-flip-rush.hpp"
#include "sequence-lightning.hpp"
#include "sequence-arc-flash.hpp"
#include "sequence-tunnel.hpp"
#include "sequence-box-zoom.hpp"
#include "sequence-spotlight.hpp"
#include "sequence-pulse-white.hpp"
#include "sequence-cyan-sweep.hpp"
#include "sequence-film-hold.hpp"
#include "sequence-spring-flare.hpp"
#include "sequence-peel.hpp"
#include "sequence-camera-flash.hpp"
#include "sequence-thermal.hpp"
#include "sequence-gold-spots.hpp"
#include "sequence-magnifier.hpp"
#include "sequence-freeze-panels.hpp"
#include "sequence-hologram.hpp"
#include "sequence-gold-dust.hpp"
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
  std::optional<ae::MediaArchive::Texture> auxiliary_;

  SequenceBroadcast broadcast_;
  SequenceSprites sprites_;
  SequenceFilms films_;
  std::optional<PaperDrop> paper_;
  std::optional<Viewfinder> viewfinder_;
  std::optional<GlitchBlur> glitch_;
  std::optional<ae::FlipRush> flip_;
  std::optional<Lightning> lightning_;
  std::optional<ArcFlash> arcFlash_;
  std::optional<Tunnel> tunnel_;
  std::optional<BoxZoom> zoom_;
  std::optional<Spotlight> spotlight_;
  std::optional<PulseWhite> pulseWhite_;
  std::optional<CyanSweep> cyanSweep_;
  std::optional<FilmHold> filmHold_;
  std::optional<SpringFlare> springFlare_;
  std::optional<Peel> peel_;
  std::optional<CameraFlash> camera_;
  std::optional<Thermal> thermal_;
  std::optional<GoldSpots> spots_;
  std::optional<Magnifier> magnifier_;
  std::optional<FreezePanels> panels_;
  std::optional<Hologram> hologram_;
  std::optional<GoldDust> gold_;

  struct Crop {
    float x, y, width, height;

    Crop(const Sampler& image, const Sampler& texture, bool rotate, bool film, bool wide)
        : width(rotate ? image.height : image.width), height(rotate ? image.width : image.height) {
      x = y = std::min(texture.width / width, texture.height / height);
      if (!film && !wide) return;
      // Film uses the reciprocal viewport aspect. Wide plates retain the authored
      // 16:9 aperture even when the decoded PNG is rounded to whole pixels.
      const float aspect = wide ? 16.f / 9 : float(texture.width) / texture.height;
      const float ratio = (film ? height / width : width / height) / aspect;
      x = std::min(1.f, ratio) * texture.width / width;
      y = std::min(1.f, 1 / ratio) * texture.height / height;
    }
  };

  bool fixedLayout() const {
    return mode_ == "paper-drop" || mode_ == "viewfinder" || mode_ == "glitch-blur" ||
           mode_ == "flip-rush" || mode_ == "camera-flash" ||
           mode_ == "thermal" ||
           mode_ == "freeze-panels" || mode_ == "hologram" || mode_ == "gold-dust" || mode_ == "gold-spots" || mode_ == "magnifier";
  }

  ae::MediaArchive::Texture readPlate() {
    archive_.record(mode_, count_, offset_, split_, cut_);
    ae::checkMedia(count_ > 0 && count_ <= 300 && offset_ >= 0 && offset_ <= 1 &&
                   split_ >= 0 && split_ < count_ && cut_ >= 0 && cut_ <= 1 &&
                   (mode_ == "overlay" || mode_ == "straight" || mode_ == "alpha" ||
                    mode_ == "matte" || mode_ == "flipped" || mode_ == "screen" ||
                    mode_ == "add" || mode_ == "film" || mode_ == "flare" ||
                    fixedLayout() || mode_ == "lightning" || mode_ == "arc-flash" ||
                    mode_ == "tunnel" ||
                    mode_ == "box-zoom" ||
                    mode_ == "spotlight" ||
                    mode_ == "pulse-white" ||
                    mode_ == "cyan-sweep" ||
                    mode_ == "film-hold" ||
                    mode_ == "spring-flare" ||
                    mode_ == "peel" ||
                    mode_ == "straight-wide" || SequenceSprites::supports(mode_) ||
                    SequenceFilms::supports(mode_) || SequenceBroadcast::supports(mode_)));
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
    if (mode_ == "matte" || mode_ == "screen" || mode_ == "film") {
      auxiliary_.emplace(archive_.readTexture());
      ae::checkMedia(int(auxiliary_->frames.size()) == count_ &&
                     (mode_ == "film" || (auxiliary_->size.width == plate_.size.width &&
                                          auxiliary_->size.height == plate_.size.height)));
    }
    if (mode_ == "lightning") {
      ae::checkMedia(count_ == 69 && offset_ == 0 && split_ == 0 && cut_ == .5);
      lightning_.emplace(archive_, plate_);
    }
    if (mode_ == "arc-flash") {
      ae::checkMedia(count_ == 41 && offset_ == 0 && split_ == 0 && cut_ == .5);
      arcFlash_.emplace(archive_, plate_);
    }
    if (mode_ == "tunnel") {
      ae::checkMedia(count_ == 32 && offset_ == 0 && split_ == 0 && cut_ == .5);
      tunnel_.emplace(archive_, plate_);
    }
    if (mode_ == "box-zoom") {
      ae::checkMedia(count_ == 44 && offset_ == 0 && split_ == 0 && cut_ == .5);
      zoom_.emplace();
    }
    if (mode_ == "spotlight") {
      ae::checkMedia(count_ == 42 && offset_ == 0 && split_ == 0 && cut_ == .5);
      spotlight_.emplace(archive_, plate_);
    }
    if (mode_ == "pulse-white") {
      ae::checkMedia(count_ == 31 && offset_ == 0 && split_ == 0 && cut_ == .5);
      pulseWhite_.emplace(archive_, plate_);
    }
    if (mode_ == "cyan-sweep") {
      ae::checkMedia(count_ == 30 && offset_ == 0 && split_ == 0 && cut_ == .5);
      cyanSweep_.emplace(archive_, plate_);
    }
    if (mode_ == "film-hold") {
      ae::checkMedia(count_ == 30 && offset_ == 0 && split_ == 0 && cut_ == .5);
      filmHold_.emplace(archive_, plate_);
    }
    if (mode_ == "spring-flare") {
      ae::checkMedia(count_ == 53 && offset_ == 0 && split_ == 0 && cut_ == .5);
      springFlare_.emplace(archive_, plate_);
    }
    if (mode_ == "peel") {
      ae::checkMedia(count_ == 83 && offset_ == 0 && split_ == 0 && cut_ == .5);
      peel_.emplace(archive_);
    }
    if (fixedLayout()) {
      ae::checkMedia(count_ == 1 && offset_ == 0 && split_ == 0 && cut_ == .5);
      if (mode_ == "paper-drop") paper_.emplace(archive_);
      if (mode_ == "viewfinder") viewfinder_.emplace(archive_);
      if (mode_ == "camera-flash") camera_.emplace(archive_, plate_);
      if (mode_ == "thermal") thermal_.emplace(archive_, plate_);
      if (mode_ == "gold-spots") spots_.emplace(archive_, plate_);
      if (mode_ == "magnifier") magnifier_.emplace(archive_, plate_);
      if (mode_ == "freeze-panels") panels_.emplace(archive_);
      if (mode_ == "hologram") hologram_.emplace(plate_);
      if (mode_ == "gold-dust") gold_.emplace();
      if (mode_ == "flip-rush") flip_.emplace(image_);
      if (mode_ == "glitch-blur") glitch_.emplace(archive_);
    }
    broadcast_.load(archive_, mode_, count_);
    sprites_.load(archive_, mode_, count_);
    films_.load(archive_, mode_, plate_);
    archive_.finishIndex();
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    inputs_.prepare(a, b);
    const double p = std::round(progress * 1e6) / 1e6;
    if (camera_) return camera_->render(image_, archive_, plate_, a, b, out, p);
    if (thermal_) return thermal_->render(image_, archive_, plate_, a, b, out, p);
    if (spots_) return spots_->render(image_, archive_, plate_, a, b, out, p);
    if (magnifier_) return magnifier_->render(image_, archive_, plate_, a, b, out, p);
    if (panels_) return panels_->render(image_, archive_, plate_, a, b, out, p);
    if (hologram_) return hologram_->render(image_, archive_, plate_, a, b, out, p);
    if (gold_) return gold_->render(image_, archive_, plate_, a, b, out, p);
    if (lightning_) return lightning_->render(image_, archive_, plate_, a, b, out, p);
    if (arcFlash_) return arcFlash_->render(image_, archive_, plate_, a, b, out, p);
    if (tunnel_) return tunnel_->render(image_, archive_, plate_, a, b, out, p);
    if (zoom_) return zoom_->render(image_, archive_, plate_, a, b, out, p);
    if (spotlight_) return spotlight_->render(image_, archive_, plate_, a, b, out, p);
    if (pulseWhite_) return pulseWhite_->render(image_, archive_, plate_, a, b, out, p);
    if (cyanSweep_) return cyanSweep_->render(image_, archive_, plate_, a, b, out, p);
    if (filmHold_) return filmHold_->render(image_, archive_, plate_, a, b, out, p);
    if (springFlare_) return springFlare_->render(image_, archive_, plate_, a, b, out, p);
    if (peel_) return peel_->render(image_, archive_, plate_, a, b, out, p);
    if (flip_) return flip_->render(archive_, plate_, a, b, out, p);
    if (glitch_) return glitch_->render(image_, archive_, plate_, a, b, out, p);
    if (viewfinder_) return viewfinder_->render(image_, archive_, plate_, a, b, out, p);
    if (paper_) return paper_->render(image_, archive_, plate_, a, b, out, p);
    if (broadcast_.active()) return broadcast_.render(image_, archive_, plate_, a, b, out, p);
    if (sprites_.active()) return sprites_.render(image_, archive_, plate_, a, b, out, p);
    if (films_.active()) return films_.render(image_, archive_, plate_, a, b, out, p);
    const int index = frame(p);
    const Pixels color = archive_.fetch(plate_, index);
    const Pixels mask = auxiliary_ ? archive_.fetch(*auxiliary_, index) : Pixels{};
    const auto& size = plate_.size;
    const bool rotate = mode_ == "flare" && image_.height > image_.width;
    const bool film = mode_ == "film";
    const bool wide = mode_ == "straight-wide";
    const Crop crop(image_, size, rotate, film, wide);
    const Crop layerCrop(image_, film ? auxiliary_->size : size, false, film, false);
    const bool maskedScreen = mode_ == "screen";
    const bool screen = maskedScreen || mode_ == "flare";
    const bool add = mode_ == "add";
    const bool flipBacking = mode_ == "flipped";
    const bool straight = mode_ == "straight" || wide;
    const bool alpha = mode_ == "alpha";
    const auto background = (mode_ == "flare" ? p >= cut_ : p > cut_) ? b : a;
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t i) {
      const float tx = sequencePixel(rotate ? y : x, crop.width, size.width, crop.x);
      const float ty = sequencePixel(rotate ? image_.width - x : y, crop.height, size.height, crop.y);
      auto fg = size.sampleXY(color, tx, ty);
      auto rgb = readColor(background, i);
      // The backing texture flips only under coverage. Its first nonzero Q4 step starts at 1/32.
      if (flipBacking && fg[3] >= 1.f / 32) {
        const auto row = image_.height - 1 - std::size_t(y);
        rgb = readColor(background, (row * image_.width + std::size_t(x)) * 4);
      }
      if (screen || add || film) {
        if (maskedScreen) {
          const float t = size.sampleXY(mask, tx, ty)[3] / 255;
          rgb = mixColor(readColor(a, i), readColor(b, i), t);
        }
        if (film) {
          for (unsigned k = 0; k < 4; ++k) rgb[k] = fg[k] + rgb[k] * (1 - fg[3] / 255);
          const auto& layer = auxiliary_->size;
          fg = layer.sampleXY(mask, sequencePixel(x, layerCrop.width, layer.width, layerCrop.x),
                              sequencePixel(y, layerCrop.height, layer.height, layerCrop.y));
        }
        for (unsigned k = 0; k < 3; ++k) {
          const float space = ((film ? rgb[3] : 255) - rgb[k]) / 255;
          rgb[k] += add ? std::min(fg[k], space * fg[3]) : space * fg[k];
        }
        if (film) rgb = mixColor(readColor(background, i), rgb, rgb[3] / 255);
      } else if (alpha) {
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
