#pragma once

#include "ae-archive.hpp"
#include "sequence-optics.hpp"
#include "sequence-pipeline.hpp"
#include "sequence-switcher.hpp"
#include "sequence-star.hpp"
#include "sequence-strobe.hpp"
#include "sequence-wave.hpp"
#include "sequence-reel.hpp"
#include "sequence-projector.hpp"
#include "sequence-retro.hpp"
#include "sequence-mist.hpp"
#include "sequence-bokeh.hpp"
#include "sequence-paper.hpp"

namespace qcut::transitions {

class SequenceSprites {
  using Texture = ae::MediaArchive::Texture;
  enum class Mode {
    None, Snow, Sweep, MatteOver, MatteAdd, Compare, Entry, Iris, Blink, Flow, Doodle, Pull, Switcher, Star, Heart, Strobe, Glitch, Projector, Panorama, Retro, Mist, Reel, Bokeh, Paper
  };
  Mode mode_ = Mode::None;
  std::vector<Texture> extra_;
  SequenceOptics optics_;
  SequencePipeline pipeline_;
  SequenceSwitcher switcher_;
  SequenceStar star_;
  SequenceProjector projector_;
  SequenceRetro retro_;
  SequenceMist mist_;
  SequencePaper paper_;
  SequenceBokeh bokeh_;
  SequenceStrobe strobe_;
  SequenceWave glitch_;

  struct Layer {
    const Sampler& size;
    Pixels pixels;
    float sx, sy;
    const Sampler& image;

    Color operator()(float x, float y) const {
      return size.sampleXY(pixels, sequencePixel(x, image.width, size.width, sx),
                           sequencePixel(y, image.height, size.height, sy));
    }
  };

  static Color sweep(Color left, Color right, float mask, Color gain, Color light) {
    // RGBA8 filtering rounds to 1/16 of a byte with ties upward before normalization.
    const auto sample = [](float v) { return std::floor(v * 16 + .5f) / (16 * 255); };
    const float amount = sample(mask);
    Color result{0, 0, 0, 255};
    for (unsigned k = 0; k < 3; ++k) {
      const float a = left[k] / 255.f, b = right[k] / 255.f;
      const float base = std::fma(b, amount, std::fma(-a, amount, a));
      const float value = std::fma(base, sample(gain[k]), sample(light[k]));
      // A float multiply can turn a value just below a half-byte into a tie.
      result[k] = std::nearbyint(255.0 * value);
    }
    return result;
  }

  struct Aperture {
    float scale, shift;
    bool narrow;
  };

  static Aperture aperture(const Sampler& image) {
    const float aspect = image.width / (image.height + .001f);
    if (aspect > 14.f / 9) return {16.f / 9 * 1.03f, 2.f / 9 - .0145f, false};
    if (aspect > 7.f / 6) return {1.6f, .125f / 1.2f, false};
    if (aspect > 7.f / 8) return {1.2f, 0, true};
    return {1, (float(image.width) / image.height - 1) / 2, true};
  }

  void entry(const Sampler& image, ae::MediaArchive& archive, Texture& plate,
             Pixels a, Pixels b, Output out, double progress) {
    const auto [scale, shift, narrow] = aperture(image);
    // A 56-frame timeline drives two independent 30 Hz sequences. The inactive
    // line and outline hold opposite ends of their respective strips.
    const double time = progress * 56;
    const int first = time < 34 ? int(time * 30 / 34) : 0;
    const int second = std::clamp(int((time - 34) * 30 / 22), 0, 21);
    const auto fetch = [&](Texture& tex, int frame) {
      const auto pixels = archive.fetch(tex, frame);
      const float ratio = float(tex.size.width) / image.height / scale;
      return Layer{tex.size, pixels, ratio, ratio, image};
    };
    const auto line = fetch(narrow ? extra_[0] : plate, first);
    const auto outline = fetch(extra_[narrow ? 3 : 1], time < 34 ? 21 : second);
    const auto matte = fetch(extra_[narrow ? 4 : 2], second);
    const float offset = (float(image.width) - image.height) / 2 - shift * image.height * scale;
    const auto screen = [](Color bg, Color src) {
      for (unsigned k = 0; k < 3; ++k) {
        bg[k] += (bg[3] - bg[k]) * src[k] * src[3] / (255 * 255);
      }
      return bg;
    };
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      x += offset;
      auto color = screen(readColor(a, i), line(x, y));
      color = mixColor(color, readColor(b, i), matte(x, y)[0] / 255);
      color = screen(color, outline(x, y));
      const float alpha = color[3] / 255;
      for (auto& channel : color) channel *= alpha;
      return color;
    });
  }

  struct Layout {
    Mode mode;
    int frames;
    std::array<int, 12> extra;
  };

  static Layout layout(std::string_view name) {
    if (name == "paper-ball") return {Mode::Paper, 10, {10, 10, 10}};
    if (name == "flash-bokeh") return {Mode::Bokeh, 36, {}};
    if (name == "reel-roll") return {Mode::Reel, 45, {1, 1, 1, 1, 1, 1}};
    if (name == "retro-frame") return {Mode::Retro, 16, {21, 11, 24, 3, 3, 3, 3, 3, 3, 1, 1, 1}};
    if (name == "snow-mist") return {Mode::Mist, 52, {52, 52}};
    if (name == "projector") return {Mode::Projector, 26, {}};
    if (name == "projector-ii") return {Mode::Panorama, 40, {30}};
    if (name == "heart-blur") return {Mode::Heart, 44, {1}};
    if (name == "star-blur") return {Mode::Star, 79, {}};
    if (name == "white-strobe") return {Mode::Strobe, 8, {}};
    if (name == "wave-glitch") return {Mode::Glitch, 14, {}};
    if (name == "app-switch") return {Mode::Switcher, 1, {1, 1, 1, 1, 1, 1, 1, 1}};
    if (name == "flow-light") return {Mode::Flow, 38, {38}};
    if (name == "doodle-zoom") return {Mode::Doodle, 51, {50, 51, 50}};
    if (name == "paper-pull") return {Mode::Pull, 6, {6, 6}};
    if (name == "iris") return {Mode::Iris, 48, {}};
    if (name == "blink") return {Mode::Blink, 120, {}};
    if (name == "snow") return {Mode::Snow, 33, {}};
    if (name == "sweep") return {Mode::Sweep, 29, {29, 29}};
    if (name == "matte-over") return {Mode::MatteOver, 43, {44}};
    if (name == "matte-add") return {Mode::MatteAdd, 44, {44}};
    if (name == "compare") return {Mode::Compare, 70, {70}};
    if (name == "entry") return {Mode::Entry, 34, {34, 22, 22, 22, 22}};
    return {Mode::None, 0, {}};
  }

 public:
  static bool supports(std::string_view name) { return layout(name).mode != Mode::None; }

  bool active() const { return mode_ != Mode::None; }

  void load(ae::MediaArchive& archive, std::string_view mode, int count) {
    const auto spec = layout(mode);
    mode_ = spec.mode;
    if (!active()) return;
    ae::checkMedia(spec.frames == count);
    for (const int frames : spec.extra) {
      if (!frames) break;
      auto& layer = extra_.emplace_back(archive.readTexture());
      ae::checkMedia(int(layer.frames.size()) == frames);
      if (mode_ == Mode::Retro && frames == 1)
        ae::checkMedia(layer.size.width == 512 && layer.size.height == 512);
    }
  }

  void render(const Sampler& image, ae::MediaArchive& archive, Texture& plate,
              Pixels a, Pixels b, Output out, double progress) {
    if (mode_ == Mode::Paper)
      return paper_.render(image, archive, plate, extra_, a, b, out, progress);
    if (mode_ == Mode::Bokeh)
      return bokeh_.render(image, archive, plate, a, b, out, progress);
    if (mode_ == Mode::Reel)
      return SequenceReel::render(image, archive, plate, extra_, a, b, out, progress);
    if (mode_ == Mode::Retro)
      return retro_.render(image, archive, plate, extra_, a, b, out, progress);
    if (mode_ == Mode::Mist)
      return mist_.render(image, archive, plate, extra_, a, b, out, progress);
    if (mode_ == Mode::Projector)
      return projector_.render(image, archive, plate, a, b, out, progress);
    if (mode_ == Mode::Panorama)
      return projector_.panorama(image, archive, plate, extra_[0], a, b, out, progress);
    if (mode_ == Mode::Heart)
      return star_.heart(image, archive, plate, extra_[0], a, b, out, progress);
    if (mode_ == Mode::Glitch)
      return glitch_.render(image, archive, plate, a, b, out, progress);
    if (mode_ == Mode::Strobe)
      return strobe_.render(image, archive, plate, a, b, out, progress);
    if (mode_ == Mode::Star)
      return star_.render(image, archive, plate, a, b, out, progress);
    if (mode_ == Mode::Switcher)
      return switcher_.render(image, archive, plate, extra_, a, b, out, progress);
    if (mode_ == Mode::Flow)
      return SequencePipeline::flow(image, archive, plate, extra_, a, b, out, progress);
    if (mode_ == Mode::Doodle)
      return SequencePipeline::doodle(image, archive, plate, extra_, a, b, out, progress);
    if (mode_ == Mode::Pull)
      return pipeline_.pull(image, archive, plate, extra_, a, b, out, progress);
    if (mode_ == Mode::Iris || mode_ == Mode::Blink) {
      return optics_.render(image, archive, plate, a, b, out, progress, mode_ == Mode::Iris);
    }
    if (mode_ == Mode::Entry) return entry(image, archive, plate, a, b, out, progress);
    // Both matte tracks seek against the mask length even if color has a spare frame.
    double frame = progress * plate.frames.size();
    if (mode_ == Mode::Compare) frame = progress * 65;
    if (mode_ == Mode::MatteOver || mode_ == Mode::MatteAdd) frame *= .999;
    const auto layer = [&](Texture& tex) {
      const auto& size = tex.size;
      const float sx = float(size.width) / image.width;
      const float sy = float(size.height) / image.height;
      const auto pixels = archive.fetch(tex, std::clamp(int(frame), 0, int(tex.frames.size()) - 1));
      if (mode_ == Mode::Compare) return Layer{size, pixels, sx, sy, image};
      return Layer{size, pixels, std::min(sx, sy), std::min(sx, sy), image};
    };
    const auto mask = layer(plate);
    if (mode_ == Mode::Snow) {
      const auto input = progress >= 18. / 33 ? b : a;
      return ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
        auto color = readColor(input, i);
        const auto fg = mask(x, y);
        for (unsigned k = 0; k < 4; ++k) color[k] = fg[k] + color[k] * (1 - fg[3] / 255);
        // The target is backed by A even after the snowfall cuts to B.
        const auto back = readColor(a, i);
        const float inverse = 1 - color[3] / 255;
        for (unsigned k = 0; k < 4; ++k) color[k] += back[k] * inverse;
        return color;
      });
    }
    const auto fg = layer(extra_[0]);
    if (mode_ == Mode::Sweep) {
      const auto light = layer(extra_[1]);
      return ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
        return sweep(readColor(a, i), readColor(b, i), mask(x, y)[0], fg(x, y), light(x, y));
      });
    }
    if (mode_ == Mode::Compare) std::swap(a, b);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      if (mode_ == Mode::Compare) y = image.height - y;
      const auto amount = mask(x, y)[0] / 255;
      auto color = mixColor(readColor(a, i), readColor(b, i), amount);
      if (mode_ == Mode::Compare) {
        for (unsigned k = 0; k < 3; ++k) color[k] = std::nearbyint(color[k]);
      }
      const auto src = fg(x, y);
      for (unsigned k = 0; k < 3; ++k) {
        if (mode_ == Mode::MatteAdd) color[k] += src[k];
        else color[k] = std::min(src[k], src[3]) + color[k] * (1 - src[3] / 255);
      }
      color[3] = 255;
      return color;
    });
  }
};

}  // namespace qcut::transitions
