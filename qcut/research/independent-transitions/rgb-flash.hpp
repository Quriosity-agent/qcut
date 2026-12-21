#pragma once

#include "ae-turbulence.hpp"
#include "sequence-curve.hpp"

namespace qcut::transitions {

class RgbFlash {
  using Pair = ae::Turbulence::Pair;
  using Channels = std::array<float, 3>;
  using Bytes = std::vector<std::uint8_t>;
  Sampler image_;
  AEInputs inputs_;
  std::array<ae::Turbulence::Octave, 3> lattice_;
  Bytes work_, layer_, background_;

  struct Knot {
    double frame, value;
    ae::Easing curve{};
  };

  static double interpolate(double frame, std::initializer_list<Knot> track) {
    const Knot* start = track.begin();
    if (frame <= start->frame) return start->value;
    for (const auto& next : track) {
      if (next.frame > frame) {
        const double t = (frame - start->frame) / (next.frame - start->frame);
        return std::lerp(start->value, next.value, scriptedSequenceCurve(t, start->curve, 17));
      }
      start = &next;
    }
    return start->value;
  }

  struct Pulse {
    float exposure, gain, cutoff;
    int blur;
    Channels radius, distance;

    explicit Pulse(double frame) {
      auto value = [&](std::initializer_list<Knot> knots) { return interpolate(frame, knots); };
      exposure = std::pow(4. / 3, value({{25, 0, {1, 0, .95, -.32608048}},
                                         {32, .5, {.17614659, -2.80848346, 2. / 3, 1}},
                                         {35, 0},
                                         {36, 0, {1. / 3, 0, .65893359, 1}},
                                         {39, 1.281316, {.18876465, .73556993, .42542259, 1}},
                                         {48, 0}}));
      gain = value({{25, 0},
                    {30, 0, {.32035412, .36311114, .61719444, .92302508}},
                    {32, 9.148266, {.26928595, .66981155, .65319227, .99097752}},
                    {35, .446988, {.41696033, -.20562126, .56592259, 1.51118516}},
                    {36, .6, {.37503274, .11263015, 2. / 3, 1}},
                    {37, 0, {.15, .60915213, .4501869, .83862502}},
                    {39, 30, {.04485491, .50712079, 0, 1}},
                    {48, 0}});
      cutoff = value({{25, .9, {.7361511, 0, .895032, .60609464}},
                      {30, .7990917, {.53339562, 5.77243254, .36653473, -5.72118215}},
                      {34, .77402243, {.32521262, -.01464995, .47440042, 3.4805053}},
                      {36, .8, {.23189357, .14214853, .55276332, .99747513}},
                      {39, .5}});
      const double spread = value({{25, .01, {1, 0, 2. / 3, 1}},
                                   {32, .1, {.91620775, 0, 2. / 3, 1}},
                                   {36, .01, {1, .00050042, .59996669, 1}},
                                   {39, .1}});
      blur = int(value({{25, 0},
                        {30, .384337, {.4119249, .0915135, .77693639, .77432359}},
                        {31, 6, {.20862345, .29068652, .67037063, .9837086}},
                        {32, .2795},
                        {34, .24517646, {.32787806, .05842275, .19220267, 1}},
                        {39, 10, {.10949136, 0, .26871559, .99473135}},
                        {53.057617, 0}}));
      constexpr double extent[]{1.14, 1.45, 1.29}, bend[]{.81997331, .80599108, .79227503};
      constexpr double start[]{25, 24.986328, 25.043945}, peak[]{39.956055, 40, 40};
      constexpr double end[]{54.956055, 55, 54.974609};
      for (int c = 0; c < 3; ++c) {
        radius[c] = spread * value({{25, 1, {1, 0, bend[c], 1}}, {39, extent[c]}});
        const double amount = value({{start[c], 0, {.95068797, 0, .97994123, -.00099322}},
                                     {peak[c], 1, {.07198843, .85590687, 0, 1}},
                                     {end[c], 0}});
        const float offset = c == 0 ? -.99266525 + amount * .99678007 : amount - 1;
        distance[c] = .15f * (1 + offset * (offset > 0 ? 10 : 1));
      }
    }
  };

  static Pair gradient(float x, float y, float seed, float time) {
    const auto frac = ae::Turbulence::fraction;
    const auto hash = [&](float scale, float bias) {
      const float a = frac(x * scale), b = frac(y * scale);
      const float v = std::fma(b, a + bias, a * (b + bias));
      return Pair{a + v, b + v};
    };
    const auto base = hash(1324.518f, 22.541f);
    const float phase = frac((base[0] + base[1]) * base[1]);
    const float tick = time + phase;
    // The shader rounds the channel salt before adding it to the tick.
    // Fusing this multiply-add reseeds whole cells on optimized builds.
    const volatile float salt = seed * .8031f;
    const auto point = [&](float index) {
      const auto p = hash(std::fma(index, 4.412f, 34.532f) + salt, 15.434f);
      const float a = p[0] + (p[1] + .523f);
      return Pair{frac(std::fma(a, p[1], phase)), frac(std::fma(a, p[0], phase))};
    };
    const auto a = point(std::floor(tick)), b = point(std::floor(tick) + 1);
    return {2 * std::lerp(a[0], b[0], frac(tick)) - 1, 2 * std::lerp(a[1], b[1], frac(tick)) - 1};
  }

  static ae::Turbulence::Octave channel(const Sampler& image, float time) {
    ae::Turbulence::Octave grid(image, 1, time, 0, 1);
    for (auto* axis : {&grid.x, &grid.y}) {
      for (auto& cell : axis->cells) {
        const float t = cell.fraction;
        cell.blend = t * t * t * (10 + t * (6 * t - 15));
      }
    }
    auto target = grid.field.begin();
    for (int y : grid.y.coordinates)
      for (int x : grid.x.coordinates)
        *target++ = {gradient(x, y, 1, time), gradient(x, y, 3, time)};
    return grid;
  }

  Color displace(Pixels src, const Pulse& pulse, float x, float y, int c) const {
    const float u = x / image_.width, v = y / image_.height;
    const float dx = smoothStep(0, .25f, std::min(u, 1 - u));
    const float dy = smoothStep(0, .25f, std::min(v, 1 - v));
    const auto shift = lattice_[c].sample(int(x), int(image_.height - y));
    return image_.sample(src, u + dx * shift[0] * pulse.distance[c],
                         v - dy * shift[1] * pulse.distance[c]);
  }

  void separate(Pixels src, const Pulse& pulse, Output out, bool opaque) {
    const auto focus = [&](Output pixels) {
      if (pulse.blur < 2) return;
      defocus(pixels, out, pulse.blur, false);
      defocus(out, pixels, pulse.blur, true);
    };
    if (opaque) {
      ae::parallelPass(image_, work_, [&](float x, float y, std::size_t) {
        Color value{0, 0, 0, 255};
        for (int c = 0; c < 3; ++c) value[c] = displace(src, pulse, x, y, c)[c];
        return value;
      });
      focus(work_);
      return;
    }
    // Coverage is the maximum of the three separately blurred alpha planes.
    // Exposure draws over the unfiltered blue pass left in the second target.
    layer_.resize(src.size());
    std::fill(work_.begin(), work_.end(), 0);
    for (int c = 0; c < 3; ++c) {
      ae::parallelPass(image_, layer_, [&](float x, float y, std::size_t) {
        return displace(src, pulse, x, y, c);
      });
      if (c == 2) background_ = layer_;
      focus(layer_);
      for (std::size_t i = 0; i < work_.size(); i += 4) {
        work_[i + c] = layer_[i + c];
        work_[i + 3] = std::max(work_[i + 3], layer_[i + 3]);
      }
    }
  }

  void defocus(Pixels src, Output dst, int taps, bool vertical) {
    const float step = std::min(image_.width, image_.height) / 720.f;
    const float sigma = taps * (4.f / 15);
    float total = 1;
    std::array<float, 11> weights{};
    for (int i = 1; i <= taps; ++i) {
      weights[i] = std::exp(-.5f * i * i / (sigma * sigma));
      total += 2 * weights[i];
    }
    static const auto gamma = [] {
      std::array<float, 4081> lut{};
      for (std::size_t i = 0; i < lut.size(); ++i) lut[i] = std::pow(i / 4080.f, 2.2f);
      return lut;
    }();
    ae::parallelPass(image_, dst, [&](float x, float y, std::size_t index) {
      Color result = readColor(src, index);
      for (auto& v : result) v = gamma[int(v * 16)];
      for (int i = 1; i <= taps; ++i) {
        for (int sign : {-1, 1}) {
          const float d = step * sign * i;
          auto p = image_.sampleXY(src, x + (vertical ? 0 : d), y + (vertical ? d : 0));
          for (int c = 0; c < 4; ++c) result[c] += gamma[int(p[c] * 16 + .5f)] * weights[i];
        }
      }
      for (auto& v : result) v = 255 * std::pow(v / total, 1 / 2.2f);
      return result;
    });
  }

  struct Halo {
    using Mask = std::vector<Channels>;
    Mask field, scratch;
    std::vector<Channels> weights;

    // Fold the fractional sampling footprint into neighboring texels. Each
    // color has a different cutoff but all three share the same 30-tap budget.
    void kernel(Channels radius) {
      const float peak = *std::max_element(radius.begin(), radius.end());
      const float step = std::max(1.f, peak / 30);
      weights.assign(1 + int(std::ceil(peak)), Channels{});
      weights[0] = {1, 1, 1};
      Channels total{1, 1, 1};
      for (float i = 1; i <= peak; i += step) {
        const int lo = int(i);
        const float fract = std::nearbyint((i - lo) * 256) / 256;
        for (int c = 0; c < 3; ++c) {
          if (i > radius[c]) continue;
          const float x = i * 2.4f / radius[c];
          const float w = std::exp(-.5f * x * x);
          weights[lo][c] += w * (1 - fract);
          if (fract > 0) weights[lo + 1][c] += w * fract;
          total[c] += 2 * w;
        }
      }
      for (auto& tap : weights)
        for (int c = 0; c < 3; ++c) tap[c] /= total[c];
    }

    void convolve(const Sampler& size, const Mask& src, Mask& dst, bool vertical) {
      const int radius = int(weights.size()) - 1;
      const int length = vertical ? size.height : size.width;
      const int step = vertical ? size.width : 1;
      std::vector<int> samples(length + radius * 2);
      for (int i = -radius; i < length + radius; ++i) {
        samples[i + radius] = step * std::clamp(i, 0, length - 1);
      }
      ae::parallelRows<2048>(size, [&](std::size_t first, std::size_t end) {
        for (auto i = first * size.width; i < end * size.width; ++i) {
          const int p = vertical ? i / size.width : i % size.width;
          auto* base = src.data() + (i - p * step);
          auto* offsets = samples.data() + radius + p;
          auto result = src[i];
          for (int c = 0; c < 3; ++c) result[c] *= weights[0][c];
          for (int j = 1; j <= radius; ++j) {
            const auto& a = base[offsets[j]];
            const auto& b = base[offsets[-j]];
            for (int c = 0; c < 3; ++c) result[c] += (a[c] + b[c]) * weights[j][c];
          }
          for (auto& v : result) v = std::nearbyint(v * 255) / 255;
          dst[i] = result;
        }
      });
    }

    void draw(const Sampler& image, Pixels src, Output out, const Pulse& pulse) {
      if (pulse.gain <= 0) {
        std::copy(src.begin(), src.end(), out.begin());
        return;
      }
      const auto w = std::min<std::size_t>(360, image.width);
      Sampler size(w, std::max<std::size_t>(1, image.height * w / image.width));
      auto radius = pulse.radius;
      for (auto& value : radius) value *= w;
      kernel(radius);
      field.resize(size.width * size.height);
      scratch.resize(field.size());
      ae::parallelRows<4096>(size, [&](std::size_t first, std::size_t end) {
        for (auto i = first * size.width; i < end * size.width; ++i) {
          const auto raw = image.sample(src, (i % size.width + .5f) / size.width,
                                        (i / size.width + .5f) / size.height);
          float power = 0, sum = 0;
          auto& filtered = field[i];
          for (int c = 0; c < 3; ++c) {
            filtered[c] = raw[c] * raw[3] / 255;
            sum += filtered[c];
            power += std::max(0.f, filtered[c] - pulse.cutoff * 255);
          }
          const float gain = power / (std::max(1.e-5f, sum) * (1 - pulse.cutoff));
          for (auto& v : filtered) v = std::nearbyint(v * gain);
        }
      });
      convolve(size, field, scratch, false);
      convolve(size, scratch, field, true);
      ae::parallelPass(image, out, [&](float x, float y, std::size_t i) {
        const float u = std::max(0.f, x * size.width / image.width - .5f);
        const float v = std::max(0.f, y * size.height / image.height - .5f);
        const int left = int(u), top = int(v);
        const int right = std::min<int>(left + 1, size.width - 1);
        const int bottom = std::min<int>(top + 1, size.height - 1);
        auto rgb = readColor(src, i);
        for (int c = 0; c < 3; ++c) {
          const auto row = [&](int j) {
            const auto* base = field.data() + j * size.width;
            return std::lerp(base[left][c], base[right][c], u - left);
          };
          rgb[c] += (1 - rgb[c] / 255) * std::lerp(row(top), row(bottom), v - top) * pulse.gain;
        }
        return rgb;
      });
    }
  } halo_;

 public:
  RgbFlash(std::size_t width, std::size_t height)
      : image_(width, height),
        lattice_{channel(image_, 19.f / 36), channel(image_, 9.f / 36), channel(image_, 3.f / 36)} {
  }

  void render(Pixels a, Pixels b, Output out, double progress) {
    if (ae::copyEndpoint(image_, a, b, out, progress)) return;
    const bool opaque = inputs_.prepare(a, b);
    // The composition spans frames 26–54 and switches inputs thirteen frames in.
    const double frame = 26 + 28.0 * timeProgress(progress);
    const Pulse pulse(frame);
    work_.resize(out.size());
    separate(frame < 39 ? a : b, pulse, out, opaque);
    ae::parallelPass(image_, work_, [&](float, float, std::size_t index) {
      auto color = readColor(work_, index);
      const float alpha = color[3] / 255;
      for (int c = 0; c < 3; ++c) color[c] *= pulse.exposure * alpha / (alpha + .0001f);
      if (!opaque) {
        color[3] *= alpha;
        for (int c = 0; c < 4; ++c) color[c] += background_[index + c] * (1 - alpha);
      }
      return color;
    });
    halo_.draw(image_, work_, out, pulse);
  }
};

}  // namespace qcut::transitions
