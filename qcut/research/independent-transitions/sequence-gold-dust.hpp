#pragma once

#include "ae-archive.hpp"
#include "sequence-pipeline.hpp"
#include "ae-blend.hpp"
#include "ae-deep-glow.hpp"
#include "ae-gaussian.hpp"
#include "ae-inputs.hpp"
#include "ae-keyframes.hpp"
#include "ae-print-grain.hpp"
#include "ae-shutter-projection.hpp"
#include "ae-turbulence.hpp"
#include <numbers>

namespace qcut::transitions {

class GoldDust {
  using Buffer = std::vector<std::uint8_t>;
  using Texture = ae::MediaArchive::Texture;
  ae::DeepGlow glow_;
  Buffer work_, layer_, reduced_, filtered_, map_;
  std::vector<float> noise_, projected_;
  std::size_t noiseWidth_ = 0;

  using Curve = ae::Track<1>;
  inline static const Curve exposure{
      {0, 1.333333, {-3}, {-4.333333}, {0.166666667, 0.166666667, 0.833333333, 0.833333333}},
      {1.333333, 2, {-4.333333}, {-5.833333}, {0.25, 0.09, 0.75, 0.96}}};
  inline static const Curve opacity{
      {0, 1.333333, {40}, {88}, {0.166666667, 0.166666667, 0.833333333, 0.833333333}}};
  inline static const Curve black{
      {0, 0.833333, {210}, {185}, {0.33333333, 0, 0.66666667, 1}},
      {0.833333, 2, {185}, {255}, {0.33333333, 0, 0.748105075, 0.982463581}}};
  inline static const Curve brightY{
      {0, 1.233333, {145.8}, {349.36390544}, {0.25, 0, 0.71, 0.5}},
      {1.233333, 1.633333, {349.36390544}, {481.21498032}, {0.384707, 0.337013, 0.833333, 0.741397}},
      {1.633333, 2, {481.21498032}, {741.480209095}, {0.52, 0.28, 0.999, 1}}};
  inline static const Curve brightScale{
      {1.233333, 2, {27}, {12}, {0.241879488, 0, 0.78438688, 1}}};
  inline static const Curve brightSize{
      {0, 0.833333, {0}, {0.27}, {0.343434785, 0, 0.696602775, 1}}};
  inline static const Curve brightGlow{
      {0, 0.666667, {0}, {0.9}, {0.2, 0, 0.8, 1}},
      {0.666667, 1.133333, {0.9}, {0.9}, {0.2, 0, 0.8, 0}},
      {1.133333, 2, {0.9}, {0.5}, {0.422435456, 0, 0.772559154, 1}}};
  inline static const Curve highlights{
      {0.1, 0.666667, {0}, {0.55}, {0.2, 0, 0.8, 1}}};
  inline static const Curve white{
      {0.366667, 0.866667, {238}, {198}, {0.338146615, 0, 0.716451799, 1}},
      {0.866667, 1.366667, {198}, {238}, {0.290506429, 0, 0.648484387, 1}},
      {1.366667, 2, {238}, {0}, {0.460275412, 0, 0.689163157, 1}}};
  inline static const Curve darkY{
      {0, 1.233333, {145.8}, {349.36390544}, {0.357287, 0, 0.714254, 0.500082}},
      {1.233333, 1.633333, {349.36390544}, {481.21498032}, {0.384707, 0.337013, 0.724899, 0.739747}},
      {1.633333, 2, {481.21498032}, {950}, {0.46, 0.161333, 0.999, 1}}};
  inline static const Curve darkScale{
      {0, 0.833333, {27}, {38}, {0.567807394, 0, 0.73311887, 1}},
      {0.833333, 1.233333, {38}, {28}, {0.443945027, 0, 0.794737269, 0.333830574}},
      {1.233333, 2, {28}, {14}, {0.162282146, 0.721047526, 0.620184469, 1}}};
  inline static const Curve fade{
      {1.366667, 2, {100}, {0}, {0.33333333, 0, 0.66666667, 1}}};
  inline static const Curve darkShift{
      {0, 2, {0}, {-1}, {0.370249165, 0, 0.794032611, 1}}};
  inline static const Curve darkSize{
      {0, 0.6, {0}, {0.16}, {0.343434785, 0, 0.696602775, 1}}};
  inline static const Curve darkGlow{
      {0, 0.666667, {0}, {0.84}, {0.2, 0, 0.8, 1}},
      {0.666667, 1.133333, {0.84}, {0.84}, {0.192952837, 0, 0.787315107, 0}},
      {1.133333, 2, {0.84}, {1.04}, {0.511348209, 0, 0.988461538, 1}}};
  inline static const Curve shadows{
      {0.1, 0.666667, {0}, {0.66}, {0.2, 0, 0.8, 1}}};
  inline static const Curve wipe{
      {0, 0.766667, {0}, {0.47}, {0.02103609, 0.795327616, 0.341175318, 0.662657141}},
      {0.766667, 2, {0.47}, {1}, {0.444730852, 0.358012482, 0.961444549, 0.55636347}}};
  inline static const Curve feather{
      {0, 1.666667, {0.04}, {0.25}, {0.5, 0, 0.82, 1}}};
  inline static const Curve blur{
      {0.333333, 1.366667, {0}, {25}, {0.2, 0, 0.8, 1}}};
  inline static const Curve initial{
      {0, 1.366667, {0}, {-0.67}, {0.254178136, 0, 0.728720077, 1}}};
  inline static const Curve final{
      {0, 1.766667, {-0.55}, {0}, {0.271279923, 0, 0.745821864, 1}}};
  inline static const Curve warmth{
      {0, 0.666667, {0}, {0.17}, {0.33333333, 0, 0.66666667, 1}},
      {0.666667, 1.333333, {0.17}, {0.17}, {0.33333333, 0, 0.66666667, 0}},
      {1.333333, 2, {0.17}, {0}, {0.33333333, 0, 0.66666667, 1}}};

  static float value(const Curve& curve, double t) { return curve.at(t).value()[0]; }

  struct Brightness {
    std::array<float, 256> lut{};

    explicit Brightness(float amount) {
      const float power = amount > 0 ? 1 + 1.5f * amount : 1 / (1 - 2.5f * amount);
      const float offset = std::min(amount, 0.f) * .009999f;
      for (unsigned i = 0; i < lut.size(); ++i) {
        const float v = 1 - std::pow(1 - i / 255.f - offset, power);
        lut[i] = std::nearbyint(std::max(0.f, v * 255));
      }
    }
    Color operator()(Color c) const {
      for (int k = 0; k < 3; ++k) c[k] = lut[int(c[k])];
      return c;
    }
  };

  struct Warmth {
    using Vec = std::array<double, 3>;
    std::array<Vec, 3> rows{};

    // Interpolate the Planckian locus at 25-mired intervals, then adapt in Bradford space.
    static Vec cones(double t) {
      constexpr double u[]{.19962, .20525, .21142, .21807};
      constexpr double v[]{.30921, .31647, .32312, .32909};
      const double kelvin = 6500 + t * (-1970 + t * (876 - 2630 * t));
      const double m = std::clamp(40000 / kelvin - 6, 0., 3.);
      const int i = std::min(2, int(m));
      const double a = std::lerp(u[i], u[i + 1], m - i), b = std::lerp(v[i], v[i + 1], m - i);
      const double x = 1.5 * a / b, z = (2 - .5 * a) / b - 5;
      return {.8951 * x + .2664 - .1614 * z, -.7502 * x + 1.7135 + .0367 * z,
              .0389 * x - .0685 + 1.0296 * z};
    }

    explicit Warmth(float amount) {
      constexpr Vec forward[]{{.42265804, .49135664, .0273645}, {.0556908, .96155621, .02318937},
                              {.02137924, .08764392, .98074343}};
      constexpr Vec inverse[]{{2.53846478, -1.29367055, -.04014232},
                              {-.14601594, 1.11673949, -.02234771},
                              {-.04225661, -.07164598, 1.02252166}};
      const auto a = cones(0), b = cones(amount);
      for (int i = 0; i < 3; ++i)
        for (int j = 0; j < 3; ++j)
          for (int k = 0; k < 3; ++k)
            rows[i][j] += inverse[i][k] * b[k] / a[k] * forward[k][j];
    }

    Color operator()(const Color& pixel) const {
      Color out = pixel;
      for (unsigned k = 0; k < 3; ++k) {
        const auto& c = rows[k];
        out[k] = c[0] * pixel[0] + c[1] * pixel[1] + c[2] * pixel[2];
      }
      return ae::quantize(out);
    }
  };

  void background(const Sampler& image, Pixels a, Pixels b, Output out, double t) {
    const float center = 2 * value(wipe, t) - .5f, width = value(feather, t);
    const float amount = value(blur, t);
    ae::parallelPass(image, layer_, [&](float, float y, std::size_t i) {
      auto c = readColor(a, i);
      const float weight = smoothStep(center - width, center + width, y / image.height);
      for (float& v : c) v *= weight;
      return c;
    });
    if (amount > .01f) {
      ae::GaussianBlur gaussian(image, amount);
      reduced_.resize(4 * gaussian.size.width * gaussian.size.height);
      filtered_.resize(reduced_.size());
      gaussian.filter(image, layer_, work_, reduced_, filtered_, amount, 1, .1f, 0, false, true);
      layer_.swap(work_);
    }
    const Brightness from(value(initial, t)), to(value(final, t));
    ae::parallelPass(image, out, [&](float, float, std::size_t i) {
      return ae::normal(to(readColor(b, i)), from(readColor(layer_, i)));
    });
  }

#ifdef QCUT_METAL_AE_MOTION
  void preparePlate(const Sampler& image, const Texture& atlas) {
    projected_.clear();
    if (!AEInputs::opaque(atlas.pixels)) return;
    // The plate is static. Preserve the four fractional bits of the red sample
    // until overlay, as a one-level difference redirects the displacement.
    ae::ShutterProjection camera;
    constexpr double horizontalFov = 39.6;
    const float distance = camera.setLens(image, image, horizontalFov);
    // The horizontal focal length is independent of the vertical aspect correction.
    const float horizontalFocal = float(1. / std::tan(horizontalFov * std::numbers::pi / 360));
    camera.projection[0] = 1.f / horizontalFocal;
    constexpr float scale = 136.f / 135;
    camera.frames[0] = {
        {scale * (float(image.width) / image.height), 0, 0, 0},
        {0, scale, 0, 0}, {0, 0, -distance, 1}};
    projected_.resize(image.width * image.height);
    if (!camera.metalRed(atlas.size, atlas.pixels, image, projected_)) projected_.clear();
  }
#endif

  void prepareFields(const Sampler& image, const Texture& atlas, std::size_t pixels) {
    if (noiseWidth_ == image.width && noise_.size() == pixels) return;
    noise_.resize(pixels);
    noiseWidth_ = image.width;
    constexpr ae::ParticleGrain grain{.21f};
#ifdef QCUT_METAL_AE_MOTION
    preparePlate(image, atlas);
    if (ae::metalParticleGrain(image, noise_, grain)) return;
#else
    (void)atlas;
#endif
    ae::parallelRows<4096>(image, [&](std::size_t begin, std::size_t end) {
      for (auto row = begin; row < end; ++row) {
        for (std::size_t column = 0; column < image.width; ++column) {
          const float x = column + .5f, y = row + .5f;
          const float u = x / image.width, v = (image.height - y) / image.height;
          noise_[row * image.width + column] = ae::PrintGrain::PlateGrain(image, u, v).particle(grain);
        }
      }
    });
  }

  void displacement(const Sampler& image, const Texture& atlas, Pixels a, double t) {
    const auto pixels = image.width * image.height;
    prepareFields(image, atlas, pixels);
    const float gain = std::exp2(value(exposure, t) / 2.2f);
    const float strength = value(opacity, t) / 100;
    const float inverseOpacity = 1 / std::max(strength, 1e-5f);
    map_.resize(pixels * 4);
    ae::parallelPass(image, map_, [&](float x, float y, std::size_t i) {
      const float c = std::nearbyint(a[i] * gain);
      const float grey = c / 255, grain = noise_[i / 4];
      const float grainColor = grey < .5f ? grey * (1 + grain) : 1 - (1 - grey) * (1 - grain);
      const float base = std::clamp(rgba8::toByte(grainColor), 0.f, 255.f);
      const float u = .5f + (x / image.width - .5f) * 135 / 136;
      const float v = .5f + (y / image.height - .5f) * 135 / 136;
      const auto plate = projected_.empty() ? sequence::sample(atlas.size, atlas.pixels, u, v)
                                            : Color{255 * projected_[i / 4], 0, 0, 255};
      if (a[i + 3] == 255 && plate[3] == 255) {
        // The plate is premultiplied before overlay. Cancelling its opacity
        // algebraically changes half-byte ties in the displacement texture.
        const float back = base / 255;
        const float front = (plate[0] / 255 * strength) * inverseOpacity;
        const float lit = back <= .5f ? 2 * back * front : 1 - 2 * (1 - back) * (1 - front);
        return Color{rgba8::toByte(rgba8::mix(back, lit, strength)), 0, 0, 255};
      }
      return ae::composite({base, 0, 0, float(a[i + 3])}, plate, strength, ae::BlendMode::Overlay);
    });
  }

  void particles(const Sampler& image, Pixels a, Output out, double t, bool bright) {
    const float low = bright ? value(black, t) / 255 : 0;
    const float high = bright ? 1 : value(white, t) / 255;
    const float y0 = value(bright ? brightY : darkY, t) / 1080;
    const float scale = value(bright ? brightScale : darkScale, t) / 100;
    const float alpha = bright ? 1 : value(fade, t) / 100;
    // Axis-aligned form of the two expanded shutter triangles. A tiny shift
    // here can decide coverage of a whole row before the particle scatter.
    constexpr float seam = 1e-5f;
    const float inverseHeight = 1.f / image.height;
    const float invX = 1 / (float(image.width) / image.height + seam / 20);
    const float invY = 1 / (scale + seam / 20);
    const float diagonal = (invX + invY) * (seam / 4);
    ae::parallelPass(image, layer_, [&](float x, float y, std::size_t i) {
      const float dx = (x - .5f * image.width) * inverseHeight;
      const float dy = y * inverseHeight - y0;
      const float bias = dx * invX - dy * invY <= diagonal ? seam / 4 : -seam / 4;
      const float u = .5f + (dx - bias) * invX;
      const float v = .5f + (dy + bias) * invY;
      if (v < 0 || v > 1 || u < 0 || u > 1) return Color{};
      auto c = readColor(a, i);
      const float invAlpha = 1 / std::max(.0255f, c[3]);
      const float luma = .3f * (c[0] * invAlpha) + (150.f / 255) * (c[1] * invAlpha) +
                         (28.5f / 255) * (c[2] * invAlpha);
      // Even the hardest luma key has a normalized 1e-5 transition on both edges.
      const auto edge = [&](float field) { return std::clamp((luma - field) * 1e5f, 0.f, 1.f); };
      const float key = edge(low) * (1 - edge(high));
      if (key <= 0) return Color{};
      const float mask = sequence::sample(image, a, u, v)[3] / 255;
      for (int k = 0; k < 3; ++k) c[k] = std::min(255.f, c[k] * invAlpha * key * 255);
      c[3] *= key;
      for (float& channel : c) channel *= alpha * mask;
      return c;
    });
    // The displacement and turbulence share a quantized inverse Bezier clock.
    const float phase = ae::Easing{.166666667, .166666667, .833333333, .833333333}.sample(t / 2);
    const float shift = bright ? -phase : value(darkShift, t);
    ae::parallelPass(image, work_, [&](float x, float y, std::size_t i) {
      const float dy = (map_[i] * (2.f / 255) - 1) * shift * image.width;
      const float sample = y - dy;
      if (sample < 0 || sample > image.height) return Color{};
      return sequence::toBytes(sequence::sampleXY(image, layer_, x, sample));
    });
    const float size = value(bright ? brightSize : darkSize, t);
    ae::Turbulence turbulence{size, phase * 4, 3.5f, .25f, true, 10, false, bright ? .02f : 0,
                              ae::Turbulence::Accumulation::Unit,
                              bright ? ae::Turbulence::WarpOrigin::Bottom : ae::Turbulence::WarpOrigin::Top};
    turbulence.draw(image, work_, layer_, reduced_, true);
    glow_.apply(image, layer_, work_, value(bright ? brightGlow : darkGlow, t), .1f, .22f, 360, true);
    const Warmth warm(value(shadows, t));
    const Brightness lift(value(highlights, t));
    ae::parallelPass(image, out, [&](float, float, std::size_t i) {
      const auto c = readColor(work_, i);
      return ae::normal(readColor(out, i), bright ? lift(c) : warm(c));
    });
  }

 public:
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& atlas, Pixels a, Pixels b,
              Output out, double p) {
    ae::checkMedia(atlas.size.width == 400 && atlas.size.height == 400 && atlas.frames.size() == 1);
    archive.fetch(atlas, 0);
    // The duration excludes the terminal 10 microseconds before inverse easing.
    const double t = (2 - 1e-5) * p;
    work_.resize(out.size());
    layer_.resize(out.size());
    background(image, a, b, out, t);
    displacement(image, atlas, a, t);
    particles(image, a, out, t, false);
    particles(image, a, out, t, true);
    const Warmth grade(value(warmth, t));
    ae::parallelPass(image, out, [&](float, float, std::size_t i) {
      return grade(readColor(out, i));
    });
  }
};

}  // namespace qcut::transitions
