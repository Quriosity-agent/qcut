#pragma once
#include "ae-archive.hpp"
#include "ae-blur.hpp"
#include "ae-turbulence.hpp"
#include "sequence-curve.hpp"

namespace qcut::transitions {
class Magnifier {
  using Texture = ae::MediaArchive::Texture;
  using Surface = std::vector<std::uint8_t>;
  std::vector<Texture> rings_;
  Surface core_, soft_, tmp_, scratch_;
  struct Camera {
    float aspect, shift, scale, radius, cx, cy, strength, rotation, contrast, pitch, phase;
    ae::UV glass(float u, float v, float zoom) const {
      const float ratio = std::max(aspect, 1 / aspect);
      // 13:3 is the singular aspect of the authored glass fit.
      const float raw = 1 - .3f * (ratio - 1);
      const float extent = std::copysign(std::max(1e-6f, std::abs(raw)), raw);
      const float x = (u - .5f) * std::min(1.f, aspect) / extent;
      const float y = (v - .5f) * std::min(1.f, 1 / aspect) / extent;
      return {.5f + (x - shift) / (zoom * scale), .5f + y / (zoom * scale)};
    }
  };
  static Camera camera(const Sampler& image, double p) {
    const double f = 5 + 49 * p;
    const auto key = [&](double start, double end, ae::Easing bez) {
      return scriptedSequenceCurve((f - start) / (end - start), bez);
    };
    const float aspect = float(image.width) / image.height;
    const float x = 1.3873525 * (1 - key(5, 35, {.0001, .001199, 0, 1}));
    const float size = 1 + 1.2 * key(31, 46, {1, 0, .83333333, .8611111});
    const float center = 1 - key(8, 32, {.166667, .166667, .666667, 1});
    const float radius =
        (140 + 60 * key(8, 35, {.6037631, .0000001, .9, .25})) * std::pow(1.6f, aspect - 1);
    const float strength = 100 * std::max(0., 46. / 54 - std::max(f - 35, 0.) / 11);
    const float angle = -6.8 + 2.8 * key(5, 35, {.1666667, .1666667, 0, 1});
    const float flow = key(5, 35, {.33333333, 0, .122527395, 1});
    const float phase = 565 / 120. * (1 - key(5, 35, {.33333333, 0, .197972319, 1}));
    return {aspect,
            x,
            size,
            radius,
            .5f + .5f * center,
            .5f + center / 27,
            strength,
            angle,
            .048f + .036f * flow,
            .66f + .24f * flow,
            phase};
  }
  void lens(const Sampler& im, Pixels source, Pixels mask, const Camera& c) {
    const Sampler shape(720, 720);
    const float coeff = c.strength * 203.0875f / (c.radius * c.radius);
    ae::parallelPass(im, core_, [&](float x, float y, std::size_t) {
      const float u = x / im.width, v = y / im.height;
      const float dx = (u - c.cx) * c.aspect, dy = v - c.cy;
      const float r2 = dx * dx + dy * dy;
      const ae::UV sample{u - (u - c.cx) * r2 * coeff, v - dy * r2 * coeff};
      const float m = ae::texture(shape, mask, c.glass(u, 1 - v, 1.723f))[3];
      const float falloff = 1 - smoothStep(-.001f, .001f, std::sqrt(r2) - .007f * c.radius);
      auto col = sample.inside() ? ae::texture(im, source, sample) : Color{};
      for (int i = 0; i < 3; ++i) col[i] = std::nearbyint(col[i] * falloff) * m / 255;
      col[3] = m;
      return col;
    });
  }
  void split(const Sampler& im, Pixels mask, const Camera& camera) {
    const Sampler shape(720, 720);
    ae::parallelPass(im, tmp_, [&](float x, float y, std::size_t k) {
      const float u = x / im.width, v = y / im.height;
      const float ax = .012f * u * (1 - u), ay = .012f * v * (1 - v);
      const auto red = ae::texture(im, core_, {u + ax, v - ay});
      const auto blue = ae::texture(im, core_, {u - ax, v + ay});
      const float a = (red[3] + core_[k + 3] + blue[3]) / 3;
      return Color{std::min(a, red[0]), std::min(a, float(core_[k + 1])), std::min(a, blue[2]), a};
    });
    ae::gammaBlur(im, tmp_, soft_, 10, scratch_);
    ae::parallelPass(im, core_, [&](float x, float y, std::size_t k) {
      auto col = readColor(core_, k);
      const float m =
          ae::texture(shape, mask, camera.glass(x / im.width, y / im.height, 1.723f))[3] / 255;
      for (int i = 0; i < 3; ++i) col[i] = std::lerp(col[i], float(soft_[k + i]), m);
      col[3] = soft_[k + 3];
      return col;
    });
  }
  using Noise = ae::Turbulence;
  static Noise::Pair rimGradient(float i, float j, float variant, float phase) {
    const float seed = Noise::phaseSeed(i, j);
    const float t = phase + seed;
    auto tick = [&](float time) {
      const auto p = Noise::hash(i, j, 34.532f + 4.412f * time + variant * .8031f, 15.434f);
      const float sum = p[0] + p[1] + .523f;
      return Noise::Pair{Noise::fraction(std::fma(sum, p[1], seed)),
                         Noise::fraction(std::fma(sum, p[0], seed))};
    };
    auto a = tick(std::floor(t)), b = tick(std::floor(t) + 1);
    for (int k = 0; k < 2; ++k) a[k] = 2 * std::lerp(a[k], b[k], Noise::fraction(t)) - 1;
    return a;
  }
  void bezel(const Sampler& im, Pixels reflected, Pixels mask, Pixels trim, const Camera& c) {
    const Sampler shape(720, 720);
    ae::parallelPass(im, tmp_, [&](float x, float y, std::size_t) {
      const float dx = (.5f - x / im.width) * c.aspect * .47140452f,
                  dy = (.5f - y / im.height) * .47140452f;
      ae::UV uv{.5f + (dx + dy) / c.aspect, .5f + dy - dx};
      return ae::texture(im, reflected, {ae::mirror(uv.u), ae::mirror(uv.v)});
    });
    ae::gammaBlur(im, tmp_, soft_, 17, scratch_);
    Noise::Octave noise(im, c.pitch, c.phase, 0, 1, rimGradient);
    for (auto axis : {&noise.x, &noise.y}) {
      for (auto& cell : axis->cells) {
        const float t = cell.fraction;
        cell.blend = t * t * t * (10 + t * (6 * t - 15));
      }
    }
    const float power = 1.5f * c.pitch * c.contrast;

    ae::parallelPass(im, tmp_, [&](float x, float y, std::size_t k) {
      const float u = x / im.width, v = y / im.height;
      const float edge = .15f * ae::texture(shape, mask, c.glass(u, v, 1.723f))[3] / 255;
      const auto ring = ae::texture(shape, trim, c.glass(u, v, 2.478f));
      auto color = readColor(core_, k);
      if (edge > 0) {
        const auto field = noise.sample(int(x), int(im.height - y));
        const float du = power * std::tanh(1.5f * field[0]),
                    dv = power * std::tanh(1.5f * field[1]);
        const auto reflection =
            ae::texture(im, soft_, {ae::mirror(u + du), ae::mirror(v - dv * c.aspect)});
        for (int i = 0; i < 3; ++i)
          color[i] = std::lerp(color[i], std::nearbyint(reflection[i]), edge);
      }
      for (int i = 0; i < 3; ++i) color[i] = ring[i] + (1 - ring[3] / 255) * color[i];
      color[3] += ring[3];
      return color;
    });
  }
  void shine(const Sampler& im, Pixels bg, Pixels mask, const Camera& c, bool first) {
    const Sampler shape(720, 720);
    ae::gammaBlur(im, bg, soft_, first ? 8 : 3, scratch_);
    const float angle = first ? c.rotation : 0;
    const float co = std::cos(angle), si = std::sin(angle);
    const float power = std::pow((first ? 165.f : 170.f) * .0059375f, 3.f);
    ae::parallelPass(im, core_, [&](float x, float y, std::size_t k) {
      auto color = readColor(tmp_, k);
      const float u = x / im.width, v = y / im.height;
      const float m =
          .35f * ae::texture(shape, mask, c.glass(u, 1 - v, first ? 1.69f : 1.78f))[3] / 255;
      if (m == 0) return color;
      const float dx = (.5f - u) * c.aspect / 1.5f, dy = (.5f - v) / 1.5f;
      const float px = dx * co + dy * si, py = dy * co - dx * si;
      const float rr = (px * px + py * py) * 4 / std::max(1.f, c.aspect * c.aspect);
      float zoom = 1;
      for (int i = 0; i < 15; ++i) zoom *= std::pow(1 + rr * zoom * zoom, -power);
      const auto spec = ae::texture(im, soft_, {.5f + zoom * px / c.aspect, .5f + zoom * py});
      for (int i = 0; i < 3; ++i) color[i] = color[i] * (first ? 1 - m : 1) + spec[i] * m;
      return color;
    });
    core_.swap(tmp_);
  }
  static void validate(const Texture& tex) {
    ae::checkMedia(tex.size.width == 720 && tex.size.height == 720 && tex.frames.size() == 1);
  }

 public:
  Magnifier(ae::MediaArchive& archive, const Texture& plate) {
    validate(plate);
    for (int i = 0; i < 5; ++i) {
      rings_.push_back(archive.readTexture());
      validate(rings_.back());
    }
  }
  void render(const Sampler& im, ae::MediaArchive& archive, Texture& plate, Pixels a, Pixels b,
              Output out, double p) {
    const auto c = camera(im, p);
    const auto ring = [&](int i) { return archive.fetch(rings_[i], 0); };
    core_.resize(out.size());
    tmp_.resize(out.size());
    soft_.resize(out.size());
    lens(im, b, archive.fetch(plate, 0), c);
    split(im, ring(0), c);
    // The rim reflects the outgoing image. Only the lens and highlights see the incoming one.
    bezel(im, a, ring(1), ring(2), c);
    shine(im, b, ring(3), c, true);
    shine(im, b, ring(4), c, false);
    ae::parallelPass(im, out, [&](float, float, std::size_t k) {
      auto base = readColor(a, k);
      const float weight = tmp_[k + 3] / 255.f;
      for (int i = 0; i < 3; ++i) base[i] = std::lerp(base[i], float(tmp_[k + i]), weight);
      return base;
    });
  }
};
}  // namespace qcut::transitions
