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
#include "sequence-convergence.hpp"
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
  std::optional<Convergence> convergence_;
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

  int authoredFrames() const {
    if (mode_ == "lightning") return 69;
    if (mode_ == "arc-flash") return 41;
    if (mode_ == "tunnel") return 32;
    if (mode_ == "box-zoom") return 44;
    if (mode_ == "spotlight") return 42;
    if (mode_ == "pulse-white") return 31;
    if (mode_ == "cyan-sweep") return 30;
    if (mode_ == "film-hold") return 30;
    if (mode_ == "spring-flare") return 53;
    if (mode_ == "convergence") return 60;
    if (mode_ == "peel") return 83;
    if (mode_ == "paper-drop" || mode_ == "viewfinder" || mode_ == "glitch-blur" ||
        mode_ == "flip-rush" || mode_ == "camera-flash" || mode_ == "thermal" ||
        mode_ == "freeze-panels" || mode_ == "hologram" || mode_ == "gold-dust" ||
        mode_ == "gold-spots" || mode_ == "magnifier")
      return 1;
    return 0;
  }

  ae::MediaArchive::Texture readPlate() {
    archive_.record(mode_, count_, offset_, split_, cut_);
    if (const int frames = authoredFrames()) {
      ae::checkMedia(count_ == frames && offset_ == 0 && split_ == 0 && cut_ == .5);
      return archive_.readTexture();
    }
    ae::checkMedia(count_ > 0 && count_ <= 300 && offset_ >= 0 && offset_ <= 1 && split_ >= 0 &&
                   split_ < count_ && cut_ >= 0 && cut_ <= 1 &&
                   (mode_ == "overlay" || mode_ == "straight" || mode_ == "alpha" || mode_ == "matte" ||
                    mode_ == "flipped" || mode_ == "screen" || mode_ == "add" || mode_ == "film" ||
                    mode_ == "flare" || mode_ == "straight-wide" || SequenceSprites::supports(mode_) ||
                    SequenceFilms::supports(mode_) || SequenceBroadcast::supports(mode_)));
    return archive_.readTexture();
  }

  int frame(double p) {
    // Split sequences branch on the last selected frame, including on a seek.
    double at = p * count_;
    if (split_ > 0) {
      at = previous_ == 0 ? p * 2 * split_ : split_ + std::floor((p - .5) * 2 * (count_ - split_));
    }
    previous_ = std::clamp(int(at) + offset_, 0, count_ - 1);
    return previous_;
  }

 public:
  Sequence(std::size_t width, std::size_t height, std::string_view id, double step = 0)
      : image_(width, height), archive_(id), plate_(readPlate()) {
    ae::checkMedia(int(plate_.frames.size()) == count_);
    if (mode_ == "matte" || mode_ == "screen" || mode_ == "film") {
      auxiliary_.emplace(archive_.readTexture());
      ae::checkMedia(int(auxiliary_->frames.size()) == count_ &&
                     (mode_ == "film" || (auxiliary_->size.width == plate_.size.width &&
                                          auxiliary_->size.height == plate_.size.height)));
    }
    if (mode_ == "lightning") lightning_.emplace(archive_, plate_);
    if (mode_ == "arc-flash") arcFlash_.emplace(archive_, plate_);
    if (mode_ == "tunnel") tunnel_.emplace(archive_, plate_);
    if (mode_ == "box-zoom") zoom_.emplace(archive_, step);
    if (mode_ == "spotlight") spotlight_.emplace(archive_, plate_);
    if (mode_ == "pulse-white") pulseWhite_.emplace(archive_, plate_);
    if (mode_ == "cyan-sweep") cyanSweep_.emplace(archive_, plate_);
    if (mode_ == "film-hold") filmHold_.emplace(archive_, plate_);
    if (mode_ == "spring-flare") springFlare_.emplace(archive_, plate_);
    if (mode_ == "convergence") convergence_.emplace(archive_, plate_, step);
    if (mode_ == "peel") peel_.emplace(archive_);
    if (count_ == 1) {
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
    if (convergence_) return convergence_->render(image_, archive_, plate_, a, b, out, progress);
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
    const bool matte = mode_ == "matte";
    const auto background = (mode_ == "flare" ? p >= cut_ : p > cut_) ? b : a;
    ae::parallelPass(image_, out, [&](float x, float y, std::size_t i) {
      const float tx = sequence::platePixel(rotate ? y : x, crop.width, size.width, crop.x);
      const float ty = sequence::platePixel(rotate ? image_.width - x : y, crop.height, size.height, crop.y);
      const auto fg = size.sampleXY(color, tx, ty);
      const float opacity = sequence::filtered(fg[3]);
      const float inverse = opacity > 0 ? 1 / opacity : 0;
      auto back = readColor(background, i);
      if (flipBacking && opacity > 0) {
        const auto row = image_.height - 1 - std::size_t(y);
        back = readColor(background, (row * image_.width + std::size_t(x)) * 4);
      }
      float weight = opacity;
      if (maskedScreen || matte) {
        const auto coverage = size.sampleXY(mask, tx, ty);
        weight = sequence::filtered(coverage[maskedScreen ? 3 : 0]);
      }
      Color light{};
      if (film) {
        const auto& layer = auxiliary_->size;
        light = layer.sampleXY(mask, sequence::platePixel(x, layerCrop.width, layer.width, layerCrop.x),
                               sequence::platePixel(y, layerCrop.height, layer.height, layerCrop.y));
      }
      Color result{0, 0, 0, 255};
      for (unsigned k = 0; k < 3; ++k) {
        const float source = sequence::filtered(fg[k]);
        float value = back[k] / 255.f;
        if (alpha || maskedScreen) {
          value = sequence::mix(a[i + k] / 255.f, b[i + k] / 255.f, weight);
        }
        if (matte) {
          value = sequence::mix(b[i + k] / 255.f, a[i + k] / 255.f, weight);
          value = std::fma(value, 1 - opacity, source);
        } else if (film) {
          const float base = std::fma(value, 1 - opacity, source);
          const float coverage = std::fma(back[3] / 255.f, 1 - opacity, opacity);
          const float combined = coverage - (coverage - base) * (1 - sequence::filtered(light[k]));
          value = sequence::mix(value, combined, coverage);
        } else if (screen) {
          value = 1 - (1 - value) * (1 - source);
        } else if (straight) {
          // Straight-alpha plates pass through an RGBA8 target before blending.
          value = sequence::mix(value, sequence::toByte(source) / 255.f,
                                sequence::toByte(opacity) / 255.f);
        } else if (!alpha) {
          const float straightColor = source * inverse;
          const float top = std::min(1.f, (add ? value : 0.f) + straightColor);
          value = std::fma(top, opacity, value * (1 - opacity));
        }
        result[k] = sequence::toByte(value);
      }
      return result;
    });
  }
};

}  // namespace qcut::transitions
