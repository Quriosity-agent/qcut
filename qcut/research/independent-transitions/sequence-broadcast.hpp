#pragma once

#include "ae-archive.hpp"
#include "noise-sine.hpp"
#include "sequence-pipeline.hpp"
#include <optional>

namespace qcut::transitions {

class SequenceBroadcast {
  using Texture = ae::MediaArchive::Texture;
  std::string mode_;
  std::optional<Texture> tall_;
  std::vector<std::uint8_t> sprite_;

  static float noiseProduct(float sine) { return sine * 43758.5453f; }

  static float hash(float sine) {
    const float value = noiseProduct(sine);
    return value - std::floor(value);
  }

  static void tiles(const Sampler& image, Pixels src, Output out, const Sampler& atlas,
                    Pixels plate, float t) {
    const float time = .5f - std::abs(t - .5f) * 1.4f;
    const float step = time < .1f ? 20 : 10;
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float d = std::min(x, image.width - x);
      Color c = sequence::sampleXY(image, src, x + step * smoothStep(0, step, d), y);
      c[0] = src[i];
      c[3] = 255;
      if (time <= 0) return sequence::toBytes(c);
      const Color top = sequence::sample(atlas, plate, x / image.width, y / image.height);
      const float luminance = c[0] * .2125f + c[1] * .7154f + c[2] * .0721f;
      for (int k = 0; k < 3; ++k) {
        if (time >= .1f)
          c[k] = 127.5f * time + (1 - time) * (1 + time * 5) * (.7f * luminance + .3f * c[k]);
        c[k] = c[k] * (1 - top[3] / 255) + top[k];
      }
      return sequence::toBytes(c);
    });
  }

  static void lines(const Sampler& image, Pixels src, Output out, float p) {
    const float rate = 6.4f;
    const float alpha = .3f;
    const auto bin = [](float x, float scale) { return std::floor(x * scale) / scale; };
    const auto angle = [](float x) { return std::fma(x, 7.233f, x * 1.9898f); };
    std::array<float, 8> clock;
    for (unsigned i = 0; i < clock.size(); ++i) clock[i] = angle(i / 8.f + 100 * bin(p, 2.5f));
    noiseSine(clock);
    std::vector<float> shifts(image.height), rows(image.height * 2);
    textureRows(shifts, image.width);
    for (std::size_t j = 0; j < image.height; ++j) {
      float v = shifts[j];
      const float speed = 22 * hash(clock[std::min(7, int(v * 8))]);
      // The zero-frequency band shares one phase across all of its rows.
      v = speed == 0 ? 0 : v + 6 * bin(p, speed);
      rows[j * 2] = angle(bin(v, rate));
      rows[j * 2 + 1] = angle(std::floor(v * 7) * (1.f / 7));
    }
    noiseSine(rows);
    for (std::size_t j = 0; j < image.height; ++j) {
      // Add the second fraction before cancelling the first integer. Its exponent
      // sets the rounding grid for the whole scanline.
      const float first = noiseProduct(rows[j * 2]);
      const float r = (first + hash(rows[j * 2 + 1])) - std::floor(first) - 1;
      shifts[j] = std::copysign(.65f * std::clamp((std::abs(r) - .4f) / .4f, 0.f, 1.f), r);
    }
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float d = shifts[std::size_t(y)];
      const auto c = sequence::sampleXY(image, src, x + image.width * .1f * d, y);
      const auto dot = [&](float red, float green, float blue) {
        return std::fma(blue, c[2] / 255, std::fma(green, c[1] / 255, red * (c[0] / 255)));
      };
      const float l = dot(.299f, .587f, .114f);
      const float gain = 1.f / (2 - 3 * std::abs(d) * std::clamp(.5f - d, 0.f, 1.f));
      const float u = dot(-.14713f, -.28886f, .436f) * gain;
      const float v = dot(.615f, -.51499f, -.10001f) + 3.25f * d * std::max(0.f, d - .5f);
      const auto mix = [&](int k, float value) {
        return sequence::toByte(sequence::mix(src[i + k] / 255.f, value, alpha));
      };
      return Color{mix(0, std::fma(v, 1.13983f, l)),
                   mix(1, l - std::fma(.5806f, v, .39465f * u)),
                   mix(2, std::fma(2.03211f, u, l)), 255};
    });
  }

  static float wrap(float x) { return x - std::floor(x); }

  // Both broadcast sprites land in an RGBA8 target before being mixed over A.
  static Color composite(Pixels backing, std::size_t i, Color sprite) {
    if (sprite[3] < 255) sprite = mixColor(readColor(backing, i), sprite, sprite[3] / 255);
    sprite[3] = 255;
    return sprite;
  }

  void blocks(const Sampler& image, Pixels backing, const Sampler& atlas, Pixels src, Output out,
              float p) {
    const bool overlay = p >= .3f && p < .7f;
    const float aspect = float(image.width) / image.height;
    const float sx = overlay && aspect < 1 ? 1.6f * aspect : 1;
    const float sy = overlay && aspect >= 1 ? 1.6f * (float(image.height) / image.width) : 1;
    // Lua compares with 0.3 - 0.1, which lies just below the 200000 us tick.
    const bool early = p >= .2f && p < .4f;
    const bool late = p > .6f && p < .8f;
    const bool split = (early && !overlay) || late;
    const float phase = (p - (early ? .2f : .6f)) * 5;
    const float amplitude =
        early || late ? 5 * (1 + std::sin(phase * std::numbers::pi_v<float>)) : 0;
    if (!overlay && amplitude == 0) {
      for (std::size_t i = 0; i < out.size(); i += 4)
        storeColor(out, i, composite(backing, i, readColor(src, i)));
      return;
    }
    // The sprite camera renders at its own size, with a half-pixel crop or inset.
    const bool portrait = image.height > image.width;
    const Sampler plate(overlay ? (portrait ? 300 : 480) : image.width,
                        overlay ? (portrait ? 480 : 295) : image.height);
    if (overlay && sprite_.empty()) {
      sprite_.resize(plate.width * plate.height * 4);
      const float ox = .5f * (float(atlas.width) - plate.width);
      const float oy = .5f * (float(atlas.height) - plate.height);
      ae::parallelPass(plate, sprite_, [&](float x, float y, std::size_t) {
        const float u = x + ox, v = y + oy;
        if (u <= 0 || u >= atlas.width || v < 0 || v >= atlas.height) return Color{};
        return ae::samplePlate(atlas, src, {u / atlas.width, v / atlas.height});
      });
    }
    if (overlay) src = sprite_;
    const float threshold = std::sin(p * 12.56637f);
    const float tick = std::floor(p * 18.5f);
    const auto seed = [tick](float x, float y) {
      return std::fma(y * tick, 3.71f, x * tick * 17.13f);
    };
    std::vector<float> random(19 + image.height);
    for (int i = 0; i < 16; ++i) random[i] = seed(i % 4, i / 4);
    random[16] = seed(7.2341f, 1);
    random[17] = seed(13, 1);
    random[18] = seed(7, 1);
    auto rows = std::span<float>(random).subspan(19);
    textureRows(rows, image.width);
    // Round the scaled plate coordinate before the offset. The noise dot
    // product then fuses the time term. One ULP changes the whole scanline.
    for (auto& row : rows) {
      const float v = overlay ? std::fma(row - .5f, sy, 0.f) + .5f : row;
      row = std::fma(p, 78.233f, v * 12.9898f);
    }
    noiseSine(random);
    const float h = hash(random[16]);
    const float bias = 2 * h * h * h;
    const float dx = .025f * hash(random[17]), dy = .025f * hash(random[18]);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float jitter = 2 * hash(random[19 + std::size_t(y)]) - 1;
      const float delta = std::abs(jitter) >= threshold ? jitter * (amplitude / image.width) : 0;
      const float u =
          wrap((overlay ? std::fma(x / image.width - .5f, sx, .5f) : x / image.width) + delta);
      const float v = overlay ? wrap(std::fma(y / image.height - .5f, sy, .5f)) : y / image.height;
      Color c = sequence::sample(plate, src, u, v);
      if (split) {
        const float r = hash(random[std::min(3, int(u * 4)) + 4 * std::min(3, int(v * 4))]);
        const float shift = r * r - bias;
        c[1] = sequence::sample(plate, src, u + dx * shift, v + dy * shift)[1];
        c[2] = sequence::sample(plate, src, u - dx * shift, v - dy * shift)[2];
      }
      return composite(backing, i, sequence::toBytes(c));
    });
  }

  static Color chroma(const Sampler& image, Pixels src, float u, float v, float p) {
    if (p > .3f && p < .4f && v > .95f) v = .05f;
    if (u <= 0 || u >= 1 || v <= 0 || v >= 1) return {25.5f, 25.5f, 25.5f, 255};
    const auto light = sequence::sample(image, src, u, v);
    const auto offset = sequence::sample(image, src, u - 3.f / 2560, v);
    const float y = .299f * light[0] + .587f * light[1] + .114f * light[2];
    const float i = .596f * offset[0] - .274f * offset[1] - .322f * offset[2];
    const float q = .211f * offset[0] - .523f * offset[1] + .312f * offset[2];
    return {y + .956f * i + .621f * q, y - .272f * i - .647f * q, y - 1.106f * i + 1.703f * q, 255};
  }

  static void snow(const Sampler& image, Pixels src, Output out, const Sampler& atlas, Pixels noise,
                   float p) {
    const auto sample = [&](float u, float v) {
      return sequence::sample(atlas, noise, wrap(u), wrap(v))[0] / 255;
    };
    const float phase = (-.5f * p + .14f * sample(-p * .67f, -p * .59f)) * 3.7699112f;
    const float strength = 20 + 200 * std::min(p, 1 - p);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const float row = y / image.height;
      const float band = smoothStep(.9f, .96f, std::sin(row * 8 - phase));
      const float grain = smoothStep(.3f, 1, sample(row * 4.77f, -p));
      const float edge = 1 - smoothStep(0, 6.f / 1920, row);
      const float wave = (sample(row * .1f, -p * .1f) - .5f) * (250 * p) +
                         (sample(row, -p * 10) - .5f) * strength - 8 * band * grain +
                         edge * (sample(row * 100, -p * 10) - .5f) * 24;
      const float u = x / image.width + wave / 2560, v = row + edge * .3f;
      auto c = p >= .1f && p < .9f ? chroma(image, src, u, v, p) : readColor(src, i);
      if (p > .1f && p < .9f && grain * (.3f + .7f * band) > .59f) {
        const float pos = (u + sample(v, -p)) * .1f;
        const float n = sample(pos, v);
        if (sample(pos + 1.f / 2560, v) < n)
          c = mixColor(c, {510, 510, 510, 255}, n * n * n * n * n);
      }
      const float gain = 1 + .1f * smoothStep(.4f, .6f, sample(0, .01f * (row - p * .2f)));
      const auto speckle = sequence::sample(atlas, noise, wrap(u - p * 5.97f), wrap(v - p * 4.45f));
      c = mixColor(c, {c[1], c[2], c[0], 255}, edge * .4f);
      for (int k = 0; k < 3; ++k) c[k] *= gain * (.9f + speckle[k] / 2550);
      c[3] = 255;
      return c;
    });
  }

 public:
  static bool supports(std::string_view name) {
    return name == "tv-lines" || name == "tv-blocks" || name == "black-tiles" ||
           name == "snow-glitch";
  }
  bool active() const { return !mode_.empty(); }
  void load(ae::MediaArchive& archive, const std::string& mode, int count) {
    if (!supports(mode)) return;
    mode_ = mode;
    ae::checkMedia(count == (mode == "tv-lines" ? 15 : mode == "black-tiles" ? 22 : 1));
    if (mode == "tv-blocks" || mode == "black-tiles") {
      tall_.emplace(archive.readTexture());
      ae::checkMedia(int(tall_->frames.size()) == count);
    }
  }
  void render(const Sampler& image, ae::MediaArchive& archive, Texture& plate, Pixels a, Pixels b,
              Output out, double p) {
    auto& tex = tall_ && (image.height > image.width ||
                          (image.height == image.width && mode_ == "black-tiles"))
                    ? *tall_
                    : plate;
    const auto src = p <= .5 ? a : b;
    if (mode_ == "black-tiles")
      return tiles(image, src, out, tex.size, archive.fetch(tex, std::min(21, int(p * 22) + 1)), p);
    if (mode_ == "tv-lines" && (p < .3 || p >= .7)) return lines(image, src, out, p);
    if (mode_ == "snow-glitch") return snow(image, src, out, tex.size, archive.fetch(tex, 0), p);
    if (mode_ == "tv-blocks") {
      if (p >= .3 && p < .7) return blocks(image, a, tex.size, archive.fetch(tex, 0), out, p);
      return blocks(image, a, image, src, out, p);
    }
    const int index = std::clamp(int((p - .3) * 35), 0, 14);
    const Pixels layer = archive.fetch(tex, index);
    ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
      const auto sprite = ae::samplePlate(tex.size, layer, {x / image.width, y / image.height});
      return composite(a, i, sprite);
    });
  }
};
}  // namespace qcut::transitions
